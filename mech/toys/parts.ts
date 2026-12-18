import { executeCommand, partDefinition, withUpgradePolicy, type Command, type ModelState } from "../../../../moves-answer/packages/bim-kernel/src/index";
import { chainMoveScene } from "../../../../moves-answer/packages/bim-lint/src/moves";
import { aabbOfPoints } from "../../../../moves-answer/packages/bim-lint/src/geometry/convex";
import type { CrewState } from "../../spine/contract";
import { withoutRemoteAnnex } from "../../annex-local";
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

/** For movers without HeldBody input, materialise the same oriented layer prisms as transient model parts. */
export function withMachines(model: ModelState, crews: readonly CrewState[]): ModelState {
  const level = model.elements.yard;
  if (level?.kind !== "level") throw new Error("Missing yard level");
  const commands: Command[] = [];
  for (const c of crews) {
    for (const b of crewBoxes(c)) {
      if (b.kind !== "box") throw new Error("Unsupported machine layer");
      const id = "held/" + c.id + "/" + JSON.parse(b.id)[2];
      const { x, y, z } = b;
      commands.push(boxPart(id, [(x[0]+x[1])/2, (y[0]+y[1])/2, (z[0]+z[1])/2 - level.elevationMm],
        [x[1]-x[0], y[1]-y[0], z[1]-z[0]], b.rotDeg));
    }
  }
  return snapshot(model, commands);
}

/** No-overflight rule. Extend only low vehicle layers up to the underside of the load.
 * Give each clearance its own witness id so a rule boundary cannot look like a rigid collision. */
export function underHookReservations(model: ModelState, crews: readonly CrewState[], bottom: number): ModelState {
  const level = model.elements.yard;
  if (level?.kind !== "level" || !Number.isFinite(bottom)) throw new Error("Invalid reservation datum");
  const commands: Command[] = [];
  for (const c of crews) for (const b of crewBoxes(c)) {
    if (b.kind !== "box") throw new Error("Unsupported machine layer");
    const { x, y, z } = b;
    if (z[1] >= bottom) continue;
    const top = bottom + 1;
    commands.push(boxPart("reservation/" + c.id + "/" + JSON.parse(b.id)[2],
      [(x[0]+x[1])/2, (y[0]+y[1])/2, (z[1]+top)/2 - level.elevationMm],
      [x[1]-x[0], y[1]-y[0], top-z[1]], b.rotDeg));
  }
  return snapshot(model, commands);
}

/** Only discard proven disjoint bodies. Keep ungraded elements, dependencies and all moving parts. */
export function localScene(model: ModelState, lo: XYZ, hi: XYZ, keep: readonly string[] = []): ModelState {
  if (Object.values(model.elements).some(e => String(e.kind).includes("typical"))) return model;
  if (!lo.every((n, i) => Number.isFinite(n) && Number.isFinite(hi[i]) && n <= hi[i]!)) throw new Error("Invalid sweep bounds");
  const { obstacleBodies } = chainMoveScene(model, { partId: keep[0] ?? "" }, [], keep);
  const excluded = new Set<string>();
  for (const [id, body] of obstacleBodies) {
    if (keep.includes(id) || !["wall", "part"].includes(model.elements[id]?.kind ?? "")) continue;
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
  return { ...model, elements: Object.fromEntries(Object.entries(model.elements).filter(([id]) => !excluded.has(id))),
    connections: model.connections.filter(c => !excluded.has(c.a.elementId) && !excluded.has(c.b.elementId)) };
}

/** A TIN carries its own units, unlike unsupported physical records. Use only its explicit unit
 * and complete finite vertex inventory to prove plan disjointness; unknown units stay in scope. */
function trustedTinPlanBounds(value: unknown): readonly [number,number,number,number] | null {
  if (!value || typeof value !== "object") return null;
  const row=value as {kind?:unknown;linearUnit?:unknown;points?:unknown;faces?:unknown};
  if(row.kind!=="civil.grading_surface"||!Array.isArray(row.points)||row.points.length<3||!Array.isArray(row.faces)||!row.faces.length)return null;
  const scale=row.linearUnit==="m"?1000:row.linearUnit==="mm"?1:row.linearUnit==="ft"?304.8:row.linearUnit==="in"?25.4:undefined;
  if(scale===undefined)return null;
  const points=row.points as {easting?:unknown;northing?:unknown;elevation?:unknown}[];
  if(!points.every(p=>[p.easting,p.northing,p.elevation].every(n=>typeof n==="number"&&Number.isFinite(n))))return null;
  const bounds=[Math.min(...points.map(p=>p.easting as number))*scale,Math.max(...points.map(p=>p.easting as number))*scale,
    Math.min(...points.map(p=>p.northing as number))*scale,Math.max(...points.map(p=>p.northing as number))*scale] as const;
  return bounds.every(Number.isFinite)?bounds:null;
}

/** Project exact/outside bodies and trusted TINs only after a conservative swept-box separation.
 * A remote hosted annex is projected with the same max-X proof used by the bay door. */
export function localMoveScene(model: ModelState, lo: XYZ, hi: XYZ, keep: readonly string[] = []): ModelState {
  const projected=withoutRemoteAnnex(model,hi[0]);
  const local=localScene(projected,lo,hi,keep),excluded=new Set<string>();
  for(const [id,element] of Object.entries(local.elements)){
    const b=trustedTinPlanBounds(element);
    if(!b)continue;
    if(b[1]<lo[0]||b[0]>hi[0]||b[3]<lo[1]||b[2]>hi[1])excluded.add(id);
  }
  if(!excluded.size)return local;
  return {...local,elements:Object.fromEntries(Object.entries(local.elements).filter(([id])=>!excluded.has(id))),
    connections:local.connections.filter(c=>!excluded.has(c.a.elementId)&&!excluded.has(c.b.elementId))};
}
