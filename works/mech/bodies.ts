import type { PathObstacle } from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { CrewState, MachineDef, Match } from "../spine/contract";
import { obstaclesFromModel } from "../world";

/** Use the current top, or the union of both endpoint heights for a vertical stroke. */
export function posedVehicle(c: CrewState, otherMastTop = c.mast): MachineDef {
  const { def } = c, { mast } = def;
  if (!mast) return def;
  const top = Math.max(c.mast, otherMastTop);
  if (!(top >= mast.loweredTop && top <= mast.raisedTop) || !def.layers.some(l => l.id === mast.layer))
    throw new RangeError("Invalid mast layer or stroke");
  return { ...def, layers: def.layers.map(l => l.id !== mast.layer ? l : { ...l, z: [l.z[0], top] as const }) };
}

/** The Moves box rotates around its own centre. The vehicle rotates around its rear axle. */
export function crewBoxes(c: CrewState): PathObstacle[] {
  const h = c.pose.h * Math.PI / 180, cos = Math.cos(h), sin = Math.sin(h);
  return posedVehicle(c).layers.map(l => {
    const x = (l.x[0] + l.x[1]) / 2, y = (l.y[0] + l.y[1]) / 2;
    const dx = c.pose.x + x * cos - y * sin - x, dy = c.pose.y + x * sin + y * cos - y;
    return { kind: "box", id: JSON.stringify(["crew", c.id, l.id]), rotDeg: c.pose.h,
      x: [l.x[0] + dx, l.x[1] + dx], y: [l.y[0] + dy, l.y[1] + dy], z: l.z };
  });
}

export function staticAndCrewBoxes(m: Match, c: CrewState): PathObstacle[] {
  return [...obstaclesFromModel(m.model), ...m.crews.filter(o => o.id !== c.id).flatMap(crewBoxes)];
}
