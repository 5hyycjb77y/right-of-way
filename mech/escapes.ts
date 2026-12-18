import { checkSweptPath, type PathObstacle, type PathSegment, type Vehicle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { STOP_MARGIN } from "../game";
import type { Pose } from "../spine/contract";

const TRAVEL = 1500;
export function probeSegments(v: Vehicle): PathSegment[] {
  const lock = v.maxSteerDeg - 1;
  return [0, -10, 10, -20, 20, -30, 30, -lock, lock].flatMap(angle =>
    [TRAVEL, -TRAVEL].map((length): PathSegment => {
      if (!angle) return { kind: "straight", length };
      const radius = v.wheelbase / Math.tan(Math.abs(angle) * Math.PI / 180);
      return { kind: "arc", radius, side: angle < 0 ? "right" : "left", deg: length * 180 / (Math.PI * radius) };
    }));
}

// The moving rear axle stays within length of its start. No body point can go farther
// than length + the longest layer corner radius. Also retain the driving stand-off.
export function nearby(vehicle: Vehicle, pose: Pose, obstacles: readonly PathObstacle[]) {
  if (vehicle.trailer) return obstacles;
  const reach = TRAVEL + STOP_MARGIN + 1 + Math.max(...vehicle.layers.map(l =>
    Math.hypot(Math.max(-l.x[0], l.x[1]), Math.max(-l.y[0], l.y[1]))));
  return obstacles.filter(o => o.kind === "post"
    ? Math.hypot(pose.x - o.at[0], pose.y - o.at[1]) <= reach + o.radius
    : Math.hypot(pose.x - (o.x[0] + o.x[1]) / 2, pose.y - (o.y[0] + o.y[1]) / 2) <=
      reach + Math.hypot(o.x[1] - o.x[0], o.y[1] - o.y[0]) / 2);
}

export function sampleEscapes(vehicle: Vehicle, pose: Pose, all: readonly PathObstacle[]) {
  const obstacles = nearby(vehicle, pose, all);
  const start = { x: pose.x, y: pose.y, headingDeg: pose.h };
  const probes = probeSegments(vehicle).map(segment => {
    const r = checkSweptPath({ vehicle, start, segments: [segment], obstacles });
    const gap = r.clearance.reduce<typeof r.clearance[number] | undefined>(
      (best, row) => !best || row.lower < best.lower ? row : best, undefined);
    return { segment, state: r.state, roomy: r.state === "clear" && (!gap || gap.lower >= STOP_MARGIN),
      contact: r.firstContact, gap, halt: r.halt };
  });
  const count = probes.filter(p => p.roomy).length;
  const contacts = probes.flatMap(p => p.contact ? [p.contact] : []).sort((a, b) => a.at - b.at);
  const gaps = probes.flatMap(p => p.gap ? [p.gap] : []).sort((a, b) => a.lower - b.lower);
  const tightest = contacts[0] ?? gaps[0];
  return { count, probes, tightest };
}
