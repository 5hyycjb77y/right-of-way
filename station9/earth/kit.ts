// Shared geometry kit: chamfered solids, finishes, procedural textures and the paint/dust/mud dressing pass.
// Everything is generated from numbers here. No image, font, model file or network request.
import * as THREE from "three";
import type { P2, P3 } from "./linkage";
import { clamp, smooth } from "./linkage";
import { bakedAo } from "./ao-data";

export type Lod = 0 | 1 | 2;

// ---------------------------------------------------------------- finishes and paints
/** Column in the 8 x 1 finish strip: [roughness, metalness]. */
const FINISH = {
  paint: [0.44, 0.0], steel: [0.42, 0.82], chrome: [0.13, 1.0], cast: [0.72, 0.35],
  rubber: [0.88, 0.0], dirt: [0.97, 0.0], lamp: [0.18, 0.0], satin: [0.62, 0.05],
} as const;
export type Finish = keyof typeof FINISH;
const FINISH_NAMES = Object.keys(FINISH) as Finish[];
export interface Paint { rgb: P3; finish: Finish }
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const hex = (h: string): P3 => [0, 2, 4].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255)) as P3;
const paint = (h: string, finish: Finish): Paint => ({ rgb: hex(h), finish });
export const PAINT = {
  marigold: paint("e39a1c", "paint"), cream: paint("efe6cd", "paint"), jade: paint("0d6e74", "paint"), jadeDark: paint("0a4f56", "paint"),
  scarlet: paint("c93a24", "paint"), black: paint("191d20", "satin"), frame: paint("2b3236", "satin"), seat: paint("38443c", "satin"),
  steel: paint("8d9396", "steel"), worn: paint("a8a59d", "steel"), pin: paint("b7bbbc", "steel"), chrome: paint("e4e8ea", "chrome"),
  cast: paint("4a4f50", "cast"), track: paint("5b5650", "cast"), rubber: paint("1d2022", "rubber"), hose: paint("17191a", "rubber"),
  lamp: paint("fff0c4", "lamp"), amber: paint("ff9a1f", "lamp"), red: paint("b3201a", "lamp"), mud: paint("6a4f38", "dirt"),
  oak: paint("98683a", "satin"), grille: paint("3a4347", "steel"),
} satisfies Record<string, Paint>;
const MUD = hex("6a4f38"), DUST = hex("b49a78"), PRIMER = hex("8f8a80");

// ---------------------------------------------------------------- deterministic noise
const h3 = (x: number, y: number, z: number, s: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (t: number) => t * t * (3 - 2 * t);
/** Value noise in 0..1. */
export function noise3(x: number, y: number, z: number, s = 1): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = fade(x - X), v = fade(y - Y), w = fade(z - Z);
  const m = (a: number, b: number, t: number) => a + (b - a) * t;
  const f = (i: number, j: number, k: number) => h3(X + i, Y + j, Z + k, s);
  return m(m(m(f(0, 0, 0), f(1, 0, 0), u), m(f(0, 1, 0), f(1, 1, 0), u), v), m(m(f(0, 0, 1), f(1, 0, 1), u), m(f(0, 1, 1), f(1, 1, 1), u), v), w);
}
/** Tileable fractal noise for the textures. */
function tileNoise(u: number, v: number, cells: number, octaves: number, seed: number): number {
  let sum = 0, amp = 0.5, tot = 0, c = cells;
  for (let o = 0; o < octaves; o++) {
    const x = u * c, y = v * c, X = Math.floor(x), Y = Math.floor(y), a = fade(x - X), b = fade(y - Y), w = (i: number) => ((i % c) + c) % c;
    const f = (i: number, j: number) => h3(w(X + i), w(Y + j), o, seed);
    sum += amp * ((f(0, 0) * (1 - a) + f(1, 0) * a) * (1 - b) + (f(0, 1) * (1 - a) + f(1, 1) * a) * b);
    tot += amp; amp *= 0.5; c *= 2;
  }
  return sum / tot;
}

// ---------------------------------------------------------------- materials
export interface Materials {
  clean: THREE.MeshStandardMaterial; muddy: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial; soil: THREE.MeshStandardMaterial;
}
const N = 256;
const texture = (px: Uint8Array, srgb: boolean) => {
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
};
const field = (f: (u: number, v: number) => number) => {
  const a = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) a[j * N + i] = f(i / N, j / N); return a;
};
const albedo = (a: Float32Array, map: (h: number) => P3) => {
  const px = new Uint8Array(N * N * 4); a.forEach((h, i) => { const c = map(h); for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.round(255 * clamp(c[k], 0, 1)); px[i * 4 + 3] = 255; });
  return texture(px, true);
};
const normals = (a: Float32Array, gain: number) => {
  const px = new Uint8Array(N * N * 4), at = (i: number, j: number) => a[((j + N) % N) * N + ((i + N) % N)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (at(i - 1, j) - at(i + 1, j)) * gain, y = (at(i, j - 1) - at(i, j + 1)) * gain, l = Math.hypot(x, y, 1), o = (j * N + i) * 4;
    px[o] = Math.round(127.5 + 127.5 * x / l); px[o + 1] = Math.round(127.5 + 127.5 * y / l); px[o + 2] = Math.round(127.5 + 127.5 / l); px[o + 3] = 255;
  }
  return texture(px, false);
};
function buildMaterials(): { set: Materials; textures: THREE.Texture[] } {
  const film = field((u, v) => tileNoise(u, v, 6, 5, 11)), streak = field((u, v) => tileNoise(u, v * 0.999, 24, 3, 5));
  const grime = field((u, v) => { const i = Math.round(v * N) % N * N + Math.round(u * N) % N; return 0.7 * film[i] + 0.3 * streak[i]; });
  const spat = field((u, v) => tileNoise(u, v, 9, 5, 71)), fine = field((u, v) => tileNoise(u, v, 40, 3, 3)), clod = field((u, v) => tileNoise(u, v, 7, 6, 29));
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const cleanMap = albedo(grime, h => { const g = 0.86 + 0.14 * smooth(0.3, 0.62, h); return [g, g * 0.995, g * 0.98]; });
  const mudMap = albedo(spat, h => { const m = smooth(0.5, 0.6, h), g = 0.93 - 0.1 * smooth(0.36, 0.5, h); return [mix(g, 0.6, m), mix(g * 0.985, 0.52, m), mix(g * 0.95, 0.46, m)]; });
  const soilMap = albedo(clod, h => { const t = smooth(0.25, 0.75, h); return [mix(0.6, 1, t), mix(0.58, 0.985, t), mix(0.56, 0.96, t)]; });
  const paintN = normals(fine, 1.1), mudN = normals(spat, 9), soilN = normals(clod, 16);
  const strip = new Uint8Array(8 * 4);
  FINISH_NAMES.forEach((n, i) => { strip[i * 4] = 255; strip[i * 4 + 1] = Math.round(255 * FINISH[n][0]); strip[i * 4 + 2] = Math.round(255 * FINISH[n][1]); strip[i * 4 + 3] = 255; });
  const finish = new THREE.DataTexture(strip, 8, 1, THREE.RGBAFormat); finish.channel = 1; finish.needsUpdate = true;
  const machine = (name: string, map: THREE.Texture, n: THREE.Texture, s: number) => new THREE.MeshStandardMaterial({
    name, vertexColors: true, map, normalMap: n, normalScale: new THREE.Vector2(s, s), roughness: 1, metalness: 1, roughnessMap: finish, metalnessMap: finish,
  });
  return {
    set: {
      clean: machine("opus-earth-paint", cleanMap, paintN, 0.28), muddy: machine("opus-earth-paint-muddy", mudMap, mudN, 0.7),
      glass: new THREE.MeshStandardMaterial({ name: "opus-earth-glass", color: 0x7fa3a6, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
      soil: new THREE.MeshStandardMaterial({ name: "opus-earth-soil", vertexColors: true, map: soilMap, normalMap: soilN, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 1, metalness: 0 }),
    }, textures: [cleanMap, mudMap, soilMap, paintN, mudN, soilN, finish],
  };
}
let shared: ReturnType<typeof buildMaterials> | null = null, users = 0;
/** One material set for every live machine. The last dispose() frees it. */
export function acquireMaterials(): Materials { shared ??= buildMaterials(); users++; return shared.set; }
export function releaseMaterials(): void {
  if (users === 0 || --users > 0 || !shared) return;
  for (const m of Object.values(shared.set)) m.dispose(); for (const t of shared.textures) t.dispose(); shared = null;
}
export const liveMaterialUsers = () => users;

// ---------------------------------------------------------------- builder
interface PlateOptions { bevel?: number; holes?: P2[][]; smoothDeg?: number }
export interface Dress {
  /** Dust on upward faces, 0..1. */ dust?: number;
  /** Mud strength, and the height in this link's frame where it has faded out. */ mud?: number; mudTop?: number;
  /** Chipped edges, 0..1. */ wear?: number;
  /** Longest edge left whole at the nearest level, metres. */ edge?: number;
}
/** Collects chamfered solids for one rigid link, then welds them into a single indexed geometry. */
export class Builder {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private f: number[] = []; private w: number[] = []; private x: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private tag = 0;
  readonly labels: string[] = [];
  constructor(readonly lod: Lod) {}
  seg(n: number) { return Math.max(4, Math.round(n * [1, 0.6, 0.36][this.lod])); }
  /** Detail present only at the nearest level. */
  fine(fn: () => void) { if (this.lod === 0) fn(); }
  mid(fn: () => void) { if (this.lod <= 1) fn(); }
  /** Parts named here are drawn but are not covered by a recommended contact shape. */
  excluded(label: string, fn: () => void) { if (!this.labels.includes(label)) this.labels.push(label); const t = this.tag; this.tag = 1; fn(); this.tag = t; }
  at(m: THREE.Matrix4, fn: () => void) { this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m)); fn(); this.stack.pop(); }
  move(x: number, y: number, z: number, fn: () => void) { this.at(new THREE.Matrix4().makeTranslation(x, y, z), fn); }
  turn(axis: "x" | "y" | "z", a: number, fn: () => void) { const m = new THREE.Matrix4(); this.at(axis === "x" ? m.makeRotationX(a) : axis === "y" ? m.makeRotationY(a) : m.makeRotationZ(a), fn); }
  /** Draw once as is and once mirrored across z = 0. */
  both(fn: (side: 1 | -1) => void) { fn(1); this.at(new THREE.Matrix4().makeScale(1, 1, -1), () => fn(-1)); }
  /** Profiles in plan: (x forward, y left), extruded up. */
  plan(fn: () => void) { this.at(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)), fn); }
  /** Profiles in cross-section: (x right, y up), extruded toward the rear, so depth is -x. */
  cross(fn: () => void) { this.at(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)), fn); }

  private vert(v: THREE.Vector3, nn: THREE.Vector3, paint: Paint, wear: number) {
    this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z); this.c.push(...paint.rgb); this.f.push(FINISH_NAMES.indexOf(paint.finish)); this.w.push(wear); this.x.push(this.tag);
  }
  tri(a: P3, b: P3, c: P3, na: P3, nb: P3, nc: P3, paint: Paint, wear: readonly [number, number, number] = [0, 0, 0]) {
    const m = this.stack[this.stack.length - 1], flip = m.determinant() < 0;
    const v = [a, b, c].map(q => new THREE.Vector3(...q).applyMatrix4(m)), r = [na, nb, nc].map(q => new THREE.Vector3(...q).transformDirection(m));
    if (new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])).lengthSq() < 1e-14) return;
    for (const i of flip ? [0, 2, 1] : [0, 1, 2]) this.vert(v[i], r[i], paint, wear[i]);
  }
  quad(a: P3, b: P3, c: P3, d: P3, n: P3 | [P3, P3, P3, P3], paint: Paint, w: readonly [number, number, number, number] = [0, 0, 0, 0]) {
    const q = (Array.isArray(n[0]) ? n : [n, n, n, n]) as [P3, P3, P3, P3];
    this.tri(a, b, c, q[0], q[1], q[2], paint, [w[0], w[1], w[2]]); this.tri(a, c, d, q[0], q[2], q[3], paint, [w[0], w[2], w[3]]);
  }
  /** Chamfered box by centre and size. Chamfers borrow the face normals, so light rolls round the edge. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, paint: Paint, bevel = 0.008) {
    const h = [sx / 2, sy / 2, sz / 2], o: P3 = [x, y, z];
    let e = this.lod === 2 ? 0 : this.lod === 1 && bevel < 0.02 ? 0 : bevel; e = Math.min(e, h[0] * 0.7, h[1] * 0.7, h[2] * 0.7);
    const pt = (s: number[], axis: number): P3 => [0, 1, 2].map(i => o[i] + s[i] * (h[i] - (i === axis ? 0 : e))) as P3;
    const nn = (axis: number, s: number): P3 => [0, 1, 2].map(i => (i === axis ? s : 0)) as P3;
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3, v = (i: number, j: number) => { const q = [0, 0, 0]; q[a] = s; q[b] = i; q[c] = j; return pt(q, a); };
      const r: [P3, P3, P3, P3] = [v(-1, -1), v(1, -1), v(1, 1), v(-1, 1)]; if (s < 0) r.reverse();
      this.quad(...r, nn(a, s), paint);
      if (e > 0 && a < 3) for (const t of [-1, 1]) { // edge between face a(s) and face b(t), along c
        const p0 = [0, 0, 0], p1 = [0, 0, 0]; p0[a] = p1[a] = s; p0[b] = p1[b] = t; p0[c] = -1; p1[c] = 1;
        const A = pt(p0, a), B = pt(p1, a), C = pt(p1, b), D = pt(p0, b), na = nn(a, s), nb = nn(b, t);
        if (s * t > 0) this.quad(D, C, B, A, [nb, nb, na, na], paint, [1, 1, 1, 1]); else this.quad(A, B, C, D, [na, na, nb, nb], paint, [1, 1, 1, 1]);
      }
    }
    if (e > 0) for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      const s = [i, j, k], t: [P3, P3, P3] = [pt(s, 0), pt(s, 1), pt(s, 2)], m: [P3, P3, P3] = [nn(0, i), nn(1, j), nn(2, k)];
      if (i * j * k > 0) this.tri(...t, ...m, paint, [1, 1, 1]); else this.tri(t[0], t[2], t[1], m[0], m[2], m[1], paint, [1, 1, 1]);
    }
  }
  /** Closed profile in x-y, extruded from z0 to z1 with chamfered rims and optional holes. */
  plate(profile: P2[], z0: number, z1: number, paint: Paint, { bevel = 0.006, holes = [], smoothDeg = 38 }: PlateOptions = {}) {
    if (this.lod === 2) { holes = []; bevel = 0; } else if (this.lod === 1 && bevel < 0.02) bevel = 0;
    bevel = Math.min(bevel, (z1 - z0) * 0.45);
    const area = (q: P2[]) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
    const orient = (q: P2[], ccw: boolean) => (area(q) > 0 === ccw ? q : [...q].reverse());
    const inset = (q: P2[]): P2[] => q.map((b, i) => {
      const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length];
      const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(u[0], u[1]) || 1, lv = Math.hypot(v[0], v[1]) || 1;
      const n1 = [-u[1] / lu, u[0] / lu], n2 = [-v[1] / lv, v[0] / lv], k = bevel / Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
      return [b[0] + (n1[0] + n2[0]) * k, b[1] + (n1[1] + n2[1]) * k];
    });
    const loops = [orient(profile, true), ...holes.map(q => orient(q, false))], rims = bevel > 0 ? loops.map(inset) : loops;
    const flat = rims.flat(), faces = THREE.ShapeUtils.triangulateShape(rims[0].map(q => new THREE.Vector2(...q)), rims.slice(1).map(r => r.map(q => new THREE.Vector2(...q))));
    for (const [i, j, k] of faces) {
      const A = flat[i], B = flat[j], C = flat[k], ccw = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]) > 0, [P, Q, R] = ccw ? [A, B, C] : [A, C, B];
      this.tri([P[0], P[1], z1], [Q[0], Q[1], z1], [R[0], R[1], z1], [0, 0, 1], [0, 0, 1], [0, 0, 1], paint);
      this.tri([P[0], P[1], z0], [R[0], R[1], z0], [Q[0], Q[1], z0], [0, 0, -1], [0, 0, -1], [0, 0, -1], paint);
    }
    const cosLimit = Math.cos(smoothDeg * Math.PI / 180);
    loops.forEach((q, l) => {
      const m = q.length, e = q.map((a, i) => { const b = q[(i + 1) % m], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d] as P2; });
      const blend = (i: number, j: number): P3 => { const a = e[i], b = e[j]; if (a[0] * b[0] + a[1] * b[1] < cosLimit) return [a[0], a[1], 0]; const x = a[0] + b[0], y = a[1] + b[1], d = Math.hypot(x, y) || 1; return [x / d, y / d, 0]; };
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, a = q[i], b = q[j], na = blend(i, (i + m - 1) % m), nb = blend(i, j), lo = z0 + bevel, hi = z1 - bevel;
        this.quad([a[0], a[1], lo], [b[0], b[1], lo], [b[0], b[1], hi], [a[0], a[1], hi], [na, nb, nb, na], paint);
        if (bevel > 0) {
          const c = rims[l][i], d = rims[l][j], up: P3 = [0, 0, 1], dn: P3 = [0, 0, -1];
          this.quad([a[0], a[1], hi], [b[0], b[1], hi], [d[0], d[1], z1], [c[0], c[1], z1], [na, nb, up, up], paint, [1, 1, 1, 1]);
          this.quad([c[0], c[1], z0], [d[0], d[1], z0], [b[0], b[1], lo], [a[0], a[1], lo], [dn, dn, nb, na], paint, [1, 1, 1, 1]);
        }
      }
    });
  }
  /** Surface of revolution: [radius, distance along a->b] stations. Creases split where the profile turns sharply. */
  lathe(profile: P2[], a: P3, b: P3, seg: number, paint: Paint | Paint[], smoothDeg = 32) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A).normalize(), n = this.seg(seg);
    const u = (Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).cross(d).normalize(), v = new THREE.Vector3().crossVectors(d, u);
    const dir = Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 2 * Math.PI; return u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)); });
    const e = profile.slice(1).map((q, i) => { const dr = q[0] - profile[i][0], dt = q[1] - profile[i][1], l = Math.hypot(dr, dt) || 1; return [dt / l, -dr / l] as P2; });
    const lim = Math.cos(smoothDeg * Math.PI / 180), mix = (i: number, j: number): P2 => { const p = e[i], q = e[j]; if (!q || p[0] * q[0] + p[1] * q[1] < lim) return p; const x = p[0] + q[0], y = p[1] + q[1], l = Math.hypot(x, y); return [x / l, y / l]; };
    const pos = (q: P2, k: number) => A.clone().addScaledVector(d, q[1]).addScaledVector(dir[k], q[0]).toArray() as P3;
    const nor = (q: P2, k: number) => dir[k].clone().multiplyScalar(q[0]).addScaledVector(d, q[1]).toArray() as P3;
    for (let i = 0; i < e.length; i++) {
      const p = profile[i], q = profile[i + 1], np = mix(i, i - 1), nq = mix(i, i + 1), col = Array.isArray(paint) ? paint[i] : paint;
      for (let k = 0; k < n; k++) {
        const P0 = pos(p, k), P1 = pos(p, k + 1), Q1 = pos(q, k + 1), Q0 = pos(q, k);
        if (p[0] > 1e-6) this.tri(P0, P1, Q1, nor(np, k), nor(np, k + 1), nor(nq, k + 1), col);
        if (q[0] > 1e-6) this.tri(P0, Q1, Q0, nor(np, k), nor(nq, k + 1), nor(nq, k), col);
      }
    }
  }
  /** Capped cylinder or cone between two points. */
  rod(a: P3, b: P3, r: number, paint: Paint, seg = 14, r2 = r, bevel = 0) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e = this.lod === 0 ? Math.min(bevel, r * 0.6, l * 0.3) : 0;
    this.lathe(e > 0 ? [[0, 0], [r - e, 0], [r, e], [r2, l - e], [r2 - e, l], [0, l]] : [[0, 0], [r, 0], [r2, l], [0, l]], a, b, seg, paint);
  }
  /** Cylinder across the machine, centred on z. */
  pin(x: number, y: number, z0: number, z1: number, r: number, paint: Paint, seg = 14, bevel = 0) { this.rod([x, y, z0], [x, y, z1], r, paint, seg, r, bevel); }
  /** Bent pipe through way-points, with filleted corners. */
  pipe(points: P3[], r: number, paint: Paint, seg = 7, fillet = 0.06) {
    const v = points.map(q => new THREE.Vector3(...q)), path: THREE.Vector3[] = [v[0]], steps = this.lod === 0 ? 4 : 1;
    for (let i = 1; i < v.length - 1; i++) {
      const a = v[i - 1].clone().sub(v[i]), b = v[i + 1].clone().sub(v[i]), f = Math.min(fillet, a.length() * 0.45, b.length() * 0.45);
      const p = v[i].clone().addScaledVector(a.normalize(), f), q = v[i].clone().addScaledVector(b.normalize(), f);
      for (let s = 0; s <= steps; s++) { const t = s / steps; path.push(p.clone().multiplyScalar((1 - t) ** 2).addScaledVector(v[i], 2 * t * (1 - t)).addScaledVector(q, t * t)); }
    }
    path.push(v[v.length - 1]);
    const n = this.seg(seg), rings = frames(path).map(({ o, u, w }) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 2 * Math.PI, d = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)); return { p: o.clone().addScaledVector(d, r).toArray() as P3, n: d.toArray() as P3 }; }));
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < n; k++) {
      const a = rings[i - 1][k], b = rings[i - 1][k + 1], c = rings[i][k + 1], d = rings[i][k]; this.quad(a.p, b.p, c.p, d.p, [a.n, b.n, c.n, d.n], paint);
    }
  }
  bolt(x: number, y: number, z: number, axis: "x" | "y" | "z", sign: 1 | -1, r = 0.014) {
    this.fine(() => { const d: P3 = [axis === "x" ? sign : 0, axis === "y" ? sign : 0, axis === "z" ? sign : 0], h = r * 0.8; this.lathe([[r, 0], [r, h], [0, h]], [x, y, z], [x + d[0] * h, y + d[1] * h, z + d[2] * h], 6, PAINT.pin); });
  }
  /** Clod of mud: a squashed, noisy ball. */
  clod(x: number, y: number, z: number, r: number, seed: number, squash = 0.5, paint: Paint = PAINT.mud) {
    if (this.lod === 2) return;
    const g = new THREE.IcosahedronGeometry(1, this.lod === 0 ? 1 : 0).getAttribute("position"), v: P3[] = [];
    for (let i = 0; i < g.count; i++) { const a = g.getX(i), b = g.getY(i), c = g.getZ(i), k = r * (0.72 + 0.6 * noise3(a * 1.7 + seed, b * 1.7, c * 1.7, seed)); v.push([x + a * k * (0.8 + 0.5 * h3(seed, 1, 0, 9)), y + b * k * squash, z + c * k * (0.8 + 0.5 * h3(seed, 2, 0, 9))]); }
    for (let i = 0; i < v.length; i += 3) { const [a, b, c] = [v[i], v[i + 1], v[i + 2]], n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize(); const s = (q: P3) => n.clone().multiplyScalar(0.55).add(new THREE.Vector3(q[0] - x, (q[1] - y) / squash, q[2] - z).normalize()).normalize().toArray() as P3; this.tri(a, b, c, s(a), s(b), s(c), paint); }
  }

  /** Splits long edges so light and dirt have somewhere to vary. Splits are by edge length alone, so neighbours always agree. */
  private tessellate(max: number) {
    const S = [[this.p, 3], [this.n, 3], [this.c, 3], [this.f, 1], [this.w, 1], [this.x, 1]] as const;
    const out = S.map(() => [] as number[]);
    type V = number[][];
    const len = (a: V, b: V) => Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1], a[0][2] - b[0][2]);
    const mid = (a: V, b: V): V => a.map((q, i) => (i === 3 ? q : q.map((v, k) => (v + b[i][k]) / 2)));
    const emit = (a: V, b: V, c: V) => {
      const l = [len(a, b), len(b, c), len(c, a)], m = Math.max(...l);
      if (m > max) { const i = l.indexOf(m), [p, q, r] = i === 0 ? [a, b, c] : i === 1 ? [b, c, a] : [c, a, b], h = mid(p, q); emit(p, h, r); emit(h, q, r); return; }
      for (const v of [a, b, c]) v.forEach((q, i) => out[i].push(...q));
    };
    for (let t = 0; t < this.f.length; t += 3) { const [a, b, c] = [t, t + 1, t + 2].map(i => S.map(([s, k]) => s.slice(i * k, i * k + k))); emit(a, b, c); }
    [this.p, this.n, this.c, this.f, this.w, this.x] = out;
  }
  /** Paint, chips, dust, mud and baked ambient occlusion become vertex colour; then weld and index. */
  finish(name: string, dress: Dress = {}): THREE.BufferGeometry {
    const { dust = 0.3, mud = 0, mudTop = 1, wear = 0.5, edge = 0.36 } = dress; this.tessellate([edge, 0.95, 9][this.lod]);
    const count = this.f.length;
    const key = new Map<string, number>(), pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], fin: number[] = [], tag: number[] = [], index: number[] = [];
    for (let t = 0; t < count; t += 3) {
      const e = [0, 1, 2].map(k => new THREE.Vector3(this.p[(t + k) * 3], this.p[(t + k) * 3 + 1], this.p[(t + k) * 3 + 2]));
      const g = e[1].clone().sub(e[0]).cross(e[2].clone().sub(e[0])), ax = Math.abs(g.x) > Math.abs(g.y) ? (Math.abs(g.x) > Math.abs(g.z) ? 0 : 2) : Math.abs(g.y) > Math.abs(g.z) ? 1 : 2;
      for (let k = 0; k < 3; k++) {
        const i = t + k, { x, y, z } = e[k], ny = this.n[i * 3 + 1], q = (v: number) => Math.round(v * 2e4), f = this.f[i];
        const id = `${q(x)},${q(y)},${q(z)},${Math.round(this.n[i * 3] * 200)},${Math.round(ny * 200)},${Math.round(this.n[i * 3 + 2] * 200)},${f},${ax},${Math.round(this.c[i * 3] * 999)},${Math.round(this.c[i * 3 + 1] * 999)},${this.x[i]},${this.w[i] > 0.5 ? 1 : 0}`;
        let at = key.get(id);
        if (at === undefined) {
          at = pos.length / 3; key.set(id, at);
          const n1 = noise3(x * 2.3, y * 2.3, z * 2.3, 3), n2 = noise3(x * 9, y * 9, z * 9, 7), rgb: P3 = [this.c[i * 3], this.c[i * 3 + 1], this.c[i * 3 + 2]];
          const painted = FINISH_NAMES[f] === "paint";
          const to = (b: P3, a: number) => { for (let c = 0; c < 3; c++) rgb[c] += (b[c] - rgb[c]) * clamp(a, 0, 1); };
          for (let c = 0; c < 3; c++) rgb[c] *= 0.92 + 0.16 * n1;
          if (painted && this.w[i] > 0.5) to(PRIMER, wear * smooth(0.42, 0.7, n2) * 0.9);
          if (f !== FINISH_NAMES.indexOf("lamp") && f !== FINISH_NAMES.indexOf("chrome")) {
            to(DUST, dust * smooth(0.25, 1, ny) * (0.45 + 0.7 * n1));
            if (mud > 0) to(MUD, mud * (1 - smooth(mudTop * 0.35, mudTop, y + 0.35 * (n1 - 0.5))) * (0.35 + 0.9 * smooth(0.25, 0.75, n2)));
          }
          pos.push(x, y, z); nor.push(this.n[i * 3], ny, this.n[i * 3 + 2]); col.push(...rgb); fin.push((f + 0.5) / 8, 0.5); tag.push(this.x[i]);
          uv.push(...(ax === 0 ? [z, y] : ax === 1 ? [x, z] : [x, y]).map(v => v / 1.1));
        }
        index.push(at);
      }
    }
    const ao = bakedAo(`${name}.${this.lod}`, Float32Array.from(pos)), g = new THREE.BufferGeometry();
    if (ao) for (let i = 0; i < ao.length; i++) for (let c = 0; c < 3; c++) col[i * 3 + c] *= ao[i];
    g.name = `${name}.${this.lod}`; g.userData = { ao: !!ao, excluded: Uint8Array.from(tag), labels: this.labels };
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("uv1", new THREE.Float32BufferAttribute(fin, 2));
    g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}
/** Rotation-minimising frames along a path. */
export function frames(path: THREE.Vector3[]) {
  const t = path.map((_, i) => path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize());
  let u = new THREE.Vector3(0, 0, 1).cross(t[0]); if (u.lengthSq() < 1e-4) u = new THREE.Vector3(1, 0, 0).cross(t[0]); u.normalize();
  return path.map((o, i) => { u = u.clone().addScaledVector(t[i], -u.dot(t[i])).normalize(); return { o, u, w: new THREE.Vector3().crossVectors(t[i], u) }; });
}

// ---------------------------------------------------------------- 2D profile helpers
export const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
/** Rounds each corner of a closed polygon. */
export function rounded(q: P2[], r: number, n = 3): P2[] {
  return q.flatMap((b, i) => {
    const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), f = Math.min(r, la * 0.45, lc * 0.45);
    const p: P2 = [b[0] + (a[0] - b[0]) / la * f, b[1] + (a[1] - b[1]) / la * f], s: P2 = [b[0] + (c[0] - b[0]) / lc * f, b[1] + (c[1] - b[1]) / lc * f];
    return Array.from({ length: n + 1 }, (_, k): P2 => { const t = k / n; return [(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * b[0] + t * t * s[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * b[1] + t * t * s[1]]; });
  });
}
/** Two bosses joined by their outer tangents: links, lugs and rockers. */
export function bone(a: P2, ra: number, b: P2, rb: number, n = 7): P2[] {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]), g = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, s = Math.asin(clamp((ra - rb) / d, -1, 1)) * 180 / Math.PI;
  return [...arc(b[0], b[1], rb, g - 90 + s, g + 90 - s, n), ...arc(a[0], a[1], ra, g + 90 - s, g + 270 + s, n)];
}
/** A bent sheet: an open centre-line given thickness on its left side. */
export function strip(line: P2[], t: number): P2[] {
  const off = line.map((b, i): P2 => { const a = line[Math.max(0, i - 1)], c = line[Math.min(line.length - 1, i + 1)], d = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [b[0] - (c[1] - a[1]) / d * t, b[1] + (c[0] - a[0]) / d * t]; });
  return [...line, ...off.reverse()];
}
export const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute("position").count) / 3;
