import type { ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import { rayIntersectsAabb } from "../../../../../moves-answer/packages/bim-kernel/src/spatial-occlusion";
import type { PathObstacle } from "../../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Call } from "../../spine/contract";
import type { BeamPoint } from "../door";
import type { XYZ } from "./parts";

const rad = Math.PI / 180;
export interface LiveBox {
  readonly id: string;
  readonly centre: XYZ;
  readonly size: XYZ;
  /** First pitch about the box's local Y trunnion, then yaw about site Z. Degrees. */
  readonly yaw: number;
  readonly tilt: number;
}

/** This adapter deliberately accepts literal, single box parts only. */
export function readBox(model: ModelState, id: string): LiveBox {
  const p = model.elements[id];
  if (p?.kind !== "part" || p.mount) throw new Error("Missing or unsupported part " + id);
  const t = model.elements[p.typeId], level = model.elements[p.levelId];
  if (level?.kind !== "level" || t?.kind !== "part_type" || t.definition.geometry.length !== 1)
    throw new Error("Missing level or box type for " + id);
  const g = t.definition.geometry[0];
  if (g?.kind !== "box" || ![...g.center, ...g.size].every(v => typeof v === "number" && Number.isFinite(v))
      || g.size.some(v => typeof v !== "number" || v <= 0)) throw new Error("Expected a literal box " + id);
  const [x,y,z] = g.center as XYZ, yaw = p.rotationDeg, c = Math.cos(yaw * rad), s = Math.sin(yaw * rad);
  const centre: XYZ = [p.position.x + c*x - s*y, p.position.y + s*x + c*y, level.elevationMm + p.offsetMm + z];
  if (![...centre, yaw].every(Number.isFinite)) throw new Error("Invalid box frame " + id);
  return { id, centre, size: g.size as XYZ, yaw, tilt: 0 };
}

/** Match step order freezes the mechanism at its accepted endpoint during each vehicle stroke.
 * A pitched box has no PathObstacle equivalent. Its outer bound can exclude but never witness. */
export function obstacle(b: LiveBox): PathObstacle {
  const [x,y,z] = b.centre, [w,d,h] = b.size, c = Math.abs(Math.cos(b.tilt*rad)), s = Math.abs(Math.sin(b.tilt*rad));
  const a = (w*c + h*s)/2, v = (w*s + h*c)/2;
  return { id: b.id, kind: "box", x: [x-a,x+a], y: [y-d/2,y+d/2], z: [z-v,z+v], rotDeg: b.yaw,
    grade: b.tilt === 0 ? "exact" : "outer" };
}

function inverse(b: LiveBox, p: BeamPoint): XYZ {
  const dx = p.x - b.centre[0], dy = p.y - b.centre[1], z = p.z - b.centre[2];
  const cs = Math.cos(b.yaw*rad), sn = Math.sin(b.yaw*rad);
  const x = cs*dx + sn*dy, y = -sn*dx + cs*dy;
  const c = Math.cos(b.tilt*rad), s = Math.sin(b.tilt*rad);
  return [c*x-s*z, y, s*x+c*z];
}

export function boxSight(boxes: readonly LiveBox[], a: BeamPoint, b: BeamPoint): { transmittance: number; call?: Call } {
  for (const box of boxes) {
    const [x,y,z] = inverse(box, a), [u,v,w] = inverse(box, b), [l,d,h] = box.size;
    if (rayIntersectsAabb(-l/2,l/2,-d/2,d/2,-h/2,h/2,x,y,z,u-x,v-y,w-z))
      return { transmittance: 0, call: { basis: "certified", text: "Beam stopped by " + box.id,
        ref: "bim-kernel/src/spatial-occlusion.ts:235", detail: box } };
  }
  return { transmittance: 1 };
}
