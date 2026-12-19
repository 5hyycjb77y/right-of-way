// Opt-in, headless Living Yard L1 adapter. The production import graph does not read it.
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { TICK_HZ, type CrewState, type Match, type Mechanic, type MechState, type LogEntry } from "../spine/contract";
import { checkpoint, digest } from "../spine/history";
import { fleet } from "../spine/boarding";
import { bayDoor, doorBlocksBeam, doorSight, posedDoorLeaves, type DoorMechanicOptions } from "./door";
import { boxPart, localMoveScene, snapshot } from "./toys/parts";
import { boxSight, obstacle, readBox, type LiveBox } from "./toys/solids";
import { CONTACT_HZ, ToyRig } from "./toys/rig";

export { ToyRig } from "./toys/rig";
export const SCISSOR_L1 = "l1-scissor-platform" as const;
const STEP = 200, TOP = 1600, SLOT_TICKS = Math.ceil(TICK_HZ / CONTACT_HZ);

export type LiftDriver = { readonly kind: "schedule"; readonly points: readonly { readonly tick: number; readonly mm: number }[] }
  | { readonly kind: "player"; readonly target: (m: Readonly<Match>) => number };
export interface LiftPlacement { readonly x: number; readonly y: number; }

/** Existing fitted door(s) keep the old clock and original one-refinement prefix rule.
 * Do not send this adapter to a ToyBank that throttles existing door motion. */
export function bayToyRig(options: DoorMechanicOptions) {
  const old = bayDoor(options);
  const rig = new ToyRig({
    id: old.id, ready: () => true,
    onModelChange: m => old.onModelChange?.(m),
    step: m => old.preStep?.(m) ?? [],
    obstaclesFor: (m,c) => old.obstaclesFor?.(m,c) ?? [],
    hud: (m,c) => old.hud?.(m,c) ?? [],
    sight(m,a,b) {
      const stop = options.rigs.find(r => r.problem || doorBlocksBeam(a,b,posedDoorLeaves(r)));
      return stop ? doorSight(m,stop,a,b) : {transmittance:1};
    },
  });
  // The host's sight pipeline already checks static glazing and architecture.
  const mechanic: Mechanic = {
    id: old.id,
    onModelChange: m => rig.driver.onModelChange?.(m),
    preStep: m => rig.advance(m),
    obstaclesFor: (m,c) => rig.driver.obstaclesFor(m,c),
    sight(m,beam) { return {transmission:rig.driver.sight(m,beam.from,beam.to).transmittance}; },
    hud: (m,c) => rig.driver.hud?.(m,c) ?? [],
  };
  return { rig, mechanic };
}

export function liftPart(at: LiftPlacement) {
  if (![at.x,at.y].every(Number.isFinite)) throw new RangeError("Lift placement unavailable");
  // Authored horizontal platform only; linkage, riders and actuator dynamics are not in this model.
  return boxPart(SCISSOR_L1,[at.x,at.y,100],[2500,1500,200]);
}

/** One new local rigid platform stepper. The temporary model has the authored
 * Mutiny platform but the host's static obstacle inventory does not receive a
 * duplicate datum box. This is a simulation sidecar, not a saved-model/net edit. */
export function scissorToyRig(at: LiftPlacement, driver: LiftDriver) {
  const site = { x: at.x, y: at.y };
  const authored = liftPart(site);
  const points = driver.kind === "schedule" ? driver.points.map(p => ({...p})) : [];
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= TOP;
  if (points.some((p, i) => !Number.isInteger(p.tick) || p.tick < 0 || (i > 0 && points[i-1]!.tick >= p.tick) || !valid(p.mm)))
    throw new RangeError("Invalid ordered lift schedule");
  let cache: { source:ModelState; base:LiveBox; scene:ModelState } | undefined;
  const lastSlot = (m: Match) => {
    const slot = m.state.toyRigL1Slot;
    return Number.isInteger(slot) && slot>=0 ? slot as number : -1;
  };
  const lastCalls = new WeakMap<Match,LogEntry>();
  function requested(m: Match) {
    if (driver.kind === "player") return driver.target(m);
    for (let i=points.length-1;i>=0;i--) if (points[i]!.tick<=m.tick) return points[i]!.mm;
    return 0;
  }
  const value = (m: Match) => m.mech.get(SCISSOR_L1)?.value ?? 0;
  function entry(m: Match) {
    if (cache?.source === m.model) return cache;
    // Shadowing a host body would publish the wrong collision envelope.
    if (m.model.elements[SCISSOR_L1] || m.model.elements[SCISSOR_L1+"-type"]) throw Error("Lift model id collision");
    const local = snapshot(m.model,[authored]);
    const base = readBox(local,SCISSOR_L1), [x,y,z] = base.centre, [w,d,h] = base.size;
    const scene = localMoveScene(local, [x-w/2,y-d/2,z-h/2], [x+w/2,y+d/2,z+h/2+TOP],[SCISSOR_L1]);
    return cache = {source:m.model,scene,base};
  }
  function box(m: Match): LiveBox {
    const b = entry(m).base, [x,y,z] = b.centre, dz = value(m);
    if (!valid(dz)) throw Error("Lift accepted coordinate unavailable");
    return {...b,centre:[x,y,z+dz]};
  }
  function emit(m: Match, call: NonNullable<LogEntry["call"]>): LogEntry[] {
    const row = {tick:m.tick,call};
    lastCalls.set(m,row);
    return [row];
  }
  const rig = new ToyRig({
    id: SCISSOR_L1,
    ready: m => requested(m) !== value(m),
    step(m,ctx) {
      const current = value(m);
      let end: number;
      try {end=requested(m);} catch {return emit(m,{basis:"game-rule",text:"Scissor held: driver unavailable"});}
      if (!valid(current) || !valid(end)) return emit(m,{basis:"game-rule",text:"Scissor held: invalid lift travel"});
      const next = current + Math.sign(end-current)*Math.min(STEP,Math.abs(end-current));
      if (next === current) return [];
      let scene: ModelState;
      try {scene=entry(m).scene;} catch {return emit(m,{basis:"game-rule",text:"Scissor held: model unavailable"});}
      const verdict = ctx.check(scene,{kind:"straight",mode:"slide",partId:SCISSOR_L1,localAxis:[0,0,1],fromMm:current,toMm:next},[]);
      if (verdict.kind !== "straight" || !("answer" in verdict))
        return emit(m,{basis:"game-rule",text:"Scissor held: mover unavailable",detail:verdict});
      const a = verdict.answer;
      // Request and accepted position are separate, including after a hold.
      const joint: MechState = {elementId:SCISSOR_L1,kind:"toy-slide",
        value:verdict.state==="clear"?next:current,target:end};
      m.mech.set(SCISSOR_L1,joint);
      const contact = a.contacts[0]?.obstacleId;
      return emit(m,{basis:verdict.state==="not-proven"?"game-rule":"certified",ref:"bim-lint/src/moves.ts:291",
        text: verdict.state === "clear" ? "Scissor accepted a checked platform step" :
          verdict.state === "blocked" ? "Scissor held by "+(contact??"blocked movement") : "Scissor held: movement not proven",
        detail:a});
    },
    obstaclesFor(m) {
      try {return [obstacle(box(m))];} catch {
        // If the previously checked platform cannot be reconstructed, decline to
        // publish a pose; keep the declared travel column unavailable instead.
        const z = m.model.elements.yard;
        if (z?.kind !== "level" || !Number.isFinite(z.elevationMm))
          throw Error("No lift level for conservative obstacle");
        const {x,y} = site, floor=z.elevationMm;
        const envelope: PathObstacle = {id:SCISSOR_L1+"/unresolved",kind:"box",x:[x-1250,x+1250],
          y:[y-750,y+750],z:[floor,floor+TOP+200],grade:"outer"};
        return [envelope];
      }
    },
    sight(m,a,b) {try {return boxSight([box(m)],a,b);} catch {return {transmittance:0};}},
    hud(m) {const last=lastCalls.get(m)?.call;return last?[last]:[];},
  });
  const mechanic: Mechanic = {
    id: SCISSOR_L1,
    onModelChange(m) {if (cache?.source!==m.model) cache=undefined;},
    preStep(m) {
      // Do not spend another contact slot when called repeatedly for one tick.
      if (m.tick % SLOT_TICKS || m.tick <= lastSlot(m)) return [];
      m.state.toyRigL1Slot=m.tick;
      const stationary: CrewState[] = [...m.crews,...(fleet(m)?.parked ?? [])];
      if (new Set(stationary.map(c=>c.id)).size !== stationary.length)
        return emit(m,{basis:"game-rule",text:"Scissor held: duplicate machine inventory"});
      // Shared mech retains the single accepted publication. Only the checker
      // view changes: include parked machines in addition to active crews.
      const proxy: Match={...m,crews:stationary};
      const rows = rig.advance(proxy);
      if (rows[0]) lastCalls.set(m,rows[0]);
      return rows;
    },
    obstaclesFor: (m,c) => rig.driver.obstaclesFor(m,c),
    sight: (m,beam) => ({transmission:rig.driver.sight(m,beam.from,beam.to).transmittance}),
    hud: (m,c) => rig.driver.hud?.(m,c) ?? [],
  };
  return {rig,mechanic,value};
}

/** The legacy checkpoint is returned byte-for-byte when off. The caller
 * must explicitly opt into a different tape namespace to compare the sidecar. */
export function toyRigCheckpoint(m: Match, version: 0|1 = 0) {
  if (version !== 0 && version !== 1) throw new RangeError("Unknown ToyRig checkpoint version");
  const legacy = checkpoint(m);
  if (!version) return legacy;
  const owned = m.mech.get(SCISSOR_L1);
  return {schema:"row-l1-toyrig/1" as const,legacy,localPose:digest({tick:m.tick,slot:m.state.toyRigL1Slot??null,
    joint:owned ? [owned.elementId,owned.kind,owned.value,owned.target] : null})};
}
