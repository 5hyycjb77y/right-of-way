// Right of Way · D14. Synthetic game rules, not batching or safety advice.
import type { Command, ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import { TICK_HZ, type CrewState, type Match } from "../../spine/contract";
import { mixerZones, contains } from "../zones";
import { checkKeeper, type ChutePartIds } from "./chute";
import { boxPart, type XYZ } from "./parts";
import { readBox } from "./solids";
import { shiftMm } from "../../layout";

const [BX,BY]=shiftMm("zone-batch");
const xy=(x:number,y:number):[number,number]=>[x+BX,y+BY];

export const BATCH = {
  id: "d14-batch", inlet: "d14-batch-charge-gate", hopper:"d14-batch-hopper", capacityM3: 8, secondsPerM3: 1.25,
  // The Works v2: Batch Plant rectangle x=[14,110], y=[−110,−30] m.
  // Mixer slot (62, −62) m; westbound at the stop, 0.9 m local rearward inlet.
  mixerStop: [...xy(62000,-62000),180] as const,
  loadingBoxHalfMm: [250,350,200] as const,
  mixerInletLocalMm: [-900,0,4150] as const,
};
export const batchParts = (level = "yard"): Command[] => [
  boxPart(BATCH.hopper, [...xy(62900,-62000),4360], [2400,2300,80],0,level),
  ...([-1,1] as const).flatMap(dx=>([-1,1] as const).map(dy=>
    boxPart("d14-batch-leg"+dx+"_"+dy,[...xy(62900+1100*dx,-62000+3600*dy),2160],[350,350,4320],0,level))),
  ...([-1,1] as const).map(dx=>boxPart("d14-batch-crosshead"+dx,[...xy(62900+1100*dx,-62000),4260],[270,7400,120],0,level)),
  boxPart(BATCH.inlet,[...xy(62900,-62000),4300],[600,700,30],0,level),
];
// Every event goes through the host's one allocator, not a local counter.
export type BatchReceipt = Readonly<{
  basis: "game-rule"; id: string; crew: string; startedTick: number; completedTick: number;
  gate: string; chargedM3: number; totalM3: number; ordinal: number;
}>;
export type BatchPayload =
  | { kind:"mixer.loaded"; crew:string; m3:number; receipt:BatchReceipt }
  | { kind:"gate.refused"; crew:string; reason:string }
  | { kind:"belt.refused"; reason:string; witness?:string; verdict?:unknown };
export type BatchEvent = BatchPayload & { readonly tick:number; readonly ordinal:number };
export interface EventPort {
  nextOrdinal(match: Match): number;
  emit(event: BatchEvent): void;
}
export type DockState = { model:ModelState; ids:Pick<ChutePartIds,"carrier"|"keeper">; keeperInput:boolean; origin?:readonly [number,number]; moving:boolean };
export type DockRead = (match:Match,crew:CrewState)=>DockState|undefined;

export function publishBatchEvent(port:EventPort,m:Match,p:(ordinal:number)=>BatchPayload,apply?:()=>void) {
  const ordinal=port.nextOrdinal(m);
  if (!Number.isSafeInteger(ordinal)||ordinal<0) throw Error("Invalid match-global ordinal");
  const event={...p(ordinal),ordinal,tick:m.tick};
  apply?.();
  port.emit(event);
  return event;
}

type Charge = { crew:string; start:number; seen:number; duration:number; volume:number };
export class BatchLoader {
  private readonly loads = new Map<string,number>();
  private readonly receipts = new Map<string,BatchReceipt>();
  private readonly spent = new Set<string>();
  private active?: Charge;
  constructor(private readonly dock:DockRead, private readonly events:EventPort,
      readonly secondsPerM3 = BATCH.secondsPerM3) {
    if (!Number.isFinite(secondsPerM3)||secondsPerM3<=0||secondsPerM3>60) throw Error("Invalid charge pacing");
  }
  volume(crew:string) {return this.loads.get(crew)??0;}
  receipt(crew:string) {return this.receipts.get(crew);}
  consume(m:Match,receipt:BatchReceipt):boolean {
    const current=this.receipts.get(receipt.crew);
    if(!current||this.spent.has(current.id)||receipt!==current||receipt.basis!=="game-rule"||
      receipt.id!==`${BATCH.id}/${m.seed}/${receipt.ordinal}`||
      receipt.gate!==BATCH.inlet||receipt.totalM3!==BATCH.capacityM3||
      this.volume(receipt.crew)!==BATCH.capacityM3) return false;
    this.spent.add(current.id);
    this.loads.delete(receipt.crew);
    this.receipts.delete(receipt.crew);
    return true;
  }
  charging(crew:string) {return this.active?.crew===crew;}
  /** Host must withhold drive output until update closes the gate. No implicit Match state edit. */
  driveAllowed(crew:string) {return !this.charging(crew);}
  gateOpening() {return this.active ? 1 : 0;} // Game-rule display; no gate travel claim.
  /** Model-derived D12 5 m rear sector, activated by charging even with the keeper seated.
   * Points are crew reference positions; not swept body proximity or a safety calculation. */
  zones(m:Match,c:CrewState) {
    return mixerZones(m.model,{partId:BATCH.inlet,pose:{x:c.pose.x,y:c.pose.y,z:0},
      headingDeg:c.pose.h,keeperAllowed:true,slewing:true})
      .map(z=>({...z,refusal:"Keep clear of the rear sector while charging."}));
  }
  private refusal(m:Match,crew:string,reason:string) {
    publishBatchEvent(this.events,m,()=>({kind:"gate.refused",crew,reason}));
    return false;
  }
  private readiness(m:Match,c:CrewState) {
    if (c.def.type!=="transit mixer") return "not-a-mixer";
    if (![c.pose.x,c.pose.y,c.pose.h,c.v].every(Number.isFinite)) return "pose-unavailable";
    if (c.v!==0) return "moving";
    const d=this.dock(m,c);
    if (!d) return "keeper-unavailable";
    if (d.moving) return "chute-moving";
    if (!checkKeeper(d.model,d.ids,d.keeperInput,d.origin).allowed) return "keeper-not-latched-or-unproven";
    const gate=readBox(m.model,BATCH.inlet);
    if(gate.yaw!==0||gate.tilt!==0||gate.size.join(",")!=="600,700,30") return "charge-gate-datum-unproven";
    const rad = c.pose.h*Math.PI/180, [ix,iy,iz]=BATCH.mixerInletLocalMm;
    const pos:XYZ=[c.pose.x+ix*Math.cos(rad)-iy*Math.sin(rad),c.pose.y+ix*Math.sin(rad)+iy*Math.cos(rad),iz];
    // 150 mm offset is from the nominal gate centre to the mixer inlet.
    const target=[gate.centre[0],gate.centre[1],gate.centre[2]-150];
    if (pos.some((v,i)=>Math.abs(v-target[i]!)>BATCH.loadingBoxHalfMm[i]!)) return "inlet-outside-box";
    const zones=this.zones(m,c);
    if (m.crews.some(q=>q.id!==c.id&&(!Number.isFinite(q.pose.x)||!Number.isFinite(q.pose.y)||
      zones.some(z=>contains(z,{x:q.pose.x,y:q.pose.y,z:0}))))) return "rear-sector-occupied-or-unknown";
    return undefined;
  }
  private check(m:Match,c:CrewState) {
    try {return this.readiness(m,c);}
    catch {return "model-or-keeper-unavailable";}
  }
  request(m:Match,crew:string,m3=8) {
    if (!Number.isSafeInteger(m.tick)||m.tick<0) throw Error("Invalid match tick");
    if (this.active) return this.refusal(m,crew,"gate-busy");
    const c=m.crews.find(q=>q.id===crew);
    const why = c ? this.check(m,c) : "crew-missing";
    if (why) return this.refusal(m,crew,why);
    if (!Number.isFinite(m3)||m3<=0) return this.refusal(m,crew,"invalid-volume");
    const volume=Math.min(m3,BATCH.capacityM3-this.volume(crew));
    if (volume<=0) return this.refusal(m,crew,"mixer-full");
    this.active={crew,start:m.tick,seen:m.tick,duration:Math.ceil(volume*this.secondsPerM3*TICK_HZ),volume};
    return true;
  }
  /** Recheck each fixed tick. A lost tick, moving truck or occupied zone aborts with no credited volume. */
  advance(m:Match) {
    const a=this.active;
    if(!a || m.tick===a.seen) return;
    const c=m.crews.find(q=>q.id===a.crew);
    const why=m.tick!==a.seen+1 ? "charge-tick-discontinuity" : c ? this.check(m,c) : "crew-missing";
    if(why) {this.active=undefined;this.refusal(m,a.crew,why);return;}
    a.seen=m.tick;
    if (m.tick-a.start<a.duration) return;
    const total=Math.min(BATCH.capacityM3,this.volume(a.crew)+a.volume);
    // The receipt is game-rule inventory only, never D11's native pour authority.
    publishBatchEvent(this.events,m,ordinal=>{
      const receipt:BatchReceipt={basis:"game-rule",id:`${BATCH.id}/${m.seed}/${ordinal}`,crew:a.crew,gate:BATCH.inlet,
        chargedM3:a.volume,totalM3:total,startedTick:a.start,completedTick:m.tick,ordinal};
      this.receipts.set(a.crew,Object.freeze(receipt));
      return {kind:"mixer.loaded",crew:a.crew,m3:a.volume,receipt};
    },()=>{ this.loads.set(a.crew,total); this.active=undefined; });
  }
  /** Inventory readback for the host's future authenticated mixer-to-pour adapter. */
  inventory() {return [...this.loads.entries()].map(([crew,m3])=>({crew,m3})).sort((a,b)=>a.crew<b.crew?-1:a.crew>b.crew?1:0);}
}
