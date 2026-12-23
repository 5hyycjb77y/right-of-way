// Tracks that turn. Every shoe is one shape, laid along the loop by the distance rolled.
import * as THREE from "three";
import { Builder, PAINT as C, type Lod } from "./kit";
import type { P2 } from "./linkage";

export interface TrackShape { cx: number; cy: number; r: number; z: number; w: number; sag: number; shoes: number }
/** Place and heading at distance s along a track, clockwise from the front of the ground run. */
export function along(t: TrackShape, s: number): { p: P2; a: number } {
  const { cx, cy, r, sag } = t, L = 2 * cx, A = Math.PI * r, all = 2 * L + 2 * A; s = ((s % all) + all) % all;
  if (s < L) return { p: [cx - s, cy - r], a: Math.PI };
  s -= L; if (s < A) { const q = -Math.PI / 2 - s / r; return { p: [-cx + r * Math.cos(q), cy + r * Math.sin(q)], a: q - Math.PI / 2 }; }
  s -= A; if (s < L) return { p: [-cx + s, cy + r - sag * Math.sin(s / L * 3 * Math.PI) ** 2], a: 0 };
  s -= L; const q = Math.PI / 2 - s / r; return { p: [cx + r * Math.cos(q), cy + r * Math.sin(q)], a: q - Math.PI / 2 };
}
export const loop = (t: TrackShape) => 4 * t.cx + 2 * Math.PI * t.r;
/** One track shoe with its grouser bars and chain links. Every shoe on a machine is this one shape. */
export function shoe(name: string, t: TrackShape) {
  return (lod: Lod) => {
    const b = new Builder(lod), pitch = loop(t) / t.shoes, k = pitch / 0.12;
    b.box(0, 0, 0, pitch - 0.012, 0.03, t.w, C.track, 0.006); b.box(-pitch * 0.36, 0.034, 0, 0.018 * k, 0.04 * k, t.w - 0.01, C.worn, 0); b.mid(() => b.box(pitch * 0.24, 0.027, 0, 0.015 * k, 0.026 * k, t.w - 0.01, C.worn, 0));
    b.mid(() => { for (const s of [-1, 1]) { b.box(s * 0.004, -0.045 * k, s * 0.062 * k, pitch * 0.98, 0.062 * k, 0.03 * k, C.cast, 0.004); b.fine(() => { for (const x of [-0.028, 0.028]) b.bolt(x * k, 0.015, s * t.w * 0.3, "y", 1, 0.012 * k); }); } b.pin(-pitch / 2, -0.05 * k, -0.07 * k, 0.07 * k, 0.019 * k, C.steel, 8); });
    return b.finish(name, { mud: 0.85, mudTop: 1.6, dust: 0.3, wear: 0.9 });
  };
}
/** Both tracks of a machine in one draw. */
export class Shoes {
  readonly mesh: THREE.InstancedMesh; private levels: Partial<Record<Lod, THREE.BufferGeometry>> = {}; private make: (l: Lod) => THREE.BufferGeometry;
  constructor(name: string, readonly track: TrackShape, material: THREE.Material, parent: THREE.Object3D) { this.make = shoe(name, track); this.mesh = new THREE.InstancedMesh(undefined, material, track.shoes * 2); this.mesh.name = name; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; parent.add(this.mesh); }
  roll(left: number, right: number) {
    const t = this.track, n = t.shoes, pitch = loop(t) / n, Z = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3();
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const { p, a } = along(t, i * pitch + (s < 0 ? left : right)); this.mesh.setMatrixAt(i + (s < 0 ? 0 : n), M.compose(P.set(p[0], p[1], s * t.z), Q.setFromAxisAngle(Z, a), one)); } this.mesh.instanceMatrix.needsUpdate = true;
  }
  setLod(l: Lod) { this.mesh.geometry = this.levels[l] ??= this.make(l); }
  dispose() { for (const g of Object.values(this.levels)) g.dispose(); this.mesh.dispose(); this.levels = {}; }
}
