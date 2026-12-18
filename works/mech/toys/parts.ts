import { executeCommand, partDefinition, withUpgradePolicy, type Command, type ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import { chainMoveScene } from "../../../../../moves-answer/packages/bim-lint/src/moves";
import { aabbOfPoints } from "../../../../../moves-answer/packages/bim-lint/src/geometry/convex";
import { decodeGradingRecord } from "../../../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import { to } from "../../../../../moves-answer/packages/bim-units/src/index";
import type { CrewState } from "../../spine/contract";
import { crewBoxes } from "../bodies";

export type XYZ = readonly [number, number, number];

/** Box origin is its centre. Z here is an offset from the named yard level. */
export function boxPart(id: string, centre: XYZ, size: XYZ, yawDeg = 0, levelId = "yard"): Command {
  const [x, y, offsetMm] = centre;
  const partType = partDefinition("Living Yard", {
    typeName: id, category: "generic", typeParams: [], typeValues: {}, instanceParams: [], connectors: [],
    geometry: [{ kind: "box", center: [0, 0, 0], size: [size[0], size[1], size[2]] }],
    symbol: [{ kind: "rect", center: [0, 0], size: [size[0], size[1]] }],
    tagFields: ["mark"], source: { kind: "builtin", libraryVersion: "living-yard-as6" },
  });
  return { type: "place_part", partId: id, typeId: id + "-type", partType, levelId,
    position: { x, y }, offsetMm, rotationDeg: yawDeg, mark: id } as Command;
}

export function snapshot(model: ModelState, commands: readonly Command[]): ModelState {
  return withUpgradePolicy(() => true, () => {
    let next = model;
    for (const command of commands) {
      const result = executeCommand(next, command);
      if (!result.ok) throw new Error(command.type + " / " + result.error.code + " / " + result.error.message);
      next = result.model;
    }
    return next;
  });
}

/** Temporary evaluated pose, never a write to the authored model. Centre is world mm. */
export function moved(model: ModelState, id: string, centre: XYZ, yawDeg: number): ModelState {
  const el = model.elements[id];
  if (el?.kind !== "part" || ![...centre, yawDeg].every(Number.isFinite)) throw new Error("Invalid pose for " + id);
  const level = model.elements[el.levelId];
  if (level?.kind !== "level") throw new Error("Missing level for " + id);
  return { ...model, elements: { ...model.elements, [id]: { ...el, position: { x: centre[0], y: centre[1] },
    offsetMm: centre[2] - level.elevationMm, rotationDeg: yawDeg } } };
}

/** Identified terrain and level-zero slabs are support, not fixed collision bodies. */
export function isGroundSupport(model: ModelState, id: string): boolean {
  const element=model.elements[id];
  if(element?.kind!=="slab"||element.placement?.kind!=="area"||
    element.placement.offsetMm!==0||element.placement.vertical!=="top")return false;
  const levelId=element.placement.levelId;
  return Object.values(model.elements).some(level=>level.kind==="level"&&level.elevationMm===0&&level.id===levelId);
}

interface SurfaceAabb {min:XYZ;max:XYZ}
const gradingBounds=new WeakMap<object,SurfaceAabb|null>();
function surfaceBounds(model:ModelState,id:string):SurfaceAabb|null {
  const el=model.elements[id];
  if(!el||String(el.kind)!=="civil.grading_surface")return null;
  const cached=gradingBounds.get(el as object);
  if(cached!==undefined)return cached;
  const decoded=decodeGradingRecord(el);
  if(!decoded.ok){gradingBounds.set(el as object,null);return null;}
  const points=decoded.surface.points.map(p=>[to(p.easting,"mm"),to(p.northing,"mm"),to(p.elevation,"mm")] as XYZ);
  if(!points.length||!points.every(p=>p.every(Number.isFinite))){gradingBounds.set(el as object,null);return null;}
  const bounds:SurfaceAabb={
    min:[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.min(...points.map(p=>p[2]))],
    max:[Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1])),Math.max(...points.map(p=>p[2]))],
  };
  gradingBounds.set(el as object,bounds);
  return bounds;
}

/** A TIN leaves a local checker scene only when its stored vertex AABB is disjoint. */
export function surfaceDisjoint(model:ModelState,id:string,lo:XYZ,hi:XYZ):boolean {
  const bounds=surfaceBounds(model,id);
  return !!bounds&&([0,1,2] as const).some(i=>bounds.max[i]<lo[i]||bounds.min[i]>hi[i]);
}

function yardLevel(model:ModelState):{id:string;elevationMm:number} {
  const named=model.elements.yard;
  if(named?.kind==="level"&&named.elevationMm===0)return named;
  const level=Object.values(model.elements).find(element=>element.kind==="level"&&element.elevationMm===0);
  if(level?.kind!=="level")throw new Error("Missing zero-elevation yard level");
  return level;
}

/** For movers without HeldBody input, materialise the same oriented layer prisms as transient model parts. */
export function withMachines(model: ModelState, crews: readonly CrewState[]): ModelState {
  const level = yardLevel(model);
  const commands: Command[] = [];
  for (const c of crews) {
    for (const b of crewBoxes(c)) {
      if (b.kind !== "box") throw new Error("Unsupported machine layer");
      const id = "held/" + c.id + "/" + JSON.parse(b.id)[2];
      const { x, y, z } = b;
      commands.push(boxPart(id, [(x[0]+x[1])/2, (y[0]+y[1])/2, (z[0]+z[1])/2 - level.elevationMm],
        [x[1]-x[0], y[1]-y[0], z[1]-z[0]], b.rotDeg,level.id));
    }
  }
  return snapshot(model, commands);
}

/** No-overflight rule. Extend only low vehicle layers up to the underside of the load.
 * Give each clearance its own witness id so a rule boundary cannot look like a rigid collision. */
export function underHookReservations(model: ModelState, crews: readonly CrewState[], bottom: number): ModelState {
  const level=yardLevel(model);
  if (!Number.isFinite(bottom)) throw new Error("Invalid reservation datum");
  const commands: Command[] = [];
  for (const c of crews) for (const b of crewBoxes(c)) {
    if (b.kind !== "box") throw new Error("Unsupported machine layer");
    const { x, y, z } = b;
    if (z[1] >= bottom) continue;
    const top = bottom + 1;
    commands.push(boxPart("reservation/" + c.id + "/" + JSON.parse(b.id)[2],
      [(x[0]+x[1])/2, (y[0]+y[1])/2, (z[1]+top)/2 - level.elevationMm],
      [x[1]-x[0], y[1]-y[0], top-z[1]], b.rotDeg,level.id));
  }
  return snapshot(model, commands);
}

// The static projection is invariant across driver requests on the same
// immutable snapshot. Held machines are added afterwards on every step.
const projections=new WeakMap<ModelState,Map<string,ModelState>>();
/** Only discard proven disjoint bodies. Keep ungraded elements, dependencies and all moving parts. */
export function localScene(model: ModelState, lo: XYZ, hi: XYZ, keep: readonly string[] = []): ModelState {
  if (!lo.every((n, i) => Number.isFinite(n) && Number.isFinite(hi[i]) && n <= hi[i]!)) throw new Error("Invalid sweep bounds");
  const key=JSON.stringify([lo,hi,keep]);
  let cache=projections.get(model);
  const known=cache?.get(key);
  if(known)return known;
  if(!cache){cache=new Map();projections.set(model,cache);}
  const { obstacleBodies } = chainMoveScene(model, { partId: keep[0] ?? "" }, [], keep);
  const excluded = new Set<string>();
  for (const [id, body] of obstacleBodies) {
    if (keep.includes(id)) continue;
    if(String(model.elements[id]?.kind)==="civil.grading_surface"){
      if(surfaceDisjoint(model,id,lo,hi))excluded.add(id);
      continue;
    }
    if(isGroundSupport(model,id)){excluded.add(id);continue;}
    if (!["wall", "part"].includes(model.elements[id]?.kind ?? "")) continue;
    if (body.grade !== "exact" && body.grade !== "outer") continue;
    if (body.pieces.length && body.pieces.every(piece => {
      const { min, max } = aabbOfPoints(piece.points);
      return max.x < lo[0] || max.y < lo[1] || max.z < lo[2] || min.x > hi[0] || min.y > hi[1] || min.z > hi[2];
    })) excluded.add(id);
  }
  for (const el of Object.values(model.elements)) {
    if (el.kind === "opening" && el.openingType === "window" && excluded.has(el.hostId) &&
        model.elements[el.hostId]?.kind === "wall") excluded.add(el.id);
  }
  const result={ ...model, elements: Object.fromEntries(Object.entries(model.elements).filter(([id]) => !excluded.has(id))),
    connections: model.connections.filter(c => !excluded.has(c.a.elementId) && !excluded.has(c.b.elementId)) };
  if(cache.size<32)cache.set(key,result);
  return result;
}
