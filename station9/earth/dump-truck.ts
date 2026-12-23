// Optional look: a snub-nosed dump truck to stand under the tipper instead of the flatbed. Same axles, deck height and envelope.
// Visual alternative only. The flatbed stays the driving carrier; draw one or the other, never both.
import * as THREE from "three";
import { Builder, PAINT as C, acquireMaterials, arc, releaseMaterials, rounded, type Lod } from "./kit";
import { TIPPER as T, type P2, type P3 } from "./linkage";
import { Link } from "./rig";
import { numeral } from "./excavator-parts";

export const TRUCK = { axles: [0, 4.99] as const, wheel: 0.492, track: 1.807, frameTop: T.deckTop } as const;
const AX = TRUCK.axles[1], R = TRUCK.wheel, H = 0.97, GLASS = 1.56, ROOF = 2.2;

function chassis(lod: Lod) {
  const b = new Builder(lod), n = lod === 0 ? 5 : 3;
  const arch = (r: number, a0: number, a1: number) => arc(AX, R, r, a0, a1, lod === 0 ? 14 : 7);
  b.both(s => {
    b.box(1.9, 0.99, 0.42, 7.9, 0.262, 0.09, C.frame, 0.012);
    // Cab flank: door panel, wheel arch and nose in one pressed side.
    b.plate([[4.36, 0.94], ...arch(0.6, 146, 30), [5.62, 0.6], [6.16, 0.6], [6.2, 0.75], [6.2, 1.28], [6.06, 1.46], [5.82, GLASS], [4.32, GLASS]], H - 0.05, H, C.cream, { bevel: 0.02 });
    b.plate([...arch(0.6, 152, 24), ...arch(0.665, 24, 152)], H - 0.3, H + 0.045, C.jade, { bevel: 0.014 });
    b.plate([[4.32, GLASS], [5.82, GLASS], [5.55, ROOF], [4.36, ROOF]], H - 0.09, H - 0.045, C.cream, { bevel: 0.008, holes: [rounded([[4.66, GLASS + 0.06], [5.68, GLASS + 0.06], [5.47, ROOF - 0.06], [4.66, ROOF - 0.06]], 0.07, n)] });
    b.box(5.06, GLASS - 0.03, H + 0.004, 1.5, 0.05, 0.014, C.jade, 0.004);
    b.mid(() => {
      for (const [x, y, sx, sy] of [[4.62, 1.34, 0.01, 0.42], [5.64, 1.3, 0.01, 0.5]] as const) b.box(x, y, H + 0.001, sx, sy, 0.006, C.black, 0);
      b.box(4.78, 1.42, H + 0.02, 0.13, 0.026, 0.03, C.chrome, 0.006); b.box(4.42, 0.72, H - 0.12, 0.26, 0.03, 0.2, C.steel, 0.004); b.box(4.42, 0.84, H - 0.22, 0.26, 0.24, 0.02, C.frame, 0);
      b.excluded("mirrors and lamps", () => {
        b.pipe([[5.6, 1.62, H - 0.04], [5.66, 1.66, H + 0.13], [5.66, 2.04, H + 0.13], [5.52, 2.1, H - 0.06]], 0.011, C.chrome, 7, 0.05); b.box(5.66, 1.86, H + 0.13, 0.022, 0.26, 0.15, C.chrome, 0.008);
        b.lathe([[0, 0], [0.085, 0], [0.112, 0.03], [0.112, 0.055], [0.094, 0.06]], [6.19, 1.04, 0.72], [7, 1.04, 0.72], 22, C.chrome); b.lathe([[0.094, 0.05], [0.06, 0.066], [0, 0.072]], [6.19, 1.04, 0.72], [7, 1.04, 0.72], 22, C.lamp);
        b.rod([6.19, 0.86, 0.74], [6.225, 0.86, 0.74], 0.036, C.amber, 14); b.box(-2.06, 0.95, 0.44, 0.05, 0.1, 0.16, C.black, 0.008); b.box(-2.09, 0.95, 0.44, 0.02, 0.07, 0.12, C.red, 0.004);
      });
      if (s > 0) b.excluded("decals", () => numeral(b, "01", 4.95, 1.2, 0.18, H + 0.004, C.jade)); else b.excluded("decals", () => b.move(10.1, 0, 0, () => b.turn("y", Math.PI, () => numeral(b, "01", 4.95, 1.2, 0.18, -H - 0.004, C.jade))));
      // Rear mudguards.
      b.plate([...arc(0, R, 0.6, 162, 18, 14), ...arc(0, R, 0.585, 18, 162, 14)], 0.6, 1.17, C.frame, { bevel: 0.003 });
      b.box(1.55, 0.72, 0.62, 0.9, 0.44, 0.36, C.jadeDark, 0.05); for (const x of [1.3, 1.8]) b.box(x, 0.72, 0.62, 0.04, 0.46, 0.38, C.steel, 0.01);
      b.box(2.75, 0.76, 0.6, 0.62, 0.34, 0.32, C.frame, 0.02);
      for (const x of [-0.42, 0.42]) b.box(x, 0.68, 0.42, 0.08, 0.2, 0.1, C.frame, 0); b.plate([[-0.62, 0.72], [0, 0.6], [0.62, 0.72], [0.62, 0.77], [0, 0.68], [-0.62, 0.77]], 0.38, 0.46, C.cast);
    });
  });
  for (const x of [-1.95, -0.9, 0.9, 2.2, 3.4]) b.box(x, 0.99, 0, 0.1, 0.2, 0.8, C.frame, 0);
  b.rod([AX, R, -0.75], [AX, R, 0.75], 0.055, C.cast, 12); b.rod([0, R, -0.9], [0, R, 0.9], 0.075, C.cast, 14); b.lathe([[0, -0.2], [0.13, -0.16], [0.2, 0], [0.13, 0.16], [0, 0.2]], [0, R, 0], [1, R, 0], 18, C.cast);
  b.mid(() => b.rod([0.2, R + 0.02, 0], [3.9, 0.86, 0], 0.045, C.steel, 12));
  // Nose, bonnet and roof.
  b.plate([[5.62, 0.66], [6.18, 0.66], [6.22, 0.78], [6.22, 1.26], [6.08, 1.47], [5.82, GLASS + 0.005], [5.62, GLASS + 0.005]], -H + 0.055, H - 0.055, C.cream, { bevel: 0.05 });
  b.plate([[5.7, GLASS], [6.05, 1.5], [6.24, 1.27], [6.24, 1.32], [6.08, 1.53], [5.72, GLASS + 0.04]], -0.5, 0.5, C.cream, { bevel: 0.014 });
  b.box(6.225, 1.0, 0, 0.02, 0.42, 1.12, C.black, 0.008);
  b.mid(() => { for (let i = 0; i < 6; i++) b.box(6.242, 0.84 + i * 0.066, 0, 0.026, 0.03, 1.1, C.chrome, 0.006); b.box(6.25, 1.25, 0, 0.03, 0.05, 1.18, C.chrome, 0.01); });
  b.box(6.255, 0.6, 0, 0.13, 0.2, 2.06, C.cream, 0.03);
  b.box(4.36, (0.94 + GLASS) / 2, 0, 0.06, GLASS - 0.94, 2 * H - 0.1, C.cream, 0.01); b.box(5.0, 1.0, 0, 1.3, 0.08, 2 * H - 0.6, C.frame, 0);
  for (const y of [GLASS + 0.04, ROOF - 0.04]) b.box(4.37, y, 0, 0.05, 0.12, 2 * H - 0.18, C.cream, 0.008); for (const z of [-0.8, -0.42, 0.42, 0.8]) b.box(4.37, (GLASS + ROOF) / 2, z, 0.044, ROOF - GLASS, 0.12, C.cream, 0.008);
  b.move(5.8, GLASS, 0, () => b.turn("z", Math.atan2(ROOF - GLASS, -0.27) - Math.PI / 2, () => { const h = Math.hypot(ROOF - GLASS, 0.27); for (const y of [0.02, h - 0.03]) b.box(0, y, 0, 0.04, 0.07, 2 * H - 0.16, C.cream, 0.008); for (const z of [-H + 0.118, 0, H - 0.118]) b.box(0, h / 2, z, 0.034, h, z ? 0.07 : 0.04, C.cream, 0.008); b.fine(() => { for (const z of [0.12, -0.62]) b.move(0.03, 0.05, z, () => b.turn("x", 0.95, () => b.box(0, 0.2, 0, 0.008, 0.4, 0.014, C.black, 0))); }); }));
  b.plan(() => b.plate(rounded([[4.3, -H + 0.04], [5.66, -H + 0.04], [5.66, H - 0.04], [4.3, H - 0.04]], 0.16, n), ROOF - 0.02, ROOF + 0.095, C.cream, { bevel: 0.045 }));
  b.mid(() => {
    b.excluded("mirrors and lamps", () => { for (const z of [-0.5, -0.12, 0.12, 0.5]) b.box(5.62, ROOF + 0.085, z, 0.05, 0.03, 0.08, C.amber, 0.008); });
    b.box(4.72, 1.32, 0, 0.44, 0.16, 1.5, C.seat, 0.04); b.move(4.5, 1.62, 0, () => b.turn("z", 0.12, () => b.box(0, 0, 0, 0.1, 0.5, 1.5, C.seat, 0.035))); b.box(5.6, 1.44, 0, 0.16, 0.2, 1.7, C.frame, 0.02);
    b.fine(() => { const c = 24, q = Array.from({ length: c + 1 }, (_, i): P3 => { const a = i / c * 2 * Math.PI; return [5.32 + 0.09 * Math.sin(a), 1.62 + 0.17 * Math.sin(a), -0.42 + 0.19 * Math.cos(a)]; }); b.pipe(q, 0.012, C.black, 6, 0.01); b.rod([5.32, 1.62, -0.42], [5.52, 1.42, -0.42], 0.018, C.black, 8); });
    b.excluded("exhaust and air cleaner", () => { b.rod([4.18, 0.9, 0.62], [4.18, 1.5, 0.62], 0.07, C.worn, 16, 0.07, 0.02); b.pipe([[4.18, 1.5, 0.62], [4.18, 2.24, 0.62], [4.13, 2.34, 0.68]], 0.03, C.worn, 9, 0.06); });
  });
  return b.finish("truck", { mud: 0.75, mudTop: 1.15, dust: 0.3, wear: 0.5, edge: 0.42 });
}
function glass(lod: Lod) {
  const b = new Builder(lod), q = (p: P3[], n: P3) => b.quad(p[0], p[1], p[2], p[3], n, C.lamp), z = H - 0.068;
  for (const s of [1, -1]) { const p: P3[] = [[4.6, GLASS, s * z], [5.74, GLASS, s * z], [5.5, ROOF, s * z], [4.6, ROOF, s * z]]; q(s > 0 ? p : p.reverse(), [0, 0, s]); }
  q([[5.8, GLASS, z], [5.8, GLASS, -z], [5.53, ROOF, -z], [5.53, ROOF, z]], [0.92, 0.39, 0]); q([[4.37, GLASS, -z], [4.37, GLASS, z], [4.37, ROOF, z], [4.37, ROOF, -z]], [-1, 0, 0]);
  return b.finish("truck-glass", { dust: 0, wear: 0 });
}
/** Tyre and rim about its own hub. `rows` are tyre centres along the axle; `face` is the visible side. */
function wheel(name: string, rows: number[], face: 1 | -1, lod: Lod) {
  const b = new Builder(lod), w = 0.13;
  for (const z of rows) {
    b.lathe([[0.27, -w + 0.02], [0.35, -w], [0.45, -w + 0.015], [R - 0.012, -w + 0.05], [R - 0.012, w - 0.05], [0.45, w - 0.015], [0.35, w], [0.27, w - 0.02]], [0, 0, z], [0, 0, z + 1], 32, C.rubber);
    b.fine(() => { for (let i = 0; i < 26; i++) b.turn("z", i / 26 * 2 * Math.PI, () => { for (const s of [-1, 1]) b.move(0, R - 0.008, z + s * 0.045, () => b.turn("y", s * 0.5, () => b.box(0, 0, 0, 0.05, 0.016, 0.085, C.rubber, 0))); }); });
  }
  const z = face > 0 ? Math.max(...rows) : Math.min(...rows), front = rows.length === 1;
  const dish: P2[] = front ? [[0.275, 0.11], [0.26, 0.115], [0.24, 0.08], [0.17, 0.1], [0.1, 0.1], [0.095, 0.17], [0.06, 0.19], [0, 0.19]] : [[0.275, 0.11], [0.26, 0.115], [0.235, 0.02], [0.16, -0.02], [0.12, -0.02], [0.115, 0.1], [0.08, 0.13], [0, 0.13]];
  b.lathe(dish, [0, 0, z], [0, 0, z + face], 28, C.cream); b.lathe([[0.24, -0.1], [0, -0.1]], [0, 0, z], [0, 0, z - face], 20, C.frame);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * Math.PI; b.bolt(0.14 * Math.cos(a), 0.14 * Math.sin(a), z + face * (front ? 0.098 : -0.02), "z", face, 0.016); }
  return b.finish(name, { mud: 0.75, mudTop: 0.9, dust: 0.2, wear: 0.4 });
}

export interface DumpTruck { root: THREE.Group; setLod(level: Lod): void; dispose(): void; readonly joints: Record<"frontLeft" | "frontRight" | "rearLeft" | "rearRight", THREE.Group> }
export function createDumpTruck({ lod = 0 as Lod } = {}): DumpTruck {
  const mat = acquireMaterials(), root = new THREE.Group(); root.name = "dump-truck";
  const hub = (name: string, x: number) => { const g = new THREE.Group(); g.name = name; g.position.set(x, R, 0); root.add(g); return g; };
  const half = TRUCK.track / 2, joints = { frontLeft: hub("front-left", AX), frontRight: hub("front-right", AX), rearLeft: hub("rear-left", 0), rearRight: hub("rear-right", 0) };
  joints.frontLeft.position.z = -half; joints.frontRight.position.z = half;
  const links = [new Link("truck", chassis, mat.clean, root), new Link("truck-glass", glass, mat.glass, root), new Link("wheel-fl", l => wheel("wheel-fl", [0], -1, l), mat.muddy, joints.frontLeft), new Link("wheel-fr", l => wheel("wheel-fr", [0], 1, l), mat.muddy, joints.frontRight),
    new Link("wheel-rl", l => wheel("wheel-rl", [-0.74, -1.02], -1, l), mat.muddy, joints.rearLeft), new Link("wheel-rr", l => wheel("wheel-rr", [0.74, 1.02], 1, l), mat.muddy, joints.rearRight)];
  links[1].mesh.castShadow = false; links[1].mesh.renderOrder = 2;
  const setLod = (l: Lod) => { for (const k of links) k.setLod(l); }; setLod(lod);
  return { root, setLod, joints, dispose() { root.removeFromParent(); for (const k of links) k.dispose(); links.length = 0; releaseMaterials(); } };
}
/** For the occlusion bake and the checks. */
export const truckParts = { truck: chassis, "wheel-fl": (l: Lod) => wheel("wheel-fl", [0], -1, l), "wheel-fr": (l: Lod) => wheel("wheel-fr", [0], 1, l), "wheel-rl": (l: Lod) => wheel("wheel-rl", [-0.74, -1.02], -1, l), "wheel-rr": (l: Lod) => wheel("wheel-rr", [0.74, 1.02], 1, l) };
