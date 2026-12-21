// N48 · Unit tests for Three.js scatter view (node:test)
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createScatter, type Prop } from "../station9/scatter";
import { mountScatter } from "../station9/scatter-view";

function collectInstancedMeshes(root: THREE.Object3D): THREE.InstancedMesh[] {
  const meshes: THREE.InstancedMesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      meshes.push(obj as THREE.InstancedMesh);
    }
  });
  return meshes;
}

function snapshotMeshState(meshes: readonly THREE.InstancedMesh[]): {
  name: string;
  count: number;
  visible: boolean;
  matrices: number[][];
}[] {
  const m = new THREE.Matrix4();
  return meshes.map((mesh) => {
    const matrices: number[][] = [];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      matrices.push(Array.from(m.elements));
    }
    return {
      name: mesh.name,
      count: mesh.count,
      visible: mesh.visible,
      matrices,
    };
  });
}

describe("scatter view (N46–N48)", () => {
  it("mounts <= 6 instanced draw calls and maps (east, up, -north) poses accurately", () => {
    const parent = new THREE.Group();
    const view = mountScatter(parent);

    const meshes = collectInstancedMeshes(parent);
    assert.ok(meshes.length > 0 && meshes.length <= 6, `draw calls=${meshes.length} <= 6`);

    const props: Prop[] = [
      { id: 1, kind: "cone", east: 209, north: 58, up: 0.38, yaw: 0.4, roll: 0.1, pitch: 0.2, resting: false },
      { id: 2, kind: "drum", east: 242, north: 81, up: 0.44, yaw: 1.2, roll: -0.2, pitch: 0.3, resting: false },
      { id: 3, kind: "pallet", east: 220, north: 115, up: 0.08, yaw: -0.5, roll: 0, pitch: 0, resting: true },
    ];

    view.draw(props);

    const coneBody = meshes.find((m) => m.name === "scatter-cone-body")!;
    const coneFoot = meshes.find((m) => m.name === "scatter-cone-foot")!;
    const drumMesh = meshes.find((m) => m.name === "scatter-drum")!;
    const palletMesh = meshes.find((m) => m.name === "scatter-pallet")!;

    assert.equal(coneBody.count, 1);
    assert.equal(coneFoot.count, 1);
    assert.equal(drumMesh.count, 1);
    assert.equal(palletMesh.count, 1);

    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const expectedQuat = new THREE.Quaternion();

    // Verify cone pose mapping
    coneBody.getMatrixAt(0, mat);
    mat.decompose(pos, quat, scale);
    assert.ok(Math.abs(pos.x - 209) < 1e-5);
    assert.ok(Math.abs(pos.y - 0.38) < 1e-5);
    assert.ok(Math.abs(pos.z - -58) < 1e-5);

    expectedQuat.setFromEuler(new THREE.Euler(0.2, 0.4, 0.1, "YXZ"));
    assert.ok(Math.abs(Math.abs(quat.dot(expectedQuat)) - 1) < 1e-5);

    // Cone foot shares exact matrix with cone body
    const footMat = new THREE.Matrix4();
    coneFoot.getMatrixAt(0, footMat);
    assert.deepEqual(Array.from(footMat.elements), Array.from(mat.elements));

    // Verify drum position
    drumMesh.getMatrixAt(0, mat);
    mat.decompose(pos, quat, scale);
    assert.ok(Math.abs(pos.x - 242) < 1e-5);
    assert.ok(Math.abs(pos.y - 0.44) < 1e-5);
    assert.ok(Math.abs(pos.z - -81) < 1e-5);

    // Verify pallet position
    palletMesh.getMatrixAt(0, mat);
    mat.decompose(pos, quat, scale);
    assert.ok(Math.abs(pos.x - 220) < 1e-5);
    assert.ok(Math.abs(pos.y - 0.08) < 1e-5);
    assert.ok(Math.abs(pos.z - -115) < 1e-5);

    view.dispose();
  });

  it("supports stable rewinds across forward steps and reset snapshots", () => {
    const parent = new THREE.Group();
    const view = mountScatter(parent);
    const meshes = collectInstancedMeshes(parent);

    const sim = createScatter(42);
    const snapA = sim.snapshot();
    view.draw(snapA);
    const stateA1 = snapshotMeshState(meshes);

    // Advance simulation with a rig sweep
    sim.step([{ id: 1, from: [204, 58], to: [214, 58], radius: 1.6 }]);
    for (let t = 0; t < 20; t++) sim.step([]);
    const snapB = sim.snapshot();
    view.draw(snapB);
    const stateB = snapshotMeshState(meshes);

    assert.notDeepEqual(stateB, stateA1, "moved props change rendered matrices");

    // Rewind by drawing snapA again (and also after sim.reset(42))
    view.draw(snapA);
    const stateA2 = snapshotMeshState(meshes);
    assert.deepEqual(stateA2, stateA1, "rewinding restores exact matrices");

    sim.reset(42);
    view.draw(sim.snapshot());
    const stateA3 = snapshotMeshState(meshes);
    assert.deepEqual(stateA3, stateA1, "reset snapshot renders identically");

    view.dispose();
  });

  it("handles empty prop arrays cleanly and recovers on subsequent draw", () => {
    const parent = new THREE.Group();
    const view = mountScatter(parent);
    const meshes = collectInstancedMeshes(parent);

    const sim = createScatter(7);
    view.draw(sim.snapshot());
    assert.ok(meshes.some((m) => m.count > 0 && m.visible));

    view.draw([]);
    for (const m of meshes) {
      assert.equal(m.count, 0, `${m.name} count is 0 on empty draw`);
      assert.equal(m.visible, false, `${m.name} hidden on empty draw`);
    }

    view.draw(sim.snapshot());
    assert.ok(meshes.every((m) => m.count > 0 && m.visible));

    view.dispose();
  });

  it("respects a translated parent without mutating parent position", () => {
    const parent = new THREE.Group();
    parent.position.set(12.5, -3.0, 44.0);
    const view = mountScatter(parent);

    const prop: Prop = {
      id: 5,
      kind: "drum",
      east: 210,
      north: 60,
      up: 0.44,
      yaw: 0,
      roll: 0,
      pitch: 0,
      resting: true,
    };

    view.draw([prop]);
    parent.updateMatrixWorld(true);

    // Parent translation must not be mutated
    assert.equal(parent.position.x, 12.5);
    assert.equal(parent.position.y, -3.0);
    assert.equal(parent.position.z, 44.0);

    const drumMesh = collectInstancedMeshes(parent).find(
      (m) => m.name === "scatter-drum"
    )!;
    const localMat = new THREE.Matrix4();
    drumMesh.getMatrixAt(0, localMat);

    const worldMat = new THREE.Matrix4().multiplyMatrices(
      drumMesh.matrixWorld,
      localMat
    );
    const worldPos = new THREE.Vector3().setFromMatrixPosition(worldMat);

    assert.ok(Math.abs(worldPos.x - (210 + 12.5)) < 1e-5);
    assert.ok(Math.abs(worldPos.y - (0.44 - 3.0)) < 1e-5);
    assert.ok(Math.abs(worldPos.z - (-60 + 44.0)) < 1e-5);

    view.dispose();
  });

  it("disposes cleanly, detaches from parent, and ignores post-dispose calls", () => {
    const parent = new THREE.Group();
    const view = mountScatter(parent);
    assert.equal(parent.children.length, 1);

    const meshes = collectInstancedMeshes(parent);
    const disposedGeoms = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    for (const m of meshes) {
      const origGeomDispose = m.geometry.dispose.bind(m.geometry);
      m.geometry.dispose = () => {
        disposedGeoms.add(m.geometry);
        origGeomDispose();
      };
      const mat = m.material as THREE.Material;
      const origMatDispose = mat.dispose.bind(mat);
      mat.dispose = () => {
        disposedMats.add(mat);
        origMatDispose();
      };
    }

    view.dispose();
    assert.equal(parent.children.length, 0, "root detached from parent");
    assert.equal(disposedGeoms.size, meshes.length, "all geometries disposed");
    assert.equal(disposedMats.size, meshes.length, "all materials disposed");

    // Idempotent second dispose & safe post-dispose draw
    assert.doesNotThrow(() => view.dispose());
    assert.doesNotThrow(() => view.draw([]));
    assert.equal(parent.children.length, 0, "post-dispose draw does not re-attach");
  });
});
