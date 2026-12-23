// The small amount of scene plumbing both machines share: links with levels of detail, soil surfaces and hoses.
import * as THREE from "three";
import { frames, hex, noise3, type Lod } from "./kit";
import { clamp, type P3 } from "./linkage";

/** Suggested switch distances in metres, camera to machine. */
export const LOD_DISTANCE = [24, 70] as const;
export const lodFor = (metres: number): Lod => (metres < LOD_DISTANCE[0] ? 0 : metres < LOD_DISTANCE[1] ? 1 : 2);

/** One rigid link: a mesh whose geometry is swapped by level. Levels are built the first time they are shown. */
export class Link {
  readonly mesh: THREE.Mesh;
  private levels: Partial<Record<Lod, THREE.BufferGeometry>> = {};
  constructor(readonly name: string, private make: (l: Lod) => THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, readonly maxLod: Lod = 2) {
    this.mesh = new THREE.Mesh(undefined, material); this.mesh.name = name; this.mesh.castShadow = this.mesh.receiveShadow = true; parent.add(this.mesh);
  }
  setLod(l: Lod) { this.mesh.visible = l <= this.maxLod; if (this.mesh.visible) this.mesh.geometry = this.levels[l] ??= this.make(l); }
  dispose() { for (const g of Object.values(this.levels)) g.dispose(); this.levels = {}; }
}

const DRY = hex("8a6a4a"), DAMP = hex("5a4330");
/** A height field over a rectangle in a link's own frame. `up` is +1 or -1 along local y. */
export class SoilField {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  readonly heights: Float32Array;
  constructor(private o: { nx: number; nz: number; x0: number; x1: number; half: number; base: (x: number) => number; up: 1 | -1; seed: number; drop?: number }, material: THREE.Material, parent: THREE.Object3D, name: string) {
    const { nx, nz, up } = o, g = new THREE.BufferGeometry(), n = (nx + 1) * (nz + 1), ix: number[] = [];
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const a = i * (nz + 1) + k, b = a + 1, c = a + nz + 1, d = c + 1; ix.push(...(up > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d])); }
    this.heights = new Float32Array(n);
    for (const [k, s] of [["position", 3], ["normal", 3], ["color", 3], ["uv", 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
    (g.getAttribute("position") as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, material); this.mesh.name = name; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.visible = false; parent.add(this.mesh);
  }
  at(i: number, k: number): [number, number] { const o = this.o; return [o.x0 + (o.x1 - o.x0) * i / o.nx, -o.half + 2 * o.half * k / o.nz]; }
  /** Exact volume between the drawn surface and its base, cubic metres. */
  volume(h: ArrayLike<number> = this.heights): number {
    const { nx, nz, x0, x1, half } = this.o, A = (x1 - x0) / nx * 2 * half / nz; let s = 0;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const a = i * (nz + 1) + k, b = a + 1, c = a + nz + 1, d = c + 1; s += (h[a] + 2 * h[b] + 2 * h[c] + h[d]) / 6; }
    return s * A;
  }
  /** Raises `shape(level, x, z)` until it holds `m3`. The result depends only on the arguments. */
  fill(m3: number, shape: (level: number, x: number, z: number) => number, hi: number) {
    const { nx, nz, base, up, seed } = this.o, h = this.heights;
    const lay = (level: number) => { let q = 0; for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) { const [x, z] = this.at(i, k); h[q++] = Math.max(0, shape(level, x, z)); } return this.volume(h); };
    let a = 0, b = hi; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (lay(m) < m3) a = m; else b = m; } lay(b);
    const g = this.mesh.geometry, p = g.getAttribute("position"), c = g.getAttribute("color"), u = g.getAttribute("uv");
    for (let i = 0, q = 0; i <= nx; i++) for (let k = 0; k <= nz; k++, q++) {
      const [x, z] = this.at(i, k), n = noise3(x * 3.1, z * 3.1, 0, seed), t = clamp(0.25 + 0.75 * n, 0, 1);
      // Where there is no soil the sheet drops just under the plate it lies on, so nothing flickers.
      p.setXYZ(q, x, base(x) + up * (h[q] > 1e-4 ? h[q] : -(this.o.drop ?? 0.012)), z); u.setXY(q, x / 0.8, z / 0.8);
      c.setXYZ(q, DAMP[0] + (DRY[0] - DAMP[0]) * t, DAMP[1] + (DRY[1] - DAMP[1]) * t, DAMP[2] + (DRY[2] - DAMP[2]) * t);
    }
    p.needsUpdate = c.needsUpdate = u.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox(); this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); }
}

export interface Hose { a: THREE.Vector3; b: THREE.Vector3; ta: THREE.Vector3; tb: THREE.Vector3; length: number; r: number }
/** All flexible hoses in one mesh. Each is a cubic curve whose bow is solved so its length never changes. */
export class HoseSet {
  readonly mesh: THREE.Mesh; readonly lengths: number[] = [];
  private static readonly N = 14; private static readonly S = 7;
  constructor(readonly count: number, material: THREE.Material, parent: THREE.Object3D) {
    const { N, S } = HoseSet, n = count * (N + 1) * (S + 1), g = new THREE.BufferGeometry(), ix: number[] = [];
    for (const [k, s] of [["position", 3], ["normal", 3], ["color", 3], ["uv", 2], ["uv1", 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
    for (let h = 0; h < count; h++) for (let i = 0; i < N; i++) for (let k = 0; k < S; k++) { const a = h * (N + 1) * (S + 1) + i * (S + 1) + k, c = a + S + 1; ix.push(a, a + 1, c, a + 1, c + 1, c); }
    const c = g.getAttribute("color"), u = g.getAttribute("uv1"); for (let i = 0; i < n; i++) { c.setXYZ(i, 0.012, 0.013, 0.014); u.setXY(i, 4.5 / 8, 0.5); } // rubber
    g.setIndex(ix); this.mesh = new THREE.Mesh(g, material); this.mesh.name = "hoses"; this.mesh.castShadow = true; this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  set(hoses: Hose[]) {
    const { N, S } = HoseSet, g = this.mesh.geometry, P = g.getAttribute("position"), M = g.getAttribute("normal"), U = g.getAttribute("uv"); let q = 0;
    const curve = (h: Hose, k: number) => { const p1 = h.a.clone().addScaledVector(h.ta, k), p2 = h.b.clone().addScaledVector(h.tb, k); return Array.from({ length: N + 1 }, (_, i) => { const t = i / N, s = 1 - t; return h.a.clone().multiplyScalar(s * s * s).addScaledVector(p1, 3 * s * s * t).addScaledVector(p2, 3 * s * t * t).addScaledVector(h.b, t * t * t); }); };
    const len = (p: THREE.Vector3[]) => p.slice(1).reduce((s, v, i) => s + v.distanceTo(p[i]), 0);
    hoses.forEach((h, j) => {
      let a = 0, b = 2 * h.length; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (len(curve(h, m)) < h.length) a = m; else b = m; }
      const path = curve(h, a); this.lengths[j] = len(path);
      frames(path).forEach(({ o, u, w }, i) => { for (let k = 0; k <= S; k++, q++) { const t = k / S * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), nx = u.x * c + w.x * s, ny = u.y * c + w.y * s, nz = u.z * c + w.z * s; P.setXYZ(q, o.x + nx * h.r, o.y + ny * h.r, o.z + nz * h.r); M.setXYZ(q, nx, ny, nz); U.setXY(q, k / S, i / N * 3); } });
    });
    P.needsUpdate = M.needsUpdate = U.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); }
}
export const vec = (p: P3 | readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
/** Axis-aligned bounds of a prism: a profile in the arm plane swept across `half` either side. */
export function boundsOf(points: P3[]): { min: P3; max: P3 } {
  const min: P3 = [Infinity, Infinity, Infinity], max: P3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); } return { min, max };
}
