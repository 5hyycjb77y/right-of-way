import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { mountImpact, type ImpactEvent } from "../station9/impact-fx";

function snapshotImpact(root: THREE.Object3D): number[] {
  const out: number[] = [];
  const m = new THREE.Matrix4();
  root.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      const im = obj as THREE.InstancedMesh;
      out.push(im.visible ? 1 : 0, im.count);
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        for (let k = 0; k < 16; k++) out.push(m.elements[k]);
      }
    }
  });
  return out;
}

describe("station9/impact (N38-N39)", () => {
  it("stays within 6 draw calls, starts empty, and clears cleanly on empty events", () => {
    const parent = new THREE.Group();
    const fx = mountImpact(parent);

    let meshCount = 0;
    parent.traverse((o) => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.InstancedMesh).isInstancedMesh) {
        meshCount++;
      }
    });
    assert.ok(meshCount > 0 && meshCount <= 6, `expected <= 6 draw calls, got ${meshCount}`);

    const sparks = parent.getObjectByName("impact-snap-sparks") as THREE.InstancedMesh;
    const rings = parent.getObjectByName("impact-slam-rings") as THREE.InstancedMesh;
    const grit = parent.getObjectByName("impact-grit-and-dust") as THREE.InstancedMesh;

    assert.equal(sparks.count, 0);
    assert.equal(rings.count, 0);
    assert.equal(grit.count, 0);

    // Emit all four event kinds
    const events: ImpactEvent[] = [
      { id: 1, x: 2, y: 1.5, z: 0, age: 5, kind: "snap" },
      { id: 2, x: 4, y: 0, z: -1, age: 8, kind: "slam" },
      { id: 3, x: 5, y: 0.2, z: 0.5, age: 6, kind: "scoop" },
      { id: 4, x: 8, y: 0.1, z: 2, age: 10, kind: "dump" },
    ];
    fx.draw(events);

    assert.ok(sparks.count > 0 && sparks.visible, "snap should emit sparks");
    assert.ok(rings.count > 0 && rings.visible, "slam/dump should emit ground dust rings");
    assert.ok(grit.count > 0 && grit.visible, "slam/scoop/dump should emit grit and dust");

    // Empty draw must clear everything
    fx.draw([]);
    assert.equal(sparks.count, 0);
    assert.equal(sparks.visible, false);
    assert.equal(rings.count, 0);
    assert.equal(rings.visible, false);
    assert.equal(grit.count, 0);
    assert.equal(grit.visible, false);

    // Expired or negative ages must also produce empty output
    fx.draw([
      { id: 9, x: 0, y: 0, z: 0, age: -2, kind: "snap" },
      { id: 10, x: 0, y: 0, z: 0, age: 120, kind: "slam" },
    ]);
    assert.equal(sparks.count, 0);
    assert.equal(rings.count, 0);
    assert.equal(grit.count, 0);

    fx.dispose();
  });

  it("is bit-for-bit identical across duplicate draw calls", () => {
    const parent = new THREE.Group();
    const fx = mountImpact(parent);

    const frame: ImpactEvent[] = [
      { id: 11, x: 1.2, y: 1.8, z: -0.4, age: 4, kind: "snap" },
      { id: 12, x: -2.5, y: 0, z: 1.1, age: 11, kind: "slam" },
      { id: 13, x: 3.1, y: 0.1, z: 0.2, age: 7, kind: "scoop" },
    ];

    fx.draw(frame);
    const snap1 = snapshotImpact(parent);

    fx.draw(frame);
    const snap2 = snapshotImpact(parent);

    assert.deepEqual(snap2, snap1);
    fx.dispose();
  });

  it("rewinds cleanly when seeking event age backwards", () => {
    const parent = new THREE.Group();
    const fx = mountImpact(parent);

    const early: ImpactEvent[] = [
      { id: 42, x: 0, y: 1.2, z: 0, age: 6, kind: "snap" },
      { id: 43, x: 3, y: 0, z: 1, age: 6, kind: "slam" },
      { id: 44, x: -1, y: 0.2, z: -2, age: 6, kind: "dump" },
    ];
    const later: ImpactEvent[] = early.map((e) => ({ ...e, age: 20 }));

    fx.draw(early);
    const earlySnap1 = snapshotImpact(parent);

    fx.draw(later);
    const laterSnap = snapshotImpact(parent);
    assert.notDeepEqual(laterSnap, earlySnap1);

    // Seek backwards to early
    fx.draw(early);
    const earlySnap2 = snapshotImpact(parent);
    assert.deepEqual(earlySnap2, earlySnap1);

    fx.dispose();
  });

  it("disposes cleanly, detaches from parent, and ignores post-dispose draws", () => {
    const parent = new THREE.Group();
    const fx = mountImpact(parent);

    assert.equal(parent.children.length, 1);
    fx.dispose();
    assert.equal(parent.children.length, 0);

    assert.doesNotThrow(() => {
      fx.dispose();
      fx.draw([{ id: 1, x: 0, y: 1, z: 0, age: 3, kind: "snap" }]);
    });
    assert.equal(parent.children.length, 0);
  });
});
