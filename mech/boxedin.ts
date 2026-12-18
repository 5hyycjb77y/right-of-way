import type { PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { chainMoveScene } from "../../../moves-answer/packages/bim-lint/src/moves";
import { hostSolidBlocks } from "../../../moves-answer/packages/bim-kernel/src/index";
import { STOP_MARGIN } from "../game";
import { sampleEscapes,nearby } from "./escapes";
export { probeSegments, sampleEscapes } from "./escapes";
import { TICK_HZ, type Call, type CrewState, type LogEntry, type Match, type Mechanic, type Pose } from "../spine/contract";
import { posedVehicle, staticAndCrewBoxes } from "./bodies";
import { proveTrap, type TrapResult } from "./trap";
import type { TrapDispatch } from "./trap-worker";
import { trapGeometryDigest, MAX_WORKER_RECEIPTS, MAX_WORKER_KEY, type replayWorker } from "./replay-worker";

const PERIOD = TICK_HZ / 4;

// Gameplay proximity means distance between machine footprints, not rear axles.
// For disjoint rectangles the closest pair includes a vertex. Check both directions.
function nearCorner(a: CrewState, b: CrewState) {
  const t = a.pose.h * Math.PI / 180, u = b.pose.h * Math.PI / 180;
  const c = Math.cos(t - u), s = Math.sin(t - u);
  const dx = a.pose.x - b.pose.x, dy = a.pose.y - b.pose.y;
  const ox = dx * Math.cos(u) + dy * Math.sin(u), oy = dy * Math.cos(u) - dx * Math.sin(u);
  for (const l of a.def.layers) for (const x of l.x) for (const y of l.y) {
    const X = ox + x * c - y * s, Y = oy + x * s + y * c;
    for (const r of b.def.layers)
      if (Math.hypot(Math.max(r.x[0] - X, 0, X - r.x[1]), Math.max(r.y[0] - Y, 0, Y - r.y[1])) <= 3000) return true;
  }
  return false;
}

interface Track {
  since: number;
  pose: Pose;
  calls: Call[];
  proofKey?: string;
  pending?: object; // identity token; result stays off the checkpoint
  lastVerdict?: { tick: number; call: Call };
  scored?: boolean;
}
type ObstacleReader = (m: Match, c: CrewState) => readonly PathObstacle[];
// Live wall boxes come directly from chainMoveScene in world.ts. Preserve every outer grade.
function localProof(c:CrewState, source:readonly PathObstacle[]){
 const r=3400+Math.max(...c.def.layers.flatMap(l=>l.x.flatMap(x=>l.y.map(y=>Math.hypot(x,y)))));
 return source.filter(o=>o.kind!=="box"||Math.hypot((o.x[0]+o.x[1])/2-c.pose.x,(o.y[0]+o.y[1])/2-c.pose.y)<=r+Math.hypot(o.x[0]-o.x[1],o.y[0]-o.y[1])/2);
}
/** Give this the spine's current, fixed bodies. A swept envelope is only an outer
 * approximation and MUST carry grade "outer" or be replaced with the actual pose for AW1. */
export function boxedIn(read: ObstacleReader = staticAndCrewBoxes, dispatch?: TrapDispatch, playback?: ReturnType<typeof replayWorker>): Mechanic {
  const inbox=new Map<string,{geometryDigest:string;result:TrapResult}>();
  // Parked rivals often share exactly the same local geometry across dozens of
  // sample windows. Reuse only on exact equality of every probe input.
  const samples=new Map<string,{key:string;value:ReturnType<typeof sampleEscapes>}>();
  const stateFor = (m: Match): Record<string, Track> => (m.state.boxed ??= Object.create(null));
  // At most one completed receipt per roster member. Supersession discards it,
  // and callbacks must still belong to the particular pending generation.
  const reset = (m: Match, c: CrewState) => {
    inbox.delete(c.id); delete stateFor(m)[c.id]; c.pinnedSince = null;
  };
  return {
    id: "#1 boxed-in",
    preStep(m) {
      const entries: LogEntry[] = [];
      for (const [i, c] of m.crews.entries()) {
        const tracks = stateFor(m);
        const t = tracks[c.id];
        if (c.def.type==="walker" || c.v !== 0 || !m.crews.some(r => r.team !== c.team && (nearCorner(c, r) || nearCorner(r, c)))) {
          reset(m,c); continue;
        }
        if (!t || t.pose.x !== c.pose.x || t.pose.y !== c.pose.y || t.pose.h !== c.pose.h) {
          reset(m,c);
          tracks[c.id] = { since: m.tick, pose: { ...c.pose }, calls: [] };
          continue;
        }
        if(c.carrying && m.tick-t.since>=360)entries.push({tick:m.tick,crew:c.id,stallDrop:c.id,call:{basis:"game-rule",text:"6 s stall · rival within 3 m"}});
        const reply=t.pending && (m.replay?playback?.due(m.tick,c.id):inbox.has(c.id+":"+t.proofKey));
        // Assign each stable roster slot a different phase. The HUD never runs a checker.
        if (m.tick - t.since < TICK_HZ / 2 || !reply && m.tick % PERIOD !== Math.floor(i * PERIOD / m.crews.length)) continue;
        const v = posedVehicle(c), bodies = read(m, c);
        const local=nearby(v,c.pose,bodies);
        const geometry=JSON.stringify([v,c.pose,local]);
        const cached=samples.get(c.id);
        const sample=cached?.key===geometry?cached.value:sampleEscapes(v,c.pose,local);
        if(cached?.key!==geometry)samples.set(c.id,{key:geometry,value:sample});
        const witness = sample.tightest, label = witness ? witness.layer + " vs " + witness.obstacle : undefined;
        // Store the sampled outcomes and closest witness. The trace includes
        // every state and decision, without retaining all 18 engine objects.
        const call: Call = { basis: "sampled", ref: "bim-lint/src/geometry/swept-path.ts:1040",
          text: (sample.count ? "Escape check" : "Boxed") + ": " + sample.count + " of 18 checked moves clear" +
            (label ? " · " + label : ""), detail: {count:sample.count,probes:sample.probes.map(p=>({state:p.state,roomy:p.roomy})),
              tightest:witness&&{layer:witness.layer,obstacle:witness.obstacle,at:Math.round(witness.at*1e6)/1e6},
              marginMm: STOP_MARGIN, tick: m.tick } };
        t.calls = [call];
        entries.push({ tick: m.tick, crew: c.id, call });
        if (sample.count > 0) {
          c.pinnedSince = null; t.proofKey = undefined; t.pending = undefined; t.scored = false; inbox.delete(c.id); continue;
        }
        c.pinnedSince ??= m.tick;
        if (m.tick - c.pinnedSince < 2 * TICK_HZ || t.scored) continue;
        // Never reuse a result for another snapshot. Suppress identical inconclusive retries.
        // A temporarily raised mast can be lowered. Prove against the smallest possible
        // mover, giving it that freedom everywhere, even away from a pad.
        const mover = c.def.mast ? posedVehicle({ ...c, mast: c.def.mast.loweredTop }) : v;
        const obs = localProof(c,bodies);
        const key = JSON.stringify([mover, c.pose, obs]);
        if (t.proofKey !== key) {
          inbox.delete(c.id+":"+t.proofKey);
          t.proofKey = key;
          const request=t.pending={};
          if(!m.replay&&m.workerResults.length<MAX_WORKER_RECEIPTS&&key.length<=MAX_WORKER_KEY){
            const input={vehicle:mover,pose:{...c.pose},obstacles:obs};
            const geometryDigest=trapGeometryDigest(input);
            const accept=(result:TrapResult)=>{
              if(stateFor(m)[c.id]===t&&t.pending===request&&t.proofKey===key)
                inbox.set(c.id+":"+key,{geometryDigest,result});
            };
            if(dispatch)dispatch({crew:c.id,...input},accept);
            else accept(proveTrap(mover,c.pose,obs));
          }
        }
        if(!t.pending)continue;
        const input={vehicle:mover,pose:{...c.pose},obstacles:obs};
        const checked=m.replay?playback?.take(m.tick,c.id,key,input):undefined;
        let proof=checked?.result;
        if(checked)m.workerResults.push(checked);
        if(!m.replay){
          const id=c.id+":"+key,reply=inbox.get(id);
          if(reply){
            inbox.delete(id);
            // JSON.stringify normalizes signed zero. Bind the submitted job as
            // well before accepting a worker response for this snapshot.
            const geometryDigest=trapGeometryDigest(input);
            if(reply.geometryDigest!==geometryDigest){t.proofKey=undefined;t.pending=undefined}
            else if(m.workerResults.length<MAX_WORKER_RECEIPTS){
              proof=reply.result;
              m.workerResults.push({tick:m.tick,crew:c.id,key,geometryDigest,result:proof});
            }
          }
        }
        if (!proof) continue;
        t.pending = undefined;
        const verdict: Call = proof.status === "trapped" && proof.radiusMm === 3000 ? {
          basis: "certified", text: "Proven boxed in · cannot move 3 m away while blockers hold still",
          ref: "mech/trap.ts:130 · bim-lint/src/geometry/swept-path.ts:569", detail: { proof, tick: m.tick, vehicle: mover, pose: { ...c.pose }, obstacles: obs }
        } : { basis: "game-rule", text: "Trap not proven · no tag-out", detail: proof };
        // The proof is an event at a tick, never a cached claim about moving blockers.
        entries.push({ tick: m.tick, crew: c.id, call: verdict, work: proof.work });
        t.lastVerdict = { tick: m.tick, call: verdict };
        if (verdict.basis === "certified") {
          t.scored = true;
          entries.push({ tick: m.tick, crew: c.id, tagOut: { victim: c.id, by: m.crews.find(r=>r.team!==c.team&&(nearCorner(c,r)||nearCorner(r,c)))!.id }, call: { basis: "game-rule", text: "Boxed In tag-out", detail: { event: "tag-out", victim: c.id, proofTick: m.tick } } });
        }
      }
      return entries;
    },
    // An unrelated markup edit cannot reset a pin. Every proof is compared against live
    // obstacles on the sample tick that consumes it, including model edits and crew changes.
    onModelChange(m) { for (const t of Object.values(stateFor(m))) t.calls = []; },
    hud(m, c) {
      const t = stateFor(m)[c.id];
      if (!t) return [];
      return t.calls.length && t.lastVerdict?.tick === m.tick ? [...t.calls, t.lastVerdict.call] : t.calls;
    }
  };
}
