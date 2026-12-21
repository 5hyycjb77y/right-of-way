import assert from "node:assert/strict";
import reference from "./xl-salvage-reference.json";
import * as THREE from "three";
import { pose } from "../modes/demo-day/clip";
import { bayCount, bayX, bayZ, fail, remove, shed, type Bay } from "../modes/demo-day/shed";
import { mountSalvage } from "../station9/salvage-view";

const SNAPSHOT_TICKS = [0, 60, 88, 105, 150, 360] as const;

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === "object") {
    Object.freeze(obj);
    for (const val of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(val);
    }
  }
  return obj;
}

function simulate(seed: number): Map<number, readonly Bay[]> {
  const bays = shed(seed);
  const snapshots = new Map<number, readonly Bay[]>();
  for (let tick = 0; tick <= 360; tick++) {
    if (tick === 60) remove(bays, 0, 1, 0);
    if (tick > 0) fail(bays, tick);
    if ((SNAPSHOT_TICKS as readonly number[]).includes(tick)) {
      snapshots.set(tick, deepFreeze(structuredClone(bays)));
    }
  }
  return snapshots;
}

function approx(a: number, b: number, eps = 1e-5, label = ""): void {
  assert.ok(Math.abs(a - b) <= eps, `${label}: expected ${b}, got ${a} (diff ${Math.abs(a - b)})`);
}

function approxQuat(q: THREE.Quaternion, exp: readonly number[], label: string): void {
  // q and -q represent the same orientation; check exact component match first (no flip)
  approx(q.x, exp[0], 1e-5, `${label}.qx`);
  approx(q.y, exp[1], 1e-5, `${label}.qy`);
  approx(q.z, exp[2], 1e-5, `${label}.qz`);
  approx(q.w, exp[3], 1e-5, `${label}.qw`);
}

interface SnapshotState {
  columns: number[];
  frontBeams: number[];
  backBeams: number[];
  walls: number[];
  roofs: number[];
  dustCount: number;
  dustVisible: boolean;
  dustMatrices: number[];
  gritCount: number;
  gritVisible: boolean;
}

function captureRootState(root: THREE.Object3D): SnapshotState {
  const columns = root.getObjectByName("salvage-columns") as THREE.InstancedMesh;
  const frontBeams = root.getObjectByName("salvage-front-beams") as THREE.InstancedMesh;
  const backBeams = root.getObjectByName("salvage-back-beams") as THREE.InstancedMesh;
  const walls = root.getObjectByName("salvage-walls") as THREE.InstancedMesh;
  const roofs = root.getObjectByName("salvage-roofs") as THREE.InstancedMesh;
  const dust = root.getObjectByName("salvage-dust") as THREE.InstancedMesh;
  const grit = root.getObjectByName("salvage-grit") as THREE.InstancedMesh;

  return {
    columns: Array.from(columns.instanceMatrix.array),
    frontBeams: Array.from(frontBeams.instanceMatrix.array),
    backBeams: Array.from(backBeams.instanceMatrix.array),
    walls: Array.from(walls.instanceMatrix.array),
    roofs: Array.from(roofs.instanceMatrix.array),
    dustCount: dust.count,
    dustVisible: dust.visible,
    dustMatrices: Array.from(dust.instanceMatrix.array.slice(0, dust.count * 16)),
    gritCount: grit.count,
    gritVisible: grit.visible,
  };
}

function assertZeroScaleMatrix(mat: THREE.Matrix4, label: string): void {
  const e = mat.elements;
  const norm =
    Math.abs(e[0]) + Math.abs(e[1]) + Math.abs(e[2]) +
    Math.abs(e[4]) + Math.abs(e[5]) + Math.abs(e[6]) +
    Math.abs(e[8]) + Math.abs(e[9]) + Math.abs(e[10]);
  approx(norm, 0, 1e-6, `${label}.zeroScale3x3`);
}

function verifyPoses(root: THREE.Object3D, bays: readonly Bay[], tick: number): void {
  const originX = bayX(0);
  const originZ = bayZ(0);

  const foundations = root.getObjectByName("salvage-foundations") as THREE.Mesh;
  assert.ok(foundations && foundations.visible, "foundations must stay visible");
  approx(foundations.position.x, 0, 1e-6, "foundations.x");
  approx(foundations.position.y, 0, 1e-6, "foundations.y");
  approx(foundations.position.z, 0, 1e-6, "foundations.z");
  approxQuat(foundations.quaternion, [0, 0, 0, 1], "foundations");

  const columns = root.getObjectByName("salvage-columns") as THREE.InstancedMesh;
  const frontBeams = root.getObjectByName("salvage-front-beams") as THREE.InstancedMesh;
  const backBeams = root.getObjectByName("salvage-back-beams") as THREE.InstancedMesh;
  const walls = root.getObjectByName("salvage-walls") as THREE.InstancedMesh;
  const roofs = root.getObjectByName("salvage-roofs") as THREE.InstancedMesh;

  const mat = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();

  for (let i = 0; i < bayCount; i++) {
    const b = bays[i];
    const age = b.start < 0 ? 0 : tick - b.start;
    const dx = bayX(i) - originX;
    const dz = bayZ(i) - originZ;

    // Columns 1..4
    for (let part = 1; part <= 4; part++) {
      columns.getMatrixAt(i * 4 + (part - 1), mat);
      mat.decompose(p, q, s);
      if (b.removed & (1 << part)) {
        assertZeroScaleMatrix(mat, `t${tick}.b${i}.p${part}.hidden`);
      } else {
        const f = pose(b.variant, age, part);
        approx(p.x, dx + f.x, 1e-5, `t${tick}.b${i}.p${part}.x`);
        approx(p.y, f.y, 1e-5, `t${tick}.b${i}.p${part}.y`);
        approx(p.z, dz + f.z, 1e-5, `t${tick}.b${i}.p${part}.z`);
        approxQuat(q, f.q, `t${tick}.b${i}.p${part}`);
      }
    }

    // Front beam (part 5)
    frontBeams.getMatrixAt(i, mat);
    mat.decompose(p, q, s);
    if (b.removed & (1 << 5)) {
      assertZeroScaleMatrix(mat, `t${tick}.b${i}.p5.hidden`);
    } else {
      const f = pose(b.variant, age, 5);
      approx(p.x, dx + f.x, 1e-5, `t${tick}.b${i}.p5.x`);
      approx(p.y, f.y, 1e-5, `t${tick}.b${i}.p5.y`);
      approx(p.z, dz + f.z, 1e-5, `t${tick}.b${i}.p5.z`);
      approxQuat(q, f.q, `t${tick}.b${i}.p5`);
    }

    // Back beam (part 6)
    backBeams.getMatrixAt(i, mat);
    mat.decompose(p, q, s);
    if (b.removed & (1 << 6)) {
      assertZeroScaleMatrix(mat, `t${tick}.b${i}.p6.hidden`);
    } else {
      const f = pose(b.variant, age, 6);
      approx(p.x, dx + f.x, 1e-5, `t${tick}.b${i}.p6.x`);
      approx(p.y, f.y, 1e-5, `t${tick}.b${i}.p6.y`);
      approx(p.z, dz + f.z, 1e-5, `t${tick}.b${i}.p6.z`);
      approxQuat(q, f.q, `t${tick}.b${i}.p6`);
    }

    // Wall (part 7)
    walls.getMatrixAt(i, mat);
    mat.decompose(p, q, s);
    if (b.removed & (1 << 7)) {
      assertZeroScaleMatrix(mat, `t${tick}.b${i}.p7.hidden`);
    } else {
      const f = pose(b.variant, age, 7);
      approx(p.x, dx + f.x, 1e-5, `t${tick}.b${i}.p7.x`);
      approx(p.y, f.y, 1e-5, `t${tick}.b${i}.p7.y`);
      approx(p.z, dz + f.z, 1e-5, `t${tick}.b${i}.p7.z`);
      approxQuat(q, f.q, `t${tick}.b${i}.p7`);
    }

    // Roof slab (part 8)
    roofs.getMatrixAt(i, mat);
    mat.decompose(p, q, s);
    if (b.removed & (1 << 8)) {
      assertZeroScaleMatrix(mat, `t${tick}.b${i}.p8.hidden`);
    } else {
      const f = pose(b.variant, age, 8);
      approx(p.x, dx + f.x, 1e-5, `t${tick}.b${i}.p8.x`);
      approx(p.y, f.y, 1e-5, `t${tick}.b${i}.p8.y`);
      approx(p.z, dz + f.z, 1e-5, `t${tick}.b${i}.p8.z`);
      approxQuat(q, f.q, `t${tick}.b${i}.p8`);
    }
  }
}

function countVisibleRenderables(root: THREE.Object3D): number {
  let calls = 0;
  root.traverse((obj) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.InstancedMesh) {
      if (obj.count > 0) calls++;
    } else if (obj instanceof THREE.Mesh) {
      calls++;
    }
  });
  return calls;
}

function main(): void {
  const snaps = simulate(5308);
  const actual = SNAPSHOT_TICKS.map((tick) => ({ tick, bays: snaps.get(tick) }));
  assert.deepEqual(actual, reference, "seed 5308 snapshots must match reference");
  // 2. Host scene with host-owned resources + translated & rotated parent
  const hostScene = new THREE.Scene();
  const parent = new THREE.Group();
  parent.name = "host-site-anchor";
  parent.position.set(120.5, 4.25, -82.0);
  parent.rotation.set(0, Math.PI / 3, 0);
  hostScene.add(parent);

  // Add host-owned sibling objects that must survive dispose() untouched
  const hostGeom = new THREE.BoxGeometry(1, 1, 1);
  const hostMat = new THREE.MeshStandardMaterial({ color: 0x445566 });
  let hostGeomDisposed = false;
  let hostMatDisposed = false;
  const origGeomDispose = hostGeom.dispose.bind(hostGeom);
  const origMatDispose = hostMat.dispose.bind(hostMat);
  hostGeom.dispose = () => {
    hostGeomDisposed = true;
    origGeomDispose();
  };
  hostMat.dispose = () => {
    hostMatDisposed = true;
    origMatDispose();
  };
  const hostMarker = new THREE.Mesh(hostGeom, hostMat);
  hostMarker.name = "host-marker";
  const hostLight = new THREE.DirectionalLight(0xffffff, 1.5);
  hostLight.name = "host-sun";
  parent.add(hostMarker);
  parent.add(hostLight);

  const view = mountSalvage(parent);
  const root = parent.getObjectByName("xl-salvage-shed");
  assert.ok(root, "mountSalvage must attach xl-salvage-shed group to parent");

  // 3. Standing (tick 0)
  view.draw(snaps.get(0)!, 0);
  verifyPoses(root, snaps.get(0)!, 0);
  const stateAt0 = captureRootState(root);
  assert.equal(stateAt0.dustCount, 0, "dust must be 0 at tick 0");
  assert.equal(stateAt0.gritCount, 0, "grit must be 0 at tick 0");
  const standingCalls = countVisibleRenderables(root);
  assert.ok(standingCalls <= 20, `standing draw calls (${standingCalls}) must be <= 20`);

  // 4. All six reference ticks + dust lifecycle + draw-call budget
  let peakCalls = standingCalls;
  let stateAt105First: SnapshotState | undefined;
  for (const tick of SNAPSHOT_TICKS) {
    const bays = snaps.get(tick)!;
    view.draw(bays, tick);
    verifyPoses(root, bays, tick);
    peakCalls = Math.max(peakCalls, countVisibleRenderables(root));

    if (tick === 88 || tick === 105) {
      const s = captureRootState(root);
      assert.ok(s.dustCount > 0 && s.dustVisible, `dust must be active during collapse at tick ${tick}`);
      if (tick === 105) stateAt105First = s;
    }
    if (tick === 360) {
      const s = captureRootState(root);
      assert.equal(s.dustCount, 0, "dust must clear after settlement at tick 360");
      assert.equal(s.dustVisible, false, "dust mesh must hide after settlement");
      assert.equal(s.gritCount, 0, "grit must clear after settlement at tick 360");
    }
  }
  assert.ok(peakCalls <= 20, `peak draw calls (${peakCalls}) must be <= 20`);

  // 5. Repeated draw at one tick (pause/freeze determinism)
  view.draw(snaps.get(105)!, 105);
  const stateAt105Seek = captureRootState(root);
  view.draw(snaps.get(105)!, 105);
  const stateAt105Repeat = captureRootState(root);
  assert.deepEqual(stateAt105Seek, stateAt105First, "seek back to tick 105 must match original draw");
  assert.deepEqual(stateAt105Repeat, stateAt105Seek, "repeated draw at tick 105 must be bit-identical");

  // 6. Rewind to tick 0
  view.draw(snaps.get(0)!, 0);
  const stateAt0Rewind = captureRootState(root);
  assert.deepEqual(stateAt0Rewind, stateAt0, "rewind to tick 0 must restore exact standing state");

  // 7. Translated & rotated parent world-space transform check
  view.draw(snaps.get(105)!, 105);
  hostScene.updateMatrixWorld(true);
  const wallsInst = root.getObjectByName("salvage-walls") as THREE.InstancedMesh;
  const instMat = new THREE.Matrix4();
  wallsInst.getMatrixAt(0, instMat);
  const worldMat = new THREE.Matrix4().multiplyMatrices(wallsInst.matrixWorld, instMat);
  const worldPos = new THREE.Vector3().setFromMatrixPosition(worldMat);
  const f = pose(snaps.get(105)![0].variant, 105 - 60, 7);
  const expectedWorld = parent.localToWorld(new THREE.Vector3(f.x, f.y, f.z));
  approx(worldPos.x, expectedWorld.x, 1e-4, "world.wall0.x");
  approx(worldPos.y, expectedWorld.y, 1e-4, "world.wall0.y");
  approx(worldPos.z, expectedWorld.z, 1e-4, "world.wall0.z");

  // 8. Alternate seed check (seed 9001)
  const altSnaps = simulate(9001);
  view.draw(altSnaps.get(105)!, 105);
  verifyPoses(root, altSnaps.get(105)!, 105);

  // 9. Disposal without touching host resources (and idempotent second dispose)
  view.dispose();
  view.dispose();
  assert.equal(parent.getObjectByName("xl-salvage-shed"), undefined, "salvage root must be removed on dispose");
  assert.ok(parent.getObjectByName("host-marker") === hostMarker, "host marker must remain attached");
  assert.ok(parent.getObjectByName("host-sun") === hostLight, "host light must remain attached");
  assert.equal(hostGeomDisposed, false, "dispose() must not dispose host geometry");
  assert.equal(hostMatDisposed, false, "dispose() must not dispose host material");

  // Clean up our own test host objects
  origGeomDispose();
  origMatDispose();

  console.log(
    JSON.stringify(
      {
        status: "PASS",
        seed: 5308,
        altSeed: 9001,
        ticksVerified: SNAPSHOT_TICKS,
        standingDrawCalls: standingCalls,
        peakDrawCalls: peakCalls,
        dustAt105: stateAt105First!.dustCount,
        gritAt105: stateAt105First!.gritCount,
      },
      null,
      2
    )
  );
}

main();
