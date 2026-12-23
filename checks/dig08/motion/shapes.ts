// Bodies as convex corner lists, and the signed gap between them. Scratch buffers are reused so a tick allocates nothing.
import { EXCAVATOR as X, type P2 } from "../earth/src/linkage"; import { CONTACT_SHAPES, type ContactShape } from "../earth/src/contact";
export type Poly = Float64Array; export type Hull = Float64Array<ArrayBuffer>;
const flat = (p: readonly P2[]) => Float64Array.from(p.flatMap(q => [q[0], q[1]]));
const LOCAL = { boom: flat(X.outline.boom), stick: flat(X.outline.stick), bucket: flat(X.outline.bucket) }, shape = (id: string) => CONTACT_SHAPES.find(s => s.id === id)!;
export type LinkName = keyof typeof LOCAL; export const LINKS: readonly LinkName[] = ["boom", "stick", "bucket"];
export const HALF: Record<LinkName, number> = { boom: shape("boom").z1!, stick: shape("stick").z1!, bucket: shape("bucket").z1! };

/** Link outlines in the arm plane of the slewing house, (forward, up). */
export class Arm {
  readonly poly: Record<LinkName, Poly> = { boom: new Float64Array(8), stick: new Float64Array(8), bucket: new Float64Array(10) };
  a2 = 0; a3 = 0; sx = 0; sy = 0; bx = 0; by = 0;
  set(boom: number, stick: number, bucket: number) {
    const a2 = this.a2 = boom + stick, a3 = this.a3 = a2 + bucket, c1 = Math.cos(boom), s1 = Math.sin(boom), c2 = Math.cos(a2), s2 = Math.sin(a2), [px, py] = X.boomPivot;
    this.sx = px + X.stickPivot[0] * c1; this.sy = py + X.stickPivot[0] * s1; this.bx = this.sx + X.bucketPivot[0] * c2; this.by = this.sy + X.bucketPivot[0] * s2;
    place(LOCAL.boom, px, py, c1, s1, this.poly.boom); place(LOCAL.stick, this.sx, this.sy, c2, s2, this.poly.stick); place(LOCAL.bucket, this.bx, this.by, Math.cos(a3), Math.sin(a3), this.poly.bucket); return this;
  }
}
function place(p: Poly, x: number, y: number, c: number, s: number, out: Poly) { for (let i = 0; i < p.length; i += 2) { out[i] = x + p[i] * c - p[i + 1] * s; out[i + 1] = y + p[i] * s + p[i + 1] * c; } }

/** Signed distance between two convex polygons, corners counter-clockwise. Overlap comes back as minus the smallest push that parts them. */
export function polyGap(a: Poly, b: Poly): number {
  const s = Math.max(faceGap(a, b), faceGap(b, a)); if (s <= 0) return s;
  return Math.sqrt(Math.min(cornerGap2(a, b), cornerGap2(b, a)));
}
function faceGap(a: Poly, b: Poly): number {
  let best = -Infinity;
  for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) { const dx = a[i] - a[j], dy = a[i + 1] - a[j + 1], l = Math.hypot(dx, dy); let m = Infinity; for (let k = 0; k < b.length; k += 2) { const d = (b[k] - a[j]) * dy - (b[k + 1] - a[j + 1]) * dx; if (d < m) m = d; } if (m / l > best) best = m / l; }
  return best;
}
function cornerGap2(a: Poly, b: Poly): number {
  let best = Infinity;
  for (let i = 0, j = b.length - 2; i < b.length; j = i, i += 2) { const dx = b[i] - b[j], dy = b[i + 1] - b[j + 1], l = dx * dx + dy * dy; for (let k = 0; k < a.length; k += 2) { const ux = a[k] - b[j], uy = a[k + 1] - b[j + 1]; let t = (ux * dx + uy * dy) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ux - t * dx, ey = uy - t * dy, d = ex * ex + ey * ey; if (d < best) best = d; } }
  return best;
}

// ---------------------------------------------------------------- convex corner lists in space
/** A profile swept across z0..z1, as corners. */
export function sweep(p: Poly, z0: number, z1: number, out = new Float64Array(p.length * 3)): Hull { for (let i = 0, k = 0; i < p.length; i += 2) for (let e = 0; e < 2; e++) { out[k++] = p[i]; out[k++] = p[i + 1]; out[k++] = e ? z1 : z0; } return out; }
const S = new Float64Array(12), T = new Float64Array(12), V = new Float64Array(3), Q = new Float64Array(3), KEEP = new Int8Array(4), TRY = new Int8Array(4); let count = 0, keep = 0;
const closer = (x: number, y: number, z: number, d: number) => { const l = x * x + y * y + z * z; if (l < d) { Q[0] = x; Q[1] = y; Q[2] = z; return l; } return d; };
/** Nearest point to the origin on a corner, edge or triangle of S given by index; remembers which corners carry it. */
function onTriangle(a: number, b: number, c: number, d: number): number {
  const ax = S[3 * a], ay = S[3 * a + 1], az = S[3 * a + 2], ux = S[3 * b] - ax, uy = S[3 * b + 1] - ay, uz = S[3 * b + 2] - az, vx = S[3 * c] - ax, vy = S[3 * c + 1] - ay, vz = S[3 * c + 2] - az;
  const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, up = -(ux * ax + uy * ay + uz * az), vp = -(vx * ax + vy * ay + vz * az), det = uu * vv - uv * uv;
  if (det > 1e-14 * uu * vv) { const s = (vv * up - uv * vp) / det, t = (uu * vp - uv * up) / det; if (s >= 0 && t >= 0 && s + t <= 1) { const n = closer(ax + s * ux + t * vx, ay + s * uy + t * vy, az + s * uz + t * vz, d); if (n < d) { KEEP[0] = a; KEEP[1] = b; KEEP[2] = c; keep = 3; } return n; } }
  return onEdge(b, c, onEdge(a, c, onEdge(a, b, d)));
}
function onEdge(a: number, b: number, d: number): number {
  const ax = S[3 * a], ay = S[3 * a + 1], az = S[3 * a + 2], ux = S[3 * b] - ax, uy = S[3 * b + 1] - ay, uz = S[3 * b + 2] - az, l = ux * ux + uy * uy + uz * uz; let t = l > 0 ? -(ux * ax + uy * ay + uz * az) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const n = closer(ax + t * ux, ay + t * uy, az + t * uz, d); if (n < d) { keep = 0; if (t < 1) KEEP[keep++] = a; if (t > 0) KEEP[keep++] = b; } return n;
}
const side = (a: number, b: number, c: number, e: number) => {
  const ax = S[3 * a], ay = S[3 * a + 1], az = S[3 * a + 2], ux = S[3 * b] - ax, uy = S[3 * b + 1] - ay, uz = S[3 * b + 2] - az, vx = S[3 * c] - ax, vy = S[3 * c + 1] - ay, vz = S[3 * c + 2] - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  return -(nx * ax + ny * ay + nz * az) * (nx * (S[3 * e] - ax) + ny * (S[3 * e + 1] - ay) + nz * (S[3 * e + 2] - az));
};
/** Distance between two convex corner lists, 0 when they meet. `enough` returns early with a safe lower bound once the gap is known to be at least that. */
export function hullGap(a: Hull, b: Hull, enough = Infinity): number {
  V[0] = a[0] - b[0]; V[1] = a[1] - b[1]; V[2] = a[2] - b[2]; S.set(V); count = 1; let d2 = V[0] * V[0] + V[1] * V[1] + V[2] * V[2];
  for (let turn = 0; turn < 48; turn++) {
    if (d2 < 1e-20) return 0; let m = Infinity, n = -Infinity, ia = 0, ib = 0; const [x, y, z] = V;
    for (let i = 0; i < a.length; i += 3) { const p = a[i] * x + a[i + 1] * y + a[i + 2] * z; if (p < m) { m = p; ia = i; } } for (let i = 0; i < b.length; i += 3) { const p = b[i] * x + b[i + 1] * y + b[i + 2] * z; if (p > n) { n = p; ib = i; } }
    const low = m - n; if (low > 0 && low >= enough * Math.sqrt(d2)) return low / Math.sqrt(d2); if (d2 - low <= 1e-13 * d2 + 1e-18) break;
    const wx = a[ia] - b[ib], wy = a[ia + 1] - b[ib + 1], wz = a[ia + 2] - b[ib + 2]; let seen = false; for (let i = 0; i < count; i++) if (S[3 * i] === wx && S[3 * i + 1] === wy && S[3 * i + 2] === wz) seen = true; if (seen) break;
    S[3 * count] = wx; S[3 * count + 1] = wy; S[3 * count + 2] = wz; count++;
    let d = Infinity; keep = 0;
    if (count === 2) d = onEdge(0, 1, d); else if (count === 3) d = onTriangle(0, 1, 2, d);
    else { let out = false; for (const [p, q, r, e] of FACES) if (side(p, q, r, e) <= 0) { out = true; d = onTriangle(p, q, r, d); } if (!out) return 0; }
    if (!(d < d2)) break; for (let i = 0; i < keep; i++) TRY[i] = KEEP[i]; TRY.subarray(0, keep).sort(); for (let i = 0; i < keep; i++) for (let k = 0; k < 3; k++) T[3 * i + k] = S[3 * TRY[i] + k]; S.set(T); count = keep; V.set(Q); d2 = d;
  }
  return Math.sqrt(d2);
}
const FACES = [[0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 3, 1], [1, 2, 3, 0]] as const;
/** How deep a swept link outline sits in an upright box turned about the slew axis: the smallest push that parts them, over every face and edge-pair direction. */
export function hullDepth(link: Poly, a: Hull, b: Hull, c: number, s: number): number {
  let best = Infinity; const test = (x: number, y: number, z: number) => { const l = Math.hypot(x, y, z); if (l < 1e-9) return; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (let i = 0; i < a.length; i += 3) { const p = a[i] * x + a[i + 1] * y + a[i + 2] * z; a0 = Math.min(a0, p); a1 = Math.max(a1, p); } for (let i = 0; i < b.length; i += 3) { const p = b[i] * x + b[i + 1] * y + b[i + 2] * z; b0 = Math.min(b0, p); b1 = Math.max(b1, p); } best = Math.min(best, (a1 - b0) / l, (b1 - a0) / l); };
  // Box sides in the house frame: (c, 0, s) and (-s, 0, c).
  test(1, 0, 0); test(0, 0, 1); test(0, 1, 0); test(c, 0, s); test(-s, 0, c);
  for (let i = 0, j = link.length - 2; i < link.length; j = i, i += 2) { const x = link[i] - link[j], y = link[i + 1] - link[j + 1]; test(y, -x, 0); test(0, 0, x); test(y * s, -x * s, -y * c); test(y * c, -x * c, y * s); }
  return best;
}

// ---------------------------------------------------------------- the machine's own bodies
/** House boxes in the house frame. The tail's flat front face is the only part an arm in front of it can meet, so its bounds stand in for it. */
const boxOf = (s: ContactShape) => s.kind === "plan" ? [Math.min(...s.profile!.map(p => p[0])), s.z0!, -Math.max(...s.profile!.map(p => p[1])), Math.max(...s.profile!.map(p => p[0])), s.z1!, -Math.min(...s.profile!.map(p => p[1]))] : [...s.min!, ...s.max!];
const rect = (x0: number, y0: number, x1: number, y1: number) => new Float64Array([x0, y0, x1, y0, x1, y1, x0, y1]);
export const HOUSE = ["cab", "boom-foot", "tank", "engine", "deck", "tail", "turntable"].map(id => { const b = boxOf(shape(id)); return { id, face: rect(b[0], b[1], b[3], b[4]), z0: b[2], z1: b[5] }; });
export const BASE = ["track-left", "track-right", "carbody"].map(id => { const b = boxOf(shape(id)); return { id, y0: b[1], y1: b[4], plan: [[b[0], b[2]], [b[3], b[2]], [b[3], b[5]], [b[0], b[5]]] as const, hull: new Float64Array(24), far: Math.max(...[b[0], b[3]].flatMap(x => [b[2], b[5]].map(z => Math.hypot(x, z)))) }; });
const HOUSE_ALL = rect(Math.min(...HOUSE.map(h => h.face[0])), Math.min(...HOUSE.map(h => h.face[1])), Math.max(...HOUSE.map(h => h.face[2])), Math.max(...HOUSE.map(h => h.face[5])));
const BASE_FAR = Math.max(...BASE.map(b => b.far)), BASE_ALL = rect(-BASE_FAR, 0, BASE_FAR, Math.max(...BASE.map(b => b.y1)));
/** What is tested. Left out because they share a pin: boom with stick, stick with bucket, boom with every part of the house, house with the undercarriage. */
export const PAIRS: readonly (readonly [string, string])[] = [["bucket", "boom"], ...(["stick", "bucket"] as const).flatMap(l => HOUSE.map(h => [l, h.id] as const)), ...LINKS.flatMap(l => BASE.map(b => [l, b.id] as const))];
const arm = new Arm(), SWEPT: Record<LinkName, Hull> = { boom: new Float64Array(24), stick: new Float64Array(24), bucket: new Float64Array(30) };
export const near = { gap: 0, pair: 0 };
const join = (flatGap: number, z: number) => (flatGap > 0 && z > 0 ? Math.hypot(flatGap, z) : Math.max(flatGap, z));
/** Smallest signed gap of the arm against itself and the machine. Fills `near`; no allocation. */
export function selfGap(yaw: number, boom: number, stick: number, bucket: number): number {
  arm.set(boom, stick, bucket); let best = polyGap(arm.poly.bucket, arm.poly.boom), pair = 0;
  for (let l = 1; l < 3; l++) { const p = arm.poly[LINKS[l]], h = HALF[LINKS[l]]; if (faceGap(HOUSE_ALL, p) >= best) continue; for (let k = 0; k < HOUSE.length; k++) { const b = HOUSE[k], z = Math.max(b.z0 - h, -h - b.z1), g = join(polyGap(p, b.face), z); if (g < best) { best = g; pair = 1 + (l - 1) * HOUSE.length + k; } } }
  let turned = false; const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let l = 0; l < 3; l++) {
    const name = LINKS[l], p = arm.poly[name]; if (polyGap(p, BASE_ALL) >= best) continue;
    if (!turned) { turned = true; for (const b of BASE) { let k = 0; for (const [x, z] of b.plan) for (let e = 0; e < 2; e++) { b.hull[k++] = x * c - z * s; b.hull[k++] = e ? b.y1 : b.y0; b.hull[k++] = x * s + z * c; } } }
    sweep(p, -HALF[name], HALF[name], SWEPT[name]);
    for (let k = 0; k < BASE.length; k++) { let g = hullGap(SWEPT[name], BASE[k].hull, Math.max(best, 0)); if (g === 0) g = -hullDepth(p, SWEPT[name], BASE[k].hull, c, s); if (g < best) { best = g; pair = 1 + 2 * HOUSE.length + l * BASE.length + k; } }
  }
  near.gap = best; near.pair = pair; return best;
}
