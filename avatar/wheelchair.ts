// Right of Way · crew avatar · rung A3: the wheelchair referee.
//
// A wheelchair user's movement is refereed by Mutiny's own swept-path checker (bim-lint geometry/swept-path.ts,
// checkSweptPath), the same certified call the game already makes for its machines, not by the walk controller's
// ray probes. This module is pure (no Node-only APIs): the game can import it in the browser.
//
//   chairVehicle()            the chair + seated occupant as a swept-path Vehicle (mm), from wheelchair.json
//   chairObstacles(world)     plan boxes for the checker, built from a MutinyBIM model (or plain data), opening-aware:
//                             walls split around openings, personnel doors as two jambs + a leaf open at 90° + stops
//   chairScene(world)         the same boxes plus each door's clear width, measured from those boxes
//   chairStep(pose, move, obs) one certified player step (a roll, a spin on the spot, or an arc): clear / blocked + first contact
//   accessibilityFindings(r)  a small list the garage can display (finding, where, rule, label)
//
// Labels, as everywhere in Right of Way: certified (a checkSweptPath result), sampled (a search over spots or
// strategies), game rule (a gameplay or modelling choice), read (from a standard or a source file, with where).
//
// Why the checker fits a chair (read: swept-path.ts:4-7). Its single-track model turns every arc about a centre on the
// REAR-axle line. A manual chair is a differential drive: it turns about a point on its DRIVE-wheel axle line, at any
// radius down to zero. So the body frame's origin is the drive-axle midpoint and the "front axle" is the caster line
// (wheelbase 430). The checker bounds the radius by wheelbase / tan(lock); at 89.5° that is 3.75 mm, so a spin on the
// spot is sent as an arc of SPIN_RADIUS_MM (the axle midpoint runs a 5 mm circle, within 10 mm of a true pivot).
// Not modelled (listed, not hidden): caster swivel as motion (the casters flip when you reverse and trail sideways in a
// spin), push-rim reach while pushing, tipping, slopes and cross-slopes. chairVehicle({ casterSwing: true }) adds a
// conservative floor-level box that holds every caster position.
import type { BimElement, ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { asStair, stairGeometry } from "../../../moves-answer/packages/bim-pack-architecture/src/index";
import { checkSweptPath, type PathObstacle, type PathResult, type PathSegment, type Vehicle, type VehicleLayer } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import CHAIR from "./wheelchair.json";

// ------------------------------------------------------------------ the vehicle
/** The A-lane's six referee layers (mm, body frame: origin at the drive-axle midpoint on the floor, x forward, y left,
 * z up). The occupant layers and the drive-wheel layer are wheelchair.json's numbers; the frame and footplate layers are
 * padded around the JSON's parts (see layerAudit()). */
export const CHAIR_LAYERS: readonly VehicleLayer[] = [
  { id: "chair · drive wheels and push rims", x: [-305, 305], y: [-310, 310], z: [0, 610] },
  { id: "chair · frame, seat and casters", x: [-120, 510], y: [-245, 245], z: [0, 920] },
  { id: "chair · footplate", x: [480, 680], y: [-180, 180], z: [60, 160] },
  { id: "occupant · torso, arms and head", x: [-60, 300], y: [-250, 250], z: [490, 1370] },
  { id: "occupant · hands on the push rims", x: [-150, 250], y: [-340, 340], z: [350, 800] },
  { id: "occupant · knees and feet", x: [300, 720], y: [-220, 220], z: [60, 620] },
];
/** Every position a swivel caster can take (swivel axis at casterX, ±casterY; reach = trail + wheel radius), as one
 * conservative box at floor level. Off by default: the brief's six layers are the referee. */
export function casterSwingLayer(): VehicleLayer {
  const c = CHAIR.chair, reach = c.casterTrail + c.casterDiameter / 2;
  return { id: "chair · caster swing (conservative)", x: [c.casterX - reach, c.casterX + reach], y: [-(c.casterY + reach), c.casterY + reach], z: [0, c.casterDiameter] };
}
/** The chair as a swept-path Vehicle, mm. wheelbase and lock from wheelchair.json steering; track = 2 × driveWheelY. */
export function chairVehicle(opts: { casterSwing?: boolean } = {}): Vehicle {
  return {
    wheelbase: CHAIR.steering.wheelbase,
    track: 2 * CHAIR.chair.driveWheelY,
    maxSteerDeg: CHAIR.steering.maxSteerDeg,
    layers: opts.casterSwing ? [...CHAIR_LAYERS, casterSwingLayer()] : CHAIR_LAYERS,
  };
}
/** A spin on the spot is an arc of this radius (game rule: the checker accepts radii above wheelbase / tan(lock) = 3.75 mm). */
export const SPIN_RADIUS_MM = 5;
/** The farthest any layer reaches from the drive-axle midpoint, mm: half the chair's own spin circle. */
export function chairReach(v: Vehicle = chairVehicle()): number {
  let r = 0;
  for (const l of v.layers) for (const x of l.x) for (const y of l.y) r = Math.max(r, Math.hypot(x, y));
  return r;
}

/** Each JSON part that a layer is meant to bound, and whether it does (a check, not a fix). */
export function layerAudit(): { part: string; json: string; layer: string; inside: boolean; note: string }[] {
  const c = CHAIR.chair, o = CHAIR.occupant, L = (id: string) => CHAIR_LAYERS.find((l) => l.id.startsWith(id))!;
  const within = (l: VehicleLayer, x: [number, number], y: [number, number], z: [number, number]) =>
    x[0] >= l.x[0] && x[1] <= l.x[1] && y[0] >= l.y[0] && y[1] <= l.y[1] && z[0] >= l.z[0] && z[1] <= l.z[1];
  const casterFwd = c.casterX + c.casterTrail + c.casterDiameter / 2;
  const rows: [string, string, VehicleLayer, [number, number], [number, number], [number, number], string][] = [
    ["drive wheels", `x ±${c.driveWheelDiameter / 2}, y ±${c.overallHalfWidth}, z 0..${c.driveWheelDiameter}`, L("chair · drive"), [-c.driveWheelDiameter / 2, c.driveWheelDiameter / 2], [-c.overallHalfWidth, c.overallHalfWidth], [0, c.driveWheelDiameter], ""],
    ["push handles", `x ${c.pushHandleX}, z ${c.pushHandleZ}`, L("chair · frame"), [c.pushHandleX, c.pushHandleX], [-c.seatHalfWidth, c.seatHalfWidth], [c.pushHandleZ, c.pushHandleZ], "handles sit behind the frame layer's rear face"],
    ["backrest", `x ${c.backrestX.join("..")}, top ${c.backrestTop}`, L("chair · frame"), c.backrestX as [number, number], [-c.seatHalfWidth, c.seatHalfWidth], [c.seatHeight, c.backrestTop], ""],
    ["casters trailing (rolling forward)", `x ${c.casterX - c.casterTrail - c.casterDiameter / 2}..${c.casterX}, y ±${c.casterY}`, L("chair · frame"), [c.casterX - c.casterTrail - c.casterDiameter / 2, c.casterX], [-c.casterY, c.casterY], [0, c.casterDiameter], ""],
    ["casters flipped (after reversing)", `x ${c.casterX}..${casterFwd}, y ±${c.casterY}`, L("chair · frame"), [c.casterX, casterFwd], [-c.casterY, c.casterY], [0, c.casterDiameter], "a flipped caster leads the frame layer; the footplate and knees layers cover it only from z 60 up"],
    ["casters swung sideways (spinning)", `x ${c.casterX}±${c.casterTrail + c.casterDiameter / 2}, |y| up to ${c.casterY + c.casterTrail + c.casterDiameter / 2}`, L("chair · frame"), [c.casterX - 60, c.casterX + 60], [-(c.casterY + c.casterTrail + c.casterDiameter / 2), c.casterY + c.casterTrail + c.casterDiameter / 2], [0, c.casterDiameter], "no layer covers x > 305 beyond |y| 245 at floor level; inside the spin circle, so spin verdicts hold"],
    ["footplate", `x ${c.footplateX.join("..")}, y ±${c.footplateHalfWidth}, z ${c.footplateZ.join("..")}`, L("chair · footplate"), c.footplateX as [number, number], [-c.footplateHalfWidth, c.footplateHalfWidth], c.footplateZ as [number, number], ""],
    ["torso, arms, head", `x ${o.torsoX.join("..")}, y ±${o.torsoHalfWidth}, top ${o.headTop}`, L("occupant · torso"), o.torsoX as [number, number], [-o.torsoHalfWidth, o.torsoHalfWidth], [c.seatHeight, o.headTop], ""],
    ["hands on the push rims", `x ${o.handsX.join("..")}, y ±${o.handsHalfWidth}, z ${o.handsZ.join("..")}`, L("occupant · hands"), o.handsX as [number, number], [-o.handsHalfWidth, o.handsHalfWidth], o.handsZ as [number, number], ""],
    ["knees and feet", `x ${o.kneesFeetX.join("..")}, y ±${o.kneesFeetHalfWidth}, z ${o.kneesFeetZ.join("..")}`, L("occupant · knees"), o.kneesFeetX as [number, number], [-o.kneesFeetHalfWidth, o.kneesFeetHalfWidth], o.kneesFeetZ as [number, number], ""],
  ];
  return rows.map(([part, json, l, x, y, z, note]) => { const inside = within(l, x, y, z); return { part, json, layer: l.id, inside, note: inside ? "" : note }; });
}

// ------------------------------------------------------------------ the world, as plain data
export interface Vec { readonly x: number; readonly y: number }
export interface ChairWall { readonly id: string; readonly label?: string; readonly start: Vec; readonly end: Vec; readonly thickness: number; readonly height: number }
export interface ChairOpening {
  readonly id: string; readonly mark: string; readonly type: string; readonly hostId: string;
  /** Centre distance from the host wall's start (the kernel's Opening.offset). */
  readonly offset: number; readonly width: number; readonly height: number;
  /** Sill above the floor; absent: the kernel's rule (window 900, door 0; read spatial-occlusion.ts:586-591). */
  readonly sill?: number;
}
/** Casework and furniture: a plan rectangle (centre, size before rotation) with a height (the kernel's Component has none). */
export interface ChairFixture { readonly id: string; readonly label: string; readonly position: Vec; readonly size: Vec; readonly rotationDeg: number; readonly bottom?: number; readonly height: number }
/** A straight stair as PLAIN DATA: the kernel has no stair kind (KNOWN_COMPONENT_CATEGORIES). The first riser stands on
 * `foot` (the centre of its bottom edge); the flight climbs along ascentDeg. */
export interface ChairStair { readonly id: string; readonly label: string; readonly foot: Vec; readonly ascentDeg: number; readonly width: number; readonly risers: number; readonly riserMm: number; readonly treadMm: number }
export interface ChairWorld { readonly walls: readonly ChairWall[]; readonly openings: readonly ChairOpening[]; readonly fixtures: readonly ChairFixture[]; readonly stairs: readonly ChairStair[]; readonly floorZ?: number }

/** How a personnel door hangs (the kernel's Opening carries none of this: game rule defaults). */
export interface DoorDetail {
  /** Which jamb the hinges are on, along the host wall's start → end. */
  readonly hinge: "start" | "end";
  /** Which side of the host wall the leaf swings to (left or right of start → end). */
  readonly swing: "left" | "right";
  readonly leafThickness: number; readonly stop: number; readonly jamb: number;
}
export const DOOR_DEFAULTS: DoorDetail = { hinge: "start", swing: "left", leafThickness: 45, stop: 15, jamb: 50 };
export interface SceneOptions {
  /** Per door, by mark or id. */
  readonly doors?: Readonly<Record<string, Partial<DoorDetail>>>;
  /** A door this wide or narrower is a personnel door (leaf + stops); wider is an open bay (jambs only). Game rule. */
  readonly personnelDoorMaxMm?: number;
  /** A level change this small is rolled over (ADA 2010 404.2.5 thresholds 13 mm max; read 17 Dec, wheelchair.json basis). */
  readonly thresholdMaxMm?: number;
}

// ------------------------------------------------------------------ from a MutinyBIM model
/** Casework heights by type name (the kernel's Component has a plan size only). Game rule, rough. */
export const FIXTURE_HEIGHTS: Readonly<Record<string, number>> = { "Crew lockers": 1900, "Crew bench": 480 };
export const FIXTURE_HEIGHT_DEFAULT = 900;
type El = { id: string; kind: string; partition?: { level?: string } } & Record<string, unknown>;
/** The plain world of one level of a model: walls, the openings on them, casework (kernel elements), plus plain-data stairs. */
export function worldFromModel(model: ModelState, levelId: string, extra: { stairs?: readonly ChairStair[]; fixtureHeights?: Readonly<Record<string, number>> } = {}): ChairWorld {
  const els = Object.values(model.elements) as unknown as El[];
  const level = model.elements[levelId as keyof typeof model.elements] as unknown as El | undefined;
  if (!level || level.kind !== "level") throw new Error(`worldFromModel: ${levelId} is not a level`);
  const name = level["name"] as string, floorZ = Number((level as Record<string, unknown>)["elevationMm"] ?? 0);
  const on = (e: El) => e.partition?.level === name || e["levelId"] === levelId ||
    ((e["placement"] as { levelId?: string } | undefined)?.levelId === levelId);
  const walls: ChairWall[] = [], openings: ChairOpening[] = [], fixtures: ChairFixture[] = [];
  const heights = { ...FIXTURE_HEIGHTS, ...(extra.fixtureHeights ?? {}) };
  for (const e of els) if (e.kind === "wall" && on(e)) walls.push({ id: e.id, label: (e["wallType"] as string) || e.id, start: e["start"] as Vec, end: e["end"] as Vec, thickness: e["thickness"] as number, height: e["height"] as number });
  const ids = new Set(walls.map((w) => w.id));
  for (const e of els) if (e.kind === "opening" && ids.has(e["hostId"] as string)) {
    const sill = (e["values"] as Record<string, unknown> | undefined)?.["opening.sill_mm"];
    openings.push({ id: e.id, mark: (e["mark"] as string) || e.id, type: e["openingType"] as string, hostId: e["hostId"] as string, offset: e["offset"] as number, width: e["width"] as number, height: e["height"] as number, ...(typeof sill === "number" ? { sill } : {}) });
  }
  for (const e of els) if (e.kind === "component" && on(e) && (e["category"] === "casework" || e["category"] === "furniture")) {
    const t = (e["typeName"] as string) || e.id;
    fixtures.push({ id: e.id, label: t, position: e["position"] as Vec, size: e["size"] as Vec, rotationDeg: (e["rotationDeg"] as number) ?? 0, height: heights[t] ?? FIXTURE_HEIGHT_DEFAULT });
  }
  // Native R1 shed fitout uses place_part box geometry, not architecture components.
  // Read each authored box in its part frame; no label-derived dimensions or proxy guesses.
  for (const e of els) if (e.kind === "part" && on(e)) {
    const typeId = e["typeId"] as string, type = model.elements[typeId] as unknown as El | undefined;
    const definition = type?.["definition"] as { geometry?: readonly Record<string, unknown>[] } | undefined;
    const geometry = definition?.geometry;
    const position = e["position"] as Vec | undefined, rotationDeg = Number(e["rotationDeg"] ?? 0), offset = Number(e["offsetMm"] ?? 0);
    if (type?.kind !== "part_type" || !Array.isArray(geometry) || !geometry.length || !position ||
        ![position.x, position.y, rotationDeg, offset].every(Number.isFinite)) throw new Error(`worldFromModel: unsupported part ${e.id}`);
    const radians = rotationDeg * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
    for (const [index, body] of geometry.entries()) {
      const center = body["center"], size = body["size"];
      if (body["kind"] !== "box" || !Array.isArray(center) || center.length !== 3 || !center.every(Number.isFinite) ||
          !Array.isArray(size) || size.length !== 3 || !size.every(v => Number.isFinite(v) && v > 0))
        throw new Error(`worldFromModel: unsupported part geometry ${e.id}#${index}`);
      const [cx, cy, cz] = center as [number, number, number], [w, d, h] = size as [number, number, number];
      const id = geometry.length === 1 ? e.id : `${e.id}#${index}`;
      const label = (e["mark"] as string) || e.id;
      fixtures.push({ id, label, position: { x: position.x + cx * c - cy * s, y: position.y + cx * s + cy * c },
        size: { x: w, y: d }, rotationDeg, bottom: offset + cz - h / 2, height: offset + cz + h / 2 });
    }
  }
  const stairs: ChairStair[] = [...(extra.stairs ?? [])];
  for (const e of els) if (e.kind === "architecture.stair" && on(e)) {
    const stair = asStair(e as unknown as BimElement), geometry = stair ? stairGeometry(stair, model.elements) : null;
    if (!stair || !geometry || (stair.form ?? "straight") !== "straight" || stair.landingDepthMm)
      throw new Error(`worldFromModel: unsupported architecture stair ${e.id}`);
    stairs.push({ id: stair.id, label: `Stair ${stair.id}`, foot: stair.start,
      ascentDeg: Math.atan2(stair.end.y - stair.start.y, stair.end.x - stair.start.x) * 180 / Math.PI,
      width: stair.widthMm, risers: geometry.risers, riserMm: geometry.riserMm, treadMm: geometry.treadMm });
  }
  return { walls, openings, fixtures, stairs, floorZ };
}

// ------------------------------------------------------------------ the boxes
export interface DoorScene {
  readonly id: string; readonly mark: string; readonly width: number; readonly personnel: boolean; readonly detail: DoorDetail;
  /** Measured from the emitted boxes: the gap, along the wall, between the innermost hinge-side face (the open leaf)
   * and the innermost latch-side face (the stop), as ADA 404.2.3 measures it (door open 90°). */
  readonly clearWidth: number;
  /** The clear span's centre in plan and the direction straight through (unit, towards the swing side). */
  readonly centre: Vec; readonly through: Vec; readonly along: Vec;
  readonly obstacleIds: readonly string[];
}
export interface ChairScene { readonly obstacles: PathObstacle[]; readonly doors: DoorScene[]; readonly notes: string[] }

const EPS = 1e-9;
/** A box given in a frame (origin o, unit u along, n = u turned +90°) as a checker obstacle: axis-aligned when the frame is. */
function frameBox(id: string, o: Vec, u: Vec, u0: number, u1: number, v0: number, v1: number, z0: number, z1: number): PathObstacle {
  const n = { x: -u.y, y: u.x }, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, hu = (u1 - u0) / 2, hv = (v1 - v0) / 2;
  const cx = o.x + u.x * cu + n.x * cv, cy = o.y + u.y * cu + n.y * cv;
  if (Math.abs(u.y) < EPS) return { id, kind: "box", x: [cx - hu, cx + hu], y: [cy - hv, cy + hv], z: [z0, z1] };
  if (Math.abs(u.x) < EPS) return { id, kind: "box", x: [cx - hv, cx + hv], y: [cy - hu, cy + hu], z: [z0, z1] };
  return { id, kind: "box", x: [cx - hu, cx + hu], y: [cy - hv, cy + hv], z: [z0, z1], rotDeg: (Math.atan2(u.y, u.x) * 180) / Math.PI };
}
function onSegment(p: Vec, w: ChairWall): boolean {
  const dx = w.end.x - w.start.x, dy = w.end.y - w.start.y, L2 = dx * dx + dy * dy;
  const t = ((p.x - w.start.x) * dx + (p.y - w.start.y) * dy) / L2;
  if (t < -1e-6 || t > 1 + 1e-6) return false;
  return Math.hypot(w.start.x + t * dx - p.x, w.start.y + t * dy - p.y) < 1;
}
function isModel(x: ModelState | ChairWorld): x is ModelState { return (x as ModelState).elements !== undefined; }

/** Plan boxes for the checker and each door's measured clear width. A model is read on `levelId` (default: its first level). */
export function chairScene(input: ModelState | ChairWorld, opts: SceneOptions & { levelId?: string; stairs?: readonly ChairStair[] } = {}): ChairScene {
  let world: ChairWorld;
  if (isModel(input)) {
    const lv = opts.levelId ?? (Object.values(input.elements) as unknown as El[]).find((e) => e.kind === "level")?.id;
    if (!lv) throw new Error("chairScene: the model has no level");
    world = worldFromModel(input, lv, opts.stairs === undefined ? {} : { stairs: opts.stairs });
  } else world = input;
  const maxDoor = opts.personnelDoorMaxMm ?? 1220, thr = opts.thresholdMaxMm ?? 13;
  const out: PathObstacle[] = [], doors: DoorScene[] = [], notes: string[] = [];
  const ids = new Set<string>();
  const push = (o: PathObstacle) => { if (ids.has(o.id)) throw new Error(`chairScene: obstacle id ${o.id} repeats (the checker keys turned boxes by id)`); ids.add(o.id); out.push(o); };
  const label = (w: ChairWall) => w.label ?? w.id;
  // Readable ids: the wall's label, with its id added where a label repeats (as world.ts does).
  const named = new Map<string, number>();
  for (const w of world.walls) named.set(label(w), (named.get(label(w)) ?? 0) + 1);
  const wname = (w: ChairWall) => (named.get(label(w))! > 1 ? `${label(w)} [${w.id}]` : label(w));
  const openingName = new Map<string, number>();
  for (const op of world.openings) {
    const name = op.mark || op.id;
    openingName.set(name, (openingName.get(name) ?? 0) + 1);
  }
  const oname = (op: ChairOpening) => {
    const name = op.mark || op.id;
    return openingName.get(name)! > 1 ? `${name} [${op.id}]` : name;
  };

  for (const w of world.walls) {
    const dx = w.end.x - w.start.x, dy = w.end.y - w.start.y, L = Math.hypot(dx, dy);
    if (L < 1) continue;
    const u = { x: dx / L, y: dy / L }, t = w.thickness, H = w.height, nm = wname(w), floorZ = world.floorZ ?? 0;
    // Close corners: an end that meets another wall's centre line runs on by half a thickness (walls are authored
    // centre line to centre line; without this the outside corner is a t/2 notch). A free end stops where authored.
    const meets = (p: Vec) => world.walls.some((o) => o !== w && onSegment(p, o));
    const a0 = meets(w.start) ? -t / 2 : 0, a1 = meets(w.end) ? L + t / 2 : L;
    type Cut = { s0: number; s1: number; op: ChairOpening };
    const cuts: Cut[] = world.openings.filter((o) => o.hostId === w.id).map((op) => ({ s0: op.offset - op.width / 2, s1: op.offset + op.width / 2, op })).sort((p, q) => p.s0 - q.s0);
    let from = a0, piece = 0;
    const solid = (s0: number, s1: number) => { if (s1 - s0 > 0.5) push(frameBox(`${nm} · piece ${++piece}`, w.start, u, s0, s1, -t / 2, t / 2, floorZ, floorZ + H)); };
    for (const c of cuts) {
      const op = c.op, mk = oname(op), isDoor = op.type === "door";
      const det: DoorDetail = { ...DOOR_DEFAULTS, ...(opts.doors?.[op.mark] ?? opts.doors?.[op.id] ?? {}) };
      const personnel = isDoor && op.width <= maxDoor;
      const J = isDoor ? det.jamb : 0;
      solid(from, c.s0 - J);
      from = Math.max(from, c.s1 + J);
      if (!isDoor) {
        // A window (or any other opening): wall under the sill and over the head; the void between is open.
        const sill = op.sill ?? (op.type === "window" ? 900 : 0), head = Math.min(H, sill + op.height);
        if (sill > 0) push(frameBox(`${mk} · wall under the sill`, w.start, u, c.s0, c.s1, -t / 2, t / 2, floorZ, floorZ + sill));
        if (H - head > 0.5) push(frameBox(`${mk} · wall over the head`, w.start, u, c.s0, c.s1, -t / 2, t / 2, floorZ + head, floorZ + H));
        continue;
      }
      const dh = Math.min(H, op.height), myIds: string[] = [];
      const add = (o: PathObstacle) => { push(o); myIds.push(o.id); };
      // Jambs: the wall's last 50 mm each side of the void, named (the solid is the kernel's wall minus its void).
      const hingeAtStart = det.hinge === "start";
      const jambName = (atStart: boolean) => `${mk} · jamb (${personnel ? (atStart === hingeAtStart ? "hinge side" : "latch side") : atStart ? "start side" : "end side"})`;
      add(frameBox(jambName(true), w.start, u, c.s0 - J, c.s0, -t / 2, t / 2, floorZ, floorZ + dh));
      add(frameBox(jambName(false), w.start, u, c.s1, c.s1 + J, -t / 2, t / 2, floorZ, floorZ + dh));
      if (H - dh > 0.5) add(frameBox(`${mk} · wall over the head`, w.start, u, c.s0 - J, c.s1 + J, -t / 2, t / 2, floorZ + dh, floorZ + H));
      const sgn = det.swing === "left" ? 1 : -1;
      // v toward the swing side: the closed leaf sits flush with the swing-side face, the stops just behind it.
      const vb = (p: number, q: number): [number, number] => (sgn > 0 ? [p, q] : [-q, -p]);
      let hingeFace: number, latchFace: number;
      if (personnel) {
        const stopV = vb(t / 2 - det.leafThickness - 40, t / 2 - det.leafThickness);
        const hs = hingeAtStart ? [c.s0, c.s0 + det.stop] : [c.s1 - det.stop, c.s1];
        const ls = hingeAtStart ? [c.s1 - det.stop, c.s1] : [c.s0, c.s0 + det.stop];
        add(frameBox(`${mk} · stop (hinge side)`, w.start, u, hs[0]!, hs[1]!, stopV[0], stopV[1], floorZ, floorZ + dh));
        add(frameBox(`${mk} · stop (latch side)`, w.start, u, ls[0]!, ls[1]!, stopV[0], stopV[1], floorZ, floorZ + dh));
        // The leaf, open 90° on its hinges at the swing-side face: its thickness along the wall, its width out from it.
        const lu = hingeAtStart ? [c.s0, c.s0 + det.leafThickness] : [c.s1 - det.leafThickness, c.s1];
        const lv = vb(t / 2, t / 2 + op.width);
        add(frameBox(`${mk} · leaf (open 90°)`, w.start, u, lu[0]!, lu[1]!, lv[0], lv[1], floorZ + 10, floorZ + dh));
        // Measured from the boxes just made: the innermost face on each side of the void.
        hingeFace = hingeAtStart ? Math.max(hs[1]!, lu[1]!) : Math.min(hs[0]!, lu[0]!);
        latchFace = hingeAtStart ? ls[0]! : ls[1]!;
      } else { hingeFace = hingeAtStart ? c.s0 : c.s1; latchFace = hingeAtStart ? c.s1 : c.s0; }
      const clear = Math.abs(latchFace - hingeFace), mid = (hingeFace + latchFace) / 2;
      const n = { x: -u.y * sgn, y: u.x * sgn };
      doors.push({ id: op.id, mark: op.mark || op.id, width: op.width, personnel, detail: det, clearWidth: clear, centre: { x: w.start.x + u.x * mid, y: w.start.y + u.y * mid }, through: n, along: u, obstacleIds: myIds });
    }
    solid(from, a1);
  }
  for (const f of world.fixtures) {
    const a = (f.rotationDeg * Math.PI) / 180, u = { x: Math.cos(a), y: Math.sin(a) };
    const snapped = { x: Math.abs(u.x) < EPS ? 0 : Math.abs(u.y) < EPS ? Math.sign(u.x) : u.x, y: Math.abs(u.y) < EPS ? 0 : Math.abs(u.x) < EPS ? Math.sign(u.y) : u.y };
    push(frameBox(f.label === f.id ? f.id : `${f.label} [${f.id}]`, f.position, snapped, -f.size.x / 2, f.size.x / 2, -f.size.y / 2, f.size.y / 2,
      (world.floorZ ?? 0) + (f.bottom ?? 0), (world.floorZ ?? 0) + f.height));
  }
  for (const s of world.stairs) {
    const a = (s.ascentDeg * Math.PI) / 180, d = { x: Math.cos(a), y: Math.sin(a) }, run = (s.risers - 1) * s.treadMm;
    // Each riser k stands at (k-1)·tread along the flight; its block runs on to the top. A riser the chair can roll over
    // (≤ the threshold) is left out; every other is a wall to the chair from the floor up.
    if (s.riserMm <= thr) { notes.push(`${s.id}: risers of ${s.riserMm} mm are within the ${thr} mm threshold: rolled over`); continue; }
    // The top riser is the upper floor's edge: a 50 mm sliver stands in for it.
    for (let k = 1; k <= s.risers; k++) {
      const s0 = (k - 1) * s.treadMm, s1 = k < s.risers ? run : run + 50;
      const floorZ = world.floorZ ?? 0;
      push(frameBox(`${s.id} · riser ${k}${k === s.risers ? " (upper floor edge)" : ""}`, s.foot, { x: Math.abs(d.x) < EPS ? 0 : d.x, y: Math.abs(d.y) < EPS ? 0 : d.y }, s0, s1, -s.width / 2, s.width / 2, floorZ, floorZ + k * s.riserMm));
    }
  }
  return { obstacles: out, doors, notes };
}
/** The checker's obstacles for a chair on one level: walls split around openings, doors as jambs + leaf + stops. */
export function chairObstacles(input: ModelState | ChairWorld, opts: SceneOptions & { levelId?: string; stairs?: readonly ChairStair[] } = {}): PathObstacle[] {
  return chairScene(input, opts).obstacles;
}

// ------------------------------------------------------------------ one certified step
export interface ChairPose { readonly x: number; readonly y: number; readonly headingDeg: number }
export type ChairMove =
  /** Roll straight, mm (negative: backwards). */
  | { readonly kind: "roll"; readonly length: number }
  /** Spin on the spot, degrees (+ left, counter-clockwise): an arc of SPIN_RADIUS_MM. */
  | { readonly kind: "spin"; readonly deg: number }
  /** A turning roll: the drive-axle midpoint runs an arc of `radius` about a centre on the axle line (deg < 0: backwards). */
  | { readonly kind: "arc"; readonly radius: number; readonly side: "left" | "right"; readonly deg: number };
export function moveSegment(m: ChairMove, spinRadius = SPIN_RADIUS_MM): PathSegment {
  if (m.kind === "roll") return { kind: "straight", length: m.length };
  if (m.kind === "spin") return { kind: "arc", radius: spinRadius, side: m.deg >= 0 ? "left" : "right", deg: Math.abs(m.deg) };
  return { kind: "arc", radius: m.radius, side: m.side, deg: m.deg };
}
export function segmentLength(s: PathSegment): number {
  return s.kind === "arc" ? (s.radius * Math.abs(s.deg) * Math.PI) / 180 : Math.abs(s.length);
}
/** Float pose after the fraction f of a segment (the checker's own closed form, swept-path.ts motion()). */
export function poseAfter(p: ChairPose, s: PathSegment, f = 1): ChairPose {
  const h = (p.headingDeg * Math.PI) / 180;
  if (s.kind === "straight") { const d = s.length * f; return { x: p.x + d * Math.cos(h), y: p.y + d * Math.sin(h), headingDeg: p.headingDeg }; }
  if (s.kind !== "arc") throw new Error("poseAfter: clothoids are not chair moves");
  const side = s.side === "left" ? 1 : -1, dir = side * Math.sign(s.deg), h2 = h + (dir * Math.abs(s.deg) * f * Math.PI) / 180;
  return { x: p.x + side * s.radius * (Math.sin(h2) - Math.sin(h)), y: p.y + side * s.radius * (Math.cos(h) - Math.cos(h2)), headingDeg: p.headingDeg + dir * Math.abs(s.deg) * f };
}
/** Obstacles that could be reached on this move (a safe prefilter: chair reach + path length + 1 m against each box's circumscribed circle). */
export function nearObstacles(p: ChairPose, s: PathSegment, obstacles: readonly PathObstacle[], v: Vehicle = chairVehicle()): PathObstacle[] {
  const reach = chairReach(v) + segmentLength(s) + 1000;
  return obstacles.filter((o) => {
    if (o.kind === "post") return Math.hypot(o.at[0] - p.x, o.at[1] - p.y) - o.radius <= reach;
    const cx = (o.x[0] + o.x[1]) / 2, cy = (o.y[0] + o.y[1]) / 2, r = Math.hypot(o.x[1] - o.x[0], o.y[1] - o.y[0]) / 2;
    return Math.hypot(cx - p.x, cy - p.y) - r <= reach;
  });
}
/** Cut a route at route length s (mm): the prefix the chair has driven by then. */
export function routePrefix(segments: readonly PathSegment[], s: number): PathSegment[] {
  const out: PathSegment[] = [];
  let left = s;
  for (const g of segments) {
    const L = segmentLength(g);
    if (left >= L) { out.push(g); left -= L; continue; }
    if (left > 0) out.push(g.kind === "straight" ? { kind: "straight", length: Math.sign(g.length) * left } : g.kind === "arc" ? { ...g, deg: (g.deg * left) / L } : g);
    break;
  }
  return out;
}
export interface Touch { readonly at: number; readonly pairs: readonly { readonly layer: string; readonly obstacle: string; readonly lower: number }[] }
/** Where a route first touches, and what: the checker's firstContact is a WITNESSED contact pose (on a straight that is
 * often the segment's end, and between tied witnesses the first in layer order), so the first touch is found by
 * bisecting the route length for the longest prefix that is still Clear (a Clear prefix stays Clear when shortened),
 * then reading which pairs lose their clearance just past it. Certified at each step; the bisection is to `tol` mm. */
export function firstTouch(vehicle: Vehicle, start: ChairPose, segments: readonly PathSegment[], obstacles: readonly PathObstacle[], tol = 0.5): Touch | null {
  const total = segments.reduce((a, g) => a + segmentLength(g), 0);
  const run = (s: number) => checkSweptPath({ vehicle, start: { x: start.x, y: start.y, headingDeg: start.headingDeg }, segments: routePrefix(segments, s), obstacles });
  if (run(total).state === "clear") return null;
  let lo = 0, hi = total;
  if (run(0).state !== "clear") hi = 0;
  while (hi - lo > tol) { const mid = (lo + hi) / 2; if (run(mid).state === "clear") lo = mid; else hi = mid; }
  const r = run(Math.min(total, hi + tol));
  const pairs = r.segments.flatMap((g) => g.pairs).filter((p) => p.lower <= 0).map((p) => ({ layer: p.layer, obstacle: p.obstacle, lower: p.lower }));
  const seen = new Set<string>();
  return { at: hi, pairs: pairs.filter((p) => { const k = `${p.layer}|${p.obstacle}`; if (seen.has(k)) return false; seen.add(k); return true; }) };
}
export interface ChairStepResult {
  /** The checker's call on the whole move. */
  readonly state: PathResult["state"];
  /** The checker's witnessed contact (see firstTouch: not always the first pair to touch). */
  readonly firstContact: PathResult["firstContact"];
  /** With stopShort and a move that was cut: the pair with the least certified clearance just past where the chair stopped. */
  readonly touch?: { readonly layer: string; readonly obstacle: string; readonly lower: number };
  /** Where the chair ends: the whole move when it is Clear with the margin; else, with stopShort, the farthest part of it
   * the checker certifies Clear with the margin (bisected, as game.ts does for machines); else where it started. */
  readonly end: ChairPose;
  readonly travelled: number;
  /** The least certified clearance on the move and to what. */
  readonly nearest: { readonly obstacle: string; readonly lower: number } | null;
  readonly segment: PathSegment;
  readonly result: PathResult;
  readonly checks: number;
}
/** One player step for a wheelchair user, refereed by checkSweptPath (certified). */
export function chairStep(pose: ChairPose, move: ChairMove, obstacles: readonly PathObstacle[], opts: { vehicle?: Vehicle; margin?: number; stopShort?: boolean; spinRadius?: number } = {}): ChairStepResult {
  const v = opts.vehicle ?? chairVehicle(), margin = opts.margin ?? 0, seg = moveSegment(move, opts.spinRadius);
  const obs = nearObstacles(pose, seg, obstacles, v);
  const run = (s: PathSegment) => checkSweptPath({ vehicle: v, start: { x: pose.x, y: pose.y, headingDeg: pose.headingDeg }, segments: [s], obstacles: obs });
  const roomy = (r: PathResult) => r.state === "clear" && r.clearance.every((row) => row.lower >= margin);
  const result = run(seg);
  let checks = 1;
  const nearest = result.clearance.reduce<{ obstacle: string; lower: number } | null>((b, r) => (!b || r.lower < b.lower ? { obstacle: r.obstacle, lower: r.lower } : b), null);
  const base = { state: result.state, firstContact: result.firstContact, nearest, segment: seg, result };
  if (roomy(result)) return { ...base, end: poseAfter(pose, seg), travelled: 1, checks };
  if (!opts.stopShort) return { ...base, end: pose, travelled: 0, checks };
  const len = segmentLength(seg);
  const part = (f: number): PathSegment => (seg.kind === "straight" ? { kind: "straight", length: seg.length * f } : { ...(seg as Extract<PathSegment, { kind: "arc" }>), deg: (seg as Extract<PathSegment, { kind: "arc" }>).deg * f });
  const ok = (f: number) => { checks++; return roomy(run(part(f))); };
  let lo = 0, hi = result.firstContact ? Math.min(1, result.firstContact.at / len) : 1;
  if (hi * len >= 1 && ok(hi)) lo = hi;
  else for (let k = 0; k < 10 && (hi - lo) * len > 1; k++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
  const past = run(part(Math.min(1, hi))); checks++;
  const tp = past.segments.flatMap((g) => g.pairs).reduce<{ layer: string; obstacle: string; lower: number } | null>((b, p) => (!b || p.lower < b.lower ? { layer: p.layer, obstacle: p.obstacle, lower: p.lower } : b), null);
  return { ...base, ...(tp ? { touch: tp } : {}), end: lo > 0 ? poseAfter(pose, seg, lo) : pose, travelled: lo, checks };
}

// ------------------------------------------------------------------ findings for the garage
export type Label = "certified" | "sampled" | "game rule" | "read";
export interface Finding { readonly finding: string; readonly where: string; readonly rule: string; readonly label: Label | `${Label} + ${Label}` }
export interface RouteOutcome { readonly route: string; readonly where: string; readonly state: PathResult["state"]; readonly firstContact: PathResult["firstContact"]; readonly label: string; readonly rule?: string }
export interface DoorCheck { readonly mark: string; readonly where: string; readonly clearWidth: number; readonly minimum: number; readonly rule: string }
/** A small list the garage can show: every failed door width and every route the chair could not make. */
export function accessibilityFindings(r: { routes?: readonly RouteOutcome[]; doors?: readonly DoorCheck[]; turning?: { where: string; fits: number; spin360?: number; of: number; adaFits: number; rule: string } }): Finding[] {
  const out: Finding[] = [];
  for (const d of r.doors ?? []) out.push({
    finding: d.clearWidth >= d.minimum ? `${d.mark} clear width ${d.clearWidth.toFixed(0)} mm meets ${d.minimum} mm` : `${d.mark} clear width ${d.clearWidth.toFixed(0)} mm is under ${d.minimum} mm (short by ${(d.minimum - d.clearWidth).toFixed(0)} mm)`,
    where: d.where, rule: d.rule, label: "read",
  });
  for (const x of r.routes ?? []) if (x.state !== "clear") out.push({
    finding: `${x.route}: ${x.state === "blocked" ? "Blocked" : "Not proven"}${x.firstContact ? `, first contact ${x.firstContact.layer} on ${x.firstContact.obstacle}` : ""}`,
    where: x.where, rule: x.rule ?? "swept path (checkSweptPath)", label: (x.label as Finding["label"]) ?? "certified",
  });
  if (r.turning) out.push({
    finding: `a 180° turn-around on the spot fits at ${r.turning.fits} of ${r.turning.of} sampled spots${r.turning.spin360 !== undefined ? ` (a full spin at ${r.turning.spin360})` : ""}; a 1525 mm circle fits at ${r.turning.adaFits}`,
    where: r.turning.where, rule: r.turning.rule, label: "certified + sampled",
  });
  return out;
}
