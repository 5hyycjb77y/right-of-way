import {modelPackSet,withModelPacks} from "../../../../../moves-answer/packages/bim-kernel/src/packs";
import type { ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import type { PathObstacle } from "../../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { MoveLink } from "../../../../../moves-answer/packages/bim-lint/src/moves";
import { TICK_HZ, type Call, type CrewState, type LogEntry, type Match, type Mechanic, type MechState } from "../../spine/contract";
import { transmittance } from "../../world";
import { heldMachines, type BeamPoint } from "../door";
import { dispatchToyMove, type ToyMove, type ToyVerdict } from "./movers";
import { withMachines } from "./parts";

export const CONTACT_HZ = 20, MIN_BUSY_HZ = 10, MAX_LIVE_RIGS = 8;
export const MAX_BUSY_RIGS = Math.floor(TICK_HZ / MIN_BUSY_HZ);
/** Local extensions to the source match contract. */
export type ToyJoint = Omit<MechState, "kind"> & { kind: MechState["kind"] | "toy-slide" | "toy-turn" | "toy-dock" };
const INTERVAL = Math.ceil(TICK_HZ / CONTACT_HZ);
const installed = new WeakMap<Match, ToyBank>();
type Sight = { readonly transmittance: number; readonly call?: Call };
export interface ToyContext {
  /** The scene contains every relevant model body, before any machine filtering. One proposal per slot. */
  check(scene: ModelState, move: ToyMove, links?: readonly MoveLink[]): ToyVerdict;
}
export interface ToyDriver {
  readonly id: string;
  ready(m: Match): boolean;
  step(m: Match, ctx: ToyContext): readonly LogEntry[];
  obstaclesFor(m: Match, c: CrewState): readonly PathObstacle[];
  sight(m: Match, a: BeamPoint, b: BeamPoint): Sight;
  onModelChange?(m: Match): void;
  hud?(m: Match, c: CrewState): readonly Call[];
}
export interface Proposal {
  readonly scene: ModelState;
  readonly move: ToyMove;
  readonly links?: readonly MoveLink[];
  /** The owner understands its joint coordinates. Never interpret a prefix as an accepted endpoint. */
  accept(verdict: ToyVerdict): readonly LogEntry[];
  hold(verdict: ToyVerdict): readonly LogEntry[];
}
export type ToyControl = Omit<ToyDriver, "step"> & { propose(m: Match): Proposal };

// Only exact native commands on the same immutable scene and pack binding
// may reuse a clear answer. Never reuse a proof with a crew or a link present.
const certified=new WeakMap<ModelState,{pack:ReturnType<typeof modelPackSet>;moves:Map<string,ToyVerdict>}>();
export function staticProof(scene:ModelState,move:Extract<ToyMove,{kind:"turn"|"straight"}>){
  const pack=modelPackSet(scene.modelId);
  let table=certified.get(scene);
  if(!table||table.pack!==pack){table={pack,moves:new Map()};certified.set(scene,table);}
  const key=JSON.stringify(move);
  const hit=table.moves.get(key);
  if(hit)return hit;
  const result=withModelPacks(scene.modelId,()=>dispatchToyMove(scene,move,[]));
  if(result.state==="clear"&&table.moves.size<512)table.moves.set(key,result);
  return result;
}

/** Scheduled and human drivers both propose from the last accepted pose. Complex adapters such as
 * the folding door can also publish a shorter, separately proved step via the ToyDriver interface. */
export class ToyRig {
  readonly id: string;
  constructor(readonly driver: ToyDriver) { this.id = driver.id; }
  static controlled(controller: ToyControl): ToyRig {
    return new ToyRig({
      id: controller.id, ready: m => controller.ready(m),
      onModelChange: m => controller.onModelChange?.(m),
      obstaclesFor: (m, c) => controller.obstaclesFor(m, c),
      sight: (m, a, b) => controller.sight(m, a, b),
      hud: (m, c) => controller.hud?.(m, c) ?? [],
      step(m, ctx) {
        const request = controller.propose(m);
        const result = ctx.check(request.scene, request.move, request.links);
        return result.state === "clear" ? request.accept(result) : request.hold(result);
      },
    });
  }
  advance(m: Match) {
    let used = false;
    return this.driver.step(m, {
      check(scene, move, links = []) {
        if (used) throw new Error("Only one contact refinement per tick");
        used = true;
        try {
          if(!m.crews.length&&links.length===0&&(move.kind==="turn"||move.kind==="straight"))
            return staticProof(scene,move);
          const checked = withModelPacks(scene.modelId,()=>move.kind === "chain"
            ? dispatchToyMove(scene, move, links, heldMachines(m.crews))
            : dispatchToyMove(withMachines(scene, m.crews), move, links));
          if (checked.state === "blocked" && checked.kind !== "chain" && "answer" in checked) {
            const answer=checked.answer as {contacts?:readonly {obstacleId?:string;enterMm?:number;loDeg?:number;hiDeg?:number}[];
              firstContactMm?:number|null;firstContactDeg?:{loDeg:number;hiDeg:number}|null};
            const first=checked.kind==="straight"&&answer.firstContactMm!==null&&answer.firstContactMm!==undefined
              ? (answer.contacts??[]).filter(c=>c.enterMm===answer.firstContactMm)
              : checked.kind==="turn"&&answer.firstContactDeg
                ? (answer.contacts??[]).filter(c=>c.loDeg!==undefined&&c.hiDeg!==undefined&&
                  c.loDeg<=answer.firstContactDeg!.hiDeg&&c.hiDeg>=answer.firstContactDeg!.loDeg)
                : answer.contacts??[];
            const outerFirst=first.length>0&&first.every(contact=>m.crews.some(c=>c.obstacleGrade==="outer"&&
              contact.obstacleId?.startsWith("held/"+c.id+"/")));
            if(outerFirst)return {...checked,state:"not-proven"};
          }
          return checked;
        } catch (error) {
          return { kind: "refused", requestedKind: move.kind, state: "refused",
            reason: "unresolved-machine-scene", detail: String(error) };
        }
      },
    });
  }
}

/** Install one bank per map. Never accumulate time tokens or catch up after a dropped frame.
 * Keep AS6's 20 Hz ceiling. A queue of six busy rigs receives 10 Hz each.
 * New requests join at the back, so they cannot push existing jobs past six ticks.
 * Independently authored rigs must have separate workspaces, or share a compound driver. */
export class ToyBank implements Mechanic {
  readonly id = "living-yard";
  readonly rigs: ToyRig[];
  private source?: ModelState;
  private readonly due = new Map<ToyRig, number>();
  private queue:ToyRig[]=[];
  private lastTick = -1;
  private match?: Match;
  lastScheduledRig?: ToyRig;
  capacityRefused = false;
  refusedIds:string[]=[];
  constructor(rigs: readonly ToyRig[]) {
    if (rigs.length > MAX_LIVE_RIGS || new Set(rigs.map(r => r.id)).size !== rigs.length)
      throw new RangeError(`Use at most ${MAX_LIVE_RIGS} uniquely named rigs per map`);
    this.rigs = [...rigs];
  }
  /** Add idle rigs freely; a seventh concurrent mover is refused to preserve the 10 Hz floor. */
  addRig(rig:ToyRig,m:Match):boolean {
    if(this.match&&this.match!==m)throw new Error("Cannot add a rig to another match");
    if(this.rigs.length>=MAX_LIVE_RIGS||this.rigs.some(existing=>existing.id===rig.id))return false;
    const busy=this.rigs.filter(existing=>existing.driver.ready(m)).length;
    if(rig.driver.ready(m)&&busy>=MAX_BUSY_RIGS)return false;
    this.rigs.push(rig);
    rig.driver.onModelChange?.(m);
    return true;
  }
  onModelChange(m: Match) {
    if ((this.match && this.match !== m) || (installed.has(m) && installed.get(m) !== this))
      throw new Error("Install exactly one ToyBank for each live match");
    this.match = m;
    installed.set(m, this);
    for (const r of this.rigs) r.driver.onModelChange?.(m);
    this.source = m.model;
  }
  preStep(m: Match): readonly LogEntry[] {
    if (this.match !== m || this.source !== m.model) this.onModelChange(m);
    if (m.tick <= this.lastTick) return [];
    this.lastTick = m.tick;
    this.lastScheduledRig=undefined;
    const busy=this.rigs.filter(r=>r.driver.ready(m));
    this.queue=this.queue.filter(r=>busy.includes(r));
    this.refusedIds=[];
    for(const r of busy)if(!this.queue.includes(r)){
      if(this.queue.length<MAX_BUSY_RIGS)this.queue.push(r);
      else this.refusedIds.push(r.id);
    }
    this.capacityRefused=this.refusedIds.length>0;
    const next=this.queue.findIndex(r=>m.tick>=(this.due.get(r)??0));
    if(next<0)return [];
    const [rig]=this.queue.splice(next,1);
    this.queue.push(rig);
    this.due.set(rig,m.tick+INTERVAL);
    this.lastScheduledRig=rig;
    return rig.advance(m);
  }
  obstaclesFor(m: Match, c: CrewState) {
    return this.rigs.flatMap(r => r.driver.obstaclesFor(m, c));
  }
  hud(m: Match, c: CrewState) {
    return this.rigs.flatMap(r => r.driver.hud?.(m, c) ?? []);
  }
  sight(m: Match, a: BeamPoint, b: BeamPoint): Sight {
    // Drivers may each include static glazing. Do not apply the same pane more than once.
    let answer: Sight = { transmittance: transmittance(m.model, a, b) };
    for (const rig of this.rigs) {
      const hit = rig.driver.sight(m, a, b);
      if (hit.transmittance < answer.transmittance || (hit.transmittance === answer.transmittance && hit.call && !answer.call))
        answer = hit;
    }
    return answer;
  }
}
