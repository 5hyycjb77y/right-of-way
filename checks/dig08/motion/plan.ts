// The five moves of the cycle. Each is a list of arm poses, timed at the joints' top speeds and run through the same ramp as the hand controls,
// then walked tick by tick against limits, the machine, the truck and the ground. A move that fails the walk is never returned.
import { EXCAVATOR as X, TIPPER as T, add, clamp, type P2 } from "../earth/src/linkage"; import { CONTACT_SHAPES } from "../earth/src/contact"; import { SHELL } from "../earth/src/excavator-parts";
import { DIG, PIVOT, TICKS, TRAY, cell, siteToEx, truckToSite } from "../contract/site"; import { JOINTS, type Joints, type P3, type Plan, type Refusal, type Task, type Truck } from "../contract/types";
import { MARGIN, MAX, RAMP, RANGE } from "./drive"; import { Arm, HALF, LINKS, hullGap, selfGap, sweep, type Hull, type LinkName, PAIRS, near } from "./shapes";
import { DEG, LEVEL, TAU, attOf, armOf, heel, jointsOf, loadedAt, outlineLow, pinOf, pinTo, polar, steelLow, tiltOf, toothOf, toothTo, type A3 } from "./reach";

// Assumed clearances, metres.
const RAIL = TRAY.rail + 0.15, STEEL = 0.08, AIR = 0.05, FLOOR = -0.575, EDGE = 0.02, DRAG = -0.47;
/** Slope a heap is assumed to stand at. */
export const REPOSE = 36 * DEG;
/** Leans to try for as the teeth leave the ground, flattest first. The lead's rule allows 30 deg; below about 8 the shell would touch the floor of the cut. */
const HOLDS = [10, 13, 16, 19, 22, 25].map(v => v * DEG);
/** Past this lean the mouth faces sideways and nothing is left to pour. Assumed. */
const EMPTY = 70 * DEG;
const deg = (v: number) => (v / DEG).toFixed(0), m1 = (v: number) => v.toFixed(1);

// ---------------------------------------------------------------- time
interface Knot { a: A3; pace: number }
type Turn = { yaw: number; pace: number };
const TOP: A3 = [MAX.boom, MAX.stick, MAX.bucket], KEEP = 0.985;
function clock<K>(knots: K[], cost: (a: K, b: K) => number, mix: (a: K, b: K, t: number) => number[]): number[][] {
  const at = [0]; for (let i = 1; i < knots.length; i++) at.push(at[i - 1] + cost(knots[i - 1], knots[i]) * TICKS); const n = Math.ceil(at[at.length - 1] - 1e-9), out: number[][] = []; let k = 0;
  for (let t = 0; t <= n; t++) { const s = n ? at[at.length - 1] * t / n : 0; while (k < knots.length - 2 && s > at[k + 1]) k++; const w = at[k + 1] - at[k]; out.push(knots.length < 2 ? mix(knots[0], knots[0], 0) : mix(knots[k], knots[k + 1], w > 0 ? clamp((s - at[k]) / w, 0, 1) : 1)); } return out;
}
const armClock = (k: Knot[]) => clock(k, (p, q) => Math.max(...TOP.map((v, i) => Math.abs(q.a[i] - p.a[i]) / (v * KEEP * q.pace))), (p, q, t) => p.a.map((v, i) => v + (q.a[i] - v) * t));
const yawClock = (k: Turn[]) => clock(k, (p, q) => Math.abs(q.yaw - p.yaw) / (MAX.yaw * KEEP * q.pace), (p, q, t) => [p.yaw + (q.yaw - p.yaw) * t]);
/** Joints at every tick, from an arm track and a turn that starts `lead` ticks in. Averaging over the ramp rounds every corner, and an average can never exceed a top speed. */
function table(arm: number[][], yaw: number[][], lead: number): Float64Array {
  const from = Math.min(0, lead), n = Math.max(arm.length, lead + yaw.length) - from, total = n - 1 + RAMP, out = new Float64Array(4 * (total + 1)), pick = <V>(l: V[], i: number) => l[clamp(i, 0, l.length - 1)];
  for (let t = 0; t <= total; t++) for (let k = 0; k < 4; k++) { let s = 0, first = 0; for (let i = 0; i < RAMP; i++) { const u = clamp(t - i, 0, n - 1) + from, v = k ? pick(arm, u)[k - 1] : pick(yaw, u - lead)[0]; if (i === 0) first = v; s += v - first; } out[4 * t + k] = first + s / RAMP; }
  return out;
}

// ---------------------------------------------------------------- the truck as corner lists in the excavator's own frame
const rect = (x0: number, y0: number, x1: number, y1: number) => new Float64Array([x0, y0, x1, y0, x1, y1, x0, y1]);
/** Shapes from earth/src/contact.ts at zero tip. The cab and chassis boxes are measured from the optional dump truck model; the game's own cab is unknown. */
const TRUCK: { id: string; local: Hull }[] = [...CONTACT_SHAPES.filter(s => s.machine === "tipper" && s.kind !== "capsule").map(s => { const o: P2 = s.frame === "bed" ? T.hinge : s.frame === "gate" ? add(T.hinge, T.gateHinge) : [0, 0]; const p = s.kind === "box" ? rect(s.min![0], s.min![1], s.max![0], s.max![1]) : Float64Array.from(s.profile!.flat()); for (let i = 0; i < p.length; i += 2) { p[i] += o[0]; p[i + 1] += o[1]; } return { id: s.id, local: sweep(p, s.kind === "box" ? s.min![2] : s.z0!, s.kind === "box" ? s.max![2] : s.z1!) }; }),
  { id: "truck-cab", local: sweep(rect(4.27, 0.4, 6.33, 2.37), -1.18, 1.18) }, { id: "truck-chassis", local: sweep(rect(-2.1, 0, 6.33, 1.12), -1.18, 1.18) }, { id: "ram", local: sweep(rect(3.69, 1.2, 3.95, 2.35), -0.13, 0.13) }];
const WHOLE = sweep(rect(-2.35, 0, 6.33, 2.53), -1.18, 1.18), SAY: Record<string, string> = { "tray-floor": "tray floor", "wall-left": "tray side", "wall-right": "tray side", "front-wall": "tray's front wall", canopy: "canopy", tailgate: "tailgate", "truck-cab": "truck cab", "truck-chassis": "truck" };
const move = (h: Hull, t: Truck) => { const o = new Float64Array(h.length); for (let i = 0; i < h.length; i += 3) o.set(siteToEx(truckToSite(t, [h[i], h[i + 1], h[i + 2]])), i); return o; };
export interface Yard { truck: Truck; all: Hull; parts: { id: string; hull: Hull }[] }
const yardOf = (truck: Truck): Yard => ({ truck, all: move(WHOLE, truck), parts: TRUCK.map(p => ({ id: p.id, hull: move(p.local, truck) })) });
const arm = new Arm(), LINK: Record<LinkName, Hull> = { boom: new Float64Array(24), stick: new Float64Array(24), bucket: new Float64Array(30) };
/** Nearest truck part to the arm, metres. Exact below `enough`, otherwise only known to be more. */
export function truckGap(y: Yard, j: Joints, enough = STEEL): { gap: number; id: string; link: string } {
  arm.set(j.boom, j.stick, j.bucket); const c = Math.cos(j.yaw), s = Math.sin(j.yaw), best = { gap: enough, id: "", link: "" };
  for (const l of LINKS) { const h = sweep(arm.poly[l], -HALF[l], HALF[l], LINK[l]); for (let i = 0; i < h.length; i += 3) { const x = h[i], z = h[i + 2]; h[i] = x * c + z * s; h[i + 2] = z * c - x * s; } if (hullGap(h, y.all, best.gap) >= best.gap) continue; for (const p of y.parts) { const g = hullGap(h, p.hull, best.gap); if (g < best.gap) { best.gap = g; best.id = p.id; best.link = l; } } }
  return best;
}
/** Truck-local plan position of an arm-plane point. */
const onTruck = (t: Truck, yaw: number, r: number, z = 0): P2 => { const e = PIVOT.e + r * Math.cos(yaw) + z * Math.sin(yaw) - t.x, n = PIVOT.n + r * Math.sin(yaw) - z * Math.cos(yaw) - t.y, c = Math.cos(t.h), s = Math.sin(t.h); return [e * c + n * s, e * s - n * c]; };
const inTray = (p: P2, inset = 0) => p[0] > TRAY.x0 + inset && p[0] < TRAY.x1 - inset && Math.abs(p[1]) < TRAY.half - inset;
/** Lowest bucket corner over the truck's footprint, less the tray rail. */
export function overRail(t: Truck, j: Joints): number { arm.set(j.boom, j.stick, j.bucket); const p = arm.poly.bucket; let m = Infinity; for (let i = 0; i < p.length; i += 2) for (const z of [-HALF.bucket, HALF.bucket]) { const q = onTruck(t, j.yaw, p[i], z); if (q[0] > TRAY.x0 - 0.1 && q[0] < TRAY.x1 + 0.3 && Math.abs(q[1]) < 1.12) m = Math.min(m, p[i + 1] - TRAY.rail); } return m; }

// ---------------------------------------------------------------- the ground
const SKIN: readonly P2[] = [X.tooth, ...SHELL];
/** How far the bucket steel is under ground that is not open, by the lead's rule: 0.6 m deep inside the dig limits, 0.02 m outside. Positive is too deep. */
export function buried(j: Joints): number { const a = armOf(j), [r, y] = pinOf(a), att = attOf(a), c = Math.cos(att), s = Math.sin(att), cy = Math.cos(j.yaw), sy = Math.sin(j.yaw); if (y + steelLow(att) > 0) return -Infinity; let d = -Infinity; for (const p of SKIN) { const q = r + p[0] * c - p[1] * s, up = y + p[0] * s + p[1] * c; for (const z of [-X.bucketWidth / 2, X.bucketWidth / 2]) { const e = PIVOT.e + q * cy + z * sy, n = PIVOT.n + q * sy - z * cy; d = Math.max(d, (e > DIG.e0 && e < DIG.e1 && n > DIG.n0 && n < DIG.n1 ? -0.6 : -0.02) - up); } } return d; }
const lowest = (j: Joints) => { const a = armOf(j); return pinOf(a)[1] + steelLow(attOf(a)); };

// ---------------------------------------------------------------- the walk
interface Fail { why: string; at: Joints; rank: number }
const read = (t: Float64Array, i: number): Joints => ({ yaw: t[4 * i], boom: t[4 * i + 1], stick: t[4 * i + 2], bucket: t[4 * i + 3] });
function walk(t: Float64Array, y: Yard, digs: boolean): Fail | null {
  const n = t.length / 4; let g0 = 0, s0 = 0, b0 = 0, l0 = 0, o0 = 0;
  for (let i = 0; i < n; i++) {
    const j = read(t, i), fail = (why: string): Fail => ({ why, at: j, rank: i / n });
    for (const k of JOINTS) if (j[k] < RANGE[k][0] - 1e-9 || j[k] > RANGE[k][1] + 1e-9) return fail(`The ${k} would pass its limit.`);
    const g = selfGap(j.yaw, j.boom, j.stick, j.bucket), pair = PAIRS[near.pair]; if (g < MARGIN && (i ? g < g0 - 1e-9 : g < 0)) return fail(`The ${pair[0]} would meet the machine's own ${pair[1].replace("track-left", "track").replace("track-right", "track")}.`);
    const s = truckGap(y, j); if (s.gap < STEEL && (i ? s.gap < s0 - 1e-6 : s.gap <= 0)) return fail(`The ${s.link} would hit the ${SAY[s.id] ?? "truck"}.`);
    const o = overRail(y.truck, j); if (o < 0.1 && i && o < o0 - 1e-9) return fail("The bucket would drop below the tray rail.");
    const b = buried(j); if (b > -0.005 && i && b > b0 + 1e-9) return fail("The bucket would dig outside the marked box or below its floor.");
    const l = lowest(j); if (!digs && l < AIR && i && l < l0 - 1e-6) return fail("The bucket would drag along the ground.");
    g0 = g; s0 = s.gap; b0 = b; l0 = l; o0 = o;
  } return null;
}
const planOf = (task: Task, t: Float64Array, notes: string[]): Plan => { const ticks = t.length / 4 - 1; return { ok: true, task, ticks, notes, at(tick) { const u = clamp(Number.isFinite(tick) ? tick : 0, 0, ticks), i = Math.min(ticks - 1, Math.floor(u)), w = u - i, a = read(t, i); if (w <= 0) return a; const b = read(t, i + 1); if (w >= 1) return b; for (const k of JOINTS) a[k] += (b[k] - a[k]) * w; return a; } }; };

// ---------------------------------------------------------------- pieces of a move
const knot = (a: A3, pace = 1): Knot => ({ a, pace }), pace = 1;
/** Loaded pose with the pin at r and the lowest bucket corner at height h, as level as the range allows. */
export function carryAt(r: number, h: number, level = LEVEL): A3 | null { let lo = h - 0.2, hi = h + 1.5; const f = (y: number) => { const a = loadedAt(r, y, level); return a && y + outlineLow(attOf(a)) - h; }; if (f(lo) === null) lo = h; let a: A3 | null = null; for (let i = 0; i < 30; i++) { const y = (lo + hi) / 2, v = f(y); if (v === null || v < 0) { lo = y; } else { hi = y; a = loadedAt(r, y, level); } } return a; }
/** Bucket angle fixed, pin placed so the tooth is at r and the lowest corner at least h up. */
const pourAt = (r: number, h: number, att: number) => { const o = outlineLow(att), up = X.tooth[0] * Math.sin(att) + X.tooth[1] * Math.cos(att); return toothTo(r, h - o + up, att); };
/** Boom straight up until the bucket is h clear of the floor. The bucket keeps its place on the boom, so this always opens gaps. */
function raised(a: A3, h: number): A3 { const low = (b: number) => { const q: A3 = [b, a[1], a[2]]; return pinOf(q)[1] + outlineLow(attOf(q)); }; if (low(a[0]) >= h) return a; let lo = a[0], hi: number = X.range.boom[1]; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (low(m) < h) lo = m; else hi = m; } return [hi, a[1], a[2]]; }
const between = (a: A3, b: A3, n: number, pace = 1) => Array.from({ length: n }, (_, i) => knot(a.map((v, k) => v + (b[k] - v) * (i + 1) / n) as unknown as A3, pace));
const turns = (from: number, to: number) => { const d = ((to - from) % TAU + TAU) % TAU, near = d > Math.PI ? d - TAU : d; return Math.abs(near) < 1e-9 ? [from] : [from + near, from + near - Math.sign(near) * TAU]; };
const OPEN: A3 = [58 * DEG, -138 * DEG, -40 * DEG];
type Try = { t: Float64Array; digs?: boolean };
/** First attempt that passes the walk, or the failure that got furthest. */
function first(y: Yard, tries: Iterable<Try | null>): Float64Array | Fail | null { let worst: Fail | null = null; for (const q of tries) { if (!q) continue; const f = walk(q.t, y, !!q.digs); if (!f) return q.t; if (!worst || f.rank > worst.rank) worst = f; } return worst; }
/** Gets the arm from anywhere to a pose above ground: straight there if that is clear, otherwise boom up, turn, boom down. */
function* go(from: Joints, to: A3, yaw: number, loaded = false): Generator<Try> {
  const a = armOf(from), far = turns(from.yaw, yaw);
  for (const w of far) {
    const spin = yawClock([{ yaw: from.yaw, pace }, { yaw: w, pace }]);
    if (w === far[0]) yield { t: table(armClock([knot(a), knot(to)]), spin, 0) };
    for (const h of [RAIL, 2.75, 3.1]) { const up = raised(a, h), over = raised(to, h), mid = loaded ? [] : [knot(OPEN)]; for (const via of [[], mid]) { if (via === mid && !mid.length) continue; const lift = armClock([knot(a), knot(up)]), cross = armClock([knot(up), ...via, knot(over)]), down = armClock([knot(over), knot(to)]); for (const early of [0.6, 0]) { const lead = Math.round(lift.length * (1 - early * 0.5)), hold = Math.max(0, Math.round((lead + spin.length) - (lift.length + cross.length) - early * down.length)); yield { t: table([...lift, ...cross, ...Array(hold).fill(cross[cross.length - 1]), ...down], spin, lead) }; } } }
  }
}
const refuse = (task: Task, why: string, nearest?: Joints): Refusal => ({ ok: false, task, why, ...(nearest ? { nearest } : {}) });
const settle = (task: Task, r: Float64Array | Fail | null, notes: string[]): Plan | Refusal => (r instanceof Float64Array ? planOf(task, r, notes) : r ? refuse(task, r.why, r.at) : refuse(task, "The arm cannot reach that from here."));

// ---------------------------------------------------------------- cut
/** Tooth at a site point. The bucket is moved toward the middle of the box until none of its buried steel is outside. */
function dig(e: number, n: number, up: number, att: number): Joints | null { for (let i = 0; i < 6; i++) { const [r, yaw] = polar(e, n), a = toothTo(r, up, att); if (!a) return null; const out = overhang(yaw, a); if (Math.abs(out) < 1e-4) return jointsOf(yaw, a); e -= out; } const [r, yaw] = polar(e, n), a = toothTo(r, up, att); return a && jointsOf(yaw, a); }
function overhang(yaw: number, a: A3): number { const [r, y] = pinOf(a), att = attOf(a), c = Math.cos(att), s = Math.sin(att); let lo = 0, hi = 0; for (const p of SKIN) if (y + p[0] * s + p[1] * c < -0.005) for (const z of [-0.45, 0.45]) { const e = (r + p[0] * c - p[1] * s) * Math.cos(yaw) + z * Math.sin(yaw); hi = Math.max(hi, e - (DIG.e1 - EDGE)); lo = Math.min(lo, e - (DIG.e0 + EDGE)); } return hi + lo; }
/** Deepest the tooth may be at this attitude and still keep the shell off the floor of the cut. */
const depth = (att: number, want: number) => Math.max(want, FLOOR + heel(att));
/** Curl while rising, tooth still under grade, until the lip is within `hold` of level. Returns null where the bucket range cannot. */
function curl(e: number, n0: number, n1: number, up: number, att: number, hold: number, n = 14): Joints[] | null { const out: Joints[] = [], end = LEVEL + hold; for (let i = 1; i <= n; i++) { const u = i / n, q = att + (Math.min(att, end) - att) * u, j = dig(e, n0 + (n1 - n0) * u, Math.min(-0.03, depth(q, up + (-0.13 - up) * u ** 1.5)), q); if (!j) return null; out.push(j); } return out; }
/** Farthest north a tooth can leave the ground at this lean, along one column of cells. Set by the bucket's -100 deg stop. */
function leave(e: number, hold: number): number { let lo = DIG.n0 + 0.1, hi = 13.5; const ok = (n: number) => !!dig(e, n, -0.02, LEVEL + hold); if (!ok(lo)) return NaN; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } return lo; }
/** How far past its own cell a cut may travel to shut the bucket, metres. */
const DRIFT = 1.35;
const byYaw = (list: Joints[], pace: number): { arm: Knot[]; yaw: number[] } => ({ arm: list.map(j => knot(armOf(j), pace)), yaw: list.map(j => j.yaw) });
export const above = (i: number): Joints | null => { const c = cell(i); return dig(c.e, c.n + 0.5, 0.45, -82 * DEG); };
function cut(from: Joints, i: number, y: Yard): Plan | Refusal {
  const c = cell(i), top = above(i), n0 = Math.min(c.n + 0.55, DIG.n1 - 0.3), n1 = Math.max(DIG.n0 + 0.16, c.n - 0.55); if (!top) return refuse("cut", `Cell ${i + 1} is out of reach.`);
  const line: Joints[] = []; for (let k = 0; k <= 16; k++) { const u = k / 16, bite = clamp(u / 0.3, 0, 1), j = dig(c.e, n0 + (n1 - n0) * u, 0.02 + (DRAG - 0.02) * Math.sin(bite * Math.PI / 2), (-84 - 32 * u) * DEG); if (!j) return refuse("cut", `Cell ${i + 1} is out of reach at full depth.`); line.push(j); }
  // The far row has to come most of the way in before the bucket can shut: flatter means farther in, so stop short of the next row but one.
  let last: Joints[] | null = null, hold = 0, n2 = n1; for (const h of HOLDS) { const out = leave(c.e, h) - 0.06; if (!(out > n1 - DRIFT)) continue; n2 = Math.min(n1, out); last = curl(c.e, n1, n2, DRAG, -116 * DEG, h); if (last) { hold = h; break; } }
  if (!last) return refuse("cut", `Cell ${i + 1} is too far out to curl the bucket shut before it leaves the ground.`, line[16]);
  const path = [top, ...line, ...last], arm = armClock([...byYaw(path.slice(0, 2), 1).arm, ...byYaw(line.slice(1), 0.62).arm, ...byYaw(last, 0.8).arm]), yaw = follow(path, arm);
  const r = first(y, (function* (): Generator<Try> { for (const q of go(from, armOf(top), top.yaw)) yield walk(q.t, y, false) ? q : { t: chain(q.t, table(arm, yaw, 0)), digs: true }; })());
  return settle("cut", r, [`Tooth from ${m1(polar(c.e, n0)[0])} m in to ${m1(polar(c.e, n2)[0])} m, ${(-DRAG).toFixed(2)} m deep.`, `Leaves the ground ${deg(hold)} deg off level.`]);
}
/** Yaw at each arm sample, by matching stick, boom and bucket progress along the path. */
function follow(path: Joints[], arm: number[][]): number[][] { let k = 0; const w0 = path[0].yaw; return arm.map(a => { let best = Infinity, yaw = w0, at = k; for (let i = k; i < Math.min(path.length - 1, k + 3); i++) { const p = armOf(path[i]), q = armOf(path[i + 1]); let pq = 0, ap = 0; for (let m = 0; m < 3; m++) { pq += (q[m] - p[m]) ** 2; ap += (a[m] - p[m]) * (q[m] - p[m]); } const t = pq > 0 ? clamp(ap / pq, 0, 1) : 1; let d = 0; for (let m = 0; m < 3; m++) d += (p[m] + (q[m] - p[m]) * t - a[m]) ** 2; if (d < best - 1e-15) { best = d; yaw = path[i].yaw + (path[i + 1].yaw - path[i].yaw) * t; at = i; } } k = at; return [yaw]; }); }
/** Two tables end to end, the second continuing from where the first stopped, whole turns included. */
function chain(a: Float64Array, b: Float64Array): Float64Array { const turn = a[a.length - 4] - b[0], out = new Float64Array(a.length + b.length - 4); out.set(a); for (let i = 4; i < b.length; i++) out[a.length + i - 4] = b[i] + (i % 4 ? 0 : turn); return out; }

// ---------------------------------------------------------------- lift
const CARRY = 4.4;
function lift(from: Joints, y: Yard): Plan | Refusal {
  const a = armOf(from), tooth = toothOf(a), lean = tiltOf(a), goal = carryAt(CARRY, RAIL)!, knots: Knot[] = [knot(a)]; let base: Float64Array | null = null, now = from; const notes: string[] = [];
  if (tooth[1] < 0 && Math.abs(lean) > 27 * DEG) {
    const e = PIVOT.e + tooth[0] * Math.cos(from.yaw), n = PIVOT.n + tooth[0] * Math.sin(from.yaw); let path: Joints[] | null = null; if (lean > 0) for (const h of HOLDS) { const out = leave(e, h) - 0.06; if (out > n - DRIFT && (path = curl(e, n, Math.min(n, out), Math.min(tooth[1], -0.1), attOf(a), h))) break; }
    if (!path) return refuse("lift", "The bucket cannot curl shut before it leaves the ground here.", from); const all = [from, ...path], track = armClock(byYaw(all, 0.8).arm); base = table(track, follow(all, track), 0); now = path[path.length - 1]; knots[0] = knot(armOf(now)); notes.push("Curls shut in the ground first.");
  }
  const b = armOf(now), [r0, y0] = pinOf(b), g = pinOf(goal), q0 = attOf(b), loose = Math.abs(tiltOf(b)) > 60 * DEG;
  // Straight up until the shell is out of the cut, then in and up to the carry, levelling all the way.
  const up = Math.max(0, 0.25 - y0 - steelLow(LEVEL)), mk = (rise: number): Try | null => { const k = [...knots]; for (let i = 1; i <= 24; i++) { const u = i / 24, h = u * (rise + Math.hypot(g[0] - r0, g[1] - y0 - rise)), v = h <= rise ? [r0, y0 + h] : (() => { const t = clamp((h - rise) / Math.max(1e-6, Math.hypot(g[0] - r0, g[1] - y0 - rise)), 0, 1); return [r0 + (g[0] - r0) * t, y0 + rise + (g[1] - y0 - rise) * t]; })(), p = loadedAt(v[0], v[1], q0 + (LEVEL - q0) * clamp(1.6 * u, 0, 1)); if (!p) return null; k.push(knot(p)); } k.push(knot(goal)); const t = table(armClock(k), [[now.yaw]], 0); return { t: base ? chain(base, t) : t, digs: true }; };
  const r = first(y, (function* (): Generator<Try | null> { if (!loose) for (const f of [0, 0.3, 0.6, 1, 1.8]) yield mk(up * f); for (const q of go(now, goal, now.yaw, true)) yield base ? { t: chain(base, q.t), digs: true } : q; })());
  return settle("lift", r, [...notes, `Carries with the bucket pin ${CARRY} m out and the load ${deg(Math.abs(tiltOf(goal)))} deg off level.`]);
}

// ---------------------------------------------------------------- over the truck
export interface Aim { yaw: number; /** Lip target, near inside of the rail along the line, and how far off level the load is as the lip crosses it. */ r: number; rail: number; lean: number; slid: number }
/** The reach-over path: the lowest pose that clears the rail is also the most level one, by pin distance. The farthest whose lip is no farther out than asked. */
const reachOver = (lip: number, h: number): A3 | null => { let lo = 3.4, hi = 8.6; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, a = carryAt(m, h); if (!a || toothOf(a)[0] > lip) hi = m; else lo = m; } return carryAt(lo, h); };
/** Where to pour: the middle of the tray opening, or along its length if the load would otherwise pass its slope before the lip is over the rail. A string says why not. */
export function aimAt(t: Truck, h = RAIL): Aim | string {
  const mid = (TRAY.x0 + TRAY.x1) / 2, c = truckToSite(t, [mid, 0, 0]), r0 = polar(c[0], c[1])[0]; let best: Aim | null = null;
  for (let i = 0; i <= 15; i++) for (const sgn of i ? [1, -1] : [1]) { const slid = sgn * i * 0.1, p = truckToSite(t, [mid + slid, 0, 0]), [r, yaw] = polar(p[0], p[1]); if (r < NEAR || r > 9) continue; let rail = r; while (rail > 0 && inTray(onTruck(t, yaw, rail - 0.01))) rail -= 0.01; const a = reachOver(Math.min(rail, r), h), aim = a && { yaw, r, rail, lean: tiltOf(a), slid }; if (aim && (!best || (best.lean > REPOSE && aim.lean < best.lean - 0.2 * DEG))) best = aim; if (best && best.lean <= REPOSE) return best; }
  if (best && best.lean <= EMPTY) return best; if (r0 < 5) return `The middle of the tray is only ${m1(r0)} m away, too close to bring the bucket over. Move the truck out.`;
  return best ? `The truck is too far away. The tray is ${m1(r0)} m out, and the bucket would be ${deg(best.lean)} deg off level before the lip got there, so the load would be gone.` : `The truck is too far away. The tray is ${m1(r0)} m out, past the end of the arm.`;
}
const NEAR = 3.4;
function swing(from: Joints, y: Yard, task: Task = "swing"): Plan | Refusal {
  const aim = aimAt(y.truck); if (typeof aim === "string") return refuse(task, aim); const a = armOf(from), notes = [`Aims at the tray opening, ${m1(aim.r)} m out.`];
  const r = first(y, (function* (): Generator<Try | null> { for (const h of [RAIL, 2.75, 3.1, 3.5]) { const c = carryAt(CARRY, h); if (!c) continue; for (const w of turns(from.yaw, aim.yaw)) { const spin = yawClock([{ yaw: from.yaw, pace }, { yaw: w, pace }]), up = armClock([knot(a), knot(c)]); yield { t: table(up, spin, 0) }; yield { t: table(up, spin, up.length) }; yield { t: table([...armClock([knot(a), knot(raised(a, h))]), ...armClock([knot(raised(a, h)), knot(c)])], spin, up.length + 20) }; } } yield* go(from, carryAt(CARRY, RAIL)!, aim.yaw, true); })());
  return settle(task, r, notes);
}
/** Bucket angle at the end of the pour, and how far past the rail the lip goes before the bucket opens. */
const POUR = 5 * DEG, PAST = 0.16;
function dump(from: Joints, y: Yard): Plan | Refusal {
  const aim = aimAt(y.truck); if (typeof aim === "string") return refuse("dump", aim); let base: Float64Array | null = null, now = from; const off = Math.abs(turns(from.yaw, aim.yaw)[0] - from.yaw), lip = toothOf(armOf(from)), over = inTray(onTruck(y.truck, from.yaw, lip[0]), 0.05) && lip[1] > TRAY.rail;
  if (!over && (off > 0.02 || pinOf(armOf(from))[0] > aim.r + 1 || lowest(from) < TRAY.rail)) { const s = swing(from, y, "dump"); if (!s.ok) return s; base = new Float64Array(4 * (s.ticks + 1)); for (let i = 0; i <= s.ticks; i++) { const j = s.at(i); base.set([j.yaw, j.boom, j.stick, j.bucket], 4 * i); } now = s.at(s.ticks); }
  const a = armOf(now), yaw = over ? now.yaw : now.yaw + turns(now.yaw, aim.yaw)[0] - now.yaw, notes: string[] = [];
  const r = first(y, (function* (): Generator<Try | null> { for (const h of [RAIL, 2.45, 2.75, 3.1]) for (const reachBy of [aim.r, aim.r - 0.4, aim.r + 0.4]) {
    const k: Knot[] = [knot(a)], pour = (lip: number, q0: number) => { for (let i = 1; i <= 20; i++) { const u = i / 20, p = pourAt(lip + (reachBy - lip) * clamp(2.2 * u, 0, 1), h + 0.03, q0 + (POUR - q0) * u) ?? pourAt(lip + (reachBy - lip) * clamp(2.2 * u, 0, 1), h + 0.03, Math.min(q0 + (POUR - q0) * u, -30 * DEG)); if (p) k.push(knot(p, 0.9)); } };
    if (over) { pour(lip[0], attOf(a)); if (k.length < 2) continue; } else { const p0 = pinOf(a)[0], end = reachOver(Math.min(aim.rail + PAST, reachBy), h); if (!end) continue; const p1 = pinOf(end)[0]; for (let i = 1; i <= 16; i++) { const c = carryAt(p0 + (p1 - p0) * i / 16, h); if (c) k.push(knot(c)); } pour(toothOf(end)[0], attOf(end)); }
    if (over && Math.abs(attOf(a) - POUR) < 12 * DEG) { const shake: A3 = [a[0], a[1], clamp(a[2] - 14 * DEG, X.range.bucket[0], X.range.bucket[1])]; k.splice(1, k.length, knot(shake), knot(a), knot(shake), knot(a)); }
    const t = table(armClock(k), yawClock([{ yaw: now.yaw, pace }, { yaw, pace }]), 0); yield { t: base ? chain(base, t) : t };
  } })());
  if (r instanceof Float64Array) { const s = loadReport(r, y.truck); notes.push(`Aims at the tray opening, ${m1(aim.r)} m out${aim.slid ? `, ${m1(Math.abs(aim.slid))} m along from its middle to keep the load flatter` : ""}.`, `Load ${deg(s.atRail)} deg off level as the lip crosses the rail.`); if (s.early > 0) notes.push(`Past ${deg(REPOSE)} deg for ${s.early} ticks before the lip is over the tray. Some will miss.`); }
  return settle("dump", r, notes);
}
/** Real tilt along a table: ticks past the assumed slope before the lip is inside the tray, and the tilt as it gets there. */
export function loadReport(t: Float64Array, truck: Truck) { let early = 0, atRail = NaN; for (let i = 0; i < t.length / 4; i++) { const j = read(t, i), a = armOf(j), [r, up] = toothOf(a), p = onTruck(truck, j.yaw, r); if (inTray(p) && up > TRAY.rail) { atRail = Math.abs(tiltOf(a)); break; } if (Math.abs(tiltOf(a)) > REPOSE) early++; } return { early, atRail }; }

export function plan(task: Task, from: Joints, at: { cell: number; truck: Truck }): Plan | Refusal {
  if (!JOINTS.every(k => Number.isFinite(from[k])) || ![at.truck.x, at.truck.y, at.truck.h].every(Number.isFinite)) return refuse(task, "The pose or the truck position is not a number.");
  if (JOINTS.some(k => from[k] < RANGE[k][0] - 1e-9 || from[k] > RANGE[k][1] + 1e-9)) return refuse(task, "The arm is past one of its limits.");
  if ((task === "cut" || task === "return") && !(Number.isInteger(at.cell) && at.cell >= 0 && at.cell < 12)) return refuse(task, "There is no such cell.");
  if (selfGap(from.yaw, from.boom, from.stick, from.bucket) <= 0) return refuse(task, "The arm is already touching the machine. Back it out by hand first.", from);
  const y = yardOf(at.truck);
  if (task === "cut") return cut(from, at.cell, y); if (task === "lift") return lift(from, y); if (task === "swing") return swing(from, y); if (task === "dump") return dump(from, y);
  const top = above(at.cell); return top ? settle("return", first(y, go(from, armOf(top), top.yaw)), [`Back over cell ${at.cell + 1}.`]) : refuse("return", `Cell ${at.cell + 1} is out of reach.`);
}
/** For the checks and studies in this directory. */
export { yardOf, table, armClock, walk, knot };
