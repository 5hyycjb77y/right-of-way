// N46–N47 · Three.js instanced view for scatter props (Right of Way Solo XL)
// Imports only `three` and `type Prop` from `./scatter`.
// No module-side effects, no internal clock, <= 4 draw calls via instancing.

import * as THREE from "three";
import type { Prop } from "./scatter";

export type ScatterView = {
  draw(props: readonly Prop[]): void;
  dispose(): void;
};

/**
 * Exact prop dimensions (metres) aligned with N42-scatter.ts.
 * Every prop geometry is centred at local (0, 0, 0) so that `up` maps
 * directly to the centre height above ground (y = 0).
 *
 * Pose mapping (Three world axes, parent at origin):
 *   position = (prop.east, prop.up, -prop.north)
 *   rotation = Euler(prop.pitch, prop.yaw, prop.roll, "YXZ")
 */
export const SCATTER_DIMENSIONS = {
  cone: { baseWidth: 0.42, height: 0.76, halfHeight: 0.38 },
  drum: { radius: 0.29, diameter: 0.58, height: 0.88, halfHeight: 0.44 },
  pallet: { length: 1.2, width: 1.0, height: 0.16, halfHeight: 0.08 },
} as const;

const INITIAL_CAPACITY = 24;

type GeometryPart = {
  geometry: THREE.BufferGeometry;
  color: [number, number, number];
  jitter?: number;
};

function hashUnit(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function mergeColoredParts(parts: GeometryPart[]): THREE.BufferGeometry {
  const expanded: {
    pos: THREE.BufferAttribute;
    norm: THREE.BufferAttribute;
    color: [number, number, number];
    jitter: number;
    owned: THREE.BufferGeometry;
  }[] = [];

  let totalVerts = 0;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const nonIndexed = part.geometry.index
      ? part.geometry.toNonIndexed()
      : part.geometry.clone();
    part.geometry.dispose();

    if (!nonIndexed.getAttribute("normal")) {
      nonIndexed.computeVertexNormals();
    }

    const pos = nonIndexed.getAttribute("position") as THREE.BufferAttribute;
    const norm = nonIndexed.getAttribute("normal") as THREE.BufferAttribute;
    totalVerts += pos.count;
    expanded.push({
      pos,
      norm,
      color: part.color,
      jitter: part.jitter ?? 0.03,
      owned: nonIndexed,
    });
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let p = 0; p < expanded.length; p++) {
    const item = expanded[p];
    const [cr, cg, cb] = item.color;
    const count = item.pos.count;

    for (let v = 0; v < count; v++) {
      const dst = (offset + v) * 3;
      const x = item.pos.getX(v);
      const y = item.pos.getY(v);
      const z = item.pos.getZ(v);
      positions[dst] = x;
      positions[dst + 1] = y;
      positions[dst + 2] = z;

      normals[dst] = item.norm.getX(v);
      normals[dst + 1] = item.norm.getY(v);
      normals[dst + 2] = item.norm.getZ(v);

      // Subtle deterministic wear variation per vertex
      const wear =
        (hashUnit((p + 1) * 7919 + Math.round(x * 97 + y * 131 + z * 193)) -
          0.5) *
        2 *
        item.jitter;
      colors[dst] = Math.min(1, Math.max(0, cr + wear));
      colors[dst + 1] = Math.min(1, Math.max(0, cg + wear));
      colors[dst + 2] = Math.min(1, Math.max(0, cb + wear));
    }

    offset += count;
    item.owned.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Safety cone body: bright safety orange frustum with two crisp reflective white collars.
 * Centred at y = 0, spanning y = -0.32 (above rubber foot) to y = +0.38.
 */
function buildConeBodyGeometry(): THREE.BufferGeometry {
  const parts: GeometryPart[] = [];
  const segs = 14;
  const orange: [number, number, number] = [0.96, 0.36, 0.08];
  const stripe: [number, number, number] = [0.96, 0.97, 0.98];

  // Stacked frustum bands from y = -0.32 to y = +0.38 (linear taper r: 0.145 -> 0.036)
  const bands: [number, number, [number, number, number], number][] = [
    [-0.32, -0.08, orange, 0.035],
    [-0.08, 0.02, stripe, 0.015],
    [0.02, 0.14, orange, 0.035],
    [0.14, 0.23, stripe, 0.015],
    [0.23, 0.38, orange, 0.03],
  ];

  const yBottom = -0.32;
  const yTop = 0.38;
  const rBottom = 0.145;
  const rTop = 0.036;
  const radiusAt = (y: number): number =>
    rBottom + ((y - yBottom) / (yTop - yBottom)) * (rTop - rBottom);

  for (let i = 0; i < bands.length; i++) {
    const [y0, y1, color, jitter] = bands[i];
    const h = y1 - y0;
    const isTop = i === bands.length - 1;
    const geom = new THREE.CylinderGeometry(
      radiusAt(y1),
      radiusAt(y0),
      h,
      segs,
      1,
      !isTop
    );
    geom.translate(0, (y0 + y1) * 0.5, 0);
    parts.push({ geometry: geom, color, jitter });
  }

  return mergeColoredParts(parts);
}

/**
 * Cone heavy vulcanized rubber foot: square weighted base + 4 corner rubber pads.
 * Bottom rests at y = -0.38, top meets cone body at y = -0.32.
 */
function buildConeFootGeometry(): THREE.BufferGeometry {
  const parts: GeometryPart[] = [];
  const rubber: [number, number, number] = [0.14, 0.15, 0.17];
  const scuff: [number, number, number] = [0.19, 0.2, 0.22];

  // Main weighted slab (0.42 x 0.045 x 0.42) sitting above corner feet
  const slab = new THREE.BoxGeometry(0.42, 0.045, 0.42);
  slab.translate(0, -0.3425, 0);
  parts.push({ geometry: slab, color: rubber, jitter: 0.025 });

  // Collar socket where cone meets base
  const collar = new THREE.CylinderGeometry(0.152, 0.168, 0.024, 14);
  collar.translate(0, -0.312, 0);
  parts.push({ geometry: collar, color: scuff, jitter: 0.02 });

  // 4 corner rubber foot pads touching y = -0.38
  const padOffsets: [number, number][] = [
    [-0.165, -0.165],
    [0.165, -0.165],
    [-0.165, 0.165],
    [0.165, 0.165],
  ];
  for (const [px, pz] of padOffsets) {
    const pad = new THREE.BoxGeometry(0.08, 0.015, 0.08);
    pad.translate(px, -0.3725, pz);
    parts.push({ geometry: pad, color: scuff, jitter: 0.015 });
  }

  return mergeColoredParts(parts);
}

/**
 * Dented painted steel 55-gallon drum with raised rolling hoops and chimes.
 * Diameter 0.58 m (r = 0.29), height 0.88 m, centred at y = 0 (-0.44 .. +0.44).
 * Base vertex colors are near-white with worn steel rim shading so `instanceColor`
 * tints each drum cleanly into bright playful yard paint colours.
 */
function buildDrumGeometry(): THREE.BufferGeometry {
  const parts: GeometryPart[] = [];
  const paintBase: [number, number, number] = [0.95, 0.95, 0.95];
  const hoopTint: [number, number, number] = [0.84, 0.85, 0.87];
  const lidTint: [number, number, number] = [0.78, 0.8, 0.82];

  // Main shell with subtle deterministic dents along the side wall
  const shell = new THREE.CylinderGeometry(0.282, 0.282, 0.84, 18, 6, false);
  const pos = shell.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.2 && Math.abs(y) < 0.39) {
      const ang = Math.atan2(z, x);
      // Two localized dent dimples on opposite quadrants
      const d1 = Math.exp(-((ang - 0.9) * (ang - 0.9) * 5.0 + (y - 0.06) * (y - 0.06) * 18.0));
      const d2 = Math.exp(-((ang + 2.1) * (ang + 2.1) * 4.5 + (y + 0.18) * (y + 0.18) * 16.0));
      const indent = 1 - 0.085 * d1 - 0.065 * d2;
      pos.setX(i, x * indent);
      pos.setZ(i, z * indent);
    }
  }
  shell.computeVertexNormals();
  parts.push({ geometry: shell, color: paintBase, jitter: 0.04 });

  // Raised rolling hoops at y = -0.15 and y = +0.15 (outer radius 0.29 m)
  for (const hy of [-0.15, 0.15]) {
    const hoop = new THREE.CylinderGeometry(0.292, 0.292, 0.036, 18, 1, false);
    hoop.translate(0, hy, 0);
    parts.push({ geometry: hoop, color: hoopTint, jitter: 0.03 });
  }

  // Top and bottom chimes (rolled rims touching y = ±0.44)
  for (const cy of [-0.422, 0.422]) {
    const chime = new THREE.CylinderGeometry(0.29, 0.29, 0.036, 18, 1, false);
    chime.translate(0, cy, 0);
    parts.push({ geometry: chime, color: lidTint, jitter: 0.03 });
  }

  // Bung cap detail on top lid
  const bung = new THREE.CylinderGeometry(0.034, 0.034, 0.02, 10);
  bung.translate(0.14, 0.43, 0.08);
  parts.push({ geometry: bung, color: [0.35, 0.37, 0.4], jitter: 0.02 });

  return mergeColoredParts(parts);
}

/**
 * Framed timber shipping pallet (1.20 m x 1.00 m x 0.16 m), centred at y = 0 (-0.08 .. +0.08).
 * Built from 3 stringer beams, 6 top deck planks, and 3 bottom deck boards.
 */
function buildPalletGeometry(): THREE.BufferGeometry {
  const parts: GeometryPart[] = [];
  const plankWarm: [number, number, number] = [0.85, 0.67, 0.42];
  const plankLight: [number, number, number] = [0.9, 0.74, 0.49];
  const stringerWood: [number, number, number] = [0.72, 0.54, 0.32];

  // 3 longitudinal stringers along X (length 1.20, height 0.11, thickness 0.08)
  for (const sz of [-0.44, 0, 0.44]) {
    const beam = new THREE.BoxGeometry(1.2, 0.11, 0.08);
    beam.translate(0, 0, sz);
    parts.push({ geometry: beam, color: stringerWood, jitter: 0.04 });
  }

  // 6 top deck boards spanning Z = 1.00, top face at y = +0.08
  const topXs = [-0.525, -0.315, -0.105, 0.105, 0.315, 0.525];
  for (let i = 0; i < topXs.length; i++) {
    const plank = new THREE.BoxGeometry(0.15, 0.025, 1.0);
    plank.translate(topXs[i], 0.0675, 0);
    parts.push({
      geometry: plank,
      color: i % 2 === 0 ? plankWarm : plankLight,
      jitter: 0.045,
    });
  }

  // 3 bottom deck boards spanning Z = 1.00, bottom face at y = -0.08
  for (const bx of [-0.52, 0, 0.52]) {
    const board = new THREE.BoxGeometry(0.16, 0.025, 1.0);
    board.translate(bx, -0.0675, 0);
    parts.push({ geometry: board, color: stringerWood, jitter: 0.035 });
  }

  return mergeColoredParts(parts);
}

// Bright, worn, playful paint palette for steel drums (indexed deterministically by prop.id)
const DRUM_PALETTE: readonly number[] = [
  0x228be6, // yard cobalt blue
  0xf59f00, // sunburst safety amber
  0xe64950, // signal red
  0x12b886, // bright workshop teal
];

// Subtle wear tints for pallets (indexed deterministically by prop.id)
const PALLET_TINTS: readonly number[] = [0xffffff, 0xf6ead7, 0xeedcc4, 0xfbf2e4];

// Subtle wear tints for cones
const CONE_TINTS: readonly number[] = [0xffffff, 0xfff4eb, 0xfbece0];

function makeInstancedMesh(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  capacity: number
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = name;
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function mountScatter(parent: THREE.Group): ScatterView {
  const root = new THREE.Group();
  root.name = "scatter-props-root";
  parent.add(root);

  // Shared geometries (4 total)
  const coneBodyGeom = buildConeBodyGeometry();
  const coneFootGeom = buildConeFootGeometry();
  const drumGeom = buildDrumGeometry();
  const palletGeom = buildPalletGeometry();

  // Shared materials (4 total — 4 draw calls max)
  const coneBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.06,
  });
  const coneFootMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const drumMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.52,
  });
  const palletMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.02,
  });

  let coneCap = INITIAL_CAPACITY;
  let drumCap = INITIAL_CAPACITY;
  let palletCap = INITIAL_CAPACITY;

  let coneBodyMesh = makeInstancedMesh("scatter-cone-body", coneBodyGeom, coneBodyMat, coneCap);
  let coneFootMesh = makeInstancedMesh("scatter-cone-foot", coneFootGeom, coneFootMat, coneCap);
  let drumMesh = makeInstancedMesh("scatter-drum", drumGeom, drumMat, drumCap);
  let palletMesh = makeInstancedMesh("scatter-pallet", palletGeom, palletMat, palletCap);

  root.add(coneBodyMesh, coneFootMesh, drumMesh, palletMesh);

  // Reusable scratch transforms (zero per-frame heap allocations)
  const scratchPos = new THREE.Vector3();
  const scratchEuler = new THREE.Euler(0, 0, 0, "YXZ");
  const scratchQuat = new THREE.Quaternion();
  const scratchScale = new THREE.Vector3(1, 1, 1);
  const scratchMat = new THREE.Matrix4();
  const scratchColor = new THREE.Color();

  let disposed = false;

  function ensureCapacity(
    needCones: number,
    needDrums: number,
    needPallets: number
  ): void {
    if (needCones > coneCap) {
      coneCap = Math.max(needCones, coneCap * 2);
      root.remove(coneBodyMesh, coneFootMesh);
      coneBodyMesh.dispose();
      coneFootMesh.dispose();
      coneBodyMesh = makeInstancedMesh("scatter-cone-body", coneBodyGeom, coneBodyMat, coneCap);
      coneFootMesh = makeInstancedMesh("scatter-cone-foot", coneFootGeom, coneFootMat, coneCap);
      root.add(coneBodyMesh, coneFootMesh);
    }
    if (needDrums > drumCap) {
      drumCap = Math.max(needDrums, drumCap * 2);
      root.remove(drumMesh);
      drumMesh.dispose();
      drumMesh = makeInstancedMesh("scatter-drum", drumGeom, drumMat, drumCap);
      root.add(drumMesh);
    }
    if (needPallets > palletCap) {
      palletCap = Math.max(needPallets, palletCap * 2);
      root.remove(palletMesh);
      palletMesh.dispose();
      palletMesh = makeInstancedMesh("scatter-pallet", palletGeom, palletMat, palletCap);
      root.add(palletMesh);
    }
  }

  function composePropMatrix(p: Prop): void {
    scratchPos.set(p.east, p.up, -p.north);
    scratchEuler.set(p.pitch, p.yaw, p.roll, "YXZ");
    scratchQuat.setFromEuler(scratchEuler);
    scratchMat.compose(scratchPos, scratchQuat, scratchScale);
  }

  function draw(props: readonly Prop[]): void {
    if (disposed) return;

    let cones = 0;
    let drums = 0;
    let pallets = 0;

    for (let i = 0; i < props.length; i++) {
      const k = props[i].kind;
      if (k === "cone") cones++;
      else if (k === "drum") drums++;
      else if (k === "pallet") pallets++;
    }

    ensureCapacity(cones, drums, pallets);

    let ci = 0;
    let di = 0;
    let pi = 0;

    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      const colorIdx = Math.abs(Math.trunc(p.id));
      composePropMatrix(p);

      if (p.kind === "cone") {
        coneBodyMesh.setMatrixAt(ci, scratchMat);
        coneFootMesh.setMatrixAt(ci, scratchMat);
        scratchColor.setHex(CONE_TINTS[colorIdx % CONE_TINTS.length]);
        coneBodyMesh.setColorAt(ci, scratchColor);
        ci++;
      } else if (p.kind === "drum") {
        drumMesh.setMatrixAt(di, scratchMat);
        scratchColor.setHex(DRUM_PALETTE[colorIdx % DRUM_PALETTE.length]);
        drumMesh.setColorAt(di, scratchColor);
        di++;
      } else if (p.kind === "pallet") {
        palletMesh.setMatrixAt(pi, scratchMat);
        scratchColor.setHex(PALLET_TINTS[colorIdx % PALLET_TINTS.length]);
        palletMesh.setColorAt(pi, scratchColor);
        pi++;
      }
    }

    coneBodyMesh.count = ci;
    coneBodyMesh.visible = ci > 0;
    coneBodyMesh.instanceMatrix.needsUpdate = true;
    if (coneBodyMesh.instanceColor) coneBodyMesh.instanceColor.needsUpdate = true;

    coneFootMesh.count = ci;
    coneFootMesh.visible = ci > 0;
    coneFootMesh.instanceMatrix.needsUpdate = true;

    drumMesh.count = di;
    drumMesh.visible = di > 0;
    drumMesh.instanceMatrix.needsUpdate = true;
    if (drumMesh.instanceColor) drumMesh.instanceColor.needsUpdate = true;

    palletMesh.count = pi;
    palletMesh.visible = pi > 0;
    palletMesh.instanceMatrix.needsUpdate = true;
    if (palletMesh.instanceColor) palletMesh.instanceColor.needsUpdate = true;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;

    root.remove(coneBodyMesh, coneFootMesh, drumMesh, palletMesh);
    parent.remove(root);

    coneBodyMesh.dispose();
    coneFootMesh.dispose();
    drumMesh.dispose();
    palletMesh.dispose();

    coneBodyGeom.dispose();
    coneFootGeom.dispose();
    drumGeom.dispose();
    palletGeom.dispose();

    coneBodyMat.dispose();
    coneFootMat.dispose();
    drumMat.dispose();
    palletMat.dispose();
  }

  return { draw, dispose };
}
