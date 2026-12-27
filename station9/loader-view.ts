import * as THREE from "three";

export interface LoaderDrawParams {
  distanceM: number;
  steerDeg: number;
  lift: number;
  curl: number;
  loaded: boolean;
}

export interface LoaderView {
  draw(p: LoaderDrawParams): void;
  dispose(): void;
}

// Chassis & attachment dimensions (metres, parent at rear axle on grade: +X forward, +Y up, +Z right)
const REAR_AXLE_X = 0.0;
const FRONT_AXLE_X = 3.07;
const WHEEL_Z = 1.03;
const WHEEL_RADIUS = 0.47;
const TIRE_WIDTH = 0.286; // outer face at z = ±1.18 (matches half-width 1.18)

// Vertical-lift 4-bar boom linkage constants (all joints stay clear of cab x: 0.33..2.07 and within x <= 4.76, y <= 2.45)
const BOOM_MAST_X = 2.32;
const BOOM_MAST_Y = 1.32;
const ROCK_LINK_LEN = 0.56;
const BOOM_ARM_LEN = 1.40;
const BOOM_ARM_Z = 0.64;

const BUCKET_PIVOT_X0 = 3.78;
const BUCKET_PIVOT_Y0 = 0.16;
const BUCKET_PIVOT_DX = -0.22; // retracts slightly as it lifts so raised pose stays <= x 4.76
const BUCKET_PIVOT_DY = 1.38; // rises from 0.16 to 1.54 so bucket + load stay <= y 2.45
const MAX_CURL_RAD = THREE.MathUtils.degToRad(36);

// Lift & curl hydraulic anchor points
const LIFT_CYL_BASE_X = 2.46;
const LIFT_CYL_BASE_Y = 0.68;
const LIFT_CYL_Z = 0.56;
const CURL_CYL_Z = 0.42;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function finiteOr(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

/** Deterministic PRNG for procedural textures and rubble placement (no Math.random). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Self-contained BufferGeometry merger (keeps imports strictly limited to "three").
 * Converts all inputs to non-indexed geometries with position, normal, uv, and vertex color.
 */
function mergeGeometries(
  parts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }>
): THREE.BufferGeometry {
  const prepared: Array<{
    pos: Float32Array;
    norm: Float32Array;
    uv: Float32Array;
    col: Float32Array;
    count: number;
  }> = [];

  let totalVerts = 0;
  const tmpColor = new THREE.Color();

  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    if (!g.getAttribute("normal")) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute("position") as THREE.BufferAttribute;
    const normAttr = g.getAttribute("normal") as THREE.BufferAttribute;
    const uvAttr = g.getAttribute("uv") as THREE.BufferAttribute | undefined;
    const colAttr = g.getAttribute("color") as THREE.BufferAttribute | undefined;

    const count = posAttr.count;
    const pos = new Float32Array(count * 3);
    const norm = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    const col = new Float32Array(count * 3);

    const hasOverride = part.color !== undefined;
    if (hasOverride) {
      tmpColor.set(part.color!);
    } else {
      tmpColor.setRGB(1, 1, 1);
    }

    for (let i = 0; i < count; i++) {
      pos[i * 3] = posAttr.getX(i);
      pos[i * 3 + 1] = posAttr.getY(i);
      pos[i * 3 + 2] = posAttr.getZ(i);

      norm[i * 3] = normAttr.getX(i);
      norm[i * 3 + 1] = normAttr.getY(i);
      norm[i * 3 + 2] = normAttr.getZ(i);

      if (uvAttr) {
        uv[i * 2] = uvAttr.getX(i);
        uv[i * 2 + 1] = uvAttr.getY(i);
      }

      if (colAttr && !hasOverride) {
        col[i * 3] = colAttr.getX(i);
        col[i * 3 + 1] = colAttr.getY(i);
        col[i * 3 + 2] = colAttr.getZ(i);
      } else {
        col[i * 3] = tmpColor.r;
        col[i * 3 + 1] = tmpColor.g;
        col[i * 3 + 2] = tmpColor.b;
      }
    }

    prepared.push({ pos, norm, uv, col, count });
    totalVerts += count;

    if (g !== part.geo) g.dispose();
    part.geo.dispose();
  }

  const mergedPos = new Float32Array(totalVerts * 3);
  const mergedNorm = new Float32Array(totalVerts * 3);
  const mergedUv = new Float32Array(totalVerts * 2);
  const mergedCol = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const p of prepared) {
    mergedPos.set(p.pos, offset * 3);
    mergedNorm.set(p.norm, offset * 3);
    mergedUv.set(p.uv, offset * 2);
    mergedCol.set(p.col, offset * 3);
    offset += p.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(mergedPos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(mergedNorm, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(mergedUv, 2));
  out.setAttribute("color", new THREE.BufferAttribute(mergedCol, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function makeBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1)
  );
  g.applyMatrix4(m);
  return g;
}

function makeCylinder(
  rTop: number,
  rBot: number,
  len: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBot, len, segs);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1)
  );
  g.applyMatrix4(m);
  return g;
}

/** Procedural weathered enamel/metal DataTexture (headless-safe, no DOM canvas). */
function createWeatheredTexture(seed: number, baseRgb: [number, number, number], wearStrength: number): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const rand = mulberry32(seed);

  for (let y = 0; y < size; y++) {
    const grime = (1 - y / size) * wearStrength * 0.45; // subtle lower-edge road dust
    for (let x = 0; x < size; x++) {
      const n = (rand() - 0.5) * wearStrength;
      const streak = Math.sin((x / size) * Math.PI * 8 + y * 0.25) * wearStrength * 0.18;
      const chip = rand() < 0.018 ? -wearStrength * 0.6 : 0;
      const delta = n + streak + chip - grime;

      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(baseRgb[0] * (1 + delta))));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(baseRgb[1] * (1 + delta))));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(baseRgb[2] * (1 + delta))));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural chevron tire-tread DataTexture (headless-safe). */
function createTreadTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const rand = mulberry32(9034);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const chevron = Math.sin((v * 14 + Math.abs(u - 0.5) * 6) * Math.PI * 2);
      const lug = chevron > 0.05 ? 1.15 : 0.72;
      const dust = (rand() - 0.5) * 14;
      const val = Math.max(18, Math.min(92, Math.round(44 * lug + dust)));

      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = Math.min(255, val + 2);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Builds a single rugged construction tire with 3D chevron lugs around its circumference. */
function buildTireGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];
  const carcassR = WHEEL_RADIUS - 0.032;

  // Main carcass cylinder aligned along Z (axle axis)
  parts.push({
    geo: makeCylinder(carcassR, carcassR, TIRE_WIDTH - 0.02, 24, 0, 0, 0, Math.PI / 2, 0, 0),
    color: 0x26292d,
  });

  // Sidewall shoulders (slight taper for muscular off-road tire silhouette)
  parts.push({
    geo: makeCylinder(carcassR * 0.88, carcassR * 0.96, 0.03, 20, 0, 0, TIRE_WIDTH * 0.5 - 0.015, Math.PI / 2, 0, 0),
    color: 0x202327,
  });
  parts.push({
    geo: makeCylinder(carcassR * 0.96, carcassR * 0.88, 0.03, 20, 0, 0, -TIRE_WIDTH * 0.5 + 0.015, Math.PI / 2, 0, 0),
    color: 0x202327,
  });

  // 16 paired chevron tread lugs reaching full WHEEL_RADIUS (0.47 m)
  const lugCount = 16;
  const lugHeight = 0.032;
  const lugCenterR = carcassR + lugHeight * 0.48;
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const cx = Math.cos(a) * lugCenterR;
    const cy = Math.sin(a) * lugCenterR;

    // Left and right staggered chevron bars
    for(const zSign of [-1,1]){
    const lugGeo = makeBox(lugHeight, 0.065, TIRE_WIDTH * 0.46, 0, 0, 0, zSign * 0.34, 0, 0);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(cx, cy, zSign * TIRE_WIDTH * 0.24),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)),
      new THREE.Vector3(1, 1, 1)
    );
    lugGeo.applyMatrix4(m);
    parts.push({ geo: lugGeo, color: 0x596062 });
    }
  }

  return mergeGeometries(parts);
}

/** Builds a heavy construction wheel rim + planetary hub + lug nuts. */
function buildRimGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];

  // Deep-dish painted rim drum
  parts.push({
    geo: makeCylinder(0.255, 0.255, TIRE_WIDTH + 0.009, 18, 0, 0, 0, Math.PI / 2, 0, 0),
    color: 0xdca11f,
  });
  // Dark rim lips sit just behind the painted hub face.
  parts.push({
    geo: makeCylinder(0.268, 0.268, 0.024, 18, 0, 0, TIRE_WIDTH * 0.46, Math.PI / 2, 0, 0),
    color: 0x2b3036,
  });
  parts.push({
    geo: makeCylinder(0.268, 0.268, 0.024, 18, 0, 0, -TIRE_WIDTH * 0.46, Math.PI / 2, 0, 0),
    color: 0x2b3036,
  });
  // Planetary hub cap on both faces
  parts.push({
    geo: makeCylinder(0.115, 0.135, TIRE_WIDTH + 0.012, 12, 0, 0, 0, Math.PI / 2, 0, 0),
    color: 0x383e45,
  });
  // 8 wheel lug bolts on both outer and inner faces
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lx = Math.cos(a) * 0.185;
    const ly = Math.sin(a) * 0.185;
    parts.push({
      geo: makeCylinder(0.015, 0.015, TIRE_WIDTH + 0.014, 6, lx, ly, 0, Math.PI / 2, 0, 0),
      color: 0xaab2ba,
    });
  }

  return mergeGeometries(parts);
}

/** Builds the heavy steel loader bucket in local space around its lower pivot pin (0, 0, 0). */
function buildBucketGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];
  const halfW = 0.92; // exact z = ±0.92
  const width = halfW * 2; // 1.84 m

  const darkSteel = 0x353b42;
  const wornInterior = 0x5c646d;
  const cuttingEdge = 0xa9b3bc;
  const enamelAccent = 0xd99b18;

  // Flat heavy bottom floor plate (x: -0.05..0.88, y: -0.14..-0.09)
  parts.push({
    geo: makeBox(0.93, 0.05, width - 0.04, 0.415, -0.115, 0),
    color: wornInterior,
  });

  // Beveled bolt-on steel cutting edge & lip reaching exact x = +0.98 (world x = 4.76 at pickup)
  parts.push({
    geo: makeBox(0.12, 0.036, width, 0.92, -0.122, 0, 0, 0, -0.06),
    color: cuttingEdge,
  });

  // 6 subtle wear-skid ribs / bolt-on edge segments along the cutting lip (low profile, not forks!)
  for (let i = 0; i < 6; i++) {
    const zPos = -0.78 + (i / 5) * 1.56;
    parts.push({
      geo: makeBox(0.08, 0.022, 0.14, 0.92, -0.132, zPos),
      color: 0x8e98a2,
    });
  }

  // Polished scrape lines run in the direction of travel. Countersunk lip bolts.
  for(let i=0;i<18;i++){
    const length=.15+(i*47%49)*.01,z=(i-8.5)*.095;
    parts.push({geo:makeBox(length,.002,.009,.862-length/2,-.089,z),color:i%3===0?0x222a31:0x859097});
    if(i%2===0)parts.push({geo:makeCylinder(.017,.017,.009,6,.912,-.101,z),color:darkSteel});
  }

  // Curved/faceted rear moldboard wall (lower + upper canted plates)
  parts.push({
    geo: makeBox(0.055, 0.40, width - 0.04, -0.035, 0.08, 0, 0, 0, -0.14),
    color: darkSteel,
  });
  parts.push({
    geo: makeBox(0.055, 0.36, width - 0.04, 0.02, 0.41, 0, 0, 0, 0.16),
    color: darkSteel,
  });

  // Top spill-guard lip & reinforcement box beam (keeps max local y <= 0.60)
  parts.push({
    geo: makeBox(0.14, 0.065, width, 0.08, 0.565, 0),
    color: enamelAccent,
  });

  // Left and right tapered steel side cheeks at z = ±0.90 (outer face at ±0.92)
  for (const s of [-1, 1]) {
    const zWall = s * (halfW - 0.022);
    // Lower side cheek
    parts.push({
      geo: makeBox(0.84, 0.28, 0.044, 0.38, 0.02, zWall),
      color: darkSteel,
    });
    // Upper sloped side cheek
    parts.push({
      geo: makeBox(0.62, 0.34, 0.044, 0.26, 0.30, zWall, 0, 0, -0.34),
      color: darkSteel,
    });
    // Diagonal front cheek wear edge
    parts.push({
      geo: makeBox(0.76, 0.05, 0.048, 0.56, 0.20, zWall, 0, 0, -0.66),
      color: cuttingEdge,
    });
  }

  // Rear mounting ears / clevis brackets for boom pins (z = ±0.64) and curl cylinder (z = ±0.42)
  for (const s of [-1, 1]) {
    parts.push({
      geo: makeBox(0.16, 0.18, 0.10, -0.07, 0.01, s * BOOM_ARM_Z),
      color: enamelAccent,
    });
    parts.push({
      geo: makeBox(0.16, 0.16, 0.09, -0.05, 0.43, s * CURL_CYL_Z),
      color: enamelAccent,
    });
    // Pivot pin caps
    parts.push({
      geo: makeCylinder(0.036, 0.036, 0.14, 10, 0, 0, s * BOOM_ARM_Z, Math.PI / 2, 0, 0),
      color: cuttingEdge,
    });
  }

  return mergeGeometries(parts);
}

/** Builds a convincing heap of broken concrete slabs & twisted yellow steel scraps inside the bucket. */
function buildRubbleLoadGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];
  const rand = mulberry32(4135);

  const concretePalette = [0x8b8a84, 0x77756f, 0x9c9a92, 0x6b6a65, 0xa8a59b];

  // Base mound of broken concrete aggregate nestled in bucket floor
  parts.push({
    geo: makeBox(0.64, 0.26, 1.54, 0.35, 0.08, 0, 0.04, 0.02, -0.08),
    color: 0x7a7872,
  });

  // 16 jagged broken concrete chunks & slabs (strictly within bucket footprint & y_local <= 0.66)
  for (let i = 0; i < 16; i++) {
    const gx = 0.14 + rand() * 0.56;
    const gz = (rand() - 0.5) * 1.44;
    const centerBias = 1 - Math.min(1, Math.abs(gz) / 0.85);
    const gy = 0.14 + rand() * (0.28 + centerBias * 0.16);
    const sx = 0.14 + rand() * 0.20;
    const sy = 0.09 + rand() * 0.15;
    const sz = 0.14 + rand() * 0.24;

    // Slight faceted dodecahedron or fractured slab
    const geo =
      i % 3 === 0
        ? new THREE.DodecahedronGeometry(0.11 + rand() * 0.07, 0)
        : new THREE.BoxGeometry(sx, sy, sz);

    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(gx, gy, gz),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler((rand() - 0.5) * 1.1, (rand() - 0.5) * 2.2, (rand() - 0.5) * 1.1)
      ),
      i % 3 === 0 ? new THREE.Vector3(1.2, 0.75, 1.05) : new THREE.Vector3(1, 1, 1)
    );
    geo.applyMatrix4(m);
    parts.push({
      geo,
      color: concretePalette[i % concretePalette.length],
    });
  }

  // Twisted safety-yellow steel scraps (bent I-beam segments, angle iron & deformed rebar)
  const yellowSteel = 0xe8b51a;
  const scuffedYellow = 0xc99212;
  const bentSpecs: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    len: number;
    w: number;
    h: number;
    col: number;
  }> = [
    // Bent yellow girder piece angling across the heap
    { pos: [0.34, 0.44, -0.22], rot: [0.22, 0.42, 0.32], len: 0.78, w: 0.08, h: 0.07, col: yellowSteel },
    { pos: [0.48, 0.36, 0.32], rot: [-0.34, -0.58, -0.24], len: 0.68, w: 0.075, h: 0.065, col: scuffedYellow },
    // Twisted angle-iron shards
    { pos: [0.28, 0.50, 0.12], rot: [0.48, 0.85, -0.18], len: 0.56, w: 0.055, h: 0.05, col: yellowSteel },
    { pos: [0.56, 0.28, -0.44], rot: [-0.18, 0.72, 0.42], len: 0.52, w: 0.06, h: 0.05, col: scuffedYellow },
    // Protruding bent rebar/channel rods (kept inside x <= 0.86, z within ±0.88, y <= 0.64)
    { pos: [0.40, 0.48, -0.02], rot: [0.12, -0.25, 0.45], len: 0.48, w: 0.03, h: 0.03, col: yellowSteel },
    { pos: [0.22, 0.46, 0.42], rot: [-0.42, 0.35, 0.25], len: 0.44, w: 0.032, h: 0.032, col: yellowSteel },
  ];

  for (const s of bentSpecs) {
    // Web
    parts.push({
      geo: makeBox(s.len, s.h, s.w * 0.35, s.pos[0], s.pos[1], s.pos[2], s.rot[0], s.rot[1], s.rot[2]),
      color: s.col,
    });
    // Flange
    parts.push({
      geo: makeBox(s.len * 0.92, s.h * 0.3, s.w, s.pos[0], s.pos[1] + 0.025, s.pos[2], s.rot[0], s.rot[1], s.rot[2]),
      color: s.col,
    });
  }

  return mergeGeometries(parts);
}

/** Solves exact 2D circle-circle upper intersection for rigid 4-bar boom linkage. */
function solveUpperJoint(
  ax: number,
  ay: number,
  r1: number,
  px: number,
  py: number,
  r2: number,
  out: THREE.Vector2
): void {
  const dx = px - ax;
  const dy = py - ay;
  const d = Math.hypot(dx, dy);
  if (d < 1e-5) {
    out.set(ax, ay + r1);
    return;
  }
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const hSq = Math.max(0, r1 * r1 - a * a);
  const h = Math.sqrt(hSq);
  const ux = dx / d;
  const uy = dy / d;
  // Upper perpendicular (-uy, ux) has positive Y when ux > 0
  const vx = -uy;
  const vy = ux;
  out.set(ax + a * ux + h * vx, ay + a * uy + h * vy);
}

export function mountLoader(parent: THREE.Group): LoaderView {
  const root = new THREE.Group();
  root.name = "station9-compact-loader";
  parent.add(root);

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTextures.push(t);
    return t;
  };

  // --- Procedural textures (headless-safe DataTextures) ---
  const enamelTex = trackTex(createWeatheredTexture(3401, [238, 174, 28], 0.14));
  const steelTex = trackTex(createWeatheredTexture(3402, [190, 198, 206], 0.18));
  const treadTex = trackTex(createTreadTexture());

  // --- Shared PBR materials ---
  const enamelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: enamelTex,
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.18,
    })
  );

  const chassisSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: steelTex,
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.58,
    })
  );

  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeaf1f7,
      roughness: 0.14,
      metalness: 0.94,
    })
  );

  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x203540,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: treadTex,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  const lightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 1.45,
      vertexColors: true,
      roughness: 0.2,
      metalness: 0.1,
    })
  );

  const rubbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.16,
    })
  );

  // =========================================================================
  // 1. STATIC BODY & CHASSIS (merged by material for minimal draw calls)
  // =========================================================================
  const enamelParts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];
  const steelParts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];
  const glassParts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];
  const lightParts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];

  const YEL = 0xebac1c;
  const YEL_DARK = 0xc98c12;
  const CHARCOAL = 0x2e3338;
  const GUNMETAL = 0x454c54;
  const BRIGHT_STEEL = 0xa7b1bb;

  // --- Main structural frame & underbelly (x: -1.32 .. 3.70, y: 0.42 .. 0.86) ---
  steelParts.push({ geo: makeBox(4.76, 0.34, 1.38, 1.12, 0.56, 0), color: CHARCOAL });
  // Lower belly pan skid plate
  steelParts.push({ geo: makeBox(3.40, 0.08, 1.18, 1.48, 0.37, 0), color: GUNMETAL });
  // Heavy front nose bumper / axle guard (kept well within x <= 4.23)
  steelParts.push({ geo: makeBox(0.56, 0.32, 1.48, 3.62, 0.56, 0), color: CHARCOAL });
  // Front & rear axle housings
  steelParts.push({
    geo: makeCylinder(0.11, 0.11, 1.72, 12, REAR_AXLE_X, WHEEL_RADIUS, 0, Math.PI / 2, 0, 0),
    color: CHARCOAL,
  });
  steelParts.push({
    geo: makeCylinder(0.11, 0.11, 1.72, 12, FRONT_AXLE_X, WHEEL_RADIUS, 0, Math.PI / 2, 0, 0),
    color: CHARCOAL,
  });
  // Differential pumpkins
  steelParts.push({ geo: makeBox(0.32, 0.28, 0.34, REAR_AXLE_X, WHEEL_RADIUS, 0), color: GUNMETAL });
  steelParts.push({ geo: makeBox(0.32, 0.28, 0.34, FRONT_AXLE_X, WHEEL_RADIUS, 0), color: GUNMETAL });

  // --- Rear counterweight & sculpted engine hood (x: -1.37 .. 0.35, z: ±1.14) ---
  // Heavy cast rear counterweight bumper (exact rear limit x = -1.37)
  steelParts.push({ geo: makeBox(0.36, 0.58, 2.24, -1.19, 0.72, 0), color: CHARCOAL });
  enamelParts.push({ geo: makeBox(0.38, 0.36, 2.20, -1.16, 1.16, 0), color: YEL_DARK });
  // Rear engine deck & sloped hood
  enamelParts.push({ geo: makeBox(1.48, 0.74, 2.08, -0.38, 1.16, 0), color: YEL });
  enamelParts.push({ geo: makeBox(1.18, 0.22, 1.88, -0.44, 1.56, 0, 0, 0, 0.10), color: YEL });
  // Rear radiator grille recess & louvers
  steelParts.push({ geo: makeBox(0.06, 0.56, 1.46, -1.33, 1.18, 0), color: 0x1d2024 });
  for (let i = 0; i < 5; i++) {
    steelParts.push({ geo: makeBox(0.04, 0.03, 1.38, -1.35, 0.98 + i * 0.10, 0), color: GUNMETAL });
  }
  // Rear tow pintle hook
  steelParts.push({ geo: makeBox(0.10, 0.14, 0.18, -1.32, 0.62, 0), color: BRIGHT_STEEL });

  // --- Right-side engine / hydraulic nacelle & loader spine (z: +0.08 .. +1.08, x: 0.30 .. 2.45) ---
  enamelParts.push({ geo: makeBox(2.08, 0.72, 0.96, 1.34, 1.08, 0.56), color: YEL });
  enamelParts.push({ geo: makeBox(1.88, 0.24, 0.86, 1.28, 1.50, 0.54, 0, 0, -0.06), color: YEL });
  // Side intake vent panel
  steelParts.push({ geo: makeBox(0.92, 0.34, 0.04, 1.10, 1.14, 1.05), color: 0x1e2226 });
  // Louver fins, catches, chipped panel edges and side steps. No new batches.
  for(let j=0;j<6;j++)steelParts.push({geo:makeBox(.81,.017,.036,1.1,1.01+j*.05,1.085,-.23),color:0x80898c});
  for(const s of [-1,1]){
    for(const x of [-.85,-.18]){
      steelParts.push({geo:makeBox(.019,.59,.014,x,1.16,s*1.041),color:GUNMETAL});
      steelParts.push({geo:makeBox(.104,.075,.031,x,1.31,s*1.055),color:CHARCOAL});
      steelParts.push({geo:makeBox(.07,.024,.034,x,1.32,s*1.063),color:BRIGHT_STEEL});
    }
    for(let j=0;j<7;j++)steelParts.push({geo:makeBox(.042,.364,.02,-.77+j*.077,1.135,s*1.051,0,0,-.19),color:CHARCOAL});
    for(let j=0;j<4;j++)steelParts.push({geo:makeBox(.107,.18,.016,-1.274+.096*j,1.17,s*1.102,0,0,-.29),color:j%2?0xffca27:CHARCOAL});
    for(const y of [.428,.623]){
      steelParts.push({geo:makeBox(.86,.055,.36,1.34,y,s*.957),color:GUNMETAL});
      for(let j=0;j<11;j++)steelParts.push({geo:makeBox(.03,.012,.297,1+j*.069,y+.028,s*.957),color:BRIGHT_STEEL});
    }
  }
  // Exhaust stack & muffler on right rear (top at y = 2.26 < 2.45)
  steelParts.push({ geo: makeCylinder(0.085, 0.085, 0.42, 10, 0.12, 1.72, 0.74), color: CHARCOAL });
  steelParts.push({ geo: makeCylinder(0.042, 0.046, 0.46, 10, 0.12, 2.04, 0.74), color: GUNMETAL });
  steelParts.push({ geo: makeCylinder(0.042, 0.042, 0.12, 8, 0.07, 2.26, 0.74, 0, 0, 0.65), color: GUNMETAL });

  // --- Twin front loader towers (supporting boom mast at x = 2.32, y = 1.32, z = ±0.64) ---
  for (const s of [-1, 1]) {
    enamelParts.push({ geo: makeBox(0.56, 0.84, 0.18, 2.34, 1.08, s * BOOM_ARM_Z), color: YEL_DARK });
    // Mast pivot boss & pin
    steelParts.push({
      geo: makeCylinder(0.065, 0.065, 0.24, 12, BOOM_MAST_X, BOOM_MAST_Y, s * BOOM_ARM_Z, Math.PI / 2, 0, 0),
      color: BRIGHT_STEEL,
    });
    // Lower lift cylinder clevis mount
    steelParts.push({
      geo: makeBox(0.18, 0.18, 0.14, LIFT_CYL_BASE_X, LIFT_CYL_BASE_Y, s * LIFT_CYL_Z),
      color: CHARCOAL,
    });
  }
  // Front cross-bulkhead tying towers together ahead of cab
  enamelParts.push({ geo: makeBox(0.46, 0.42, 1.40, 2.38, 0.92, 0), color: YEL });
  // Sloped front nose hood over front axle (x: 2.58 .. 3.56)
  enamelParts.push({ geo: makeBox(0.96, 0.36, 1.18, 3.06, 0.92, 0, 0, 0, -0.14), color: YEL });

  // --- Heavy wheel fenders (staying inside z = ±1.17) ---
  for (const ax of [REAR_AXLE_X, FRONT_AXLE_X]) {
    for (const s of [-1, 1]) {
      steelParts.push({ geo: makeBox(0.92, 0.06, 0.34, ax, 1.03, s * 1.00), color: CHARCOAL });
      steelParts.push({ geo: makeBox(0.24, 0.06, 0.34, ax - 0.50, 0.96, s * 1.00, 0, 0, 0.52), color: CHARCOAL });
      steelParts.push({ geo: makeBox(0.24, 0.06, 0.34, ax + 0.50, 0.96, s * 1.00, 0, 0, -0.52), color: CHARCOAL });
    }
  }

  // --- Left-side operator cab (exact span x: 0.33 .. 2.07, z: -1.12 .. -0.06, roof y <= 2.45) ---
  const cabMinX = 0.33;
  const cabMaxX = 2.07;
  const cabMidX = (cabMinX + cabMaxX) * 0.5; // 1.20
  const cabLen = cabMaxX - cabMinX; // 1.74
  const cabMinZ = -1.12;
  const cabMaxZ = -0.06;
  const cabMidZ = (cabMinZ + cabMaxZ) * 0.5; // -0.59
  const cabW = cabMaxZ - cabMinZ; // 1.06

  // Cab floor & lower side skirts (y: 0.72 .. 1.30)
  steelParts.push({ geo: makeBox(cabLen, 0.14, cabW, cabMidX, 0.79, cabMidZ), color: CHARCOAL });
  enamelParts.push({ geo: makeBox(cabLen - 0.04, 0.44, 0.09, cabMidX, 1.08, cabMinZ + 0.045), color: YEL });
  enamelParts.push({ geo: makeBox(cabLen - 0.04, 0.44, 0.09, cabMidX, 1.08, cabMaxZ - 0.045), color: YEL });
  enamelParts.push({ geo: makeBox(0.10, 0.44, cabW, cabMinX + 0.05, 1.08, cabMidZ), color: YEL });
  enamelParts.push({ geo: makeBox(0.10, 0.44, cabW, cabMaxX - 0.05, 1.08, cabMidZ), color: YEL });

  // Boarding steps on left side below cab door (z: -1.16)
  steelParts.push({ geo: makeBox(0.46, 0.04, 0.12, 1.24, 0.48, -1.08), color: BRIGHT_STEEL });
  steelParts.push({ geo: makeBox(0.46, 0.04, 0.12, 1.24, 0.68, -1.06), color: BRIGHT_STEEL });

  // 4 ROPS structural cab pillars (y: 1.30 .. 2.34)
  const pillarCoords: Array<[number, number]> = [
    [cabMinX + 0.06, cabMinZ + 0.06],
    [cabMinX + 0.06, cabMaxZ - 0.06],
    [cabMaxX - 0.06, cabMinZ + 0.06],
    [cabMaxX - 0.06, cabMaxZ - 0.06],
  ];
  for (const [px, pz] of pillarCoords) {
    steelParts.push({ geo: makeBox(0.10, 1.04, 0.10, px, 1.82, pz), color: CHARCOAL });
  }
  // Cab grab handle on left front pillar
  steelParts.push({ geo: makeCylinder(0.016, 0.016, 0.56, 8, cabMaxX - 0.10, 1.54, cabMinZ - 0.02), color: BRIGHT_STEEL });

  // Cab roof canopy (top face at y = 2.42, leaving room for low-profile beacon to exact y = 2.45)
  enamelParts.push({ geo: makeBox(cabLen, 0.10, cabW, cabMidX, 2.35, cabMidZ), color: YEL });
  steelParts.push({ geo: makeBox(cabLen - 0.12, 0.03, cabW - 0.10, cabMidX, 2.405, cabMidZ), color: CHARCOAL });

  // Cab interior (visible through tinted glass): seat, steering column, wheel & joystick console
  steelParts.push({ geo: makeBox(0.42, 0.14, 0.46, 0.86, 1.14, cabMidZ), color: 0x222529 });
  steelParts.push({ geo: makeBox(0.12, 0.54, 0.44, 0.66, 1.44, cabMidZ, 0, 0, 0.14), color: 0x222529 });
  steelParts.push({ geo: makeBox(0.28, 0.38, 0.68, 1.76, 1.24, cabMidZ), color: CHARCOAL });
  steelParts.push({ geo: makeCylinder(0.032, 0.04, 0.52, 8, 1.58, 1.42, cabMidZ, 0, 0, 0.48), color: GUNMETAL });
  steelParts.push({ geo: makeCylinder(0.17, 0.17, 0.03, 14, 1.46, 1.62, cabMidZ, 0, 0, 0.48), color: 0x1b1e22 });

  // Tinted cab glass panes (front, rear, left door, right window)
  glassParts.push({ geo: makeBox(0.02, 0.96, cabW - 0.22, cabMaxX - 0.06, 1.80, cabMidZ) });
  glassParts.push({ geo: makeBox(0.02, 0.96, cabW - 0.22, cabMinX + 0.06, 1.80, cabMidZ) });
  glassParts.push({ geo: makeBox(cabLen - 0.24, 0.96, 0.02, cabMidX, 1.80, cabMinZ + 0.05) });
  glassParts.push({ geo: makeBox(cabLen - 0.24, 0.96, 0.02, cabMidX, 1.80, cabMaxZ - 0.05) });

  // --- Work lights, tail lights & amber roof beacon (single emissive draw call) ---
  // Front cab-roof LED work lights
  lightParts.push({ geo: makeBox(0.06, 0.09, 0.16, cabMaxX - 0.02, 2.31, cabMinZ + 0.22), color: 0xfff4d6 });
  lightParts.push({ geo: makeBox(0.06, 0.09, 0.16, cabMaxX - 0.02, 2.31, cabMaxZ - 0.22), color: 0xfff4d6 });
  // Front nose road headlights
  lightParts.push({ geo: makeBox(0.06, 0.10, 0.18, 3.52, 0.96, -0.44), color: 0xfff4d6 });
  lightParts.push({ geo: makeBox(0.06, 0.10, 0.18, 3.52, 0.96, 0.44), color: 0xfff4d6 });
  // Rear work lights on cab roof
  lightParts.push({ geo: makeBox(0.06, 0.08, 0.14, cabMinX + 0.02, 2.31, cabMidZ), color: 0xfff0cc });
  // Rear red tail/brake lights on counterweight
  lightParts.push({ geo: makeBox(0.05, 0.12, 0.22, -1.345, 1.18, -0.84), color: 0xff3020 });
  lightParts.push({ geo: makeBox(0.05, 0.12, 0.22, -1.345, 1.18, 0.84), color: 0xff3020 });
  // Low-profile amber strobe beacon on cab roof (top at y = 2.45 exact ceiling!)
  lightParts.push({
    geo: makeCylinder(0.055, 0.068, 0.03, 12, cabMinX + 0.34, 2.435, cabMidZ),
    color: 0xffa614,
  });

  const enamelMesh = new THREE.Mesh(trackGeo(mergeGeometries(enamelParts)), enamelMat);
  enamelMesh.name = "loader-body-enamel";
  enamelMesh.castShadow = true;
  enamelMesh.receiveShadow = true;
  root.add(enamelMesh);

  const steelMesh = new THREE.Mesh(trackGeo(mergeGeometries(steelParts)), chassisSteelMat);
  steelMesh.name = "loader-chassis-steel";
  steelMesh.castShadow = true;
  steelMesh.receiveShadow = true;
  root.add(steelMesh);

  const glassMesh = new THREE.Mesh(trackGeo(mergeGeometries(glassParts)), glassMat);
  glassMesh.name = "loader-cab-glass";
  root.add(glassMesh);

  const lightMesh = new THREE.Mesh(trackGeo(mergeGeometries(lightParts)), lightMat);
  lightMesh.name = "loader-work-lights";
  root.add(lightMesh);

  // =========================================================================
  // 2. INSTANCED WHEELS (4 tires + 4 rims = 2 draw calls total)
  // =========================================================================
  const tireGeo = trackGeo(buildTireGeometry());
  const rimGeo = trackGeo(buildRimGeometry());

  const tiresInst = new THREE.InstancedMesh(tireGeo, tireMat, 4);
  tiresInst.name = "loader-tires";
  tiresInst.castShadow = true;
  tiresInst.receiveShadow = true;
  tiresInst.frustumCulled = false;
  root.add(tiresInst);

  const rimsInst = new THREE.InstancedMesh(rimGeo, chassisSteelMat, 4);
  rimsInst.name = "loader-rims";
  rimsInst.castShadow = true;
  rimsInst.receiveShadow = true;
  rimsInst.frustumCulled = false;
  root.add(rimsInst);

  const wheelConfigs: Array<{ x: number; z: number; steers: boolean }> = [
    { x: REAR_AXLE_X, z: -WHEEL_Z, steers: false }, // Rear-Left
    { x: REAR_AXLE_X, z: WHEEL_Z, steers: false }, // Rear-Right
    { x: FRONT_AXLE_X, z: -WHEEL_Z, steers: true }, // Front-Left
    { x: FRONT_AXLE_X, z: WHEEL_Z, steers: true }, // Front-Right
  ];

  // =========================================================================
  // 3. ARTICULATED BOOM, ROCK-LINKS, HYDRAULICS & BUCKET
  // =========================================================================
  // Rear vertical-lift rock-links (local +X from 0 to ROCK_LINK_LEN)
  const rockLinkParts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];
  for (const s of [-1, 1]) {
    rockLinkParts.push({
      geo: makeBox(ROCK_LINK_LEN + 0.08, 0.13, 0.09, ROCK_LINK_LEN * 0.5, 0, s * BOOM_ARM_Z),
      color: CHARCOAL,
    });
    rockLinkParts.push({
      geo: makeCylinder(0.052, 0.052, 0.14, 10, ROCK_LINK_LEN, 0, s * BOOM_ARM_Z, Math.PI / 2, 0, 0),
      color: BRIGHT_STEEL,
    });
  }
  const rockLinkMesh = new THREE.Mesh(trackGeo(mergeGeometries(rockLinkParts)), chassisSteelMat);
  rockLinkMesh.name = "loader-rock-links";
  rockLinkMesh.position.set(BOOM_MAST_X, BOOM_MAST_Y, 0);
  rockLinkMesh.castShadow = true;
  root.add(rockLinkMesh);

  // Main twin loader boom arms (local +X from 0 at joint B to BOOM_ARM_LEN at bucket pivot P)
  const boomArmParts: Array<{ geo: THREE.BufferGeometry; color?: THREE.ColorRepresentation }> = [];
  for (const s of [-1, 1]) {
    // Tapered twin box-section loader boom arm
    boomArmParts.push({
      geo: makeBox(BOOM_ARM_LEN + 0.06, 0.16, 0.11, BOOM_ARM_LEN * 0.5, 0, s * BOOM_ARM_Z),
      color: YEL,
    });
    // Gusset flange along top of boom arm
    boomArmParts.push({
      geo: makeBox(BOOM_ARM_LEN * 0.72, 0.045, 0.125, BOOM_ARM_LEN * 0.46, 0.085, s * BOOM_ARM_Z),
      color: YEL_DARK,
    });
    // A pair of clamped hoses and ferrules travel with each upper arm.
    for(const dy of [0,.046]){
      const path=new THREE.CatmullRomCurve3([[.00,.05],[.12,.16],[.43,.16],[1.05,.16],[1.26,.13],[1.36,.04]].map(([x,y])=>new THREE.Vector3(x,y+dy,s*.658)));
      boomArmParts.push({geo:new THREE.TubeGeometry(path,14,.018,6,false),color:0x242729});
    }
    for(const x of [.32,.98])boomArmParts.push({geo:makeBox(.047,.127,.067,x,.162,s*.658),color:0xe5ecee});
    for(const x of [0,1.4]){
      boomArmParts.push({geo:makeCylinder(.081,.081,.145,12,x,0,s*.644,Math.PI/2),color:0x343833});
      boomArmParts.push({geo:makeCylinder(.048,.048,.152,6,x,0,s*.645,Math.PI/2),color:0xe5e7e1});
    }
    // Mid-boom lift cylinder lug (underneath arm at x = 0.58)
    boomArmParts.push({
      geo: makeBox(0.14, 0.14, 0.10, 0.58, -0.10, s * LIFT_CYL_Z),
      color: CHARCOAL,
    });
    // Upper curl cylinder mounting tower on boom (at x = 0.52, y = +0.16)
    boomArmParts.push({
      geo: makeBox(0.14, 0.16, 0.09, 0.52, 0.14, s * CURL_CYL_Z),
      color: CHARCOAL,
    });
  }
  // Heavy welded tubular cross-member tying left and right boom arms together
  boomArmParts.push({
    geo: makeCylinder(0.075, 0.075, BOOM_ARM_Z * 2, 12, BOOM_ARM_LEN * 0.54, 0.01, 0, Math.PI / 2, 0, 0),
    color: YEL_DARK,
  });

  const boomArmMesh = new THREE.Mesh(trackGeo(mergeGeometries(boomArmParts)), enamelMat);
  boomArmMesh.name = "loader-boom-arms";
  boomArmMesh.castShadow = true;
  boomArmMesh.receiveShadow = true;
  root.add(boomArmMesh);

  // Telescoping hydraulic cylinders (4 barrels + 4 chrome rods = 2 instanced draw calls)
  // Unit cylinder along +X from x = 0 to x = 1 so we scale X by desired length
  const unitBarrelGeo = trackGeo(makeCylinder(0.052, 0.052, 1.0, 10, 0.5, 0, 0, 0, 0, Math.PI / 2));
  const unitRodGeo = trackGeo(makeCylinder(0.028, 0.028, 1.0, 10, 0.5, 0, 0, 0, 0, Math.PI / 2));

  const barrelInst = new THREE.InstancedMesh(unitBarrelGeo, chassisSteelMat, 4);
  barrelInst.name = "loader-hydraulic-barrels";
  barrelInst.castShadow = true;
  barrelInst.frustumCulled = false;
  barrelInst.setColorAt(0, new THREE.Color(CHARCOAL));
  barrelInst.setColorAt(1, new THREE.Color(CHARCOAL));
  barrelInst.setColorAt(2, new THREE.Color(CHARCOAL));
  barrelInst.setColorAt(3, new THREE.Color(CHARCOAL));
  if (barrelInst.instanceColor) barrelInst.instanceColor.needsUpdate = true;
  root.add(barrelInst);

  const rodInst = new THREE.InstancedMesh(unitRodGeo, chromeMat, 4);
  rodInst.name = "loader-hydraulic-rods";
  rodInst.frustumCulled = false;
  root.add(rodInst);

  // Bucket group (pivots at (x_p, y_p, 0), rotates around +Z for curl)
  const bucketGroup = new THREE.Group();
  bucketGroup.name = "loader-bucket-assembly";
  root.add(bucketGroup);

  const bucketMesh = new THREE.Mesh(trackGeo(buildBucketGeometry()), chassisSteelMat);
  bucketMesh.name = "loader-bucket";
  bucketMesh.castShadow = true;
  bucketMesh.receiveShadow = true;
  bucketGroup.add(bucketMesh);

  const rubbleMesh = new THREE.Mesh(trackGeo(buildRubbleLoadGeometry()), rubbleMat);
  rubbleMesh.name = "loader-rubble-load";
  rubbleMesh.castShadow = true;
  rubbleMesh.receiveShadow = true;
  rubbleMesh.visible = false;
  bucketGroup.add(rubbleMesh);

  // Reusable scratch objects (zero per-frame GC allocations)
  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const tmpSteerQuat = new THREE.Quaternion();
  const tmpRollQuat = new THREE.Quaternion();
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);
  const jointB = new THREE.Vector2();

  function setCylinderInstance(
    index: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    z: number,
    barrelLen: number
  ): void {
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.max(0.05, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    const bLen = Math.min(barrelLen, dist * 0.85);

    tmpQuat.setFromAxisAngle(axisZ, angle);

    // Barrel from A along direction of B
    tmpPos.set(ax, ay, z);
    tmpScale.set(bLen, 1, 1);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    barrelInst.setMatrixAt(index, tmpMat);

    // Chrome rod spanning from inside barrel to B
    const rodStart = Math.max(0.02, bLen * 0.5);
    const rodLen = Math.max(0.05, dist - rodStart);
    tmpPos.set(ax + Math.cos(angle) * rodStart, ay + Math.sin(angle) * rodStart, z);
    tmpScale.set(rodLen, 1, 1);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    rodInst.setMatrixAt(index, tmpMat);
  }

  let disposed = false;

  function draw(p: LoaderDrawParams): void {
    if (disposed) return;

    const distanceM = finiteOr(p.distanceM, 0);
    const steerRad = THREE.MathUtils.degToRad(finiteOr(p.steerDeg, 0));
    const lift = clamp01(p.lift);
    const curl = clamp01(p.curl);
    const loaded = Boolean(p.loaded);

    // 1. Wheels: positive steer turns left (+Y rotation), forward travel (+X) rolls with -Z rotation
    const rollRad = -(distanceM / WHEEL_RADIUS);
    tmpRollQuat.setFromAxisAngle(axisZ, rollRad);
    tmpScale.set(1, 1, 1);

    for (let i = 0; i < 4; i++) {
      const cfg = wheelConfigs[i];
      tmpPos.set(cfg.x, WHEEL_RADIUS, cfg.z);
      if (cfg.steers) {
        tmpSteerQuat.setFromAxisAngle(axisY, steerRad);
        tmpQuat.multiplyQuaternions(tmpSteerQuat, tmpRollQuat);
      } else {
        tmpQuat.copy(tmpRollQuat);
      }
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      tiresInst.setMatrixAt(i, tmpMat);
      rimsInst.setMatrixAt(i, tmpMat);
    }
    tiresInst.instanceMatrix.needsUpdate = true;
    rimsInst.instanceMatrix.needsUpdate = true;

    // 2. Boom 4-bar linkage kinematics (deterministic, rewindable)
    const px = BUCKET_PIVOT_X0 + BUCKET_PIVOT_DX * lift;
    const py = BUCKET_PIVOT_Y0 + BUCKET_PIVOT_DY * lift;

    solveUpperJoint(BOOM_MAST_X, BOOM_MAST_Y, ROCK_LINK_LEN, px, py, BOOM_ARM_LEN, jointB);

    const rockAngle = Math.atan2(jointB.y - BOOM_MAST_Y, jointB.x - BOOM_MAST_X);
    rockLinkMesh.rotation.set(0, 0, rockAngle);

    const boomAngle = Math.atan2(py - jointB.y, px - jointB.x);
    boomArmMesh.position.set(jointB.x, jointB.y, 0);
    boomArmMesh.rotation.set(0, 0, boomAngle);

    // 3. Bucket & rubble load (curl = 0 flat at grade, curl = 1 racked back +36 deg)
    const curlAngle = curl * MAX_CURL_RAD;
    bucketGroup.position.set(px, py, 0);
    bucketGroup.rotation.set(0, 0, curlAngle);
    rubbleMesh.visible = loaded;

    // 4. Telescoping lift & curl hydraulic cylinders
    const cosB = Math.cos(boomAngle);
    const sinB = Math.sin(boomAngle);

    // Lift lug on boom arm at local (0.58, -0.10)
    const liftLugX = jointB.x + 0.58 * cosB - -0.10 * sinB;
    const liftLugY = jointB.y + 0.58 * sinB + -0.10 * cosB;

    // Curl base on boom arm at local (0.52, +0.16)
    const curlBaseX = jointB.x + 0.52 * cosB - 0.16 * sinB;
    const curlBaseY = jointB.y + 0.52 * sinB + 0.16 * cosB;

    // Curl target clevis on bucket at local (-0.05, +0.43)
    const cosC = Math.cos(curlAngle);
    const sinC = Math.sin(curlAngle);
    const curlTipX = px + -0.05 * cosC - 0.43 * sinC;
    const curlTipY = py + -0.05 * sinC + 0.43 * cosC;

    setCylinderInstance(0, LIFT_CYL_BASE_X, LIFT_CYL_BASE_Y, liftLugX, liftLugY, -LIFT_CYL_Z, 0.54);
    setCylinderInstance(1, LIFT_CYL_BASE_X, LIFT_CYL_BASE_Y, liftLugX, liftLugY, LIFT_CYL_Z, 0.54);
    setCylinderInstance(2, curlBaseX, curlBaseY, curlTipX, curlTipY, -CURL_CYL_Z, 0.52);
    setCylinderInstance(3, curlBaseX, curlBaseY, curlTipX, curlTipY, CURL_CYL_Z, 0.52);

    barrelInst.instanceMatrix.needsUpdate = true;
    rodInst.instanceMatrix.needsUpdate = true;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    parent.remove(root);
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
    for (const t of ownedTextures) t.dispose();
    ownedGeometries.length = 0;
    ownedMaterials.length = 0;
    ownedTextures.length = 0;
  }

  // Initialize to deterministic rest/pickup pose immediately
  draw({ distanceM: 0, steerDeg: 0, lift: 0, curl: 0, loaded: false });

  return { draw, dispose };
}
