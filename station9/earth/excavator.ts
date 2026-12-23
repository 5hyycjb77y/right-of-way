// Break Ground tracked excavator. A renderable model only: it takes a pose and draws it. It never drives, digs or moves itself.
import * as THREE from "three";
import { acquireMaterials, noise3, releaseMaterials, type Lod } from "./kit";
import { EXCAVATOR as X, RIG, add, clamp, finite, rot, slew, smooth, solveExcavator, type ExcavatorPose, type P2, type P3 } from "./linkage";
import { HoseSet, Link, SoilField, boundsOf, vec, type Hose } from "./rig";
import * as parts from "./excavator-parts";

export interface ExcavatorReport {
  /** The pose drawn, after clamping to the Moves ranges. */
  pose: ExcavatorPose; clamped: boolean;
  /** Tooth line, left to right, and its centre. Root-local metres: x forward, y up, z right. */
  lip: { left: P3; right: P3; centre: P3 };
  /** Bucket pivot, on the machine centreline. */
  pivot: P3;
  /** Box round the reference bucket outline at full width. */
  bounds: { min: P3; max: P3 };
  /** Struck-line normal, pointing out of the bucket mouth. Straight up means a level carry. */
  mouth: P3;
  /** Pin-to-pin cylinder lengths. */
  cylinders: { boom: number; stick: number; bucket: number };
}
export interface Excavator {
  root: THREE.Group; update(pose: ExcavatorPose): ExcavatorReport; dispose(): void;
  setLod(level: Lod): void; readonly lod: Lod;
  /** Moving groups by name, for pin markers, sound emitters or a chase camera. */
  readonly joints: Record<"house" | "boom" | "stick" | "bucket" | "rocker" | "link", THREE.Group>;
  readonly soil: SoilField;
}
export const HOME: ExcavatorPose = { yaw: 0, boom: 38 * Math.PI / 180, stick: -112 * Math.PI / 180, bucket: -62 * Math.PI / 180, litres: 0 };
/** What the drawn bucket really holds at a full bite. The ledger keeps its own integer litres. */
export const BUCKET_DRAWN_FULL_M3 = 0.36;

export function createExcavator({ lod: first = 0 as Lod } = {}): Excavator {
  const mat = acquireMaterials(), root = new THREE.Group(), group = (name: string, parent: THREE.Object3D) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };
  root.name = "excavator";
  const house = group("house", root), boom = group("boom", house), stick = group("stick", boom), bucket = group("bucket", stick), rocker = group("rocker", stick), link = group("link", house);
  boom.position.set(X.boomPivot[0], X.boomPivot[1], 0); stick.position.set(X.stickPivot[0], X.stickPivot[1], 0); bucket.position.set(X.bucketPivot[0], X.bucketPivot[1], 0);
  rocker.position.set(RIG.rocker.pivot[0], RIG.rocker.pivot[1], 0);
  const links = [
    new Link("undercarriage", parts.undercarriage, mat.muddy, root), new Link("house", parts.house, mat.clean, house), new Link("boom", parts.boom, mat.clean, boom), new Link("stick", parts.stick, mat.clean, stick),
    new Link("bucket", parts.bucket, mat.muddy, bucket), new Link("rocker", parts.rocker, mat.clean, rocker), new Link("link", parts.link, mat.clean, link), new Link("glass", parts.cabGlass, mat.glass, house),
  ];
  links[7].mesh.castShadow = false; links[7].mesh.renderOrder = 2;
  const cyl = (["boomCyl", "stickCyl", "bucketCyl"] as const).map(name => {
    const s = parts.CYLINDERS[name], b = group(`${name}-barrel`, house), r = group(`${name}-rod`, house);
    links.push(new Link(`${name}-barrel`, l => parts.barrel(name, s, l), mat.clean, b), new Link(`${name}-rod`, l => parts.rodEnd(name, s, l), mat.clean, r)); return { name, b, r };
  });
  const hoses = new HoseSet(12, mat.clean, house);

  // Bucket soil lies on the struck line and heaps out of the mouth, which faces local -y.
  const [m0, m1] = parts.MOUTH, struck = (x: number) => m0[1] + (m1[1] - m0[1]) * (x - m0[0]) / (m1[0] - m0[0]);
  const floor = (x: number) => { const s = parts.SHELL.slice(1); for (let i = 1; i < s.length; i++) if (x <= s[i][0]) return s[i - 1][1] + (s[i][1] - s[i - 1][1]) * (x - s[i - 1][0]) / (s[i][0] - s[i - 1][0]); return s[s.length - 1][1]; };
  const soil = new SoilField({ nx: 14, nz: 12, x0: 0.215, x1: 1.09, half: 0.418, base: x => floor(x) - 0.03, up: -1, seed: 5 }, mat.soil, bucket, "bucket-soil");
  // Room between the struck line and the Moves outline: the heap may use it and no more.
  const hull = (x: number) => { const [q, r, t] = X.outline.bucket; return x < r[0] ? q[1] + (r[1] - q[1]) * (x - q[0]) / (r[0] - q[0]) : r[1] + (t[1] - r[1]) * (x - r[0]) / (t[0] - r[0]); };
  const layer = (level: number, x: number, z: number) => {
    const deep = Math.max(0, floor(x) - 0.03 - struck(x)), u = clamp((x - 0.215) / 0.875, 0, 1), v = Math.max(0, 1 - (z / 0.418) ** 2);
    const room = Math.max(0, struck(x) - hull(x)) * 0.97 * smooth(1.09, 0.93, x), want = Math.max(0, level - 0.55) * Math.sin(Math.PI * u) ** 0.8 * (0.86 + 0.14 * noise3(x * 7, z * 7, 1, 31));
    // Settle in the heel first, rise to the struck line, then heap. The heap meets the cheeks and the lip at the struck line.
    return Math.min(deep, level * (0.35 + 0.75 * u)) + Math.min(room, want) * v ** 0.6;
  };

  let lod: Lod = first, drawn = -1;
  const setLod = (l: Lod) => { lod = l; for (const k of links) k.setLod(l); hoses.mesh.visible = l < 2; };
  setLod(first);

  const place = (g: THREE.Group, p: P2, a: number) => { g.position.set(p[0], p[1], 0); g.rotation.z = a; };
  function update(input: ExcavatorPose): ExcavatorReport {
    const R = X.range, yaw = finite("yaw", input.yaw);
    const pose: ExcavatorPose = {
      yaw, boom: clamp(finite("boom", input.boom), R.boom[0], R.boom[1]), stick: clamp(finite("stick", input.stick), R.stick[0], R.stick[1]),
      bucket: clamp(finite("bucket", input.bucket), R.bucket[0], R.bucket[1]), litres: clamp(finite("litres", input.litres), 0, X.biteLitres),
    };
    const s = solveExcavator(pose.boom, pose.stick, pose.bucket);
    house.rotation.y = yaw; boom.rotation.z = pose.boom; stick.rotation.z = pose.stick; bucket.rotation.z = pose.bucket; rocker.rotation.z = s.rockerAngle - s.a2; place(link, s.rockerTip, s.linkAngle);
    for (const c of cyl) { const k = s[c.name]; place(c.b, k.base, k.angle); place(c.r, k.eye, k.angle); }
    if (hoses.mesh.visible) hoses.set(route(s));
    if (pose.litres !== drawn) { drawn = pose.litres; if (drawn > 0) soil.fill(BUCKET_DRAWN_FULL_M3 * drawn / X.biteLitres, layer, 1.6); else soil.hide(); }
    const H = X.bucketWidth / 2, at = (p: P2, z: number) => slew(p[0], p[1], z, yaw), corners = X.outline.bucket.map(p => add(s.bucketPin, rot(p, s.a3)));
    const m = rot([m1[1] - m0[1], -(m1[0] - m0[0])], s.a3), ml = Math.hypot(m[0], m[1]);
    return {
      pose, clamped: pose.boom !== input.boom || pose.stick !== input.stick || pose.bucket !== input.bucket || pose.litres !== input.litres,
      lip: { left: at(s.tooth, -H), right: at(s.tooth, H), centre: at(s.tooth, 0) }, pivot: at(s.bucketPin, 0),
      bounds: boundsOf(corners.flatMap(p => [at(p, -H), at(p, H)])), mouth: slew(m[0] / ml, m[1] / ml, 0, yaw),
      cylinders: { boom: s.boomCyl.length, stick: s.stickCyl.length, bucket: s.bucketCyl.length },
    };
  }
  return {
    root, update, setLod, get lod() { return lod; }, joints: { house, boom, stick, bucket, rocker, link }, soil,
    dispose() { root.removeFromParent(); for (const k of links) k.dispose(); hoses.dispose(); soil.dispose(); links.length = 0; releaseMaterials(); },
  };
}

type Solved = ReturnType<typeof solveExcavator>;
/** Hose ends ride on their links. Lengths are fixed here, once. */
function route(s: Solved): Hose[] {
  const P = (o: P2, a: number, p: P2, z: number) => { const q = add(o, rot(p, a)); return vec([q[0], q[1], z]); }, D = (a: number, d: P2) => { const q = rot(d, a); return vec([q[0], q[1], 0]); };
  const O: P2 = [0, 0], out: Hose[] = [], h = (a: THREE.Vector3, ta: THREE.Vector3, b: THREE.Vector3, tb: THREE.Vector3, length: number, r = 0.017) => out.push({ a, b, ta, tb, length, r });
  // House to boom foot.
  for (const z of [0.13, 0.09]) h(P(O, 0, [0.15, 1.74], z), D(0, [0.05, 1]), P(s.boomPin, s.a1, [0.42, 0.3], z), D(s.a1, [-1, 0.25]), 1.12);
  for (const z of [-0.09, -0.13]) h(P(O, 0, [0.15, 1.74], z), D(0, [0.05, 1]), P(s.boomPin, s.a1, [0.5, 0.24], z), D(s.a1, [-0.9, 0.5]), 1.14);
  // House to lift cylinder heads.
  for (const z of [-0.335, 0.335]) h(P(O, 0, [0.4, 1.22], z * 0.72), D(0, [0.4, 0.9]), P(s.boomCyl.base, s.boomCyl.angle, [0.14, 0.12], z), D(s.boomCyl.angle, [0, 1]), 0.62, 0.013);
  // Boom lines to the stick cylinder.
  for (const z of [0.09, -0.09]) h(P(s.boomPin, s.a1, [2.28, 0.345], z), D(s.a1, [1, 0.1]), P(s.stickCyl.base, s.stickCyl.angle, [0.14, 0.125], z * 0.2), D(s.stickCyl.angle, [-0.1, 1]), 0.72, 0.013);
  // Boom end over the elbow to the stick.
  for (const z of [0.142, 0.17]) h(P(s.boomPin, s.a1, [4.35, 0.2], z), D(s.a1, [1, 0.05]), P(s.stickPin, s.a2, [0.42, 0.21], z === 0.142 ? 0.095 : -0.095), D(s.a2, [-1, 0.35]), 2.25);
  // Stick lines to the bucket cylinder.
  for (const z of [0.1, -0.1]) h(P(s.stickPin, s.a2, [1.05, 0.2], z), D(s.a2, [1, 0.1]), P(s.bucketCyl.base, s.bucketCyl.angle, [0.14, 0.11], z * 0.2), D(s.bucketCyl.angle, [0.4, 0.9]), 0.52, 0.012);
  return out;
}
