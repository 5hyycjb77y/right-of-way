/**
 * AW1 configuration-space flood fill. This is a local spike because the two source predicates it
 * needs are private in bim-lint. If this is adopted upstream, export those predicates from
 * geometry/swept-path.ts so the two implementations cannot drift.
 */
import {
  add, cosI, DEG_TO_RAD, mul, pt, sinI, sub, type I,
} from "../../../moves-answer/packages/bim-lint/src/geometry/interval";
import type {
  PathObstacle, PathPose, Vehicle, VehicleLayer,
} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { checkSweptPath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Pose } from "../spine/contract";
import { sampleEscapes } from "./escapes";

type V = { x: I; y: I };
type Rect = { x0: number; x1: number; y0: number; y1: number };
type Corners = [V, V, V, V];
type BoxObstacle = Extract<PathObstacle, { kind: "box" }>;

const V2 = (x: I, y: I): V => ({ x, y });
const P = (x: number, y: number): V => V2(pt(x), pt(y));
const layerRect = (l: VehicleLayer): Rect => ({ x0: l.x[0], x1: l.x[1], y0: l.y[0], y1: l.y[1] });
const corners = (r: Rect): Corners => [P(r.x0, r.y0), P(r.x1, r.y0), P(r.x1, r.y1), P(r.x0, r.y1)];
const surelyIn = (q: V, r: Rect) => q.x[0] > r.x0 && q.x[1] < r.x1 && q.y[0] > r.y0 && q.y[1] < r.y1;
const toWorld = (p: PathPose, b: V): V => V2(
  add(p.x, sub(mul(p.c, b.x), mul(p.s, b.y))),
  add(p.y, add(mul(p.s, b.x), mul(p.c, b.y))),
);
const toBody = (p: PathPose, w: V): V => {
  const dx = sub(w.x, p.x), dy = sub(w.y, p.y);
  return V2(add(mul(p.c, dx), mul(p.s, dy)), sub(mul(p.c, dy), mul(p.s, dx)));
};
const mid = (v: I) => (v[0] + v[1]) / 2;

/** Mean vertex of a polygon clipped to a rectangle, copied with sureOverlap below. */
function clipMean(poly: { x: number; y: number }[], r: Rect): V | null {
  let ps = poly;
  for (const [axis, bound, keepBelow] of [["x", r.x0, false], ["x", r.x1, true], ["y", r.y0, false], ["y", r.y1, true]] as const) {
    const inside = (p: { x: number; y: number }) => (keepBelow ? p[axis] <= bound : p[axis] >= bound), next: typeof ps = [];
    ps.forEach((p, i) => {
      const q = ps[(i + 1) % ps.length]!;
      if (inside(p)) next.push(p);
      if (inside(p) !== inside(q)) { const t = (bound - p[axis]) / (q[axis] - p[axis]); next.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }); }
    });
    ps = next;
    if (!ps.length) return null;
  }
  return P(ps.reduce((s, p) => s + p.x, 0) / ps.length, ps.reduce((s, p) => s + p.y, 0) / ps.length);
}

const headed = (x: I, y: I, h: I): PathPose => ({ x, y, h, c: cosI(h), s: sinI(h) });
/** The obstacle's own frame, copied from bim-lint/src/geometry/swept-path.ts:498-509. */
function boxFrame(o: BoxObstacle): ((p: PathPose) => PathPose) | null {
  const deg = o.rotDeg ?? 0;
  if (!Number.isFinite(deg)) return null;
  if (deg === 0) return (p) => p;
  const t = mul(pt(deg), DEG_TO_RAD), c = cosI(t), s = sinI(t);
  const kx = pt((o.x[0] + o.x[1]) / 2), ky = pt((o.y[0] + o.y[1]) / 2);
  return (p) => {
    const dx = sub(p.x, kx), dy = sub(p.y, ky);
    return headed(add(kx, add(mul(c, dx), mul(s, dy))), add(ky, sub(mul(c, dy), mul(s, dx))), sub(p.h, t));
  };
}

/** Is a box obstacle surely apart from a layer at a pose? (separating axes: world x, y; body x, y) */
function apartAt(p: PathPose, l: VehicleLayer, o: BoxObstacle): boolean {
  const lr = layerRect(l), orr: Rect = { x0: o.x[0], x1: o.x[1], y0: o.y[0], y1: o.y[1] };
  const wc = corners(lr).map((b) => toWorld(p, b)), bc = corners(orr).map((w) => toBody(p, w));
  const sep = (vals: I[], lo: number, hi: number) => vals.every((v) => v[1] < lo) || vals.every((v) => v[0] > hi);
  return sep(wc.map((q) => q.x), orr.x0, orr.x1) || sep(wc.map((q) => q.y), orr.y0, orr.y1) || sep(bc.map((q) => q.x), lr.x0, lr.x1) || sep(bc.map((q) => q.y), lr.y0, lr.y1);
}

/** A box obstacle and a layer surely overlap at a (thin) pose: a witness of contact. */
function sureOverlap(pose: PathPose, l: VehicleLayer, o: BoxObstacle): boolean {
  const orr: Rect = { x0: o.x[0], x1: o.x[1], y0: o.y[0], y1: o.y[1] };
  const lr = layerRect(l), wc = corners(lr).map((b) => toWorld(pose, b));
  const bx: Rect = { x0: Math.max(orr.x0, Math.min(...wc.map((q) => q.x[0]))), x1: Math.min(orr.x1, Math.max(...wc.map((q) => q.x[1]))), y0: Math.max(orr.y0, Math.min(...wc.map((q) => q.y[0]))), y1: Math.min(orr.y1, Math.max(...wc.map((q) => q.y[1]))) };
  // Witnesses: a corner of one surely inside the other, or (two bars crossing) the centre of the
  // overlap of the layer's world box with the obstacle, surely inside both, or the mean of the
  // overlap polygon's corners (clipped in floats: only a candidate, tested in intervals).
  const centre = P((bx.x0 + bx.x1) / 2, (bx.y0 + bx.y1) / 2), mean = clipMean(wc.map((q) => ({ x: mid(q.x), y: mid(q.y) })), orr);
  return wc.some((q) => surelyIn(q, orr)) || corners(orr).some((w) => surelyIn(toBody(pose, w), lr)) ||
    (bx.x0 < bx.x1 && bx.y0 < bx.y1 && surelyIn(centre, orr) && surelyIn(toBody(pose, centre), lr)) ||
    (mean !== null && surelyIn(mean, orr) && surelyIn(toBody(pose, mean), lr));
}

export interface TrapOptions {
  readonly radiusMm?: number;
  readonly cellMm?: number;
  readonly headingCellDeg?: number;
  readonly refinementDepth?: number;
  readonly budgetNodes?: number;
  readonly skipVeto?: boolean;
}
export interface TrapResult {
  readonly status: "trapped" | "not-proven";
  readonly reason: "flood-reached-radius" | "component-enclosed" | "roomy-escape" | "budget" | "invalid-input" | "start-not-clear" | "worker-unavailable";
  readonly radiusMm: number;
  readonly visited: number;
  readonly blocked: number;
  readonly refined: number;
  readonly work: number;
  readonly witness?: { readonly ix: number; readonly iy: number; readonly ih: number };
}

interface Cell {
  readonly x: I;
  readonly y: I;
  readonly h: I;
  readonly c: I;
  readonly s: I;
}

/** Certify that every pose in a cell intersects the same closed obstacle with one vehicle layer. */
function overlapsEveryPose(cell: Cell, layer: VehicleLayer, obstacle: BoxObstacle): boolean {
  if (layer.z[0] > obstacle.z[1] || obstacle.z[0] > layer.z[1]) return false;
  const framed = boxFrame(obstacle);
  if (!framed) return false;
  const pose = framed(cell);
  if (apartAt(pose, layer, obstacle)) return false;
  return sureOverlap(pose, layer, obstacle);
}

/**
 * Flood an over-approximation of all reachable vehicle poses. A trapped result is valid only if the
 * entire 3 m configuration-space component is surrounded by cells each certified blocked for every
 * x, y and heading inside the cell.
 */
export function proveTrap(
  vehicle: Vehicle,
  pose: Pose,
  obstacles: readonly PathObstacle[],
  options: TrapOptions = {},
): TrapResult {
  const radius = options.radiusMm ?? 3000, cellSize = options.cellMm ?? 250, angleSize = options.headingCellDeg ?? 5;
  const depth = options.refinementDepth ?? 2, budgetNodes = options.budgetNodes ?? 30000;
  const result = (status: TrapResult["status"], reason: TrapResult["reason"], visited = 0, blocked = 0, refined = 0, witness?: TrapResult["witness"]): TrapResult =>
    ({ status, reason, radiusMm: radius, visited, blocked, refined, work: visited + refined, ...(witness ? { witness } : {}) });
  if (!Number.isFinite(radius) || radius <= 0 || !Number.isFinite(cellSize) || cellSize <= 0 || !Number.isFinite(angleSize) || angleSize <= 0 ||
      angleSize > 180 || !Number.isInteger(depth) || depth < 0 || depth > 4 || !Number.isSafeInteger(budgetNodes) || budgetNodes <= 0 || !Number.isFinite(pose.x) || !Number.isFinite(pose.y) || !Number.isFinite(pose.h) ||
      !Number.isFinite(vehicle.wheelbase) || vehicle.wheelbase <= 0 || !Number.isFinite(vehicle.maxSteerDeg) ||
      vehicle.maxSteerDeg <= 0 || vehicle.maxSteerDeg >= 90 || vehicle.layers.length === 0 ||
      vehicle.layers.some(l => ![...l.x, ...l.y, ...l.z].every(Number.isFinite) || l.x[0] > l.x[1] || l.y[0] > l.y[1] || l.z[0] > l.z[1])) {
    return result("not-proven", "invalid-input");
  }
  // Posts and outer approximations do not become walls in this proof. Omitting them makes the
  // configuration-space free region larger, so it can only turn a result into not-proven.
  const boxes = obstacles.filter((o): o is BoxObstacle => o.kind === "box" && o.grade !== "outer" &&
    [...o.x, ...o.y, ...o.z, o.rotDeg ?? 0].every(Number.isFinite) && o.x[0] <= o.x[1] && o.y[0] <= o.y[1] && o.z[0] <= o.z[1]);
  const steps = Math.ceil(radius / cellSize);
  if (steps > 80 || !Number.isSafeInteger(cellSize) || !Number.isSafeInteger(angleSize) || 360 % angleSize !== 0)
    return result("not-proven", "invalid-input");
  const headings = Math.round(360 / angleSize), width = 2 * steps + 1, total = width * width * headings;
  if (total > 2_000_000) return result("not-proven", "budget");
  const cellRad = cellSize * Math.SQRT1_2;
  const maxVehicleRadius = Math.max(...vehicle.layers.flatMap(l => l.x.flatMap(x => l.y.map(y => Math.hypot(x, y)))));
  const nearby = boxes.filter(o => {
    const dx = Math.max(Math.abs(pose.x - (o.x[0] + o.x[1]) / 2) - radius, 0);
    const dy = Math.max(Math.abs(pose.y - (o.y[0] + o.y[1]) / 2) - radius, 0);
    const reach = maxVehicleRadius + Math.hypot(o.x[1] - o.x[0], o.y[1] - o.y[0]) / 2 + cellRad + 1e-6;
    return dx * dx + dy * dy <= reach * reach && vehicle.layers.some(l => l.z[0] <= o.z[1] && o.z[0] <= l.z[1]);
  });
  const cellAt = (ix: number, iy: number, ih: number): Cell => {
    const half = cellSize / 2, hHalf = angleSize / 2;
    const x = add(pt(pose.x), [ix * cellSize - half, ix * cellSize + half]);
    const y = add(pt(pose.y), [iy * cellSize - half, iy * cellSize + half]);
    const centerH = add(mul(pt(pose.h), DEG_TO_RAD), mul(pt(ih * angleSize), DEG_TO_RAD));
    const h = add(centerH, mul([-hHalf, hHalf], DEG_TO_RAD));
    return { x, y, h, c: cosI(h), s: sinI(h) };
  };
  const ring = (ix: number, iy: number): boolean => {
    const cell = cellAt(ix, iy, 0), dx = sub(cell.x, pt(pose.x)), dy = sub(cell.y, pt(pose.y));
    const maxX = Math.max(Math.abs(dx[0]), Math.abs(dx[1])), maxY = Math.max(Math.abs(dy[0]), Math.abs(dy[1]));
    return Math.hypot(maxX, maxY) >= radius - 1e-7;
  };
  const canRefine = (budget: { nodes: number; count: number }): boolean => {
    budget.nodes++;
    return budget.nodes <= budgetNodes;
  };
  const cellBlocked = (cell: Cell, budget: { nodes: number; count: number }, depthLeft: number): boolean => {
    if (!canRefine(budget)) return false;
    budget.count++;
    for (const o of nearby) {
      // A circumscribed disc makes this a cheap, heading-independent rejection before interval SAT.
      const cx = (o.x[0] + o.x[1]) / 2, cy = (o.y[0] + o.y[1]) / 2;
      const reach = maxVehicleRadius + Math.hypot(o.x[1] - o.x[0], o.y[1] - o.y[0]) / 2;
      const dx = Math.max(Math.abs(mid(cell.x) - cx) - (cell.x[1] - cell.x[0]) / 2, 0);
      const dy = Math.max(Math.abs(mid(cell.y) - cy) - (cell.y[1] - cell.y[0]) / 2, 0);
      if (Math.hypot(dx, dy) > reach + 1e-6) continue;
      if (vehicle.layers.some(l => overlapsEveryPose(cell, l, o))) return true;
    }
    if (depthLeft <= 0) return false;
    const split = (v: I): readonly [I, I] => {
      const m = mid(v);
      return [[v[0], m], [m, v[1]]];
    };
    const [xl, xr] = split(cell.x), [yl, yr] = split(cell.y), [hl, hr] = split(cell.h);
    for (const x of [xl, xr]) for (const y of [yl, yr]) for (const h of [hl, hr]) {
      const child: Cell = { x, y, h, c: cosI(h), s: sinI(h) };
      if (!cellBlocked(child, budget, depthLeft - 1)) return false;
    }
    return true;
  };

  // Refuse to build a proof from a parked pose the path checker cannot certify as clear.
  const start = { x: pose.x, y: pose.y, headingDeg: pose.h };
  const parked = checkStart(vehicle, start, obstacles);
  if (parked !== "clear") return result("not-proven", "start-not-clear");
  if (!options.skipVeto && sampleEscapes(vehicle, pose, obstacles).count > 0) return result("not-proven", "roomy-escape");

  const state = new Uint8Array(total), queue = new Int32Array(total);
  const encode = (ix: number, iy: number, ih: number) => ((ix + steps) * width + (iy + steps)) * headings + ih;
  const decode = (id: number) => {
    const ih = id % headings, xy = (id - ih) / headings;
    const iy = (xy % width) - steps, ix = Math.floor(xy / width) - steps;
    return { ix, iy, ih };
  };
  const idx0 = encode(0, 0, 0);
  state[idx0] = 1;
  let head = 0, tail = 0, visited = 0, blocked = 0, refined = 0, nodes = { nodes: 0, count: 0 };
  queue[tail++] = idx0;
  while (head < tail) {
    
    const id = queue[head++]!, { ix, iy, ih } = decode(id);
    if (state[id] === 2) continue;
    visited++;
    const isBlocked = cellBlocked(cellAt(ix, iy, ih), nodes, depth);
    if (nodes.nodes > budgetNodes) return result("not-proven", "budget", visited, blocked, nodes.count);
    if (!isBlocked) {
      if (ring(ix, iy)) return result("not-proven", "flood-reached-radius", visited, blocked, refined, { ix, iy, ih });
      // Not every ambiguous cell is a route. It remains open because that is the conservative choice.
      if (nodes.count > refined) refined = nodes.count;
      state[id] = 1;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dh = -1; dh <= 1; dh++) {
        if (dx === 0 && dy === 0 && dh === 0) continue;
        const nx = ix + dx, ny = iy + dy;
        if (Math.abs(nx) > steps || Math.abs(ny) > steps) continue;
        const minX = Math.max(0, Math.abs(nx * cellSize) - cellSize / 2), minY = Math.max(0, Math.abs(ny * cellSize) - cellSize / 2);
        if (minX * minX + minY * minY > (radius + 1e-6) * (radius + 1e-6)) continue;
        const nh = (ih + dh + headings) % headings, ni = encode(nx, ny, nh);
        if (state[ni] === 0) { state[ni] = 1; queue[tail++] = ni; }
      }
    } else { state[id] = 2; blocked++; }
  }
  return result("trapped", "component-enclosed", visited, blocked, refined);
}

function checkStart(vehicle: Vehicle, start: { x: number; y: number; headingDeg: number }, obstacles: readonly PathObstacle[]): "clear" | "not-clear" {
  const r = checkSweptPath({ vehicle, start, segments: [{ kind: "straight", length: 1 }], obstacles });
  return r.state === "clear" ? "clear" : "not-clear";
}
