import * as THREE from "three";
import { mountApproach, type ApproachPoint } from "../station9/approach-view";

const EPS = 1e-5;
const MAX_FOOTPRINT_RADIUS_M = 0.50;
const MAX_HEIGHT_M = 1.50;
const MAX_INSTANCED_DRAW_CALLS = 6;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Approach view test failed: ${message}`);
  }
}

function assertNear(actual: number, expected: number, tol: number, label: string): void {
  if (!Number.isFinite(actual) || Math.abs(actual - expected) > tol) {
    throw new Error(
      `Approach view test failed: ${label} expected ${expected} (+/-${tol}), got ${actual}`,
    );
  }
}

function collectInstancedMeshes(root: THREE.Object3D): THREE.InstancedMesh[] {
  const meshes: THREE.InstancedMesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      meshes.push(obj);
    }
  });
  return meshes;
}

function travelDir(heading: number): THREE.Vector3 {
  // Heading is radians CCW from east; world XYZ = (east, up, -north)
  return new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
}

function verifyNoLightsOrTextures(root: THREE.Object3D): void {
  root.traverse((obj) => {
    assert(!(obj instanceof THREE.Light), `Unexpected light in approach view: ${obj.name}`);
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i] as THREE.MeshStandardMaterial;
        assert(mat.map === null || mat.map === undefined, `${obj.name} must not use map texture`);
        assert(
          mat.emissiveMap === null || mat.emissiveMap === undefined,
          `${obj.name} must not use emissiveMap texture`,
        );
        assert(
          mat.normalMap === null || mat.normalMap === undefined,
          `${obj.name} must not use normalMap texture`,
        );
        assert(
          mat.roughnessMap === null || mat.roughnessMap === undefined,
          `${obj.name} must not use roughnessMap texture`,
        );
        assert(
          mat.metalnessMap === null || mat.metalnessMap === undefined,
          `${obj.name} must not use metalnessMap texture`,
        );
        assert(
          mat.alphaMap === null || mat.alphaMap === undefined,
          `${obj.name} must not use alphaMap texture`,
        );
      }
    }
  });
}

function verifyGeometryWindingAndNormals(mesh: THREE.InstancedMesh): void {
  const geo = mesh.geometry;
  const pos = geo.getAttribute("position");
  const norm = geo.getAttribute("normal");
  assert(pos !== undefined && norm !== undefined, `${mesh.name} missing position/normal attribute`);
  assert(pos.count > 0 && pos.count % 3 === 0, `${mesh.name} must contain non-empty triangles`);
  assert(pos.count === norm.count, `${mesh.name} position and normal counts must match`);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const faceN = new THREE.Vector3();
  const vertN = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    faceN.crossVectors(ab, ac);
    const area2 = faceN.length();
    assert(Number.isFinite(area2) && area2 > 1e-9, `${mesh.name} degenerate triangle at ${i}`);
    faceN.divideScalar(area2);

    for (let k = 0; k < 3; k++) {
      vertN.fromBufferAttribute(norm, i + k);
      assertNear(vertN.length(), 1.0, 1e-4, `${mesh.name} unit normal at vertex ${i + k}`);
      const dot = faceN.dot(vertN);
      assert(dot > 0.99, `${mesh.name} winding/normal mismatch at vertex ${i + k}: dot=${dot}`);
    }
  }
}

function verifyInstanceBounds(
  meshes: readonly THREE.InstancedMesh[],
  points: readonly ApproachPoint[],
): void {
  const mat = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const upCol = new THREE.Vector3();

  for (let idx = 0; idx < points.length; idx++) {
    const pt = points[idx];
    const originX = pt.east;
    const originY = pt.up;
    const originZ = -pt.north;

    let minY = Infinity;
    let maxY = -Infinity;
    let maxRadius = 0;

    for (let m = 0; m < meshes.length; m++) {
      const mesh = meshes[m];
      mesh.getMatrixAt(idx, mat);

      // Verify post stays vertical (+Y basis vector unchanged)
      upCol.set(mat.elements[4], mat.elements[5], mat.elements[6]);
      assertNear(upCol.x, 0, EPS, `instance ${idx} vertical up.x`);
      assertNear(upCol.y, 1, EPS, `instance ${idx} vertical up.y`);
      assertNear(upCol.z, 0, EPS, `instance ${idx} vertical up.z`);

      const pos = mesh.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mat);
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
        const r = Math.hypot(v.x - originX, v.z - originZ);
        if (r > maxRadius) maxRadius = r;
      }
    }

    assertNear(minY, originY, EPS, `instance ${idx} seated at surveyed ground height`);
    assert(
      maxY - minY <= MAX_HEIGHT_M + EPS,
      `instance ${idx} height ${maxY - minY} exceeds ${MAX_HEIGHT_M} m`,
    );
    assert(
      maxRadius <= MAX_FOOTPRINT_RADIUS_M + EPS,
      `instance ${idx} horizontal radius ${maxRadius} exceeds ${MAX_FOOTPRINT_RADIUS_M} m`,
    );
  }
}

function verifyFacingAndArrow(
  meshes: readonly THREE.InstancedMesh[],
  points: readonly ApproachPoint[],
): void {
  const reflectiveMesh = meshes.find((m) => m.name === "approach-reflective-bands");
  const amberMesh = meshes.find((m) => m.name === "approach-amber-panels");
  const arrowMesh = meshes.find((m) => m.name === "approach-travel-arrow");

  assert(reflectiveMesh !== undefined, "Missing approach-reflective-bands mesh");
  assert(amberMesh !== undefined, "Missing approach-amber-panels mesh");
  assert(arrowMesh !== undefined, "Missing approach-travel-arrow mesh");

  const mat = new THREE.Matrix4();
  const rot = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const offset = new THREE.Vector3();

  for (let idx = 0; idx < points.length; idx++) {
    const pt = points[idx];
    const origin = new THREE.Vector3(pt.east, pt.up, -pt.north);
    const travel = travelDir(pt.heading);
    const oncoming = travel.clone().negate();

    // 1. Reflective bands must sit on the oncoming (-T) side and have front faces aimed at oncoming traffic
    reflectiveMesh!.getMatrixAt(idx, mat);
    rot.setFromMatrix4(mat);
    const refPos = reflectiveMesh!.geometry.getAttribute("position");
    const refNorm = reflectiveMesh!.geometry.getAttribute("normal");

    let sumOncomingProj = 0;
    let oncomingFaceVerts = 0;
    for (let i = 0; i < refPos.count; i++) {
      v.fromBufferAttribute(refPos, i).applyMatrix4(mat);
      offset.subVectors(v, origin);
      sumOncomingProj += offset.dot(oncoming);

      n.fromBufferAttribute(refNorm, i).applyMatrix3(rot).normalize();
      if (n.dot(oncoming) > 0.999) {
        oncomingFaceVerts++;
      }
    }
    const meanOncomingOffset = sumOncomingProj / refPos.count;
    assert(
      meanOncomingOffset > 0.04,
      `instance ${idx} reflective bands not on oncoming side (mean proj=${meanOncomingOffset})`,
    );
    assert(
      oncomingFaceVerts >= 18,
      `instance ${idx} reflective bands missing front-facing oncoming triangles`,
    );

    // 2. Primary amber panel must also have front-facing normals toward oncoming traffic
    amberMesh!.getMatrixAt(idx, mat);
    rot.setFromMatrix4(mat);
    const ambNorm = amberMesh!.geometry.getAttribute("normal");
    let amberOncomingVerts = 0;
    for (let i = 0; i < ambNorm.count; i++) {
      n.fromBufferAttribute(ambNorm, i).applyMatrix3(rot).normalize();
      if (n.dot(oncoming) > 0.999) {
        amberOncomingVerts++;
      }
    }
    assert(
      amberOncomingVerts >= 12,
      `instance ${idx} amber panels missing oncoming-facing surface`,
    );

    // 3. Bright white arrow on horizontal plate must point strictly along travel (+T)
    arrowMesh!.getMatrixAt(idx, mat);
    const arrPos = arrowMesh!.geometry.getAttribute("position");
    let minTravelProj = Infinity;
    let maxTravelProj = -Infinity;
    let minArrowY = Infinity;
    let maxArrowY = -Infinity;

    for (let i = 0; i < arrPos.count; i++) {
      v.fromBufferAttribute(arrPos, i).applyMatrix4(mat);
      offset.subVectors(v, origin);
      const proj = offset.dot(travel);
      if (proj < minTravelProj) minTravelProj = proj;
      if (proj > maxTravelProj) maxTravelProj = proj;
      if (v.y < minArrowY) minArrowY = v.y;
      if (v.y > maxArrowY) maxArrowY = v.y;
    }

    assertNear(minTravelProj, -0.20, 1e-4, `instance ${idx} arrow tail projection along travel`);
    assertNear(maxTravelProj, 0.28, 1e-4, `instance ${idx} arrow tip projection along travel`);
    assert(
      maxArrowY - minArrowY < 0.02,
      `instance ${idx} arrow should lie flat on horizontal plate (dy=${maxArrowY - minArrowY})`,
    );
  }
}

export function runApproachViewTests(): { passed: number; checks: string[] } {
  const checks: string[] = [];

  // 1. Cardinal headings: East (0), North (+PI/2), West (PI), South (-PI/2)
  {
    const parent = new THREE.Group();
    const cardinalPoints: ApproachPoint[] = [
      { east: 10, north: 20, up: 0.0, heading: 0 },
      { east: 30, north: 40, up: 1.5, heading: Math.PI / 2 },
      { east: -15, north: 5, up: -0.75, heading: Math.PI },
      { east: 0, north: -25, up: 3.25, heading: -Math.PI / 2 },
    ];
    const mounted = mountApproach(parent, cardinalPoints);
    const meshes = collectInstancedMeshes(parent);

    assert(mounted.count === 4, `cardinal count expected 4, got ${mounted.count}`);
    assert(
      meshes.length > 0 && meshes.length <= MAX_INSTANCED_DRAW_CALLS,
      `draw calls ${meshes.length} out of bounds [1..${MAX_INSTANCED_DRAW_CALLS}]`,
    );
    assert(mounted.drawCalls === meshes.length, "drawCalls must equal InstancedMesh count");
    for (let i = 0; i < meshes.length; i++) {
      assert(meshes[i].count === 4, `${meshes[i].name} instance count expected 4`);
      verifyGeometryWindingAndNormals(meshes[i]);
    }
    verifyNoLightsOrTextures(parent);
    verifyInstanceBounds(meshes, cardinalPoints);
    verifyFacingAndArrow(meshes, cardinalPoints);

    mounted.dispose();
    assert(parent.children.length === 0, "cardinal dispose did not clear parent");
    checks.push("cardinal-headings-bounds-facing-normals");
  }

  // 2. Slope sequence: ascending 10% grade along a 30-degree NE heading
  {
    const parent = new THREE.Group();
    const heading = Math.PI / 6;
    const stepM = 10;
    const grade = 0.10;
    const slopePoints: ApproachPoint[] = [];
    for (let i = 0; i < 6; i++) {
      const s = i * stepM;
      slopePoints.push({
        east: 100 + Math.cos(heading) * s,
        north: 50 + Math.sin(heading) * s,
        up: 2.0 + grade * s,
        heading,
      });
    }

    const mounted = mountApproach(parent, slopePoints);
    const meshes = collectInstancedMeshes(parent);
    assert(mounted.count === 6, `slope count expected 6, got ${mounted.count}`);
    assert(meshes.length <= MAX_INSTANCED_DRAW_CALLS, "slope draw call ceiling exceeded");
    verifyInstanceBounds(meshes, slopePoints);
    verifyFacingAndArrow(meshes, slopePoints);

    mounted.dispose();
    assert(parent.children.length === 0, "slope dispose did not clear parent");
    checks.push("slope-sequence-bounds-facing");
  }

  // 3. Empty array and non-finite filtering
  {
    const parent = new THREE.Group();
    const emptyMounted = mountApproach(parent, []);
    assert(emptyMounted.count === 0, "empty mount count must be 0");
    assert(emptyMounted.drawCalls === 0, "empty mount drawCalls must be 0");
    assert(collectInstancedMeshes(parent).length === 0, "empty mount must add 0 InstancedMeshes");
    emptyMounted.dispose();
    emptyMounted.dispose(); // idempotent
    assert(parent.children.length === 0, "empty dispose did not remove root");

    const dirtyMounted = mountApproach(parent, [
      { east: Number.NaN, north: 0, up: 0, heading: 0 },
      { east: 12, north: 34, up: 5, heading: 0.75 },
      { east: 0, north: Number.POSITIVE_INFINITY, up: 0, heading: 0 },
    ]);
    assert(dirtyMounted.count === 1, `dirty filter count expected 1, got ${dirtyMounted.count}`);
    assert(collectInstancedMeshes(parent)[0].count === 1, "dirty filter instance count expected 1");
    dirtyMounted.dispose();
    assert(parent.children.length === 0, "dirty dispose did not clear parent");
    checks.push("empty-and-nonfinite-filtering");
  }

  // 4. Repeat mount (sequential and overlapping) + exact GPU resource disposal
  {
    const parent = new THREE.Group();
    const ptsA: ApproachPoint[] = [
      { east: 0, north: 0, up: 0, heading: 0 },
      { east: 5, north: 0, up: 0, heading: 0 },
    ];
    const ptsB: ApproachPoint[] = [
      { east: 20, north: 10, up: 1, heading: Math.PI },
    ];

    const mountA = mountApproach(parent, ptsA);
    const meshesA = collectInstancedMeshes(parent);
    let geoDisposals = 0;
    let matDisposals = 0;
    for (let i = 0; i < meshesA.length; i++) {
      const geo = meshesA[i].geometry;
      const mat = meshesA[i].material as THREE.Material;
      const origGeoDispose = geo.dispose.bind(geo);
      const origMatDispose = mat.dispose.bind(mat);
      geo.dispose = () => {
        geoDisposals++;
        origGeoDispose();
      };
      mat.dispose = () => {
        matDisposals++;
        origMatDispose();
      };
    }

    // Overlapping second mount on same parent
    const mountB = mountApproach(parent, ptsB);
    assert(parent.children.length === 2, "overlapping repeat mount should attach 2 roots");

    // Dispose A twice (idempotent) while B stays live
    mountA.dispose();
    mountA.dispose();
    assert(geoDisposals === meshesA.length, `expected ${meshesA.length} geo disposals, got ${geoDisposals}`);
    assert(matDisposals === meshesA.length, `expected ${meshesA.length} mat disposals, got ${matDisposals}`);
    assert(parent.children.length === 1, "disposing A must leave B intact");
    assert(collectInstancedMeshes(parent)[0].count === 1, "B instance count must remain 1");

    // Dispose B then re-mount sequentially
    mountB.dispose();
    assert(parent.children.length === 0, "disposing B must leave parent empty");

    const mountC = mountApproach(parent, ptsA);
    assert(mountC.count === 2, "sequential remount count expected 2");
    mountC.dispose();
    assert(parent.children.length === 0, "final dispose must leave parent empty");
    checks.push("repeat-mount-and-disposal");
  }

  return { passed: checks.length, checks };
}

console.log(runApproachViewTests());
