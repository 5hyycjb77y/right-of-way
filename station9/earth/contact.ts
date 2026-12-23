// Recommended engine-side contact shapes. Plain data for Astra's physics: nothing in the factories reads it.
// Each shape lives in a named link frame (metres, +x forward, +y up, +z right). `profile` is x-y, swept from z0 to z1.
import { EXCAVATOR as X, TIPPER as T, type P2 } from "./linkage";
export interface ContactShape { id: string; machine: "excavator" | "tipper"; frame: string; kind: "box" | "prism" | "plan" | "capsule"; note?: string; min?: number[]; max?: number[]; profile?: P2[]; z0?: number; z1?: number; from?: number[]; to?: number[]; radius?: number }
const box = (machine: ContactShape["machine"], frame: string, id: string, min: number[], max: number[], note?: string): ContactShape => ({ id, machine, frame, kind: "box", min, max, ...(note ? { note } : {}) });
const prism = (machine: ContactShape["machine"], frame: string, id: string, profile: readonly P2[], half: number, note?: string): ContactShape => ({ id, machine, frame, kind: "prism", profile: [...profile], z0: -half, z1: half, ...(note ? { note } : {}) });
const tail: P2[] = Array.from({ length: 9 }, (_, i) => { const a = (180 - 34.4 + 68.8 * i / 8) * Math.PI / 180, r = 2.2 / Math.cos(68.8 / 16 * Math.PI / 180); return [+(r * Math.cos(a)).toFixed(4), +(r * Math.sin(a)).toFixed(4)]; });
export const CONTACT_SHAPES: ContactShape[] = [
  box("excavator", "root", "track-left", [-2.2, 0, -1.27], [2.2, 0.93, -0.73]), box("excavator", "root", "track-right", [-2.2, 0, 0.73], [2.2, 0.93, 1.27]),
  box("excavator", "root", "carbody", [-0.82, 0.35, -0.76], [0.82, 0.88, 0.76]),
  { id: "tail", machine: "excavator", frame: "house", kind: "plan", profile: [[-1.12, 1.25], ...tail, [-1.12, -1.25]], z0: 0.94, z1: 2.19, note: "Profile is x forward, y left; swept up from z0 to z1. Tail swing radius 2.2 m. Height includes the lifting eyes." },
  box("excavator", "house", "engine", [-1.2, 0.94, 0.28], [-0.28, 2.08, 1.25]), box("excavator", "house", "tank", [-0.32, 0.94, 0.42], [0.32, 1.76, 1.25]),
  box("excavator", "house", "cab", [-1.17, 0.94, -1.26], [0.29, 3.0, -0.3]), box("excavator", "house", "boom-foot", [-1.2, 0.85, -0.48], [1.0, 2.1, 0.48]),
  box("excavator", "house", "deck", [-1.63, 0.94, -1.25], [0.31, 1.11, 1.25]),
  box("excavator", "house", "turntable", [-0.58, 0.855, -0.58], [0.58, 1.0, 0.58]),
  prism("excavator", "boom", "boom-heel", [[-0.17, -0.22], [0.55, -0.22], [0.55, 0.24], [-0.17, 0.24]], 0.21, "Sits inside boom-foot. Never test it against the house."),
  prism("excavator", "boom", "boom", X.outline.boom, 0.25, "Moves outline, unchanged."), prism("excavator", "stick", "stick", X.outline.stick, 0.15, "Moves outline, unchanged."),
  prism("excavator", "bucket", "bucket", X.outline.bucket, X.bucketWidth / 2, "Moves outline, unchanged. Its farthest corner is the tooth tip."),
  box("tipper", "root", "subframe", [-2.09, T.deckTop, -0.57], [3.98, 1.31, 0.57]), box("tipper", "root", "oil-tank", [3.71, T.deckTop, 0.31], [3.98, 1.72, 0.85]), box("tipper", "root", "pump", [3.71, T.deckTop, -0.65], [3.98, 1.35, -0.26]),
  prism("tipper", "bed", "tray-floor", [[-0.18, -0.08], [0.08, -0.08], [0.12, 0.028], [5.03, 0.028], [5.29, 0.15], [5.29, 0.185], [-0.18, 0.185]], 1.07),
  ...([-1, 1] as const).map(s => ({ id: s < 0 ? "wall-left" : "wall-right", machine: "tipper" as const, frame: "bed", kind: "prism" as const, profile: [[-0.18, 0.1], [5.31, 0.1], [5.5, 0.75], [5.5, 0.88], [-0.25, 0.88]] as P2[], z0: s < 0 ? -1.1 : 0.995, z1: s < 0 ? -0.995 : 1.1 })),
  prism("tipper", "bed", "front-wall", [[5.23, 0.14], [5.4, 0.14], [5.62, 0.9], [5.62, 1.29], [5.39, 1.29], [5.39, 0.7]], 1.04), prism("tipper", "bed", "canopy", [[5.44, 1.13], [5.62, 1.05], [6.43, 1.22], [6.43, 1.31], [5.44, 1.31]], 1.04),
  box("tipper", "gate", "tailgate", [-0.08, -0.685, -1.125], [0.06, 0.05, 1.125]),
  { id: "ram", machine: "tipper", frame: "root", kind: "capsule", from: [T.hinge[0] + T.ram.foot[0], T.hinge[1] + T.ram.foot[1], 0], to: [T.hinge[0] + T.ram.eye[0], T.hinge[1] + T.ram.eye[1], 0], radius: 0.125, note: "`to` is the ram eye at zero tip. It rides on the bed, so recompute it from the bed frame each frame. Optional." },
];
/** Even-odd test with a tolerance, for the checks. */
export function inside(profile: readonly P2[], x: number, y: number, tol: number): boolean {
  let odd = false, near = Infinity;
  profile.forEach((a, i) => { const b = profile[(i + 1) % profile.length]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) odd = !odd; const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l)); near = Math.min(near, Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1]))); });
  return odd || near <= tol;
}
