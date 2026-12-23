// The adapter. One pose pair in; contacts, touched faces, a bounded proposal and whatever could not be settled out. It never changes the host's ground, never credits anything, and has no way to be told about a ghost.
import { EXCAVATOR as X } from "../earth/src/linkage"; import { LINES } from "../tooth/arm"; import { BUCKET_LOOSE } from "../tooth/bite"; import { TOUCH, lookAt, walk } from "../tooth/contact";
import { AREA, SIDE, cellOf, blockOf, keyOf, tileOf, xlTile } from "./dirt"; import { survey } from "./frame"; import { bucketOf, motionOf, squareness } from "./pose"; import { makeWork, sweep, type Swept, type Work } from "./sweep";
import type { Block, Contact, CutId, Ground, Limit, Opened, P3, Part, PatchBlock, Proposal, Pull, Stance, TileChange, Unresolved } from "./types";
export interface Host { readonly ground: Ground; /** The ground as the host has it now. Read, never written. */ readonly opened: Opened; readonly limit: Limit; /** EL that XL calls 0. Null on made-up ground. */ readonly zero: number | null }
const N = SIDE * SIDE, r = (v: number, n = 1e9) => Math.round(v * n) / n + 0;
export const freeze = <T>(o: T): T => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };
/** Two 32-bit lanes over the text. It ties a proposal's numbers to its patch; it is not a signature. */
export function digestOf(p: Omit<Proposal, "digest">): string { const { digest: _, ...rest } = p as Proposal; void _; const s = JSON.stringify(rest); let a = 0x811c9dc5, b = 0x1000193; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ (c + 7 + (i & 255)), 0x01000193) >>> 0; } return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0"); }
/** Refuses a pose no machine can have: not a number, not square, or a mirror image. */
export function check(s: Stance, what: string): void { const n = [...s.base.p, ...s.base.r, s.joints.yaw, s.joints.boom, s.joints.stick, s.joints.bucket]; if (!n.every(Number.isFinite)) throw new RangeError(`${what}: a number is missing`); const q = squareness(s.base.r); if (q > 1e-6) throw new RangeError(`${what}: the machine's axes are not a true rotation (off by ${q.toPrecision(2)}). A mirrored or stretched frame gives a wrong cut.`); for (const k of ["boom", "stick", "bucket"] as const) if (s.joints[k] < X.range[k][0] - 1e-6 || s.joints[k] > X.range[k][1] + 1e-6) throw new RangeError(`${what}: ${k} is outside its range`); }

const LINE = LINES;
/** Heights in a patch are kept to a hundredth of a millimetre, bounds rounded outwards. */
const fine = (v: number, way: (v: number) => number = Math.round) => way(v * 1e5) / 1e5;
/** Every time an edge crosses the source surface in one tick, to a millionth of a metre, and every stretch where there is none under it. */
export function crossings(g: Ground, zero: number | null, a: Stance, b: Stance, tick: number, gone: (x: number, n: number) => boolean): { contacts: Contact[]; missing: Unresolved[]; looks: number } {
  const m = motionOf(a, b), contacts: Contact[] = [], missing: Unresolved[] = []; let looks = 0;
  for (const l of LINE) {
    const at = (t: number): [P3, P3] => { const k = bucketOf(m.at(t)); return [k.put(l.p, l.z0), k.put(l.p, l.z1)]; }, first = at(0); let t = 0, inside = lookAt(g, ...first).low <= TOUCH;
    for (let i = 0; i < 64 && t < 1; i++) {
      const c = walk(g, { id: l.id, kind: l.kind, at, reach: m.reach }, inside ? "leave" : "touch", t); looks += c.looks;
      if (c.bare || c.reading === "unknown") missing.push({ kind: c.bare ? "no ground" : "reader", what: l.id, from: tick + (c.reading === "touch" ? t : c.from), to: tick + c.to, area: 0, why: c.bare ? "Some of this edge was over ground nobody has evidence for. Nothing is assumed there." : "The reader ran out of looks." });
      if (c.reading !== "touch") break; inside = !inside;
      if (c.at && c.triangle >= 0) contacts.push({ part: l.id, kind: l.kind, what: inside ? "in" : "out", from: tick + c.from, to: tick + c.to, at: c.at, project: zero === null ? null : survey(c.at, zero), face: g.faces[c.triangle], corners: g.corners[c.triangle], on: gone(c.at[0], -c.at[2]) ? "gone" : "soil" }); if (c.to >= 1) break; t = c.to;
    }
  } contacts.sort((p, q) => p.to - q.to || p.part.localeCompare(q.part)); return { contacts, missing, looks };
}
/** Is the ground at a plan point already lower than it lay? */
const wasCut = (...sets: (ReadonlyMap<number, Block> | ReadonlyMap<number, { block: Block }>)[]) => (x: number, n: number) => { const i = cellOf(x), k = cellOf(n), key = keyOf(blockOf(i), blockOf(k)); for (const s of sets) { const e = s.get(key), b = e && ("block" in e ? e.block : e); if (b) { const f = b.floor[(i - b.bx * SIDE) * SIDE + (k - b.bn * SIDE)]; if (f === f) return true; } } return false; };

/** One tick on a stroke's own copy: contacts, then the cut. */
export function tickOn(w: Work, zero: number | null, a: Stance, b: Stance, tick: number): { swept: Swept; contacts: Contact[]; missing: Unresolved[]; looks: number; biting: Pull["biting"] } {
  const c = crossings(w.ground, zero, a, b, tick, wasCut(w.own, w.base.blocks)), swept = sweep(w, a, b), contacts = [...c.contacts];
  for (const [part, t] of swept.took) { const g = w.ground.at(t.at[0], t.at[2]); contacts.push({ part, kind: part === "lip" ? "lip" : part === "shell" ? "shell" : "tooth", what: "in", from: tick + t.from, to: tick + t.to, at: t.at, project: zero === null ? null : survey(t.at, zero), face: g ? w.ground.faces[g.triangle] : "", corners: g ? w.ground.corners[g.triangle] : [], on: "opened" }); }
  contacts.sort((p, q) => p.to - q.to || p.part.localeCompare(q.part)); let biting: Pull["biting"] = null; if (swept.deepest) { const p = bucketOf(a).put(X.tooth, 0), q = bucketOf(b).put(X.tooth, 0); biting = { at: swept.deepest, depth: swept.depth, speed: Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) * 60 }; }
  return { swept, contacts, missing: c.missing, looks: c.looks, biting };
}
/** Ground the steel reached and nobody can speak for: no evidence there, or a limit with nothing to say. `seen` leaves out what was already told. */
export function silent(w: Work, from: number, to: number, seen: { ground: number; target: number } = { ground: 0, target: 0 }): Unresolved[] {
  const out: Unresolved[] = [], g = w.noGround.size - seen.ground, t = w.noTarget.size - seen.target; if (g > 0) out.push({ kind: "no ground", what: "bucket", from, to, area: r(g * AREA), why: "Steel passed low over cells with no evidence. They are not in this cut." }); if (t > 0) out.push({ kind: "no target", what: w.limit.name, from, to, area: r(t * AREA), why: "The limit has nothing to say here, so nothing was cut here." }); return out;
}
/** Everything a stroke's copy would change, as something to take or refuse. */
export function propose(w: Work, o: { id: CutId; from: number; to: number; a: Stance; b: Stance; first: Contact | null; last: Contact | null; missing: readonly Unresolved[] }): Proposal | null {
  const patch: PatchBlock[] = [], tiles = new Map<string, { tile: [number, number]; cells: number; v: number; l: number; h: number }>(), faces = new Map<number, number>(); let held = 0, near = 0, cells = 0, V = 0, L = 0, H = 0;
  for (const s of [...w.own.values()].filter(s => s.changed).sort((p, q) => p.block.bx - q.block.bx || p.block.bn - q.block.bn)) {
    const { bx, bn } = s.block, was = w.base.blocks.get(keyOf(bx, bn)), { h: lay, tilt } = s.lay, at: number[] = [], floor: (number | null)[] = [], low: number[] = [], high: (number | null)[] = []; let v = 0, l = 0, h = 0, n = 0;
    for (let q = 0; q < N; q++) {
      if (s.reach[q] !== s.reach[q]) continue; const f0 = was ? was.floor[q] : NaN, before = f0 === f0 ? f0 : lay[q], f2 = s.block.floor[q], f1 = f2 === f2 && f2 !== f0 ? fine(f2) : f2, l0 = was && was.low[q] === was.low[q] ? was.low[q] : lay[q] - tilt, h0 = was && was.high[q] === was.high[q] ? was.high[q] : lay[q] + tilt, up = Math.max(0, h0 - s.reach[q]), sure = s.sure[q], down = sure === sure ? Math.max(0, l0 - sure) : 0, d = f1 === f1 ? before - f1 : 0;
      if (s.deep[q] === s.deep[q]) { held += Math.max(0, Math.min(before, s.limit[q]) - s.deep[q]); if (w.limit.doubt.by > 0 && Math.max(s.deep[q], s.limit[q]) - s.limit[q] < w.limit.doubt.by) near++; }
      if (d > 0) { n++; faces.set(s.lay.triangle[q], (faces.get(s.lay.triangle[q]) ?? 0) + 1); } v += d; l += Math.min(down, d + 1); h += Math.max(up, d);
      at.push(q); floor.push(f1 === f1 ? f1 : null); low.push(fine(Math.min(l0, s.reach[q]), Math.floor)); { const hh = Math.min(h0, sure === sure ? sure : Infinity); high.push(was && was.high[q] === was.high[q] || sure === sure ? fine(hh, Math.ceil) : null); }
    }
    if (!at.length) continue; patch.push({ bx, bn, cells: at, floor, low, high }); const tile: [number, number] = [tileOf(bx * SIDE), tileOf(bn * SIDE)], k = tile.join(), e = tiles.get(k) ?? { tile, cells: 0, v: 0, l: 0, h: 0 }; e.cells += n; e.v += v; e.l += l; e.h += h; tiles.set(k, e); cells += n; V += v; L += l; H += h;
  }
  if (!cells) return null; const area = (n: number) => r(n * AREA), unresolved: Unresolved[] = [...o.missing, ...silent(w, o.from, o.to)]; if (near) unresolved.push({ kind: "near target", what: w.limit.name, from: o.from, to: o.to, area: area(near), why: `Within ${w.limit.doubt.by.toFixed(2)} m of the drawn level. ${w.limit.doubt.why}` });
  const changes: TileChange[] = [...tiles.values()].filter(t => t.cells || t.h > 0).sort((p, q) => p.tile[0] - q.tile[0] || p.tile[1] - q.tile[1]).map(t => ({ tile: t.tile, xl: xlTile(...t.tile), cells: t.cells, bank: { volume: r(t.v * AREA), low: r(t.l * AREA), high: r(t.h * AREA) } }));
  const p: Omit<Proposal, "digest"> = { schema: "row.candidate-cut/2", id: { ...o.id }, live: true, ground: { id: w.ground.id, source: w.ground.source, synthetic: w.ground.synthetic }, limit: { name: w.limit.name, source: w.limit.source, heldBack: r(held * AREA) }, time: { from: o.from, to: o.to, perSecond: 60 }, stance: { from: copy(o.a), to: copy(o.b) }, first: o.first, last: o.last, faces: [...faces].sort((a, b) => a[0] - b[0]).map(([t, n]) => ({ face: w.ground.faces[t], corners: [...w.ground.corners[t]], area: area(n) })), tiles: changes, bank: { volume: r(V * AREA), low: r(L * AREA), high: r(H * AREA) }, area: area(cells), loose: { bucketStruck: BUCKET_LOOSE.struck, bucketHeaped: BUCKET_LOOSE.heaped, inBucket: null, swell: null, why: "Bank soil is not loose soil, and nobody has said how much this ground swells. What is in the bucket is not worked out." }, unresolved, patch, credit: null };
  return freeze({ ...p, digest: digestOf(p) });
}
const copy = (s: Stance): Stance => ({ base: { p: [...s.base.p], r: [...s.base.r] as unknown as Stance["base"]["r"] }, joints: { ...s.joints } });
/** The whole adapter for a host that settles every tick. Pure: the same arguments give the same answer, and nothing is kept. */
export function pull(host: Host, before: Stance, after: Stance, tick: number, id: CutId): Pull {
  check(before, "before"); check(after, "after"); if (!Number.isInteger(tick) || tick < 0) throw new RangeError("A tick is a whole number from 0"); if (id.on !== host.opened.revision) throw new Error(`This id is for ground ${id.on}, the host has ${host.opened.revision}`);
  const w = makeWork(host.ground, host.opened, host.limit), t = tickOn(w, host.zero, before, after, tick), real = t.contacts.filter(c => c.on !== "gone" && c.kind !== "shell"), proposal = propose(w, { id, from: tick, to: tick + 1, a: before, b: after, first: real.find(c => c.what === "in") ?? null, last: [...real].reverse().find(c => c.what === "out") ?? null, missing: t.missing });
  const unresolved = proposal?.unresolved ?? [...t.missing, ...silent(w, tick, tick + 1)];
  return freeze({ tick, contacts: t.contacts, unresolved, proposal, biting: t.biting, credit: null });
}
export type { Part };
