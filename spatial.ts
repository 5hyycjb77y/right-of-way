import type { PathObstacle, PathSegment, Vehicle } from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";

/** A world-space plan box. The bounds are inclusive at contact. */
export interface SpatialAabb {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const ANGLE_EPS = 1e-12;

const finite = (...values: number[]) => values.every(Number.isFinite);
const validAabb = (b: SpatialAabb) => finite(b.minX, b.minY, b.maxX, b.maxY) && b.minX <= b.maxX && b.minY <= b.maxY;

function includePoint(b: { minX: number; minY: number; maxX: number; maxY: number }, x: number, y: number) {
  b.minX = Math.min(b.minX, x);
  b.minY = Math.min(b.minY, y);
  b.maxX = Math.max(b.maxX, x);
  b.maxY = Math.max(b.maxY, y);
}

function includeBox(b: { minX: number; minY: number; maxX: number; maxY: number }, x: number, y: number, radius: number) {
  includePoint(b, x - radius, y - radius);
  includePoint(b, x + radius, y + radius);
}

function normalizeRadians(a: number): number {
  const v = a % TAU;
  return v < -Math.PI ? v + TAU : v > Math.PI ? v - TAU : v;
}

function maxLayerRadius(layers: Vehicle["layers"] | undefined): number | null {
  if (!Array.isArray(layers)) return null;
  let radius = 0;
  for (const layer of layers) {
    if (!layer || !Array.isArray(layer.x) || !Array.isArray(layer.y) || !finite(layer.x[0], layer.x[1], layer.y[0], layer.y[1])) return null;
    const x = Math.max(Math.abs(layer.x[0]), Math.abs(layer.x[1]));
    const y = Math.max(Math.abs(layer.y[0]), Math.abs(layer.y[1]));
    radius = Math.max(radius, Math.hypot(x, y));
  }
  return Number.isFinite(radius) ? radius : null;
}

/** Maximum plan distance of any body layer from the tractor's rear axle. */
function vehicleReach(vehicle: Vehicle): number | null {
  if (!finite(vehicle.wheelbase, vehicle.maxSteerDeg) || vehicle.wheelbase <= 0) return null;
  let reach = maxLayerRadius(vehicle.layers);
  if (reach === null || !vehicle.trailer) return reach;

  const first = vehicle.trailer;
  if (!finite(first.hitch, first.wheelbase) || first.wheelbase <= 0) return null;
  const firstOffset = Math.abs(first.hitch) + first.wheelbase;
  const firstLayers = maxLayerRadius(first.layers);
  if (firstLayers === null) return null;
  reach = Math.max(reach, firstOffset + firstLayers);

  const second = first.trailer;
  if (!second) return reach;
  if (!finite(second.hitch, second.wheelbase) || second.wheelbase <= 0) return null;
  let secondOffset = Math.abs(second.hitch) + second.wheelbase;
  if (second.dolly) {
    if (!finite(second.dolly.drawbar, second.dolly.fifthWheel ?? 0) || second.dolly.drawbar <= 0) return null;
    secondOffset = Math.abs(second.hitch) + second.dolly.drawbar + Math.abs(second.dolly.fifthWheel ?? 0) + second.wheelbase;
  }
  const secondLayers = maxLayerRadius(second.layers);
  if (secondLayers === null) return null;
  return Math.max(reach, firstOffset + secondOffset + secondLayers);
}

/** Signed path length in millimetres, or null when a safe finite bound is unavailable. */
function segmentLength(segment: PathSegment): number | null {
  if (segment.kind === "straight") return Number.isFinite(segment.length) ? Math.abs(segment.length) : null;
  if (segment.kind === "arc") {
    if (!(segment.radius > 0) || !Number.isFinite(segment.radius) || !Number.isFinite(segment.deg) || !["left", "right"].includes(segment.side)) return null;
    const length = segment.radius * Math.abs(segment.deg) * RAD;
    return Number.isFinite(length) ? length : null;
  }
  if (segment.kind === "clothoid") {
    if (!Number.isFinite(segment.length) || !Number.isFinite(segment.k0) || !Number.isFinite(segment.k1) ||
      (segment.axle !== undefined && segment.axle !== "rear" && segment.axle !== "front") ||
      (segment.startSteerDeg !== undefined && (segment.axle !== "front" || !Number.isFinite(segment.startSteerDeg))) ||
      segment.axle === "front") return null;
    return Math.abs(segment.length);
  }
  return null;
}

function pathCentreBounds(start: { x: number; y: number; headingDeg: number }, segments: readonly PathSegment[]): SpatialAabb | null {
  if (!finite(start.x, start.y, start.headingDeg) || Math.abs(start.headingDeg) > 360_000) return null;
  if (!Array.isArray(segments)) return null;
  const lengths: number[] = [];
  let total = 0;
  for (const segment of segments) {
    const length = segmentLength(segment);
    if (length === null) return null;
    lengths.push(length);
    total += length;
    if (!Number.isFinite(total)) return null;
  }
  const remaining = new Array<number>(lengths.length);
  let rest = 0;
  for (let i = lengths.length - 1; i >= 0; i--) {
    rest += lengths[i]!;
    if (!Number.isFinite(rest)) return null;
    remaining[i] = rest;
  }

  const bounds = { minX: start.x, minY: start.y, maxX: start.x, maxY: start.y };
  let x = start.x, y = start.y, h = start.headingDeg * RAD;
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i]!;
    if (segment.kind === "straight") {
      const nextX = x + segment.length * Math.cos(h);
      const nextY = y + segment.length * Math.sin(h);
      if (!finite(nextX, nextY)) return null;
      includePoint(bounds, nextX, nextY);
      x = nextX;
      y = nextY;
      continue;
    }

    if (segment.kind === "arc") {
      const side = segment.side === "left" ? 1 : -1;
      const sweep = Math.abs(segment.deg) * RAD;
      const restLength = remaining[i]!;
      // More than a revolution, or a clothoid, is still bounded safely by the
      // remaining route length. Avoid propagating a numerically uncertain end pose.
      if (sweep >= TAU - ANGLE_EPS) {
        includeBox(bounds, x, y, restLength);
        return validAabb(bounds) ? bounds : null;
      }
      const centreX = x - side * segment.radius * Math.sin(h);
      const centreY = y + side * segment.radius * Math.cos(h);
      const startAngle = Math.atan2(y - centreY, x - centreX);
      const dir = side * Math.sign(segment.deg);
      const endAngle = startAngle + dir * sweep;
      includePoint(bounds, x, y);
      const hasAngle = (angle: number) => {
        if (dir === 0) return false;
        const delta = dir > 0
          ? ((angle - startAngle) % TAU + TAU) % TAU
          : ((startAngle - angle) % TAU + TAU) % TAU;
        return delta <= sweep + ANGLE_EPS;
      };
      for (const angle of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) if (hasAngle(angle)) {
        includePoint(bounds, centreX + segment.radius * Math.cos(angle), centreY + segment.radius * Math.sin(angle));
      }
      const da = dir * sweep;
      const chord = 2 * segment.radius * side * Math.sin(da / 2);
      const nextX = x + chord * Math.cos(h + da / 2);
      const nextY = y + chord * Math.sin(h + da / 2);
      const nextH = normalizeRadians(h + da);
      if (!finite(centreX, centreY, startAngle, endAngle, nextX, nextY, nextH)) return null;
      includePoint(bounds, nextX, nextY);
      x = nextX;
      y = nextY;
      h = nextH;
      continue;
    }

    // Rear-axle clothoids are enclosed by a square whose radius is the
    // remaining travelled distance. Front-axle clothoids fail open above.
    if (segment.kind === "clothoid") {
      includeBox(bounds, x, y, remaining[i]!);
      return validAabb(bounds) ? bounds : null;
    }
    return null;
  }
  return validAabb(bounds) ? bounds : null;
}

function obstacleBounds(obstacle: PathObstacle): SpatialAabb | null {
  if (obstacle.kind === "box") {
    const [x0, x1] = obstacle.x, [y0, y1] = obstacle.y, deg = obstacle.rotDeg ?? 0;
    if (!finite(x0, x1, y0, y1, deg) || x1 < x0 || y1 < y0 || Math.abs(deg) > 360_000) return null;
    const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, angle = deg * RAD;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    const ex = c * hx + s * hy, ey = s * hx + c * hy;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (!finite(ex, ey, cx, cy)) return null;
    return { minX: cx - ex, minY: cy - ey, maxX: cx + ex, maxY: cy + ey };
  }
  if (obstacle.kind === "post") {
    const [x, y] = obstacle.at;
    if (!finite(x, y, obstacle.radius) || obstacle.radius < 0) return null;
    return { minX: x - obstacle.radius, minY: y - obstacle.radius, maxX: x + obstacle.radius, maxY: y + obstacle.radius };
  }
  return null;
}

/** Conservative plan envelope for a vehicle along every segment, expanded by its body and margin. */
export function sweptPathBounds(
  vehicle: Vehicle,
  start: { x: number; y: number; headingDeg: number },
  segments: readonly PathSegment[],
  marginMm = 0,
): SpatialAabb | null {
  if (!Number.isFinite(marginMm) || marginMm < 0) return null;
  const centre = pathCentreBounds(start, segments), reach = vehicleReach(vehicle);
  if (!centre || reach === null) return null;
  const scale = Math.max(1, Math.abs(centre.minX), Math.abs(centre.minY), Math.abs(centre.maxX), Math.abs(centre.maxY), reach, marginMm);
  const epsilon = Math.max(1e-6, scale * Number.EPSILON * 64);
  const pad = reach + marginMm + epsilon;
  if (!Number.isFinite(pad)) return null;
  const bounds = { minX: centre.minX - pad, minY: centre.minY - pad, maxX: centre.maxX + pad, maxY: centre.maxY + pad };
  return validAabb(bounds) ? bounds : null;
}

/** Keep obstacles whose plan AABB overlaps bounds; malformed shapes fail open. */
export function filterObstaclesByBounds(obstacles: readonly PathObstacle[], bounds: SpatialAabb): readonly PathObstacle[] {
  if (!validAabb(bounds)) return obstacles;
  return obstacles.filter((obstacle) => {
    const box = obstacleBounds(obstacle);
    if (!box) return true;
    const clearance = obstacle.clearance;
    if (clearance !== undefined && !Number.isFinite(clearance)) return true;
    const pad = Math.max(0, clearance ?? 0);
    return box.maxX + pad >= bounds.minX && box.minX - pad <= bounds.maxX &&
      box.maxY + pad >= bounds.minY && box.minY - pad <= bounds.maxY;
  });
}

// Authoring bounds stay cheap to cull. Only local scenery with registered
// sections expands into its actual swept geometry after this broad phase.
const fine=new WeakMap<PathObstacle,()=>readonly PathObstacle[]>();
export function refineScenery(box:PathObstacle,parts:()=>readonly PathObstacle[]){fine.set(box,parts)}

/** Filter to obstacles that can intersect the body's swept AABB or required clearance margin. */
export function prefilterSweptObstacles(
  vehicle: Vehicle,
  start: { x: number; y: number; headingDeg: number },
  segments: readonly PathSegment[],
  obstacles: readonly PathObstacle[],
  marginMm = 0,
): readonly PathObstacle[] {
  const bounds = sweptPathBounds(vehicle, start, segments, marginMm);
  const nearby = bounds ? filterObstaclesByBounds(obstacles, bounds) : obstacles;
  if (!nearby.some(o=>fine.has(o))) return nearby;
  return nearby.flatMap(o=>fine.get(o)?.()??[o]);
}
