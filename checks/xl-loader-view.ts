import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { mountLoader } from "../station9/loader-view";

/** Computes an accurate bounding box across all visible Meshes and InstancedMeshes under root. */
function computeVisibleBounds(root: THREE.Object3D): THREE.Box3 {
  // Include ancestors for a bucket-only check. Rotating the local bounding
  // box would measure empty corners, especially on a rolling tire.
  root.updateWorldMatrix(true,true);
  const box=new THREE.Box3(),vertex=new THREE.Vector3(),local=new THREE.Matrix4(),world=new THREE.Matrix4();
  root.traverseVisible(o=>{
    if(!(o instanceof THREE.Mesh))return;
    const positions=o.geometry.getAttribute("position");
    for(let i=0;i<(o instanceof THREE.InstancedMesh?o.count:1);i++){
      if(o instanceof THREE.InstancedMesh)o.getMatrixAt(i,local);else local.identity();
      world.multiplyMatrices(o.matrixWorld,local);
      for(let j=0;j<positions.count;j++)box.expandByPoint(vertex.fromBufferAttribute(positions,j).applyMatrix4(world));
    }
  });

  return box;
}

/** Captures a flat numeric snapshot of all object world matrices + instanced matrices for exact repeatability checks. */
function snapshotTransforms(root: THREE.Object3D): number[] {
  root.updateMatrixWorld(true);
  const out: number[] = [];
  const mat = new THREE.Matrix4();
  root.traverse((obj) => {
    out.push(obj.visible ? 1 : 0);
    for (let i = 0; i < 16; i++) out.push(obj.matrixWorld.elements[i]);
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      const im = obj as THREE.InstancedMesh;
      for (let idx = 0; idx < im.count; idx++) {
        im.getMatrixAt(idx, mat);
        for (let i = 0; i < 16; i++) out.push(mat.elements[i]);
      }
    }
  });
  return out;
}

describe("station9/loader-view (N34-N37)", () => {
  it("mounts cleanly without mutating parent identity and stays within draw-call budget", () => {
    const parent = new THREE.Group();
    const view = mountLoader(parent);

    assert.equal(parent.children.length, 1);
    assert.deepEqual(parent.position.toArray(), [0, 0, 0]);
    assert.deepEqual(parent.quaternion.toArray(), [0, 0, 0, 1]);
    assert.deepEqual(parent.scale.toArray(), [1, 1, 1]);

    let drawCalls = 0;
    parent.traverse((o) => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.InstancedMesh).isInstancedMesh) {
        drawCalls++;
      }
    });
    assert.ok(drawCalls > 0 && drawCalls <= 16, `expected <= 16 draw calls, got ${drawCalls}`);

    view.dispose();
  });

  it("produces repeatable, rewindable transforms with no internal clock drift", () => {
    const parent = new THREE.Group();
    const view = mountLoader(parent);

    const poseA = { distanceM: 4.2, steerDeg: 18, lift: 0.25, curl: 0.4, loaded: true };
    const poseB = { distanceM: -9.7, steerDeg: -24, lift: 0.9, curl: 0.85, loaded: false };

    view.draw(poseA);
    const snapA1 = snapshotTransforms(parent);

    // Duplicate draw must be identical
    view.draw(poseA);
    const snapA2 = snapshotTransforms(parent);
    assert.deepEqual(snapA2, snapA1);

    // Move to B, then rewind back to A
    view.draw(poseB);
    const snapB = snapshotTransforms(parent);
    assert.notDeepEqual(snapB, snapA1);

    view.draw(poseA);
    const snapA3 = snapshotTransforms(parent);
    assert.deepEqual(snapA3, snapA1);

    view.dispose();
  });

  it("rolls wheels by distanceM / 0.47 and steers front wheels left on positive steerDeg", () => {
    const parent = new THREE.Group();
    const view = mountLoader(parent);

    const tires = parent.getObjectByName("loader-tires") as THREE.InstancedMesh;
    assert.ok(tires && tires.isInstancedMesh, "expected instanced tires mesh");
    assert.equal(tires.count, 4);

    // Check axle & wheel centre placement at neutral
    view.draw({ distanceM: 0, steerDeg: 0, lift: 0, curl: 0, loaded: false });
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();

    const expectedCenters: Array<[number, number, number]> = [
      [0, 0.47, -1.03],
      [0, 0.47, 1.03],
      [3.07, 0.47, -1.03],
      [3.07, 0.47, 1.03],
    ];
    for (let i = 0; i < 4; i++) {
      tires.getMatrixAt(i, m);
      m.decompose(pos, quat, scl);
      assert.ok(Math.abs(pos.x - expectedCenters[i][0]) < 1e-5);
      assert.ok(Math.abs(pos.y - expectedCenters[i][1]) < 1e-5);
      assert.ok(Math.abs(pos.z - expectedCenters[i][2]) < 1e-5);
    }

    // Roll forward by quarter-turn: distanceM = 0.47 * (pi / 2) => -pi/2 around Z
    const quarterTurnM = 0.47 * (Math.PI / 2);
    view.draw({ distanceM: quarterTurnM, steerDeg: 25, lift: 0, curl: 0, loaded: false });

    // Rear wheel (index 0): unsteered, top (+Y) rotated toward +X
    tires.getMatrixAt(0, m);
    m.decompose(pos, quat, scl);
    const rearTop = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
    assert.ok(rearTop.x > 0.99, `expected rear wheel top to roll forward (+X), got ${rearTop.x}`);
    assert.ok(Math.abs(rearTop.z) < 1e-5, "rear wheel must not steer");

    // Front wheel (index 2): steered left (+Y rotation moves +X toward -Z)
    tires.getMatrixAt(2, m);
    m.decompose(pos, quat, scl);
    const frontAxisZ = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    // Rotating +Z by +25 deg around +Y gives (+sin(25°), 0, +cos(25°))
    assert.ok(frontAxisZ.x > 0.4, `expected positive steerDeg to turn front wheel left, got axis.x=${frontAxisZ.x}`);

    view.dispose();
  });

  it("aligns bucket lip at x=4.76, z=±0.92 at pickup and raises cleanly with lift and curl", () => {
    const parent = new THREE.Group();
    const view = mountLoader(parent);

    view.draw({ distanceM: 0, steerDeg: 0, lift: 0, curl: 0, loaded: false });
    const bucket = parent.getObjectByName("loader-bucket") as THREE.Mesh;
    assert.ok(bucket, "expected loader-bucket mesh");

    const pickupBox = computeVisibleBounds(bucket);
    assert.ok(Math.abs(pickupBox.max.x - 4.76) < 0.02, `expected pickup lip near 4.76, got ${pickupBox.max.x}`);
    assert.ok(Math.abs(pickupBox.min.z + 0.92) < 0.01, `expected bucket min.z near -0.92, got ${pickupBox.min.z}`);
    assert.ok(Math.abs(pickupBox.max.z - 0.92) < 0.01, `expected bucket max.z near +0.92, got ${pickupBox.max.z}`);
    assert.ok(pickupBox.min.y >= 0 && pickupBox.min.y <= 0.06, `expected low grade pickup, got min.y=${pickupBox.min.y}`);

    // Raised & curled pose
    view.draw({ distanceM: 0, steerDeg: 0, lift: 1, curl: 1, loaded: true });
    const raisedBox = computeVisibleBounds(bucket);
    assert.ok(raisedBox.min.y - pickupBox.min.y > 1.0, "expected lift=1 to raise bucket > 1.0 m");
    assert.ok(raisedBox.max.x <= 4.76 + 1e-3, `raised bucket max.x ${raisedBox.max.x} exceeded 4.76`);
    assert.ok(raisedBox.max.y <= 2.45 + 1e-3, `raised bucket max.y ${raisedBox.max.y} exceeded 2.45`);

    view.dispose();
  });

  it("suppresses rubble load when loaded=false and shows it when loaded=true", () => {
    const parent = new THREE.Group();
    const view = mountLoader(parent);

    const rubble = parent.getObjectByName("loader-rubble-load");
    assert.ok(rubble, "expected loader-rubble-load mesh");

    view.draw({ distanceM: 0, steerDeg: 0, lift: 0, curl: 0, loaded: false });
    assert.equal(rubble.visible, false);

    view.draw({ distanceM: 1, steerDeg: 0, lift: 0.5, curl: 0.8, loaded: true });
    assert.equal(rubble.visible, true);

    view.draw({ distanceM: 2, steerDeg: 0, lift: 0.5, curl: 0.8, loaded: false });
    assert.equal(rubble.visible, false);

    view.dispose();
  });

  it("keeps full vehicle + raised loaded bucket strictly within chassis & ceiling bounds", () => {
    const parent = new THREE.Group();
    const view = mountLoader(parent);

    const poses = [
      { distanceM: 0, steerDeg: 0, lift: 0, curl: 0, loaded: false },
      { distanceM: 3.5, steerDeg: 0, lift: 0, curl: 0, loaded: true },
      { distanceM: 3.5, steerDeg: 0, lift: 0.5, curl: 0.5, loaded: true },
      { distanceM: 7.2, steerDeg: 0, lift: 1, curl: 0, loaded: true },
      { distanceM: 7.2, steerDeg: 0, lift: 1, curl: 1, loaded: true },
    ];

    for (const p of poses) {
      view.draw(p);
      const b = computeVisibleBounds(parent);
      assert.ok(b.min.x >= -1.38, `min.x ${b.min.x} < -1.37 for ${JSON.stringify(p)}`);
      assert.ok(b.max.x <= 4.77, `max.x ${b.max.x} > 4.76 for ${JSON.stringify(p)}`);
      assert.ok(b.min.y >= -0.01, `min.y ${b.min.y} < 0 for ${JSON.stringify(p)}`);
      assert.ok(b.max.y <= 2.46, `max.y ${b.max.y} > 2.45 for ${JSON.stringify(p)}`);
      assert.ok(b.min.z >= -1.19, `min.z ${b.min.z} < -1.18 for ${JSON.stringify(p)}`);
      assert.ok(b.max.z <= 1.19, `max.z ${b.max.z} > 1.18 for ${JSON.stringify(p)}`);
    }

    view.dispose();
  });

  it("disposes cleanly, detaches from parent, and tolerates repeat calls", () => {
    const parent = new THREE.Group();
    const view = mountLoader(parent);

    assert.equal(parent.children.length, 1);
    view.dispose();
    assert.equal(parent.children.length, 0);

    // Idempotent dispose and safe post-dispose draw
    assert.doesNotThrow(() => {
      view.dispose();
      view.draw({ distanceM: 5, steerDeg: 10, lift: 0.5, curl: 0.5, loaded: true });
    });
    assert.equal(parent.children.length, 0);
  });
});
