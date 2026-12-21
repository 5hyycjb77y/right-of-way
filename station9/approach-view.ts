import * as THREE from "three";

export interface ApproachPoint {
  readonly east: number;
  readonly north: number;
  readonly up: number;
  readonly heading: number;
}

export interface MountedApproach {
  readonly count: number;
  readonly drawCalls: number;
  dispose(): void;
}

interface MeshAccumulator {
  positions: number[];
  normals: number[];
}

// Industrial service-road marker palette (no textures, no fonts, no lights)
const COL_GRAPHITE = 0x262a30;
const COL_HARDWARE_DARK = 0x16191d;
const COL_INDUSTRIAL_AMBER = 0xee9612;
const COL_AMBER_EMISSIVE = 0x2c1700;
const COL_REFLECTIVE_BAND = 0xf2f5f7;
const COL_REFLECTIVE_EMISSIVE = 0x2b3036;
const COL_TRAVEL_ARROW = 0xfafafa;
const COL_ARROW_EMISSIVE = 0x222222;

function isFinitePoint(p: ApproachPoint | undefined | null): p is ApproachPoint {
  return (
    p !== undefined &&
    p !== null &&
    Number.isFinite(p.east) &&
    Number.isFinite(p.north) &&
    Number.isFinite(p.up) &&
    Number.isFinite(p.heading)
  );
}

function pushTri(
  acc: MeshAccumulator,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  nx: number,
  ny: number,
  nz: number,
): void {
  acc.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  acc.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
}

function pushQuad(
  acc: MeshAccumulator,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
  nx: number,
  ny: number,
  nz: number,
): void {
  pushTri(acc, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz);
  pushTri(acc, ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz);
}

function pushBox(
  acc: MeshAccumulator,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): void {
  // +X face (rear / along travel)
  pushQuad(
    acc,
    maxX, minY, maxZ,
    maxX, minY, minZ,
    maxX, maxY, minZ,
    maxX, maxY, maxZ,
    1, 0, 0,
  );
  // -X face (front / facing oncoming traffic)
  pushQuad(
    acc,
    minX, minY, minZ,
    minX, minY, maxZ,
    minX, maxY, maxZ,
    minX, maxY, minZ,
    -1, 0, 0,
  );
  // +Y face (top)
  pushQuad(
    acc,
    minX, maxY, maxZ,
    maxX, maxY, maxZ,
    maxX, maxY, minZ,
    minX, maxY, minZ,
    0, 1, 0,
  );
  // -Y face (bottom)
  pushQuad(
    acc,
    minX, minY, minZ,
    maxX, minY, minZ,
    maxX, minY, maxZ,
    minX, minY, maxZ,
    0, -1, 0,
  );
  // +Z face (right of travel)
  pushQuad(
    acc,
    minX, minY, maxZ,
    maxX, minY, maxZ,
    maxX, maxY, maxZ,
    minX, maxY, maxZ,
    0, 0, 1,
  );
  // -Z face (left of travel)
  pushQuad(
    acc,
    maxX, minY, minZ,
    minX, minY, minZ,
    minX, maxY, minZ,
    maxX, maxY, minZ,
    0, 0, -1,
  );
}

// Vertical triangular prism extruded between y0 and y1.
// (ax, az), (bx, bz), (cx, cz) must be ordered CCW when viewed from +Y.
function pushTriPrismY(
  acc: MeshAccumulator,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  y0: number,
  y1: number,
): void {
  // Top (+Y)
  pushTri(acc, ax, y1, az, bx, y1, bz, cx, y1, cz, 0, 1, 0);
  // Bottom (-Y)
  pushTri(acc, ax, y0, az, cx, y0, cz, bx, y0, bz, 0, -1, 0);

  // Side walls (edge d = B - A, outward normal = d x +Y = (-dz, 0, dx))
  const edges: readonly [number, number, number, number][] = [
    [ax, az, bx, bz],
    [bx, bz, cx, cz],
    [cx, cz, ax, az],
  ];
  for (let i = 0; i < edges.length; i++) {
    const [x0, z0, x1, z1] = edges[i];
    const ex = x1 - x0;
    const ez = z1 - z0;
    const len = Math.hypot(ex, ez);
    if (len < 1e-8) continue;
    const nx = -ez / len;
    const nz = ex / len;
    pushQuad(
      acc,
      x0, y0, z0,
      x1, y0, z1,
      x1, y1, z1,
      x0, y1, z0,
      nx, 0, nz,
    );
  }
}

// Triangular gusset prism extruded along Z between z0 and z1.
// (ax, ay), (bx, by), (cx, cy) must be ordered CCW when viewed from +Z.
function pushTriPrismZ(
  acc: MeshAccumulator,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  z0: number,
  z1: number,
): void {
  // +Z face
  pushTri(acc, ax, ay, z1, bx, by, z1, cx, cy, z1, 0, 0, 1);
  // -Z face
  pushTri(acc, ax, ay, z0, cx, cy, z0, bx, by, z0, 0, 0, -1);

  // Side walls (edge d = B - A, outward normal = d x +Z = (dy, -dx, 0))
  const edges: readonly [number, number, number, number][] = [
    [ax, ay, bx, by],
    [bx, by, cx, cy],
    [cx, cy, ax, ay],
  ];
  for (let i = 0; i < edges.length; i++) {
    const [x0, y0, x1, y1] = edges[i];
    const ex = x1 - x0;
    const ey = y1 - y0;
    const len = Math.hypot(ex, ey);
    if (len < 1e-8) continue;
    const nx = ey / len;
    const ny = -ex / len;
    pushQuad(
      acc,
      x0, y0, z0,
      x1, y1, z0,
      x1, y1, z1,
      x0, y0, z1,
      nx, ny, 0,
    );
  }
}

function buildBufferGeometry(acc: MeshAccumulator): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// Local frame of each marker post (before rotating by heading around +Y):
//   +X : vehicle travel direction (arrow points +X)
//   -X : faces oncoming traffic (primary amber panel & reflective bands face -X)
//   +Y : vertical up from surveyed ground height (y = 0.00..1.38 m <= 1.50 m)
//   +Z : right of travel (compact lateral width within +/-0.19 m; max radius 0.349 m <= 0.50 m)

function buildGraphiteBodyGeometry(): THREE.BufferGeometry {
  const acc: MeshAccumulator = { positions: [], normals: [] };
  // Grounded base flange (0.22 x 0.22 m, seated flush at y = 0)
  pushBox(acc, -0.11, 0.11, 0.0, 0.04, -0.11, 0.11);
  // Stepped collar sleeve
  pushBox(acc, -0.075, 0.075, 0.04, 0.09, -0.075, 0.075);
  // Main square-section steel stanchion
  pushBox(acc, -0.05, 0.05, 0.09, 1.34, -0.06, 0.06);
  // Horizontal arrow-plate tray (cantilevered slightly along +X travel)
  pushBox(acc, -0.24, 0.32, 0.74, 0.78, -0.14, 0.14);
  // Under-plate diagonal stiffening gusset (forward +X side)
  pushTriPrismZ(acc, 0.05, 0.58, 0.24, 0.74, 0.05, 0.74, -0.025, 0.025);
  // Upper graphite sign housing
  pushBox(acc, -0.055, 0.055, 0.86, 1.34, -0.18, 0.18);
  // Top rain cap with slight brow overhang toward oncoming traffic (-X)
  pushBox(acc, -0.085, 0.065, 1.34, 1.38, -0.19, 0.19);
  return buildBufferGeometry(acc);
}

function buildAmberPanelGeometry(): THREE.BufferGeometry {
  const acc: MeshAccumulator = { positions: [], normals: [] };
  // Primary industrial amber face on oncoming (-X) side of head housing
  pushBox(acc, -0.072, -0.055, 0.90, 1.30, -0.15, 0.15);
  // Lower industrial amber collar accent on oncoming (-X) side of post
  pushBox(acc, -0.062, -0.05, 0.18, 0.24, -0.062, 0.062);
  // Side amber edge trim strips on +/-Z flanks of head housing
  pushBox(acc, -0.045, 0.025, 0.96, 1.24, 0.18, 0.188);
  pushBox(acc, -0.045, 0.025, 0.96, 1.24, -0.188, -0.18);
  return buildBufferGeometry(acc);
}

function buildReflectiveBandsGeometry(): THREE.BufferGeometry {
  const acc: MeshAccumulator = { positions: [], normals: [] };
  // Two vertical reflective bands flanking the oncoming amber head panel (-X)
  pushBox(acc, -0.078, -0.072, 0.91, 1.29, -0.145, -0.105);
  pushBox(acc, -0.078, -0.072, 0.91, 1.29, 0.105, 0.145);
  // Lower vertical reflective strip on oncoming (-X) face of stanchion
  pushBox(acc, -0.058, -0.05, 0.28, 0.68, -0.028, 0.028);
  return buildBufferGeometry(acc);
}

function buildTravelArrowGeometry(): THREE.BufferGeometry {
  const acc: MeshAccumulator = { positions: [], normals: [] };
  // Bright white arrow sitting proud on top of the horizontal plate (y = 0.780..0.794),
  // pointing strictly along +X (vehicle travel direction).
  // Arrow shaft
  pushBox(acc, -0.20, 0.10, 0.78, 0.794, -0.042, 0.042);
  // Arrowhead triangle (CCW seen from +Y: (+0.08, +0.105) -> (+0.28, 0) -> (+0.08, -0.105))
  pushTriPrismY(acc, 0.08, 0.105, 0.28, 0.0, 0.08, -0.105, 0.78, 0.794);
  return buildBufferGeometry(acc);
}

function buildHardwareDarkGeometry(): THREE.BufferGeometry {
  const acc: MeshAccumulator = { positions: [], normals: [] };
  // Four base-plate anchor bolt heads
  const boltOffsets: readonly [number, number][] = [
    [-0.085, -0.085],
    [0.085, -0.085],
    [-0.085, 0.085],
    [0.085, 0.085],
  ];
  for (let i = 0; i < boltOffsets.length; i++) {
    const [bx, bz] = boltOffsets[i];
    pushBox(acc, bx - 0.012, bx + 0.012, 0.04, 0.054, bz - 0.012, bz + 0.012);
  }
  // Rear stiffening spine on +X (down-traffic) side of head housing
  pushBox(acc, 0.055, 0.075, 0.92, 1.28, -0.035, 0.035);
  return buildBufferGeometry(acc);
}

export function mountApproach(
  parent: THREE.Group,
  points: readonly ApproachPoint[],
): MountedApproach {
  const root = new THREE.Group();
  root.name = "approach-markers-root";
  parent.add(root);

  const validPoints: ApproachPoint[] = [];
  if (Array.isArray(points)) {
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      if (isFinitePoint(pt)) {
        validPoints.push(pt);
      }
    }
  }

  const instancedMeshes: THREE.InstancedMesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  if (validPoints.length > 0) {
    const count = validPoints.length;

    const parts: readonly {
      name: string;
      geometry: THREE.BufferGeometry;
      material: THREE.Material;
    }[] = [
      {
        name: "approach-post-graphite",
        geometry: buildGraphiteBodyGeometry(),
        material: new THREE.MeshStandardMaterial({
          color: COL_GRAPHITE,
          roughness: 0.72,
          metalness: 0.38,
        }),
      },
      {
        name: "approach-amber-panels",
        geometry: buildAmberPanelGeometry(),
        material: new THREE.MeshStandardMaterial({
          color: COL_INDUSTRIAL_AMBER,
          emissive: COL_AMBER_EMISSIVE,
          emissiveIntensity: 0.45,
          roughness: 0.34,
          metalness: 0.12,
        }),
      },
      {
        name: "approach-reflective-bands",
        geometry: buildReflectiveBandsGeometry(),
        material: new THREE.MeshStandardMaterial({
          color: COL_REFLECTIVE_BAND,
          emissive: COL_REFLECTIVE_EMISSIVE,
          emissiveIntensity: 0.55,
          roughness: 0.18,
          metalness: 0.22,
        }),
      },
      {
        name: "approach-travel-arrow",
        geometry: buildTravelArrowGeometry(),
        material: new THREE.MeshStandardMaterial({
          color: COL_TRAVEL_ARROW,
          emissive: COL_ARROW_EMISSIVE,
          emissiveIntensity: 0.4,
          roughness: 0.25,
          metalness: 0.05,
        }),
      },
      {
        name: "approach-hardware-dark",
        geometry: buildHardwareDarkGeometry(),
        material: new THREE.MeshStandardMaterial({
          color: COL_HARDWARE_DARK,
          roughness: 0.55,
          metalness: 0.65,
        }),
      },
    ];

    const instanceMatrix = new THREE.Matrix4();

    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, count);
      mesh.name = part.name;
      mesh.castShadow = false;
      mesh.receiveShadow = true;

      for (let i = 0; i < count; i++) {
        const pt = validPoints[i];
        // World XYZ = (east, up, -north); heading CCW from east around +Y
        instanceMatrix.makeRotationY(pt.heading);
        instanceMatrix.setPosition(pt.east, pt.up, -pt.north);
        mesh.setMatrixAt(i, instanceMatrix);
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (typeof mesh.computeBoundingBox === "function") {
        mesh.computeBoundingBox();
      }
      if (typeof mesh.computeBoundingSphere === "function") {
        mesh.computeBoundingSphere();
      }

      root.add(mesh);
      instancedMeshes.push(mesh);
      geometries.push(part.geometry);
      materials.push(part.material);
    }
  }

  let disposed = false;

  function dispose(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    parent.remove(root);
    for (let i = 0; i < instancedMeshes.length; i++) {
      instancedMeshes[i].dispose();
    }
    for (let i = 0; i < geometries.length; i++) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i++) {
      materials[i].dispose();
    }
    root.clear();
    instancedMeshes.length = 0;
    geometries.length = 0;
    materials.length = 0;
  }

  return {
    count: validPoints.length,
    drawCalls: instancedMeshes.length,
    dispose,
  };
}
