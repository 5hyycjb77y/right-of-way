import {withModelPacks} from "../../../moves-answer/packages/bim-kernel/src/packs";
import {checkStraightMove} from "../../../moves-answer/packages/bim-lint/src/moves";
import {checkSweptPath,type PathObstacle,type VehiclePath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {obstaclesFromModel} from "./drive";
import type {CrewState,MachineDef} from "./spine/contract";
import type {createWorksToys} from "./toys";
import {BATCH,type BatchReceipt} from "./mech/toys/batch";
import {MIXER} from "./mech/toys/pour";
import {crewBoxes} from "./mech/bodies";
import {readBox} from "./mech/toys/solids";
import {boxPart,moved,snapshot,withMachines} from "./mech/toys/parts";
import {createPour} from "./modes/pour";
import type {CrewInfo,MatchEvent} from "./modes/contract";
import design from "./works-map.v3.json";

type Host=ReturnType<typeof createWorksToys>;
const receiver="d14-forge-receiver", cargo="d14-mixer-cargo";
const haulLane=design.lanes.find(l=>l.id==="lane-forge-batch")!;
const [fx,fy]=haulLane.polylineM.at(-1)!.map(v=>v*1000);
const [bx,by,bh]=BATCH.mixerStop;
const radius=6000,lead=bx-fx-radius,run=fy-by-radius;
const distance=lead+Math.PI*radius/2+run;
const path:VehiclePath["segments"]=[{kind:"straight",length:lead},{kind:"arc",radius,side:"right",deg:90},{kind:"straight",length:run}];
const at=(c:CrewState,x:number,y:number,h:number)=>c.v===0&&c.pose.x===x&&c.pose.y===y&&c.pose.h===h;
type Arrival={batch:BatchReceipt;crew:CrewState;tick:number;model:Host["match"]["model"];travelMm:number};
type PourEvent=Extract<MatchEvent,{kind:"pour"}>;

/** Only this host issues scoring events. No caller-provided verdict, receipt
 * string, tick or volume is a source of authority. The body is game cargo. */
export class Delivery {
  private readonly mode;
  private state;
  private arrival?:Arrival;
  private readonly roster;
  readonly ledger:PourEvent[]=[];
  refusal?:{stage:string;state:string;contacts:string[]};
  constructor(private readonly host:Host,crews:CrewInfo[],firstOffense:string){
    this.mode=createPour(firstOffense);
    this.state=this.mode.init(host.match.seed,crews);
    this.roster=new Map(host.match.crews.map(c=>[c.id,c]));
  }
  score(){return this.mode.score(this.state);}
  private latched(){
    const h=this.host;
    return !h.chute.ready(h.match)&&h.chute.keeper(h.match,h.chuteIds.keeper,h.keeper.latched).allowed;
  }
  /** The staged AS6 components belong to the truck. Transform every actual
   * dock box into a rolling layer at the accepted keeper pose, including the lip. */
  private rolling(c:CrewState,live:PathObstacle[]){
    const {match,chuteIds}=this.host;
    const owned=new Set(Object.values(chuteIds).filter(id=>match.model.elements[id]?.kind==="part"));
    const layers=[...c.def.layers];
    for(const id of owned){
      const b=live.find(o=>o.id===id);
      if(b&&b.kind!=="box")throw Error("Invalid mounted shape");
      const p=readBox(match.model,id);
      if(!b&&p.yaw!==0||b&&(![0,180].includes(b.rotDeg??0)||b.grade!=="exact"))throw Error("Unresolved mount");
      const span=(i:number)=>[p.centre[i]-p.size[i]/2,p.centre[i]+p.size[i]/2] as const;
      const x=b?.x??span(0),y=b?.y??span(1);
      layers.push({id:"mounted/"+id,x:[bx-x[1],bx-x[0]],y:[by-y[1],by-y[0]],z:b?.z??span(2)});
    }
    const vehicle:MachineDef={...MIXER,layers};
    const now=new Set(live.map(o=>o.id));
    // The flat forge pad is driving support. Every moving part has exactly
    // one accepted pose, supplied either by the bank or the mounted layers.
    const fixed=obstaclesFromModel(match.model).filter(o=>!now.has(o.id)&&!owned.has(o.id)&&
      !(o.id==="forge-pad"&&o.z[1]===0));
    return {vehicle,obstacles:[...fixed,...live.filter(o=>!owned.has(o.id)),...match.crews.filter(a=>a!==c).flatMap(crewBoxes)]};
  }
  /** One indivisible host action. Other bodies are held at this tick.
   * Commit no prefix if the complete lane and final axle pose are not clear. */
  haul(id:string){
    const {match,loader}=this.host,c=match.crews.find(a=>a.id===id),batch=loader.receipt(id);
    if(!c||this.roster.get(id)!==c||!batch||batch.totalM3!==8||!loader.driveAllowed(id)||this.arrival||
       !at(c,bx,by,bh)||!this.latched()||c.def.type!==MIXER.type||JSON.stringify(c.def.layers)!==JSON.stringify(MIXER.layers))return;
    const {vehicle,obstacles}=this.rolling(c,this.host.obstacles());
    const answer=checkSweptPath({vehicle,obstacles,start:{x:bx,y:by,headingDeg:bh},segments:path});
    const end=answer.segments.at(-1)?.end;
    if(answer.state!=="clear"||answer.segments.length!==3||answer.validTo<distance-.001||!end||
       ![end.x,end.y].every(([a,b],i)=>a<=[fx,fy][i]+1e-6&&b>=[fx,fy][i]-1e-6&&b-a<.01))
      return {state:"held" as const,contact:answer.firstContact,possible:answer.touchPossible.slice(0,5),halt:answer.halt};
    c.pose={x:fx,y:fy,h:90};
    this.arrival={crew:c,batch,tick:match.tick,model:match.model,travelMm:answer.validTo};
    return {state:"clear" as const,travelMm:answer.validTo,segments:path,end:c.pose,layers:vehicle.layers.length,obstacles:obstacles.length};
  }
  discharge(id:string){
    const a=this.arrival,h=this.host,{match,loader}=h;
    if(!a||a.crew.id!==id||match.model!==a.model||match.tick<=a.tick||!at(a.crew,fx,fy,90)||
        !match.crews.includes(a.crew)||loader.receipt(id)!==a.batch||!this.latched())return;
    const bed=readBox(match.model,receiver);
    if(bed.yaw!==0||bed.centre[0]!==fx||bed.centre[1]!==fy-6200||bed.size.join()!=="2600,2600,100"||
       bed.centre[2]+bed.size[2]/2!==-5)return;
    // Game transfer: an exact 2 m cube (8 m³) starts inside the drum, exits
    // aft and lowers onto the receiver datum. Only its own carrier is internal.
    const others=match.crews.filter(c=>c!==a.crew);
    const held=withMachines(match.model,others);
    const live=h.obstacles().map((o,i)=>{
      if(o.kind!=="box")throw Error("Unresolved live shape");
      return boxPart("frozen/"+i,[(o.x[0]+o.x[1])/2,(o.y[0]+o.y[1])/2,(o.z[0]+o.z[1])/2],
        [o.x[1]-o.x[0],o.y[1]-o.y[0],o.z[1]-o.z[0]],o.rotDeg,"works-yard");
    });
    const loaded=snapshot(held,[...live,boxPart(cargo,[fx,fy-2900,2700],[2000,2000,2000],0,"works-yard")]);
    const slide=(scene:typeof loaded,axis:[number,number,number],length:number)=>withModelPacks(scene.modelId,()=>
      checkStraightMove(scene,{kind:"slide",partId:cargo,localAxis:axis,fromMm:0,toMm:length},[]));
    const out=slide(loaded,[0,-1,0],3300);
    if(out.state!=="clear"){this.refusal={stage:"aft",state:out.state,contacts:out.contacts.map(c=>c.obstacleId)};return;}
    const down=slide(moved(loaded,cargo,[fx,bed.centre[1],2700],0),[0,0,-1],1695);
    if(down.state!=="clear"||!down.coverage.some(o=>o.id===receiver&&o.grade==="exact")){this.refusal={stage:"lower",state:down.state,contacts:down.contacts.map(c=>c.obstacleId)};return;}
    const seq=h.nextOrdinal(match),pourId="mixer/"+a.batch.id;
    const receipt=Object.freeze({id:pourId,basis:"certified" as const,crew:id,volumeM3:8,batch:a.batch.id,receiver,
      receiverGapMm:10,arrivalTick:a.tick,travelMm:a.travelMm,dischargeTick:match.tick,seq,cargo,out:out.basis,down:down.basis});
    const event:PourEvent={kind:"pour",basis:"certified",crew:id,volumeM3:8,seq,tick:match.tick,pourId,
      receipt:JSON.stringify(receipt)};
    const next=this.mode.onEvent(this.state,event);
    if(!next.ids.includes(pourId)||this.state.ids.includes(pourId)||!loader.consume(match,a.batch))return;
    this.refusal=undefined;this.ledger.push(Object.freeze(event));this.state=next;this.arrival=undefined;
    return receipt;
  }
}
