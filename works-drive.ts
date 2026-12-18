import type { ModelState } from "../../moves-answer/packages/bim-kernel/src/index";
import { spatialOcclusionOf } from "../../moves-answer/packages/bim-kernel/src/index";
import { decodeGradingRecord } from "../../moves-answer/packages/bim-pack-civil/src/surfaces";
import { to } from "../../moves-answer/packages/bim-units/src/index";
import type { PathObstacle } from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { filterObstaclesByBounds, sweptPathBounds, type SpatialAabb } from "./spatial";
import type { CrewState, Match, Point } from "./spine/contract";
import worksMap from "./works/works-map.v3.json";
import { HAUL_RAMP } from "./works-patches/haul-ramp";
import { worksObstacleSnapshot, type WorksObstacleSnapshot } from "./works-patches/drive-model";

const MM = 1000;
const CELL_MM = 16_000;
const MAX_CELLS_PER_ITEM = 4096;
const BRIDGE_ID = "d10-bridge-leaf";
const finite = (...values: number[]) => values.every(Number.isFinite);
const valid = (bounds: SpatialAabb) => finite(bounds.minX, bounds.minY, bounds.maxX, bounds.maxY) &&
  bounds.minX <= bounds.maxX && bounds.minY <= bounds.maxY;
const intersects = (a: SpatialAabb, b: SpatialAabb) =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

function obstacleBounds(obstacle: PathObstacle): SpatialAabb | null {
  if (obstacle.kind === "post") {
    const [x, y] = obstacle.at;
    if (!finite(x, y, obstacle.radius) || obstacle.radius < 0) return null;
    const r = obstacle.radius + Math.max(0, obstacle.clearance ?? 0);
    return { minX: x - r, minY: y - r, maxX: x + r, maxY: y + r };
  }
  const [x0, x1] = obstacle.x, [y0, y1] = obstacle.y, deg = obstacle.rotDeg ?? 0;
  if (!finite(x0, x1, y0, y1, deg) || x1 < x0 || y1 < y0 || Math.abs(deg) > 360_000) return null;
  const angle = deg * Math.PI / 180, c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
  const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
  const pad = Math.max(0, obstacle.clearance ?? 0);
  const ex = c * hx + s * hy + pad, ey = s * hx + c * hy + pad;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  if (!finite(ex, ey, cx, cy)) return null;
  return { minX: cx - ex, minY: cy - ey, maxX: cx + ex, maxY: cy + ey };
}

function cellKeys(bounds: SpatialAabb): string[] | null {
  if (!valid(bounds)) return null;
  const x0 = Math.floor(bounds.minX / CELL_MM), x1 = Math.floor(bounds.maxX / CELL_MM);
  const y0 = Math.floor(bounds.minY / CELL_MM), y1 = Math.floor(bounds.maxY / CELL_MM);
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_CELLS_PER_ITEM) return null;
  const keys: string[] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) keys.push(`${x},${y}`);
  return keys;
}

/** Static 16 m plan grid. It is only a broad phase: referee.drive runs its
 * swept-path prefilter and full geometry check on every returned candidate. */
class WorksStaticGrid {
  private readonly grid = new Map<string, number[]>();
  private readonly global: number[] = [];
  private readonly bounds: (SpatialAabb | null)[];
  constructor(readonly obstacles: readonly PathObstacle[]) {
    const ids = new Set<string>();
    this.bounds = obstacles.map((obstacle, index) => {
      if (ids.has(obstacle.id)) throw new Error(`Duplicate Works driving obstacle ${obstacle.id}`);
      ids.add(obstacle.id);
      const bounds = obstacleBounds(obstacle);
      const keys = bounds && cellKeys(bounds);
      if (!bounds || !keys) this.global.push(index);
      else for (const key of keys) {
        let bucket = this.grid.get(key);
        if (!bucket) this.grid.set(key, bucket = []);
        bucket.push(index);
      }
      return bounds;
    });
  }

  near(bounds: SpatialAabb | null): readonly PathObstacle[] {
    if (!bounds || !valid(bounds)) return this.obstacles;
    const keys = cellKeys(bounds);
    if (!keys) return this.obstacles;
    const found = new Set(this.global);
    for (const key of keys) for (const index of this.grid.get(key) ?? []) found.add(index);
    return [...found].sort((a, b) => a - b)
      .filter((index) => !this.bounds[index] || intersects(bounds, this.bounds[index]!))
      .map((index) => this.obstacles[index]!);
  }
}

interface RampSurface {
  readonly minX: number;
  readonly maxX: number;
  readonly rows: readonly { readonly y: number; readonly z: number }[];
  readonly centerX?: number;
  readonly crossfallPct?: number;
}
interface SupportRect extends SpatialAabb { readonly id: string; readonly z: number }
interface WorksElevationProfile {
  readonly ramp: RampSurface;
  readonly haulRamp?: RampSurface;
  readonly gallerySupports: readonly SupportRect[];
  readonly midLanding: SupportRect | null;
  readonly galleryElevation: number;
}

function rampProfile(model: ModelState): WorksElevationProfile {
  const rampElement = Object.values(model.elements).find((element) =>
    String(element.kind) === "civil.grading_surface" && (element as unknown as { name?: string }).name === "ForgeStepFreeRamp");
  if (!rampElement) throw new Error("Works driving needs the native ForgeStepFreeRamp TIN");
  const decoded = decodeGradingRecord(rampElement);
  if (!decoded.ok || decoded.surface.points.length < 4 || decoded.surface.faces.length < 2)
    throw new Error(`Cannot use ForgeStepFreeRamp: ${decoded.ok ? "TIN is incomplete" : decoded.reason}`);

  const grouped = new Map<number, { x: number; z: number }[]>();
  for (const point of decoded.surface.points) {
    const x = to(point.easting, "mm"), y = to(point.northing, "mm"), z = to(point.elevation, "mm");
    if (!finite(x, y, z)) throw new Error("ForgeStepFreeRamp contains a non-finite point");
    const row = grouped.get(y) ?? [];
    row.push({ x, z });
    grouped.set(y, row);
  }
  const rows = [...grouped.entries()].sort((a, b) => a[0] - b[0]).map(([y, points]) => {
    const z = points[0]!.z;
    if (points.length < 2 || points.some((point) => Math.abs(point.z - z) > 1e-6))
      throw new Error(`ForgeStepFreeRamp cross-section at ${y} mm is not level across its width`);
    return { y, z };
  });
  const xs = decoded.surface.points.map((point) => to(point.easting, "mm"));
  const ramp = { minX: Math.min(...xs), maxX: Math.max(...xs), rows };
  if (rows.length < 2 || ramp.minX >= ramp.maxX) throw new Error("ForgeStepFreeRamp has no usable plan envelope");

  const levelElevation = (levelId: string) => {
    const level = model.elements[levelId];
    if (level?.kind !== "level" || !Number.isFinite(level.elevationMm)) throw new Error(`Missing Works level ${levelId}`);
    return level.elevationMm;
  };
  const supportRect = (id: string): SupportRect => {
    const element = model.elements[id];
    if (element?.kind !== "slab" || element.placement?.kind !== "area" || !element.placement.outline.length)
      throw new Error(`Missing Works route support slab ${id}`);
    const xs = element.placement.outline.map((point) => point.x), ys = element.placement.outline.map((point) => point.y);
    const offset = (element as unknown as { baseOffsetMm?: number }).baseOffsetMm ?? 0;
    const z = levelElevation(element.placement.levelId) + offset;
    const result = { id, z, minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
    if (!valid(result) || !Number.isFinite(z)) throw new Error(`Invalid Works support slab ${id}`);
    return result;
  };
  const galleryElevation = levelElevation("works-gallery");
  const midLanding = model.elements["forge-ramp-mid-landing"]?.kind === "slab" ? supportRect("forge-ramp-mid-landing") : null;
  const gallerySupports = ["forge-ramp-top-landing", "forge-gallery-walkway", "pulpit-floor"]
    .filter((id) => model.elements[id]?.kind === "slab")
    .map(supportRect);
  if (gallerySupports.length !== 3) throw new Error("Works gallery approach is missing a support slab");
  return { ramp, haulRamp: haulRampProfile(model), gallerySupports, midLanding, galleryElevation };
}

/** Read the loaded haul road's centerline and 2% crossfall from its native TIN. */
function haulRampProfile(model: ModelState): RampSurface | undefined {
  const element = model.elements[HAUL_RAMP.surfaceId];
  if (!element) return undefined;
  const decoded = decodeGradingRecord(element);
  if (!decoded.ok || decoded.surface.points.length < 4 || decoded.surface.faces.length < 2)
    throw new Error(`Cannot use Works haul ramp: ${decoded.ok ? "TIN is incomplete" : decoded.reason}`);
  if (decoded.surface.name !== HAUL_RAMP.surfaceName || decoded.surface.role !== "proposed")
    throw new Error(`Works haul ramp ${HAUL_RAMP.surfaceId} has unexpected name or role`);

  const grouped = new Map<number, { x: number; z: number }[]>();
  for (const point of decoded.surface.points) {
    const x = to(point.easting, "mm"), y = to(point.northing, "mm"), z = to(point.elevation, "mm");
    if (!finite(x, y, z)) throw new Error("Works haul ramp contains a non-finite point");
    const row = grouped.get(y) ?? [];
    row.push({ x, z });
    grouped.set(y, row);
  }
  const rows = [...grouped.entries()].sort((a, b) => a[0] - b[0]).map(([y, points]) => {
    const atX = (x: number) => points.find((point) => Math.abs(point.x - x) <= 1e-6);
    const center = atX(HAUL_RAMP.centerXmm);
    const west = atX(HAUL_RAMP.deckBoundsMm.minX);
    const east = atX(HAUL_RAMP.deckBoundsMm.maxX);
    if (!center || !west || !east) throw new Error(`Works haul ramp cross-section at ${y} mm is incomplete`);
    const westExpected = center.z + (HAUL_RAMP.centerXmm - HAUL_RAMP.deckBoundsMm.minX) * HAUL_RAMP.crossfallPct / 100;
    const eastExpected = center.z - (HAUL_RAMP.deckBoundsMm.maxX - HAUL_RAMP.centerXmm) * HAUL_RAMP.crossfallPct / 100;
    if (Math.abs(west.z - westExpected) > 1 || Math.abs(east.z - eastExpected) > 1)
      throw new Error(`Works haul ramp crossfall differs from its ${HAUL_RAMP.crossfallPct}% profile at ${y} mm`);
    return { y, z: center.z };
  });
  if (rows.length < 2) throw new Error("Works haul ramp has no usable profile rows");

  const profile = { minX: HAUL_RAMP.deckBoundsMm.minX, maxX: HAUL_RAMP.deckBoundsMm.maxX,
    centerX: HAUL_RAMP.centerXmm, crossfallPct: HAUL_RAMP.crossfallPct, rows };
  for (const [, y] of HAUL_RAMP.centerlineMm) {
    const z = rampHeight(profile, HAUL_RAMP.centerXmm, y);
    if (z === null || Math.abs(z) > 1e-6) throw new Error(`Works haul road endpoint at ${y} mm is not on yard grade`);
  }
  return profile;
}

function rectFromSlab(model: ModelState, id: string): SpatialAabb {
  const slab = model.elements[id];
  if (slab?.kind !== "slab" || slab.placement?.kind !== "area" || !slab.placement.outline.length)
    throw new Error(`Works channel support slab ${id} is unavailable`);
  const xs = slab.placement.outline.map((point) => point.x), ys = slab.placement.outline.map((point) => point.y);
  const result = { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  if (!valid(result)) throw new Error(`Works channel support slab ${id} has invalid bounds`);
  return result;
}

function subtractRect(rectangle: SpatialAabb, cut: SpatialAabb): SpatialAabb[] {
  const minX = Math.max(rectangle.minX, cut.minX), maxX = Math.min(rectangle.maxX, cut.maxX);
  const minY = Math.max(rectangle.minY, cut.minY), maxY = Math.min(rectangle.maxY, cut.maxY);
  if (minX >= maxX || minY >= maxY) return [rectangle];
  return [
    { minX: rectangle.minX, minY: rectangle.minY, maxX: minX, maxY: rectangle.maxY },
    { minX: maxX, minY: rectangle.minY, maxX: rectangle.maxX, maxY: rectangle.maxY },
    { minX, minY: rectangle.minY, maxX, maxY: minY },
    { minX, minY: maxY, maxX, maxY: rectangle.maxY },
  ].filter((piece) => piece.minX < piece.maxX && piece.minY < piece.maxY);
}

function gameBounds(): readonly PathObstacle[] {
  const x = worksMap.boundsM.x.map((value) => value * MM) as [number, number];
  const y = worksMap.boundsM.y.map((value) => value * MM) as [number, number];
  const outside = 10_000, z: readonly [number, number] = [-10_000, worksMap.boundsM.z[1] * MM + 10_000];
  return [
    { id: "works-game-boundary/west", kind: "box", x: [x[0] - outside, x[0]], y: [y[0] - outside, y[1] + outside], z, grade: "outer" },
    { id: "works-game-boundary/east", kind: "box", x: [x[1], x[1] + outside], y: [y[0] - outside, y[1] + outside], z, grade: "outer" },
    { id: "works-game-boundary/south", kind: "box", x: [x[0], x[1]], y: [y[0] - outside, y[0]], z, grade: "outer" },
    { id: "works-game-boundary/north", kind: "box", x: [x[0], x[1]], y: [y[1], y[1] + outside], z, grade: "outer" },
  ];
}

function waterBase(model: ModelState): { bounds: SpatialAabb; z: readonly [number, number]; causeway: SpatialAabb; bridge: SpatialAabb } {
  const bed = model.elements["bed-invert"];
  if (bed?.kind !== "slab" || bed.placement?.kind !== "area") throw new Error("Works water gate needs the native bed-invert slab");
  const bounds = rectFromSlab(model, "bed-invert");
  const level = model.elements[bed.placement.levelId];
  if (level?.kind !== "level") throw new Error("Works water gate cannot read the channel bed level");
  const thickness = bed.thickness;
  const top = worksMap.ground.yardElevationM * MM;
  const causeway = rectFromSlab(model, "fixed-causeway");
  const [bx0, by0, bx1, by1] = worksMap.slots.bridge.rectM.map((value) => value * MM) as [number, number, number, number];
  return { bounds, z: [level.elevationMm - thickness, top + 100], causeway,
    bridge: { minX: bx0, minY: by0, maxX: bx1, maxY: by1 } };
}

function waterObstacles(water: ReturnType<typeof waterBase>, bridgeRaised: boolean): readonly PathObstacle[] {
  let openWater: SpatialAabb[] = [water.bounds];
  openWater = openWater.flatMap((piece) => subtractRect(piece, water.causeway));
  if (!bridgeRaised) openWater = openWater.flatMap((piece) => subtractRect(piece, water.bridge));
  return openWater.filter(valid).map((bounds, index) => ({
    id: `works-game-water/${bridgeRaised ? "bridge-raised" : "open-channel"}/${index}`,
    kind: "box", x: [bounds.minX, bounds.maxX], y: [bounds.minY, bounds.maxY], z: water.z, grade: "outer",
  }));
}

/** Entire course, including the channel cut-outs. A gate sweep spans many spatial cells. */
export function courseObstacles(base:ModelState){
 return [...createWorksDrive(base).report.obstacles,...gameBounds(),...waterObstacles(waterBase(base),false)];
}
function bridgeRaised(match: Match): boolean {
  const bridge = match.mech.get(BRIDGE_ID);
  // Close the crossing as soon as a raise is commanded, and keep it closed
  // while the deck is in transit. Missing mechanism state fails closed.
  if (!bridge || match.model.elements[BRIDGE_ID]?.kind !== "part") return true;
  return Math.abs(bridge.value) > 1e-6 || bridge.target > 1e-6;
}

const elevationByCrew = new WeakMap<CrewState, WorksElevationProfile>();
const lastUpperSupport = new WeakMap<CrewState, CrewState["pose"]>();
let latestProfile: WorksElevationProfile | undefined;

function onRect(bounds: SpatialAabb, x: number, y: number) {
  return x >= bounds.minX - 1e-6 && x <= bounds.maxX + 1e-6 && y >= bounds.minY - 1e-6 && y <= bounds.maxY + 1e-6;
}

function rampHeight(ramp: RampSurface, x: number, y: number): number | null {
  if (x < ramp.minX - 1e-6 || x > ramp.maxX + 1e-6 || y < ramp.rows[0]!.y - 1e-6 || y > ramp.rows.at(-1)!.y + 1e-6) return null;
  for (let index = 1; index < ramp.rows.length; index++) {
    const a = ramp.rows[index - 1]!, b = ramp.rows[index]!;
    if (y <= b.y) {
      const fraction = b.y === a.y ? 0 : (y - a.y) / (b.y - a.y);
      const centerline = a.z + (b.z - a.z) * fraction;
      return centerline + (ramp.centerX !== undefined && ramp.crossfallPct !== undefined
        ? (ramp.centerX - x) * ramp.crossfallPct / 100
        : 0);
    }
  }
  const last = ramp.rows.at(-1)!.z;
  return last + (ramp.centerX !== undefined && ramp.crossfallPct !== undefined
    ? (ramp.centerX - x) * ramp.crossfallPct / 100
    : 0);
}

function isFoot(c: CrewState) { return c.def.type === "walker" || c.def.type === "chair"; }

/** Apply the actual Works Forge TIN elevation to a walker/chair after its
 * accepted horizontal step. The 1:12 ramp remains a provisional game rule. */
export function worksElevation(c: CrewState): void {
  const profile = elevationByCrew.get(c) ?? latestProfile;
  if (!profile) return;
  const { x, y } = c.pose;
  const haulZ = profile.haulRamp ? rampHeight(profile.haulRamp, x, y) : null;
  if (haulZ !== null) {
    c.pose.z = Math.round(haulZ * 1e6) / 1e6;
    return;
  }
  if (!isFoot(c)) return;
  const rampZ = rampHeight(profile.ramp, x, y);
  if (rampZ !== null) {
    c.pose.z = Math.round(rampZ * 1e6) / 1e6;
    c.pose.level = rampZ >= profile.galleryElevation - 1e-6 ? "works-gallery" : "works-yard";
    if (c.pose.level === "works-gallery") lastUpperSupport.set(c, { ...c.pose });
    return;
  }
  const upper = profile.gallerySupports.find((support) => onRect(support, x, y));
  if (upper) {
    c.pose.z = upper.z;
    c.pose.level = "works-gallery";
    lastUpperSupport.set(c, { ...c.pose });
    return;
  }
  if (profile.midLanding && onRect(profile.midLanding, x, y)) {
    c.pose.z = profile.midLanding.z;
    c.pose.level = "works-yard";
    return;
  }
  if (c.pose.level === "works-gallery") {
    const last = lastUpperSupport.get(c);
    if (last) {
      c.pose = { ...last };
      c.v = 0;
    }
  }
}

export interface WorksDriveWorld {
  readonly report: WorksObstacleSnapshot & { readonly waterCutoutCount: number; readonly bridgeSlotM: readonly number[] };
  obstaclesFor(match: Match, crew: CrewState, live: readonly PathObstacle[]): readonly PathObstacle[];
}

/** Build one local static index from the read-only W2B Works model. The fast
 * index never decides movement; it only trims the 729-record scene around the
 * complete rig envelope. referee.drive performs the per-step v4 swept filter
 * and checks every candidate, including live machinery. */
export function createWorksDrive(base: ModelState): WorksDriveWorld {
  const snapshot = worksObstacleSnapshot(base);
  const grid = new WorksStaticGrid(snapshot.obstacles);
  const profile = rampProfile(base);
  latestProfile = profile;
  const water = waterBase(base);
  const bounds = gameBounds();
  const report = {
    ...snapshot,
    waterCutoutCount: 1 + Number(worksMap.slots.bridge.downOnly.length > 0),
    bridgeSlotM: worksMap.slots.bridge.rectM,
  };

  return {
    report,
    obstaclesFor(match, crew, live) {
      elevationByCrew.set(crew, profile);
      const travelMargin = Math.max(1000, (Number.isFinite(crew.def.maxSpeed) ? Math.abs(crew.def.maxSpeed) / 60 : 0) + 1);
      const poseBounds = sweptPathBounds(crew.def, { x: crew.pose.x, y: crew.pose.y, headingDeg: crew.pose.h }, [], travelMargin);
      const staticNearby = grid.near(poseBounds);
      const bridgeWater = waterObstacles(water, bridgeRaised(match));
      const guards = filterObstaclesByBounds([...bounds, ...bridgeWater], poseBounds ?? {
        minX: -Infinity, minY: -Infinity, maxX: Infinity, maxY: Infinity,
      });
      // Current mechanisms are appended every query. They are never stored in
      // the static grid, so moving equipment cannot leave stale cell entries.
      return [...staticNearby, ...guards, ...live];
    },
  };
}

const sightCache = new WeakMap<ModelState, ReturnType<typeof spatialOcclusionOf>>();
export function worksSight(model: ModelState, a: Point, b: Point): number {
  let sight = sightCache.get(model);
  if (!sight) {
    sight = spatialOcclusionOf(model);
    sightCache.set(model, sight);
  }
  return sight.rayTransmittance(a.x, a.y, a.z, b.x, b.y, b.z);
}
