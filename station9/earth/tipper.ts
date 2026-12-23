// Tipping body for the RoW flatbed. Origin: the flatbed's rear axle at grade, +x toward the cab. The carrier itself is not drawn.
import * as THREE from "three";
import { acquireMaterials, noise3, releaseMaterials, type Lod } from "./kit";
import { TIPPER as T, add, clamp, finite, ramStages, rot, smooth, solveTipper, type P2, type P3, type TipperPose } from "./linkage";
import { Link, SoilField, boundsOf } from "./rig";
import * as parts from "./tipper-parts";

export interface TipperReport {
  pose: TipperPose; clamped: boolean;
  /** Tail edge of the floor, left to right, where soil leaves the bed. Root-local metres. */
  lip: { left: P3; right: P3; centre: P3 };
  /** Bed hinge. */
  pivot: P3;
  /** Box round the tray and tailgate. */
  bounds: { min: P3; max: P3 };
  /** Lowest point of the hanging gate, and the free height between it and the floor's tail edge measured along the gate's line. */
  gate: { bottom: P3; opening: number };
  ram: number;
}
export interface Tipper {
  root: THREE.Group; update(pose: TipperPose): TipperReport; dispose(): void; setLod(level: Lod): void; readonly lod: Lod;
  readonly joints: Record<"bed" | "gate" | "ram", THREE.Group>; readonly soil: SoilField;
}
/** Outline corners used for the reported bounds: the tray in the hinge frame, the gate from its pins. */
const TRAY: P2[] = [[-0.175, 0.03], [-0.175, 0.85], [6.43, 1.31], [5.05, 0.03], [T.bed.frontTop, 1.31]], GATE: P2[] = [[0.03, 0.05], [-0.08, 0.05], [-0.08, -0.68], [0.03, -0.68]];
/** Resting slope of the drawn heap. A look, not a soil property. */
const SLOPE = Math.tan(36 * Math.PI / 180);

export function createTipper({ lod: first = 0 as Lod } = {}): Tipper {
  const mat = acquireMaterials(), root = new THREE.Group(), group = (name: string, parent: THREE.Object3D) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };
  root.name = "tipper";
  const bed = group("bed", root), gate = group("gate", bed), ram = group("ram", root), rest = solveTipper(0);
  bed.position.set(T.hinge[0], T.hinge[1], 0); gate.position.set(T.gateHinge[0], T.gateHinge[1], 0); ram.position.set(rest.foot[0], rest.foot[1], 0);
  const links = [new Link("subframe", parts.subframe, mat.clean, root), new Link("tray", parts.bed, mat.clean, bed), new Link("tailgate", parts.gate, mat.clean, gate)];
  const tubes = parts.RAM_RADII.map((_, i) => { const g = group(`ram-${i}`, ram); links.push(new Link(`ram-${i}`, l => parts.ramStage(i, l), mat.clean, g)); return g; });
  const x0 = T.bed.tail - 0.015, x1 = T.bed.front + 0.02;
  const soil = new SoilField({ nx: 44, nz: 16, x0, x1, half: T.bed.half - 0.004, base: () => T.bed.floor, up: 1, seed: 17 }, mat.soil, bed, "bed-soil");

  let lod: Lod = first, key = "";
  const setLod = (l: Lod) => { lod = l; for (const k of links) k.setLod(l); };
  setLod(first);

  function heap(litres: number, tip: number) {
    // Bites land about the bed centre, one metre ahead of the axle, and the ridge lengthens as they add up.
    const f = litres / T.fullLitres, slide = smooth(0.42, 0.8, tip), rear = x0 + 0.9 + 1.0 * f, cx = 2.9 + (rear - 2.9) * slide, ridge = 0.12 + 1.45 * smooth(0.05, 1, f), lumps = Math.max(1, Math.round(litres / T.biteLitres));
    soil.fill(litres / 1000, (level, x, z) => {
      const dx = Math.max(0, Math.abs(x - cx) - ridge), wave = 0.05 * Math.cos((x - cx) / ridge * Math.PI * (lumps - 1) / 2) * Math.min(1, lumps - 1), rough = 0.09 * (noise3(x * 2.6, z * 2.6, 0, 61) - 0.5) + 0.035 * (noise3(x * 9, z * 9, 0, 62) - 0.5);
      return level - (SLOPE - 0.25 * slide) * Math.hypot(dx, z * 0.96) + (level > 0.03 ? wave + rough : 0);
    }, 3);
  }
  function update(input: TipperPose): TipperReport {
    const pose: TipperPose = { tip: clamp(finite("tip", input.tip), 0, T.maxTip), litres: clamp(finite("litres", input.litres), 0, T.fullLitres) }, s = solveTipper(pose.tip);
    bed.rotation.z = pose.tip; gate.rotation.z = s.gate; ram.rotation.z = s.angle;
    let out = 0; ramStages(s.length).forEach((d, i) => { out += d; tubes[i + 1].position.x = out; });
    // Only a change that alters the heap rebuilds it. Same pose in, same heap out, whatever came before.
    const now = pose.litres > 0 ? `${pose.litres}|${smooth(0.42, 0.8, pose.tip).toFixed(4)}` : "";
    if (now !== key) { key = now; if (now) heap(pose.litres, pose.tip); else soil.hide(); }
    const W = T.bed.half, w = W + 0.1, abs = (p: P2): P2 => add(T.hinge, rot(p, pose.tip)), gp = abs(T.gateHinge);
    const tray = TRAY.map(abs), hang = GATE.map(p => add(gp, p));
    return {
      pose, clamped: pose.tip !== input.tip || pose.litres !== input.litres,
      lip: { left: [s.tail[0], s.tail[1], -W], right: [s.tail[0], s.tail[1], W], centre: [s.tail[0], s.tail[1], 0] }, pivot: [T.hinge[0], T.hinge[1], 0],
      bounds: boundsOf([...tray, ...hang].flatMap(p => [[p[0], p[1], -w], [p[0], p[1], w]] as P3[])),
      gate: { bottom: [s.gateBottom[0], s.gateBottom[1], 0], opening: Math.max(0, s.tail[0] - s.gateBottom[0]) }, ram: s.length,
    };
  }
  return { root, update, setLod, get lod() { return lod; }, joints: { bed, gate, ram }, soil, dispose() { root.removeFromParent(); for (const k of links) k.dispose(); soil.dispose(); links.length = 0; releaseMaterials(); } };
}
