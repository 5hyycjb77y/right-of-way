// Right of Way · rung A3 check (Node): a wheelchair user's routes through the test model, each refereed by
// checkSweptPath. Writes avatar/checks/a3-routes.json and avatar/checks/a3-routes.md.
//
// Labels: certified (a checkSweptPath result), sampled (a search over spots or strategies), game rule (a gameplay or
// modelling choice), read (from a standard or a source file).
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { checkSweptPath, minRadius, type PathObstacle, type PathResult, type PathSegment, type Vehicle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { hostVoidsOf, type ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { obstaclesFromModel } from "../world";
import {
  SPIN_RADIUS_MM, accessibilityFindings, chairReach, chairScene, chairStep, chairVehicle, firstTouch, layerAudit, nearObstacles,
  type ChairPose, type ChairScene, type DoorScene, type RouteOutcome, type Touch,
} from "../avatar/wheelchair";
import { buildA3Model, DOORS, G0, ST1, WALL_T } from "./a3-model";

const OUT = process.argv[2] ?? join(__dirname, "..", "..", "avatar", "checks");
const T0 = performance.now();
let CHECKS = 0;
const V = chairVehicle();
const check = (vehicle: Vehicle, start: ChairPose, segments: readonly PathSegment[], obstacles: readonly PathObstacle[]): PathResult => {
  CHECKS++;
  return checkSweptPath({ vehicle, start: { x: start.x, y: start.y, headingDeg: start.headingDeg }, segments, obstacles });
};
const r1 = (x: number) => Math.round(x * 10) / 10;
const ADA_TURN = 1525, ADA_DOOR = 815, THRESHOLD = 13;
const READ_TURN = "ADA 2010 304.3.1 turning space, 1525 mm circle (read 17 Dec, wheelchair.json basis)";
const READ_DOOR = "ADA 2010 404.2.3 door clear width 815 mm min (read 17 Dec, wheelchair.json basis)";
const READ_THRESH = "ADA 2010 404.2.5 thresholds 13 mm max (read 17 Dec, wheelchair.json basis)";

// ------------------------------------------------------------------ the model and its obstacles
const model = buildA3Model();
const scene = chairScene(model, { levelId: G0, doors: DOORS, stairs: [ST1] });
const OBS = scene.obstacles;
const door = (sc: ChairScene, mark: string) => sc.doors.find((d) => d.mark === mark)!;
const D1 = door(scene, "D1");

// Cross-check the opening-aware split against the kernel's own voids (hostVoidsOf: along-host span, ran).
const voidCheck = (["crew-s", "corr-e", "crew-w"] as const).map((host) => {
  const v = hostVoidsOf(model.elements, host).map((h) => { const xs = h.profile.map((p) => p.x), ys = h.profile.map((p) => p.y); return { a: Math.min(...xs), b: Math.max(...xs), lo: Math.min(...ys), hi: Math.max(...ys) }; });
  const ops = Object.values(model.elements).filter((e) => e.kind === "opening" && (e as { hostId: string }).hostId === host) as unknown as { mark: string; offset: number; width: number }[];
  return { host, kernelVoids: v, openings: ops.map((o) => ({ mark: o.mark, a: o.offset - o.width / 2, b: o.offset + o.width / 2 })), agree: ops.every((o) => v.some((h) => Math.abs(h.a - (o.offset - o.width / 2)) < 1e-6 && Math.abs(h.b - (o.offset + o.width / 2)) < 1e-6)) };
});
const idsUnique = new Set(OBS.map((o) => o.id)).size === OBS.length;
const mezzLeak = OBS.some((o) => /mezz/i.test(o.id));

// ------------------------------------------------------------------ routes
interface Row extends RouteOutcome {
  readonly id: string; readonly halt?: PathResult["halt"]; readonly touch: Touch | null;
  readonly nearest: { obstacle: string; lower: number } | null; readonly start: ChairPose; readonly segments: readonly PathSegment[]; readonly note?: string;
}
function route(id: string, name: string, where: string, start: ChairPose, segments: readonly PathSegment[], label: string, opts: { obstacles?: readonly PathObstacle[]; vehicle?: Vehicle; rule?: string; note?: string } = {}): Row {
  const obs = opts.obstacles ?? OBS, veh = opts.vehicle ?? V;
  const r = check(veh, start, segments, obs);
  const touch = r.state === "clear" ? null : firstTouch(veh, start, segments, obs);
  if (touch) CHECKS += 14;
  const nearest = r.clearance.reduce<{ obstacle: string; lower: number } | null>((b, c) => (!b || c.lower < b.lower ? { obstacle: c.obstacle, lower: r1(c.lower) } : b), null);
  return { id, route: name, where, state: r.state, firstContact: r.firstContact, ...(r.halt ? { halt: r.halt } : {}), touch, nearest, label, start, segments, ...(opts.rule ? { rule: opts.rule } : {}), ...(opts.note ? { note: opts.note } : {}) };
}
const headingOf = (d: { x: number; y: number }) => (Math.atan2(d.y, d.x) * 180) / Math.PI;
const rows: Row[] = [];

// R1 · D1 head-on: from 1.5 m outside, along the clear span's centre line, 1.5 m into the crew room.
const h1 = headingOf(D1.through);
const s1: ChairPose = { x: D1.centre.x - D1.through.x * 1500, y: D1.centre.y - D1.through.y * 1500, headingDeg: h1 };
rows.push(route("R1", "D1 head-on, outside → crew room", "D1 (915 mm door, crew room south wall)", s1, [{ kind: "straight", length: 3000 }], "certified"));
// Separate live diagnostic against v4's P6 opening-aware world.ts obstacle reader; it is not one of the 26 chair routes.
const worldObs = obstaclesFromModel(model as ModelState);
const r1World = route("R1w", "D1 head-on, live v4 world.ts obstacle reader", "D1", s1, [{ kind: "straight", length: 3000 }], "certified", { obstacles: worldObs, note: "Separate live-reader diagnostic; not one of the 26 chair route rows" });

// R2 · D1 approached along the wall from the west, spin left 90°, then through. The approach line's distance from the
// wall face is searched (sampled); the least one that is Clear is the certified route.
const faceY = -WALL_T / 2;
function alongWall(d: number): { start: ChairPose; segs: PathSegment[] } {
  const y0 = faceY - d, start: ChairPose = { x: 400, y: y0, headingDeg: 0 };
  // An R5 left spin moves the axle midpoint by (+5, +5) from heading 0 to 90: stop 5 mm short of the centre line.
  return { start, segs: [{ kind: "straight", length: D1.centre.x - SPIN_RADIUS_MM - 400 }, { kind: "arc", radius: SPIN_RADIUS_MM, side: "left", deg: 90 }, { kind: "straight", length: d + 1500 }] };
}
const r2Search: { d: number; state: string }[] = [];
for (let d = 350; d <= 1200; d += 25) { const p = alongWall(d); r2Search.push({ d, state: check(V, p.start, p.segs, OBS).state }); }
const r2Least = r2Search.find((x) => x.state === "clear" && r2Search.filter((y) => y.d > x.d).every((y) => y.state === "clear"));
const r2Tight = alongWall(450);
rows.push(route("R2a", "D1 along the wall 450 mm off the face, spin, through", "D1, outside", r2Tight.start, r2Tight.segs, "certified", { note: "450 mm: a natural line rolling beside the wall" }));
if (r2Least) { const p = alongWall(r2Least.d); rows.push(route("R2b", `D1 along the wall ${r2Least.d} mm off the face, spin, through`, "D1, outside", p.start, p.segs, "certified + sampled", { note: `least sampled offset (25 mm steps) from which every wider offset is Clear` })); }

// R3 · Turn-around (180°) at named spots in the crew room, spinning left and right.
const spots: { name: string; pose: ChairPose }[] = [
  { name: "crew room centre", pose: { x: 2250, y: 1900, headingDeg: 90 } },
  { name: "just inside D1, beside the open leaf", pose: { x: D1.centre.x, y: 900, headingDeg: 90 } },
  { name: "one chair length in from D1", pose: { x: D1.centre.x, y: 1500, headingDeg: 90 } },
  { name: "in front of the lockers", pose: { x: 1200, y: 2350, headingDeg: 90 } },
  { name: "beside the bench", pose: { x: 3300, y: 2450, headingDeg: 0 } },
  { name: "south-west corner", pose: { x: 800, y: 800, headingDeg: 90 } },
  { name: "washroom, past the D2 leaf", pose: { x: 6700, y: 1300, headingDeg: 0 } },
];
for (const [i, s] of spots.entries()) for (const side of ["left", "right"] as const)
  rows.push(route(`R3.${i + 1}${side[0]}`, `turn round (180° spin ${side}) · ${s.name}`, s.name, s.pose, [{ kind: "arc", radius: SPIN_RADIUS_MM, side, deg: 180 }], "certified", { rule: READ_TURN }));

// R4 · D2 from the corridor: approach north up the corridor, turn east into D2, through into the washroom.
// Four strategy families, each searched (sampled); each path is a certified call.
type Strat = { family: string; params: string; start: ChairPose; segs: PathSegment[] };
function d2Strategies(d: DoorScene, corrW: number, corrE: number): Strat[] {
  // "In" = the whole chair 100 mm past the wall's washroom face: going in forwards, the drive wheels' rear (−305) is
  // last through; backing in, the knees (720) are. The washroom's far wall is 1850 mm on, so neither run reaches it.
  const face = d.centre.x + WALL_T / 2, cy = d.centre.y, out: Strat[] = [], y0 = -1500, eastFwd = face + 305 + 100, eastBack = face + 720 + 100;
  // Axle lines the chair can roll up the corridor on (its drive wheels are ±310 wide; the hands ±340).
  const xs: number[] = []; for (let x = corrW + 75 + 300; x <= corrE - 75 - 300; x += 25) xs.push(x);
  for (const x of xs) {
    // forward pivot: spin right 90° (R5: axle moves +5, +5), roll east.
    out.push({ family: "forward · roll, spin right 90°, roll in", params: `x ${x}`, start: { x, y: y0, headingDeg: 90 }, segs: [{ kind: "straight", length: cy - 5 - y0 }, { kind: "arc", radius: SPIN_RADIUS_MM, side: "right", deg: 90 }, { kind: "straight", length: eastFwd - x - 5 }] });
    // reverse pivot: spin left 90° to face west (R5: axle moves −5, +5), back in.
    out.push({ family: "backwards · roll, spin left 90°, back in", params: `x ${x}`, start: { x, y: y0, headingDeg: 90 }, segs: [{ kind: "straight", length: cy - 5 - y0 }, { kind: "arc", radius: SPIN_RADIUS_MM, side: "left", deg: 90 }, { kind: "straight", length: -(eastBack - x + 5) }] });
  }
  for (const x of xs.filter((_, i) => i % 2 === 0)) for (let R = 50; R <= 1000; R += 50) {
    if (cy - R - y0 < 0) continue;
    // forward arc right: (x, cy − R) heading 90 → (x + R, cy) heading 0 (skipped where it would end by reversing).
    if (eastFwd - x - R > 0) out.push({ family: "forward · roll, arc right 90°, roll in", params: `x ${x}, R ${R}`, start: { x, y: y0, headingDeg: 90 }, segs: [{ kind: "straight", length: cy - R - y0 }, { kind: "arc", radius: R, side: "right", deg: 90 }, { kind: "straight", length: eastFwd - x - R }] });
    // reverse arc: go past, then back round to face west: (x, cy + R) heading 90 → (x + R, cy) heading 180.
    if (eastBack - x - R > 0) out.push({ family: "backwards · roll past, reverse arc 90°, back in", params: `x ${x}, R ${R}`, start: { x, y: y0, headingDeg: 90 }, segs: [{ kind: "straight", length: cy + R - y0 }, { kind: "arc", radius: R, side: "right", deg: -90 }, { kind: "straight", length: -(eastBack - x - R) }] });
  }
  return out;
}
function searchD2(sc: ChairScene, corrE: number, label: string) {
  const d = door(sc, "D2"), obs = sc.obstacles.filter((o) => o.kind !== "box" || (o.x[1] > 3500 && o.y[0] < 4500));
  const fams = new Map<string, { tried: number; clear: { s: Strat; lower: number }[]; notProven: number; far: { s: Strat; at: number } | null }>();
  for (const s of d2Strategies(d, 4500, corrE)) {
    const r = check(V, s.start, s.segs, obs);
    const f = fams.get(s.family) ?? { tried: 0, clear: [], notProven: 0, far: null };
    f.tried++;
    if (r.state === "clear") f.clear.push({ s, lower: Math.min(...r.clearance.map((c) => c.lower)) });
    else { if (r.state === "not-proven") f.notProven++; const at = r.firstContact?.at ?? 0; if (!f.far || at > f.far.at) f.far = { s, at }; }
    fams.set(s.family, f);
  }
  return [...fams.entries()].map(([family, f]) => {
    const best = f.clear.sort((a, b) => b.lower - a.lower)[0];
    // No Clear path: show the one that gets farthest before its first touch (bisected to 25 mm, sampled).
    let farthest: { s: Strat; at: number } | null = null;
    if (!best) for (const s of d2Strategies(d, 4500, corrE).filter((x) => x.family === family)) {
      const t = firstTouch(V, s.start, s.segs, obs, 25);
      CHECKS += 10;
      const at = t ? t.at : Infinity;
      if (!farthest || at > farthest.at) farthest = { s, at };
    }
    const show = best ? best.s : farthest?.s ?? f.far?.s;
    const row = show ? route(`D2 ${label}`, `${family} (${show.params}; ${best ? "best Clear" : `none Clear: the one that got farthest of ${f.tried}`})`, `D2 (810 mm door) from the ${label} corridor`, show.start, show.segs, "certified + sampled", { obstacles: obs, rule: READ_DOOR }) : null;
    return { family, tried: f.tried, clear: f.clear.length, notProven: f.notProven, best: best ? { params: best.s.params, leastClearance: r1(best.lower) } : null, shown: row };
  });
}
const d2Base = searchD2(scene, 5700, "1050 mm clear");
for (const [i, f] of d2Base.entries()) if (f.shown) rows.push({ ...f.shown, id: `R4.${i + 1}` });
// Sensitivity (sampled): the same search with the corridor widened to 1200 mm clear (wall centre at 5850).
const wide = chairScene(buildA3Model({ corridorEastX: 5850 }), { levelId: G0, doors: DOORS, stairs: [ST1] });
const d2Wide = searchD2(wide, 5850, "1200 mm clear");
for (const [i, f] of d2Wide.entries()) if (f.shown) rows.push({ ...f.shown, id: `R4w.${i + 1}` });

// R5 · The stair to the mezzanine: roll at the first riser. A riser over the threshold is a wall to the chair.
rows.push(route("R5", "stair ST1 to the mezzanine (17 risers × 176.5 mm)", "ST1, bay floor west of the crew room", { x: ST1.foot.x, y: ST1.foot.y - 2000, headingDeg: ST1.ascentDeg }, [{ kind: "straight", length: 3000 }], "certified", { rule: READ_THRESH, note: "ST1 is plain data (the kernel has no stair kind); each riser over 13 mm is an obstacle from the floor up (game rule from 404.2.5)" }));

// ------------------------------------------------------------------ the spin radius the checker accepts
const rmin = minRadius(V);
const accepts = (R: number) => { const r = check(V, { x: 0, y: 0, headingDeg: 0 }, [{ kind: "arc", radius: R, side: "left", deg: 90 }], []); return { ok: !r.halt, halt: r.halt }; };
let lo = 1, hi = 10;
for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (accepts(m).ok) hi = m; else lo = m; }
const spin = {
  minRadiusFormula: "wheelbase / tan(maxSteerDeg) = 430 / tan(89.5°)",
  minRadiusInterval: rmin.map((x) => +x.toFixed(9)),
  smallestAcceptedMm: +hi.toFixed(9),
  r5Accepted: accepts(5).ok,
  r375: accepts(3.75),
  label: "certified (the checker's own steer-lock test, bisected)",
};
// The chair's own spin circle, certified: a full 360° R5 spin beside a single wall, the wall moved in until the spin is
// no longer Clear (bisected to 0.1 mm), in four directions from the drive-axle midpoint.
function spinRoom(dir: "ahead" | "left" | "behind" | "right"): number {
  let a = 300, b = 1200;
  const wall = (d: number): PathObstacle => dir === "ahead" ? { id: "test wall", kind: "box", x: [d, d + 200], y: [-3000, 3000], z: [0, 3000] }
    : dir === "behind" ? { id: "test wall", kind: "box", x: [-d - 200, -d], y: [-3000, 3000], z: [0, 3000] }
    : dir === "left" ? { id: "test wall", kind: "box", x: [-3000, 3000], y: [d, d + 200], z: [0, 3000] }
    : { id: "test wall", kind: "box", x: [-3000, 3000], y: [-d - 200, -d], z: [0, 3000] };
  while (b - a > 0.1) { const m = (a + b) / 2; if (check(V, { x: 0, y: 0, headingDeg: 0 }, [{ kind: "arc", radius: SPIN_RADIUS_MM, side: "left", deg: 360 }], [wall(m)]).state === "clear") b = m; else a = m; }
  return r1(b);
}
const spinNeed = { ahead: spinRoom("ahead"), left: spinRoom("left"), behind: spinRoom("behind"), right: spinRoom("right") };
const spinCircle = {
  reachMm: r1(chairReach(V)), footprintDiameterMm: r1(2 * chairReach(V)),
  wallDistanceForA360SpinMm: spinNeed, diameterMm: r1(spinNeed.left + spinNeed.right), diameterAheadBehindMm: r1(spinNeed.ahead + spinNeed.behind),
  ada: ADA_TURN, label: "certified (bisected against a test wall, 0.1 mm)", note: "the R5 spin turns about a centre 5 mm to the chair's left, so left needs 10 mm more than right",
};

// ------------------------------------------------------------------ door clear widths
// Measured from the boxes (scene), then certified: the widest probe box (20 mm long) that rolls straight through the
// clear span's centre line Clear, bisected to 0.05 mm.
function probeWidth(d: DoorScene, obs: readonly PathObstacle[]): number {
  // From 150 mm before the wall's centre line to 200 mm past the open leaf's free edge (D2's corridor is only 1050 wide).
  const h = headingOf(d.through), start: ChairPose = { x: d.centre.x - d.through.x * 150, y: d.centre.y - d.through.y * 150, headingDeg: h }, len = 150 + WALL_T / 2 + d.width + 200;
  let a = 100, b = 1500;
  while (b - a > 0.05) {
    const m = (a + b) / 2, probe: Vehicle = { wheelbase: 430, track: 1, maxSteerDeg: 45, layers: [{ id: "probe", x: [-10, 10], y: [-m / 2, m / 2], z: [0, 2000] }] };
    if (check(probe, start, [{ kind: "straight", length: len }], obs).state === "clear") a = m; else b = m;
  }
  if (a === 100) throw new Error(`probe through ${d.mark}: even 100 mm is not Clear`);
  return Math.round(a * 100) / 100;
}
const doorRows = scene.doors.map((d) => ({
  mark: d.mark, doorWidth: d.width, clearWidthFromBoxes: d.clearWidth, certifiedProbeWidth: probeWidth(d, OBS),
  build: `${d.width} − leaf ${d.detail.leafThickness} (hinge side) − stop ${d.detail.stop} (latch side)`,
  ada: ADA_DOOR, passes: d.clearWidth >= ADA_DOOR, rule: READ_DOOR,
  chairWidth: 2 * Math.max(...V.layers.map((l) => Math.max(-l.y[0], l.y[1]))), slackEachSide: r1((d.clearWidth - 2 * Math.max(...V.layers.map((l) => Math.max(-l.y[0], l.y[1])))) / 2),
}));

// ------------------------------------------------------------------ the crew room grid (sampled)
// At every 100 mm grid point of the crew room's clear floor: a 360° spin (certified per point), a 180° turn-around in
// any of 8 ways (4 headings × left/right; certified per try), and whether a 1525 mm circle fits (plain geometry).
const X0 = 75, X1 = 4500 - 75, Y0 = 75, Y1 = 3800 - 75, STEP = 100;
const inPlan = (p: { x: number; y: number }, o: PathObstacle) => {
  if (o.kind !== "box") return Math.hypot(p.x - o.at[0], p.y - o.at[1]) < o.radius;
  return p.x > o.x[0] && p.x < o.x[1] && p.y > o.y[0] && p.y < o.y[1];
};
const meetsChair = (o: PathObstacle) => o.z[0] < 1370 && o.z[1] > 0;
const distBox = (p: { x: number; y: number }, o: Extract<PathObstacle, { kind: "box" }>) => Math.hypot(Math.max(o.x[0] - p.x, 0, p.x - o.x[1]), Math.max(o.y[0] - p.y, 0, p.y - o.y[1]));
const roomObs = OBS.filter((o) => meetsChair(o) && o.kind === "box" && !(o.rotDeg));
const grid: { x: number; y: number; spin360: boolean; turn180: boolean; ada: boolean; inside: boolean }[] = [];
const g0 = performance.now();
for (let y = Y1 - ((Y1 - Y0) % STEP) / 2; y >= Y0; y -= STEP) for (let x = X0 + ((X1 - X0) % STEP) / 2; x <= X1; x += STEP) {
  const p = { x: Math.round(x), y: Math.round(y) };
  const inside = roomObs.some((o) => inPlan(p, o));
  const ada = !inside && roomObs.every((o) => distBox(p, o as Extract<PathObstacle, { kind: "box" }>) >= ADA_TURN / 2);
  let spin360 = false, turn180 = false;
  if (!inside) {
    const pose = { x: p.x, y: p.y, headingDeg: 90 }, seg: PathSegment = { kind: "arc", radius: SPIN_RADIUS_MM, side: "left", deg: 360 };
    spin360 = check(V, pose, [seg], nearObstacles(pose, seg, OBS)).state === "clear";
    if (spin360) turn180 = true;
    else for (const h of [0, 90, 180, 270]) { for (const side of ["left", "right"] as const) {
      const q = { x: p.x, y: p.y, headingDeg: h }, sg: PathSegment = { kind: "arc", radius: SPIN_RADIUS_MM, side, deg: 180 };
      if (check(V, q, [sg], nearObstacles(q, sg, OBS)).state === "clear") { turn180 = true; break; }
    } if (turn180) break; }
  }
  grid.push({ ...p, spin360, turn180, ada, inside });
}
const gridMs = performance.now() - g0;
const cols = new Set(grid.map((g) => g.x)).size;
const mapOf = (f: (g: (typeof grid)[number]) => string) => { const lines: string[] = []; for (let i = 0; i < grid.length; i += cols) lines.push(grid.slice(i, i + cols).map(f).join("")); return lines; };
const map360 = mapOf((g) => (g.inside ? "#" : g.spin360 && g.ada ? "@" : g.spin360 ? "o" : g.ada ? "A" : "."));
const map180 = mapOf((g) => (g.inside ? "#" : g.turn180 ? "+" : "."));
const free = grid.filter((g) => !g.inside);
const gridSummary = {
  step: STEP, points: grid.length, freePoints: free.length,
  spin360: free.filter((g) => g.spin360).length, turn180: free.filter((g) => g.turn180).length, ada1525: free.filter((g) => g.ada).length,
  adaButNoSpin: free.filter((g) => g.ada && !g.spin360).length, spinButNoAda: free.filter((g) => g.spin360 && !g.ada).length,
  ms: Math.round(gridMs), label: "sampled (100 mm grid); each spin certified; the 1525 circle is plain geometry",
};

// ------------------------------------------------------------------ caster-swing variant: do any verdicts change?
const VC = chairVehicle({ casterSwing: true });
const casterRows = rows.filter((r) => !r.id.startsWith("R4w")).map((r) => {
  const obs = r.id.startsWith("R4") ? OBS.filter((o) => o.kind !== "box" || (o.x[1] > 3500 && o.y[0] < 4500)) : OBS;
  const s = check(VC, r.start, r.segments, obs).state;
  return { id: r.id, base: r.state, casterSwing: s, changed: s !== r.state };
});

// ------------------------------------------------------------------ chairStep, as the game would call it
const stepDemo = chairStep({ x: ST1.foot.x, y: ST1.foot.y - 2000, headingDeg: 90 }, { kind: "roll", length: 3000 }, OBS, { stopShort: true, margin: 10 });
CHECKS += stepDemo.checks;
const stepDemoOut = { move: "roll 3000 mm at ST1 from 2 m out (margin 10 mm, stopShort)", state: stepDemo.state, travelledMm: r1(stepDemo.travelled * 3000), end: { x: r1(stepDemo.end.x), y: r1(stepDemo.end.y), headingDeg: stepDemo.end.headingDeg }, touch: stepDemo.touch, checkerWitness: stepDemo.firstContact, checks: stepDemo.checks, label: "certified" };

// ------------------------------------------------------------------ findings
// Building findings come from the routes a person would take: R1, the best along-the-wall approach, the stair.
const routeOutcomes = rows.filter((r) => ["R1", "R2b", "R5"].includes(r.id));
const findings = accessibilityFindings({
  routes: [
    ...routeOutcomes.map((r) => ({ ...r, firstContact: r.touch?.pairs[0] ? { layer: r.touch.pairs[0].layer, obstacle: r.touch.pairs[0].obstacle, at: r.touch.at, grade: "exact" as const } : r.firstContact })),
  ],
  doors: doorRows.map((d) => ({ mark: d.mark, where: d.mark === "D1" ? "crew room door" : "washroom door", clearWidth: d.clearWidthFromBoxes, minimum: ADA_DOOR, rule: READ_DOOR })),
  turning: { where: "crew room", fits: gridSummary.turn180, spin360: gridSummary.spin360, of: gridSummary.freePoints, adaFits: gridSummary.ada1525, rule: READ_TURN },
});
const tally = (fams: typeof d2Base, dir: "forward" | "backwards") => fams.filter((f) => f.family.startsWith(dir)).reduce((t, f) => ({ tried: t.tried + f.tried, clear: t.clear + f.clear }), { tried: 0, clear: 0 });
const fb = tally(d2Base, "forward"), bb = tally(d2Base, "backwards"), fw = tally(d2Wide, "forward"), bw = tally(d2Wide, "backwards");
findings.push({
  finding: fb.clear === 0 && bb.clear === 0 ? "no sampled strategy gets the chair from the 1050 mm corridor through D2"
    : fb.clear === 0 ? `from the 1050 mm corridor the chair gets through D2 only by backing in: ${bb.clear} of ${bb.tried} sampled backing paths Clear, 0 of ${fb.tried} forward (pivot or arc); with a 1200 mm corridor, ${fw.clear} of ${fw.tried} forward and ${bw.clear} of ${bw.tried} backing paths Clear`
    : `the chair gets through D2 from the 1050 mm corridor forwards (${fb.clear} of ${fb.tried} sampled) and backing in (${bb.clear} of ${bb.tried})`,
  where: "D2, washroom, from the corridor", rule: "swept path (checkSweptPath); corridor and door sizes are this test model's", label: "certified + sampled",
});
findings.push({ finding: `no step-free route to the mezzanine: ST1's first riser (${ST1.riserMm.toFixed(1)} mm) is over the ${THRESHOLD} mm threshold, and the model has no ramp or lift`, where: "Mezzanine +3000", rule: `${READ_THRESH}; whether an accessible route to the mezzanine is REQUIRED (ADA 206.2.3 and its exceptions) was not read in this run`, label: "certified + read" });

// ------------------------------------------------------------------ write
const routeTable = rows.map((r) => ({
  id: r.id, route: r.route, state: r.state,
  firstTouch: r.touch ? { atMm: r1(r.touch.at), pairs: r.touch.pairs.map((p) => `${p.layer} · ${p.obstacle}`) } : null,
  checkerWitness: r.firstContact ? `${r.firstContact.layer} · ${r.firstContact.obstacle} @ ${r1(r.firstContact.at)} mm` : null,
  leastClearance: r.nearest, halt: r.halt ?? null, label: r.label, rule: r.rule ?? null, note: r.note ?? null,
  start: { x: r1(r.start.x), y: r1(r.start.y), headingDeg: r.start.headingDeg }, segments: r.segments,
}));
const json = {
  rung: "A3", generated: new Date().toISOString(), checks: CHECKS, ms: Math.round(performance.now() - T0),
  labels: { certified: "a checkSweptPath result", sampled: "a search over spots or strategies", "game rule": "a gameplay or modelling choice", read: "from a standard or a source file" },
  model: {
    built: "kernel commands (create_level ×2, add_architecture ×2), as world.ts builds the yard; ST1 is plain data",
    levels: { ground: 0, mezzanine: 3000 }, wallThickness: WALL_T, coordinates: "wall centre lines; crew room 4350 × 3650 clear, corridor 1050 clear, washroom 1850 × 3650 clear",
    obstacles: OBS.length, obstacleIdsUnique: idsUnique, mezzanineElementsLeakedIntoGround: mezzLeak, kernelVoidsAgree: voidCheck,
    doors: DOORS, stair: { ...ST1, riseMm: ST1.risers * ST1.riserMm, label: "plain data" },
  },
  vehicle: { wheelbase: V.wheelbase, track: V.track, maxSteerDeg: V.maxSteerDeg, layers: V.layers, layerAudit: layerAudit() },
  spinRadius: spin, spinCircle, doors: doorRows, routes: routeTable,
  d2Search: { corridor1050: d2Base.map(({ shown, ...f }) => f), corridor1200: d2Wide.map(({ shown, ...f }) => f), label: "sampled; each path certified" },
  worldTsComparison: { route: r1World.route, state: r1World.state, firstTouch: r1World.touch, label: "certified", finding: "Current v4 world.ts obstaclesFromModel honors the D1 opening; this live diagnostic is separate from the 26 chair route entries (P6)." },
  crewRoomGrid: { ...gridSummary, map360, map180, legend360: "# obstacle · @ spin and 1525 circle fit · o spin only · A circle only · . neither (north up, 100 mm cells)", legend180: "# obstacle · + a 180° turn fits (some heading, some side) · . none" },
  casterSwingVariant: { layer: VC.layers[VC.layers.length - 1], rows: casterRows, changed: casterRows.filter((r) => r.changed).length, label: "certified" },
  chairStepDemo: stepDemoOut,
  findings,
};
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "a3-routes.json"), JSON.stringify(json, null, 2));

const md: string[] = [];
const cell = (s: string) => s.replace(/\|/g, "/");
md.push("# A3 · wheelchair routes, refereed by checkSweptPath", "");
md.push(`Generated ${json.generated} by \`zsh avatar-src/a3.sh\` · about ${CHECKS} checker calls · ${(json.ms / 1000).toFixed(1)} s.`, "");
md.push("Labels: **certified** = a checkSweptPath result · **sampled** = a search over spots or strategies · **game rule** = a modelling choice · **read** = from a standard or source file.", "");
md.push("First contact is the bisected first touch (the longest Clear prefix, to 0.5 mm, then the pairs that lose clearance just past it). The checker's own `firstContact` is a witnessed contact pose, often the segment's end; it is in the JSON as `checkerWitness`.", "");
md.push("## Route table", "", "| id | route | state | first contact (layer · obstacle @ route mm) | least clearance | label |", "|---|---|---|---|---|---|");
for (const r of routeTable) md.push(`| ${r.id} | ${cell(r.route)} | ${r.state === "clear" ? "Clear" : r.state === "blocked" ? "**Blocked**" : "Not proven"} | ${r.firstTouch ? cell(`${r.firstTouch.pairs.slice(0, 2).join("; ")}${r.firstTouch.pairs.length > 2 ? ` (+${r.firstTouch.pairs.length - 2} more)` : ""} @ ${r.firstTouch.atMm}`) : "—"} | ${r.state === "clear" && r.leastClearance ? cell(`${r.leastClearance.lower} mm to ${r.leastClearance.obstacle}`) : "—"} | ${r.label} |`);
md.push(`| R1w | ${cell(r1World.route)} | ${r1World.state === "blocked" ? "**Blocked**" : r1World.state} | ${r1World.touch ? cell(r1World.touch.pairs.map((p) => `${p.layer} · ${p.obstacle}`).join("; ") + ` @ ${r1(r1World.touch.at)}`) : "—"} | — | certified |`, "");
md.push("## Door clear widths (ADA 2010 404.2.3, 815 mm min: read)", "", "| door | width | clear (from boxes) | certified probe | build | ADA 815 | chair 680: slack each side |", "|---|---|---|---|---|---|---|");
for (const d of doorRows) md.push(`| ${d.mark} | ${d.doorWidth} | ${d.clearWidthFromBoxes} | ${d.certifiedProbeWidth} | ${d.build} | ${d.passes ? "passes" : `**fails by ${ADA_DOOR - d.clearWidthFromBoxes}**`} | ${d.slackEachSide} mm |`);
md.push("", "## Spin radius and spin circle", "");
md.push(`- Rmin = ${spin.minRadiusFormula} ∈ [${spin.minRadiusInterval.join(", ")}] mm. Smallest radius the checker accepts: **${spin.smallestAcceptedMm} mm** (bisected; below it the path halts \`${spin.r375.halt?.reason}\`). R = 5 accepted: ${spin.r5Accepted}. (certified)`);
md.push(`- Chair reach from the drive-axle midpoint: ${spinCircle.reachMm} mm (knees-and-feet corner), footprint spin diameter ${spinCircle.footprintDiameterMm} mm (geometry).`);
md.push(`- Wall distance a full R5 spin needs (certified, bisected): ahead ${spinNeed.ahead}, left ${spinNeed.left}, behind ${spinNeed.behind}, right ${spinNeed.right} mm → spin circle **${spinCircle.diameterMm} mm** across (left + right) vs ADA 304.3.1 **1525 mm** (read).`, "");
md.push("## Crew-room turn-around grid (sampled, 100 mm)", "");
md.push(`${gridSummary.freePoints} free points: a 360° spin is Clear at ${gridSummary.spin360}; a 180° turn (4 headings × 2 sides) at ${gridSummary.turn180}; a 1525 mm circle fits at ${gridSummary.ada1525} (circle but no spin: ${gridSummary.adaButNoSpin}; spin but no circle: ${gridSummary.spinButNoAda}).`, "");
md.push("360° spin vs the 1525 circle (`@` both · `o` spin only · `A` circle only · `.` neither · `#` obstacle; north up; D1 is on the bottom edge at x 2265):", "", "```", ...map360, "```", "");
md.push("180° turn-around (`+` fits · `.` no · `#` obstacle):", "", "```", ...map180, "```", "");
md.push("## D2 strategy search (sampled; each path certified)", "", "| corridor | strategy | tried | Clear | Not proven | best Clear (least clearance) |", "|---|---|---|---|---|---|");
for (const [lab, fams] of [["1050 clear", d2Base], ["1200 clear", d2Wide]] as const) for (const f of fams) md.push(`| ${lab} | ${f.family} | ${f.tried} | ${f.clear} | ${f.notProven} | ${f.best ? `${f.best.params} (${f.best.leastClearance} mm)` : "—"} |`);
md.push("", `R2 offset search (D1 along the wall, sampled): ${r2Search.map((x) => `${x.d}:${x.state === "clear" ? "C" : x.state === "blocked" ? "B" : "N"}`).join(" ")}`, "");
md.push("## Caster-swing variant (certified)", "", `With the conservative caster-swing layer (${JSON.stringify(VC.layers[VC.layers.length - 1])}), ${casterRows.filter((r) => r.changed).length} of ${casterRows.length} route verdicts change${casterRows.filter((r) => r.changed).length ? `: ${casterRows.filter((r) => r.changed).map((r) => `${r.id} ${r.base}→${r.casterSwing}`).join(", ")}` : ""}.`, "");
md.push("## Findings (for the garage)", "", "| finding | where | rule | label |", "|---|---|---|---|");
for (const f of findings) md.push(`| ${cell(f.finding)} | ${cell(f.where)} | ${cell(f.rule)} | ${f.label} |`);
md.push("", "## Model checks (ran)", "", `- Obstacles: ${OBS.length}, ids unique: ${idsUnique}; no mezzanine element on the ground level: ${!mezzLeak}.`, `- Opening spans agree with the kernel's hostVoidsOf: ${voidCheck.map((v) => `${v.host} ${v.agree}`).join(", ")}.`, `- Layer audit: ${layerAudit().filter((a) => !a.inside).map((a) => `${a.part} outside ${a.layer} (${a.json})`).join("; ")}.`, "");
writeFileSync(join(OUT, "a3-routes.md"), md.join("\n"));
console.log(md.slice(0, 40).join("\n"));
console.log(`\nwrote ${join(OUT, "a3-routes.json")} and a3-routes.md · ${CHECKS} checks · ${((performance.now() - T0) / 1000).toFixed(1)} s`);
