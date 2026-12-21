import * as THREE from "three";
import { pose } from "../modes/demo-day/clip";
import { bayCount, bayX, bayZ, count, frames, pieces, type Bay } from "../modes/demo-day/shed";
import { createSalvageSkin } from "./salvage-skin";

export interface SalvageView {
  draw(bays: readonly Bay[], tick: number): void;
  dispose(): void;
}

interface BoxSpec {
  w: number;
  h: number;
  d: number;
  x?: number;
  y?: number;
  z?: number;
  uMin?: number;
  uMax?: number;
  vMin?: number;
  vMax?: number;
}

/**
 * Merges an array of axis-aligned BoxSpecs into a single non-indexed BufferGeometry
 * using only core Three.js APIs. Disposes all temporary BoxGeometry instances.
 */
function buildMergedBoxes(specs: readonly BoxSpec[]): THREE.BufferGeometry {
  const parts: { pos: Float32Array; norm: Float32Array; uv: Float32Array }[] = [];
  let totalVerts = 0;

  for (const s of specs) {
    const raw = new THREE.BoxGeometry(s.w, s.h, s.d);
    const geom = raw.toNonIndexed();
    raw.dispose();

    const posAttr = geom.getAttribute("position") as THREE.BufferAttribute;
    const normAttr = geom.getAttribute("normal") as THREE.BufferAttribute;
    const uvAttr = geom.getAttribute("uv") as THREE.BufferAttribute;

    const ox = s.x ?? 0;
    const oy = s.y ?? 0;
    const oz = s.z ?? 0;
    const u0 = s.uMin ?? 0;
    const u1 = s.uMax ?? 1;
    const v0 = s.vMin ?? 0;
    const v1 = s.vMax ?? 1;

    const pos = new Float32Array(posAttr.array.length);
    const norm = new Float32Array(normAttr.array.length);
    const uv = new Float32Array(uvAttr.array.length);

    for (let i = 0; i < posAttr.count; i++) {
      pos[i * 3] = posAttr.getX(i) + ox;
      pos[i * 3 + 1] = posAttr.getY(i) + oy;
      pos[i * 3 + 2] = posAttr.getZ(i) + oz;

      norm[i * 3] = normAttr.getX(i);
      norm[i * 3 + 1] = normAttr.getY(i);
      norm[i * 3 + 2] = normAttr.getZ(i);

      uv[i * 2] = u0 + uvAttr.getX(i) * (u1 - u0);
      uv[i * 2 + 1] = v0 + uvAttr.getY(i) * (v1 - v0);
    }

    geom.dispose();
    parts.push({ pos, norm, uv });
    totalVerts += posAttr.count;
  }

  const mergedPos = new Float32Array(totalVerts * 3);
  const mergedNorm = new Float32Array(totalVerts * 3);
  const mergedUv = new Float32Array(totalVerts * 2);

  let vertOffset = 0;
  for (const p of parts) {
    mergedPos.set(p.pos, vertOffset * 3);
    mergedNorm.set(p.norm, vertOffset * 3);
    mergedUv.set(p.uv, vertOffset * 2);
    vertOffset += p.pos.length / 3;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(mergedPos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(mergedNorm, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(mergedUv, 2));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

function makeColumnGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  // Flanged H-beam steel column with bolted baseplate collar and top cap flange
  const flangeD = d * 0.22;
  const webW = w * 0.36;
  const webD = d - flangeD * 2;
  return buildMergedBoxes([
    // Central web
    { w: webW, h: h - 0.12, d: webD, x: 0, y: 0, z: 0 },
    // South & North flanges
    { w, h: h - 0.08, d: flangeD, x: 0, y: 0, z: (d - flangeD) * 0.5 },
    { w, h: h - 0.08, d: flangeD, x: 0, y: 0, z: -(d - flangeD) * 0.5 },
    // Steel baseplate (flush with bottom of column at -h/2)
    { w: w * 1.48, h: 0.06, d: d * 1.48, x: 0, y: -h * 0.5 + 0.03, z: 0, vMin: 0.0, vMax: 0.06 },
    // Baseplate gusset collar
    { w: w * 1.24, h: 0.16, d: d * 1.24, x: 0, y: -h * 0.5 + 0.14, z: 0, vMin: 0.02, vMax: 0.08 },
    // Top connection cap plate
    { w: w * 1.28, h: 0.08, d: d * 1.28, x: 0, y: h * 0.5 - 0.04, z: 0, vMin: 0.94, vMax: 1.0 },
  ]);
}

function makeFrontBeamGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  return buildMergedBoxes([
    // Primary structural eaves beam
    { w, h, d, x: 0, y: 0, z: 0 },
    // Attached front fascia signboard with bay number (sits cleanly below roof eaves, falls with beam)
    { w: w + 0.14, h: 0.64, d: 0.09, x: 0, y: -0.10, z: d * 0.5 + 0.045 },
    // Left & right knee-brace gussets attached to beam underside
    { w: 0.36, h: 0.32, d: 0.16, x: -w * 0.5 + 0.24, y: -h * 0.5 - 0.14, z: 0, uMin: 0.0, uMax: 0.05 },
    { w: 0.36, h: 0.32, d: 0.16, x: w * 0.5 - 0.24, y: -h * 0.5 - 0.14, z: 0, uMin: 0.95, uMax: 1.0 },
  ]);
}

function makeBackBeamGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  return buildMergedBoxes([
    { w, h, d, x: 0, y: 0, z: 0 },
    { w: w + 0.08, h: 0.07, d: d + 0.06, x: 0, y: h * 0.5 - 0.03, z: 0 },
    { w: w + 0.08, h: 0.07, d: d + 0.06, x: 0, y: -h * 0.5 + 0.03, z: 0 },
  ]);
}

function makeWallGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  return buildMergedBoxes([
    // Main sun-faded teal corrugated steel sheet wall
    { w, h, d, x: 0, y: 0, z: 0 },
    // Horizontal structural girt ribs (attached to wall)
    { w: w + 0.04, h: 0.08, d: d + 0.08, x: 0, y: -1.75, z: -0.02, vMin: 0.18, vMax: 0.22 },
    { w: w + 0.04, h: 0.08, d: d + 0.08, x: 0, y: 0.0, z: -0.02, vMin: 0.48, vMax: 0.52 },
    { w: w + 0.04, h: 0.08, d: d + 0.08, x: 0, y: 1.85, z: -0.02, vMin: 0.78, vMax: 0.82 },
    // Bottom splash-curb kickplate
    { w: w + 0.06, h: 0.22, d: d + 0.10, x: 0, y: -h * 0.5 + 0.11, z: 0.02, vMin: 0.0, vMax: 0.08 },
    // Top eaves trim cap
    { w: w + 0.06, h: 0.14, d: d + 0.08, x: 0, y: h * 0.5 - 0.07, z: 0.01, vMin: 0.92, vMax: 1.0 },
  ]);
}

function makeRoofGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const specs: BoxSpec[] = [
    // Main roof deck slab
    { w, h, d, x: 0, y: 0, z: 0 },
    // South & North galvanized eaves gutter fascia
    { w: w + 0.04, h: h + 0.06, d: 0.10, x: 0, y: 0.02, z: d * 0.5 + 0.03, vMin: 0.0, vMax: 0.04 },
    { w: w + 0.04, h: h + 0.06, d: 0.10, x: 0, y: 0.02, z: -d * 0.5 - 0.03, vMin: 0.96, vMax: 1.0 },
    // Low industrial ridge vent / skylight curb (moves with slab)
    { w: w * 0.46, h: 0.20, d: 1.15, x: 0, y: h * 0.5 + 0.10, z: -0.25, uMin: 0.25, uMax: 0.75, vMin: 0.4, vMax: 0.6 },
  ];

  // 7 pale standing-seam roof ribs running north-to-south
  for (let k = -3; k <= 3; k++) {
    const rx = k * (w / 7);
    const uCenter = 0.5 + (rx / w) * 0.9;
    specs.push({
      w: 0.075,
      h: 0.11,
      d: d + 0.04,
      x: rx,
      y: h * 0.5 + 0.055,
      z: 0,
      uMin: Math.max(0, uCenter - 0.01),
      uMax: Math.min(1, uCenter + 0.01),
    });
  }

  return buildMergedBoxes(specs);
}

function makeMergedFoundationsGeometry(originX: number, originZ: number): THREE.BufferGeometry {
  const specs: BoxSpec[] = [];
  for (let i = 0; i < bayCount; i++) {
    const p = pieces[i * count];
    specs.push({
      w: p.w,
      h: p.h,
      d: p.d,
      x: bayX(i) - originX,
      y: p.y,
      z: bayZ(i) - originZ,
      uMin: i / bayCount,
      uMax: (i + 1) / bayCount,
    });
  }
  return buildMergedBoxes(specs);
}

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const PUFFS_PER_BAY = 24;
const GRIT_PER_BAY = 14;
const DUST_START_AGE = 4;
const DUST_TAIL_AFTER_SETTLE = 18;
const SETTLE_AGE = 2 * (frames - 1);
const DUST_END_AGE = SETTLE_AGE + DUST_TAIL_AFTER_SETTLE;

export function mountSalvage(parent: THREE.Group): SalvageView {
  const skin = createSalvageSkin(bayCount);
  const root = new THREE.Group();
  root.name = "xl-salvage-shed";

  const originX = bayX(0);
  const originZ = bayZ(0);

  // Reference dimensions from bay 0 (all bays share identical nominal piece sizes)
  const colSpec = pieces[1];
  const frontBeamSpec = pieces[5];
  const backBeamSpec = pieces[6];
  const wallSpec = pieces[7];
  const roofSpec = pieces[8];

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const bayIndices = new Float32Array(bayCount);
  for (let i = 0; i < bayCount; i++) bayIndices[i] = i;

  // 1. Static merged concrete foundations (1 draw call, always fixed)
  const foundationGeom = trackGeom(makeMergedFoundationsGeometry(originX, originZ));
  const foundationMesh = new THREE.Mesh(foundationGeom, skin.foundationMaterial);
  foundationMesh.name = "salvage-foundations";
  foundationMesh.receiveShadow = true;
  foundationMesh.castShadow = false;
  root.add(foundationMesh);

  // 2. Safety-yellow flanged H-columns (1 InstancedMesh, 4 * bayCount instances)
  const columnGeom = trackGeom(makeColumnGeometry(colSpec.w, colSpec.h, colSpec.d));
  const columnsMesh = new THREE.InstancedMesh(columnGeom, skin.columnMaterial, bayCount * 4);
  columnsMesh.name = "salvage-columns";
  columnsMesh.castShadow = true;
  columnsMesh.receiveShadow = true;
  columnsMesh.frustumCulled = false;
  columnsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(columnsMesh);

  // 3. Front eaves beams with attached numbered bay fascia (1 InstancedMesh, atlas-sliced per bay)
  const frontBeamGeom = trackGeom(
    makeFrontBeamGeometry(frontBeamSpec.w, frontBeamSpec.h, frontBeamSpec.d)
  );
  frontBeamGeom.setAttribute("aBayIndex", new THREE.InstancedBufferAttribute(bayIndices.slice(), 1));
  const frontBeamsMesh = new THREE.InstancedMesh(frontBeamGeom, skin.frontBeamMaterial, bayCount);
  frontBeamsMesh.name = "salvage-front-beams";
  frontBeamsMesh.castShadow = true;
  frontBeamsMesh.receiveShadow = true;
  frontBeamsMesh.frustumCulled = false;
  frontBeamsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(frontBeamsMesh);

  // 4. Back eaves beams (1 InstancedMesh, bayCount instances)
  const backBeamGeom = trackGeom(makeBackBeamGeometry(backBeamSpec.w, backBeamSpec.h, backBeamSpec.d));
  const backBeamsMesh = new THREE.InstancedMesh(backBeamGeom, skin.backBeamMaterial, bayCount);
  backBeamsMesh.name = "salvage-back-beams";
  backBeamsMesh.castShadow = true;
  backBeamsMesh.receiveShadow = true;
  backBeamsMesh.frustumCulled = false;
  backBeamsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(backBeamsMesh);

  // 5. Back corrugated steel walls with spanning reclaim-yard mural (1 InstancedMesh, atlas-sliced per bay)
  const wallGeom = trackGeom(makeWallGeometry(wallSpec.w, wallSpec.h, wallSpec.d));
  wallGeom.setAttribute("aBayIndex", new THREE.InstancedBufferAttribute(bayIndices.slice(), 1));
  const wallsMesh = new THREE.InstancedMesh(wallGeom, skin.wallMaterial, bayCount);
  wallsMesh.name = "salvage-walls";
  wallsMesh.castShadow = true;
  wallsMesh.receiveShadow = true;
  wallsMesh.frustumCulled = false;
  wallsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(wallsMesh);

  // 6. Roof slabs with pale standing seams & ridge vents (1 InstancedMesh, bayCount instances)
  const roofGeom = trackGeom(makeRoofGeometry(roofSpec.w, roofSpec.h, roofSpec.d));
  const roofsMesh = new THREE.InstancedMesh(roofGeom, skin.roofMaterial, bayCount);
  roofsMesh.name = "salvage-roofs";
  roofsMesh.castShadow = true;
  roofsMesh.receiveShadow = true;
  roofsMesh.frustumCulled = false;
  roofsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(roofsMesh);

  // 7. Seeded tick-driven dust puffs (0 draw calls when idle, 1 when active)
  const dustGeom = trackGeom(new THREE.IcosahedronGeometry(0.55, 1));
  const dustMesh = new THREE.InstancedMesh(dustGeom, skin.dustMaterial, bayCount * PUFFS_PER_BAY);
  dustMesh.name = "salvage-dust";
  dustMesh.castShadow = false;
  dustMesh.receiveShadow = false;
  dustMesh.frustumCulled = false;
  dustMesh.count = 0;
  dustMesh.visible = false;
  dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(dustMesh);

  // 8. Seeded tick-driven debris grit chips (0 draw calls when idle, 1 when active)
  const gritGeom = trackGeom(new THREE.BoxGeometry(0.18, 0.11, 0.14));
  const gritMesh = new THREE.InstancedMesh(gritGeom, skin.gritMaterial, bayCount * GRIT_PER_BAY);
  gritMesh.name = "salvage-grit";
  gritMesh.castShadow = false;
  gritMesh.receiveShadow = false;
  gritMesh.frustumCulled = false;
  gritMesh.count = 0;
  gritMesh.visible = false;
  gritMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(gritMesh);

  parent.add(root);

  // Reusable scratch objects (zero per-frame allocations)
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler();
  const mat = new THREE.Matrix4();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const color = new THREE.Color();
  const dustPalette = [0xdfd2b6, 0xcab998, 0xb6a483];
  const gritPalette = [0x6e6558, 0x3b6c6e, 0xd49a1e];

  let disposed = false;

  function draw(bays: readonly Bay[], tick: number): void {
    if (disposed) return;

    const activeBays = Math.min(bays.length, bayCount);
    let dustCount = 0;
    let gritCount = 0;

    for (let i = 0; i < bayCount; i++) {
      const b = i < activeBays ? bays[i] : undefined;
      const dx = bayX(i) - originX;
      const dz = bayZ(i) - originZ;

      if (!b) {
        // Hide all dynamic parts for missing bays
        for (let c = 0; c < 4; c++) columnsMesh.setMatrixAt(i * 4 + c, zeroMat);
        frontBeamsMesh.setMatrixAt(i, zeroMat);
        backBeamsMesh.setMatrixAt(i, zeroMat);
        wallsMesh.setMatrixAt(i, zeroMat);
        roofsMesh.setMatrixAt(i, zeroMat);
        continue;
      }

      const age = b.start < 0 ? 0 : Math.max(0, tick - b.start);
      const removed = b.removed;

      // Parts 1..4: Columns
      for (let part = 1; part <= 4; part++) {
        const idx = i * 4 + (part - 1);
        if (removed & (1 << part)) {
          columnsMesh.setMatrixAt(idx, zeroMat);
        } else {
          const f = pose(b.variant, age, part);
          pos.set(dx + f.x, f.y, dz + f.z);
          quat.set(f.q[0], f.q[1], f.q[2], f.q[3]);
          scale.set(1, 1, 1);
          mat.compose(pos, quat, scale);
          columnsMesh.setMatrixAt(idx, mat);
        }
      }

      // Part 5: Front eaves beam + numbered bay fascia
      if (removed & (1 << 5)) {
        frontBeamsMesh.setMatrixAt(i, zeroMat);
      } else {
        const f = pose(b.variant, age, 5);
        pos.set(dx + f.x, f.y, dz + f.z);
        quat.set(f.q[0], f.q[1], f.q[2], f.q[3]);
        scale.set(1, 1, 1);
        mat.compose(pos, quat, scale);
        frontBeamsMesh.setMatrixAt(i, mat);
      }

      // Part 6: Back eaves beam
      if (removed & (1 << 6)) {
        backBeamsMesh.setMatrixAt(i, zeroMat);
      } else {
        const f = pose(b.variant, age, 6);
        pos.set(dx + f.x, f.y, dz + f.z);
        quat.set(f.q[0], f.q[1], f.q[2], f.q[3]);
        scale.set(1, 1, 1);
        mat.compose(pos, quat, scale);
        backBeamsMesh.setMatrixAt(i, mat);
      }

      // Part 7: Back corrugated sheet steel wall + mural slice
      if (removed & (1 << 7)) {
        wallsMesh.setMatrixAt(i, zeroMat);
      } else {
        const f = pose(b.variant, age, 7);
        pos.set(dx + f.x, f.y, dz + f.z);
        quat.set(f.q[0], f.q[1], f.q[2], f.q[3]);
        scale.set(1, 1, 1);
        mat.compose(pos, quat, scale);
        wallsMesh.setMatrixAt(i, mat);
      }

      // Part 8: Roof slab + pale standing seams
      if (removed & (1 << 8)) {
        roofsMesh.setMatrixAt(i, zeroMat);
      } else {
        const f = pose(b.variant, age, 8);
        pos.set(dx + f.x, f.y, dz + f.z);
        quat.set(f.q[0], f.q[1], f.q[2], f.q[3]);
        scale.set(1, 1, 1);
        mat.compose(pos, quat, scale);
        roofsMesh.setMatrixAt(i, mat);
      }

      // Seeded deterministic dust & grit (pure function of bay state and tick)
      if (b.start >= 0 && age >= DUST_START_AGE && age < DUST_END_AGE) {
        const rand = lcg(((b.id + 1) * 7919 + (b.variant + 1) * 104729) >>> 0);

        for (let p = 0; p < PUFFS_PER_BAY; p++) {
          const delay = DUST_START_AGE + rand() * 34;
          const life = 46 + rand() * 28;
          const angle = rand() * Math.PI * 2;
          const speed = 1.4 + rand() * 3.4;
          const ox = (rand() - 0.5) * 3.4;
          const oz = (rand() - 0.5) * 4.4;
          const rise = 1.1 + rand() * 2.5;
          const baseSize = 0.85 + rand() * 1.45;
          const shade = p % dustPalette.length;

          const localAge = age - delay;
          if (localAge <= 0 || localAge >= life) continue;

          const u = localAge / life; // 0..1
          const fadeIn = Math.min(1, u * 4.5);
          const fadeOut = Math.max(0, 1 - Math.pow((u - 0.25) / 0.75, 1.7));
          const env = u < 0.25 ? fadeIn : fadeOut;
          // Ensure clean fade-out approaching DUST_END_AGE
          const globalFade = Math.min(1, (DUST_END_AGE - age) / 14);
          const r = baseSize * (0.45 + u * 1.25) * env * globalFade;
          if (r <= 0.03) continue;

          const t = localAge / 60;
          const px = dx + ox + Math.cos(angle) * speed * t;
          const pz = dz + oz + Math.sin(angle) * speed * t;
          const py = 0.22 + rise * Math.sqrt(u);

          pos.set(px, py, pz);
          euler.set(angle * 0.5 + u, angle + u * 1.3, u * 0.8);
          quat.setFromEuler(euler);
          scale.set(r, r * 0.74, r);
          mat.compose(pos, quat, scale);
          dustMesh.setMatrixAt(dustCount, mat);
          dustMesh.setColorAt(dustCount, color.setHex(dustPalette[shade]));
          dustCount++;
        }

        for (let g = 0; g < GRIT_PER_BAY; g++) {
          const delay = 10 + rand() * 34;
          const angle = rand() * Math.PI * 2;
          const speed = 1.8 + rand() * 3.8;
          const vy0 = 2.8 + rand() * 4.4;
          const ox = (rand() - 0.5) * 3.6;
          const oz = (rand() - 0.5) * 4.4;
          const sz = 0.65 + rand() * 0.95;
          const shade = g % gritPalette.length;

          const localAge = age - delay;
          if (localAge <= 0) continue;
          const t = localAge / 60;
          const py = 0.35 + vy0 * t - 9.8 * t * t;
          if (py <= 0.04) continue;

          pos.set(dx + ox + Math.cos(angle) * speed * t, py, dz + oz + Math.sin(angle) * speed * t);
          euler.set(t * 7.2 + g, t * 5.4 + angle, t * 6.1);
          quat.setFromEuler(euler);
          scale.set(sz, sz, sz);
          mat.compose(pos, quat, scale);
          gritMesh.setMatrixAt(gritCount, mat);
          gritMesh.setColorAt(gritCount, color.setHex(gritPalette[shade]));
          gritCount++;
        }
      }
    }

    columnsMesh.instanceMatrix.needsUpdate = true;
    frontBeamsMesh.instanceMatrix.needsUpdate = true;
    backBeamsMesh.instanceMatrix.needsUpdate = true;
    wallsMesh.instanceMatrix.needsUpdate = true;
    roofsMesh.instanceMatrix.needsUpdate = true;

    dustMesh.count = dustCount;
    dustMesh.visible = dustCount > 0;
    if (dustCount > 0) {
      dustMesh.instanceMatrix.needsUpdate = true;
      if (dustMesh.instanceColor) dustMesh.instanceColor.needsUpdate = true;
    }

    gritMesh.count = gritCount;
    gritMesh.visible = gritCount > 0;
    if (gritCount > 0) {
      gritMesh.instanceMatrix.needsUpdate = true;
      if (gritMesh.instanceColor) gritMesh.instanceColor.needsUpdate = true;
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    parent.remove(root);
    columnsMesh.dispose();
    frontBeamsMesh.dispose();
    backBeamsMesh.dispose();
    wallsMesh.dispose();
    roofsMesh.dispose();
    dustMesh.dispose();
    gritMesh.dispose();
    for (const g of ownedGeometries) g.dispose();
    skin.dispose();
  }

  return { draw, dispose };
}
