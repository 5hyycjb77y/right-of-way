// One small frame for every machine: links in a tree, rams that follow their pins, tracks and wheels that turn, ropes that stay tight.
// A machine takes a pose and draws it. It never decides anything for itself.
import * as THREE from "three";
import { acquireMaterials, releaseMaterials, type Lod, type Materials } from "./kit";
import { clamp, finite, type P3 } from "./linkage";
import { barrel, rodEnd, type CylinderSpec } from "./excavator-parts";
import { Link, SoilField, vec } from "./rig";
import { Shoes, type TrackShape } from "./tracks";

export type Pose = Record<string, number>;
export type Groups = Record<string, THREE.Group>;
/** `trunnion` metres of barrel lie behind the pin, for rams hung at their middle. */
export interface Ram { name: string; spec: CylinderSpec; from: Pin; to: Pin; trunnion?: number }
/** A group by name and a point in its frame. */
export type Pin = readonly [string, readonly [number, number, number]];
export interface Joint { key: string; label: string; unit: "°" | "m" | "%" | "on"; min: number; max: number; home: number }
export interface Part { name: string; make: (l: Lod) => THREE.BufferGeometry; on: string; skin: "clean" | "muddy" | "glass" }
export interface Spec {
  name: string; title: string; number: string; joints: Joint[]; groups: Record<string, readonly [parent: string, at: P3]>; parts: Part[]; rams: Ram[];
  track?: TrackShape; ropes?: number; ropeRadius?: number;
  soil?: { on: string; field: ConstructorParameters<typeof SoilField>[0]; full: number; shape: (level: number, x: number, z: number) => number; hi: number };
  /** Moves the groups for a pose. `rope(i, a, b)` stretches rope i between two root-local points. */
  move(p: Pose, g: Groups, rope: (i: number, a: P3 | null, b?: P3) => void): void;
  /** Turns wheels for metres rolled on the left and on the right. */
  roll?(left: number, right: number, g: Groups): void;
}
export interface Machine {
  root: THREE.Group; spec: Spec; groups: Groups; update(p: Partial<Pose>): Pose; roll(left: number, right: number): void; setLod(l: Lod): void; dispose(): void;
  /** Pin to pin length of each ram now, with the least and most its two halves allow. */
  rams(): { name: string; length: number; least: number; most: number }[];
}
const X1 = new THREE.Vector3(1, 0, 0);
export function createMachine(spec: Spec, { lod: first = 0 as Lod } = {}): Machine {
  const mat: Materials = acquireMaterials(), root = new THREE.Group(); root.name = spec.name;
  const groups: Groups = { root }; for (const [name, [parent, at]] of Object.entries(spec.groups)) { const g = new THREE.Group(); g.name = name; g.position.set(...at); groups[parent].add(g); groups[name] = g; }
  const links = spec.parts.map(p => { const l = new Link(p.name, p.make, mat[p.skin], groups[p.on]); if (p.skin === "glass") { l.mesh.castShadow = false; l.mesh.renderOrder = 2; } return l; });
  const rams = spec.rams.map(r => { const b = new THREE.Group(), e = new THREE.Group(); root.add(b, e); links.push(new Link(`${r.name}-barrel`, l => barrel(r.name, r.spec, l), mat.clean, b), new Link(`${r.name}-rod`, l => rodEnd(r.name, r.spec, l), mat.clean, e)); return { r, b, e, length: 0 }; });
  const shoes = spec.track ? new Shoes(`${spec.name}-shoe`, spec.track, mat.muddy, root) : null;
  const strand = spec.ropes ? new THREE.CylinderGeometry(1, 1, 1, 7, 1, true).rotateZ(-Math.PI / 2).translate(0.5, 0, 0) : null, ropeMat = strand ? new THREE.MeshStandardMaterial({ color: 0x23272a, roughness: 0.55, metalness: 0.6 }) : null, ropes = strand && ropeMat ? new THREE.InstancedMesh(strand, ropeMat, spec.ropes!) : null; if (ropes) { ropes.name = "ropes"; ropes.castShadow = true; ropes.frustumCulled = false; root.add(ropes); }
  const soil = spec.soil ? new SoilField(spec.soil.field, mat.soil, groups[spec.soil.on], "soil") : null;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), rope = (i: number, a: P3 | null, b?: P3) => { if (!ropes) return; if (!a || !b) M.makeScale(0, 0, 0); else { const A = vec(a), d = vec(b).sub(A), l = d.length(), r = spec.ropeRadius ?? 0.014; Q.setFromUnitVectors(X1, d.normalize()); M.compose(A, Q, S.set(l, r, r)); } ropes.setMatrixAt(i, M); ropes.instanceMatrix.needsUpdate = true; };
  let laid = -1;
  const update = (input: Partial<Pose>): Pose => {
    const p: Pose = {}; for (const j of spec.joints) p[j.key] = clamp(finite(j.key, input[j.key] ?? j.home), j.min, j.max);
    for (const [k, v] of Object.entries(input)) if (!(k in p)) p[k] = finite(k, v!);
    spec.move(p, groups, rope); root.updateMatrixWorld(true); const back = new THREE.Matrix4().copy(root.matrixWorld).invert(), local = ([g, q]: Pin) => vec(q).applyMatrix4(groups[g].matrixWorld).applyMatrix4(back);
    for (const k of rams) {
      const A = local(k.r.from), B = local(k.r.to), x = B.clone().sub(A); k.length = x.length(); x.normalize();
      const z = new THREE.Vector3(0, 0, 1).transformDirection(groups[k.r.from[0]].matrixWorld).transformDirection(back); z.addScaledVector(x, -z.dot(x)).normalize(); const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
      k.b.position.copy(A).addScaledVector(x, -(k.r.trunnion ?? 0)); k.e.position.copy(B); k.b.quaternion.copy(q); k.e.quaternion.copy(q);
    }
    if (soil && spec.soil) { const w = p.load ?? 0; if (w !== laid) { laid = w; if (w > 0) soil.fill(spec.soil.full * w / 100, spec.soil.shape, spec.soil.hi); else soil.hide(); } }
    return p;
  };
  const roll = (left: number, right: number) => {
    shoes?.roll(left, right);
    spec.roll?.(left, right, groups);
  };
  const setLod = (l: Lod) => { for (const k of links) k.setLod(l); shoes?.setLod(l); };
  setLod(first); for (let i = 0; i < (spec.ropes ?? 0); i++) rope(i, null); update({}); roll(0, 0);
  return {
    root, spec, groups, update, roll, setLod, rams: () => rams.map(k => ({ name: k.r.name, length: k.length, least: Math.max(k.r.spec.barrel - (k.r.trunnion ?? 0) + 0.02, k.r.spec.rod - (k.r.trunnion ?? 0) + 0.02), most: k.r.spec.barrel - (k.r.trunnion ?? 0) + k.r.spec.rod - 0.03 })),
    dispose() { root.removeFromParent(); for (const k of links) k.dispose(); shoes?.dispose(); ropes?.dispose(); strand?.dispose(); ropeMat?.dispose(); soil?.dispose(); links.length = 0; releaseMaterials(); },
  };
}
