import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { mountRamp } from "../station9/ramp-view";
import type { RampSample, RampSurvey, RampWitness, RoofRunPose } from "../station9/ramp-contract";

function makeStandardSurvey(): RampSurvey {
  const south: RampSample[] = [];
  const north: RampSample[] = [];
  const southFoot: RampSample[] = [];
  const northFoot: RampSample[] = [];

  for (let i = 0; i <= 64; i++) {
    const s = i * 0.5;
    const east = 268 - s;
    const up = 6.72 * (s / 32) * (s / 32);
    const run = 2 * up;
    south.push({ east, north: 93.5, up, stationM: s });
    north.push({ east, north: 98.5, up, stationM: s });
    southFoot.push({ east, north: 93.5 - run, up: 0, stationM: s });
    northFoot.push({ east, north: 98.5 + run, up: 0, stationM: s });
  }

  return { south, north, southFoot, northFoot };
}

function makeControlLowSlopeSurvey(): RampSurvey {
  const south: RampSample[] = [];
  const north: RampSample[] = [];
  const southFoot: RampSample[] = [];
  const northFoot: RampSample[] = [];

  for (let i = 0; i <= 40; i++) {
    const s = i * 0.5;
    const east = 120 - s;
    const up = 0.04 * s; // 4% normal graded road control
    const run = 2 * up;
    south.push({ east, north: 47.5, up, stationM: s });
    north.push({ east, north: 52.5, up, stationM: s });
    southFoot.push({ east, north: 47.5 - run, up: 0, stationM: s });
    northFoot.push({ east, north: 52.5 + run, up: 0, stationM: s });
  }

  return { south, north, southFoot, northFoot };
}

function makePose(overrides: Partial<RoofRunPose> = {}): RoofRunPose {
  return {
    tick: 60,
    east: 252,
    north: 96,
    up: 1.68,
    heading: Math.PI,
    pitch: 0.21,
    roll: 0,
    speedMps: 8.96,
    phase: "ramp",
    ...overrides,
  };
}

function makeWitness(overrides: Partial<RampWitness> = {}): RampWitness {
  return {
    tick: 120,
    feature: "ramp-lip-clearance",
    stationM: 32,
    east: 236,
    north: 96,
    up: 6.72,
    measured: 0.04,
    limit: 0.05,
    units: "m",
    reason: "underbody-margin",
    source: "synthetic-fixture",
    ...overrides,
  };
}

function getMeshes(parent: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  parent.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshes.push(obj);
    }
  });
  return meshes;
}

function findMesh(parent: THREE.Object3D, name: string): THREE.Mesh {
  const obj = parent.getObjectByName(name);
  assert.ok(obj instanceof THREE.Mesh, `expected mesh named ${name}`);
  return obj;
}

function expectedFixtureHeightAtEast(east: number): number {
  const s = 268 - east;
  const i0 = Math.max(0, Math.min(63, Math.floor(s / 0.5)));
  const s0 = i0 * 0.5;
  const s1 = s0 + 0.5;
  const u = (s - s0) / 0.5;
  const h0 = 6.72 * (s0 / 32) * (s0 / 32);
  const h1 = 6.72 * (s1 / 32) * (s1 / 32);
  return h0 + (h1 - h0) * u;
}

test("world mapping, extents, closed west face, and open gap", () => {
  const parent = new THREE.Group();
  const survey = makeStandardSurvey();
  const mounted = mountRamp(parent, survey);

  const earth = findMesh(parent, "ramp-earth-shoulders");
  const deck = findMesh(parent, "ramp-deck-surface");
  const steel = findMesh(parent, "ramp-steel-strips");

  const fullBox = new THREE.Box3();
  for (const mesh of [earth, deck, steel]) {
    mesh.geometry.computeBoundingBox();
    assert.ok(mesh.geometry.boundingBox, `${mesh.name} has boundingBox`);
    fullBox.union(mesh.geometry.boundingBox);
  }

  // XL (E, N, U) -> Three (E, U, -N)
  // East: toe=268, lip=236 -> X in [236, 268], strictly open gap west of 236
  assert.ok(Math.abs(fullBox.min.x - 236.0) < 1e-4, `min.x=${fullBox.min.x}`);
  assert.ok(Math.abs(fullBox.max.x - 268.0) < 1e-4, `max.x=${fullBox.max.x}`);
  // Up: [0, 6.72]
  assert.ok(Math.abs(fullBox.min.y - 0.0) < 1e-4, `min.y=${fullBox.min.y}`);
  assert.ok(Math.abs(fullBox.max.y - 6.72) < 1e-4, `max.y=${fullBox.max.y}`);
  // North: southFoot at lip = 93.5 - 13.44 = 80.06 -> Z = -80.06
  //        northFoot at lip = 98.5 + 13.44 = 111.94 -> Z = -111.94
  assert.ok(Math.abs(fullBox.min.z - -111.94) < 1e-3, `min.z=${fullBox.min.z}`);
  assert.ok(Math.abs(fullBox.max.z - -80.06) < 1e-3, `max.z=${fullBox.max.z}`);

  // Deck usable width N=93.5..98.5 -> Z in [-98.5, -93.5]
  assert.ok(Math.abs(deck.geometry.boundingBox!.min.z - -98.5) < 1e-4);
  assert.ok(Math.abs(deck.geometry.boundingBox!.max.z - -93.5) < 1e-4);

  // Verify closed west face at X=236 with westward normals
  const pos = earth.geometry.getAttribute("position") as THREE.BufferAttribute;
  const norm = earth.geometry.getAttribute("normal") as THREE.BufferAttribute;
  let westFaceVerts = 0;
  let westMinY = Infinity;
  let westMaxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getX(i) - 236.0) < 1e-4 && norm.getX(i) < -0.9) {
      westFaceVerts++;
      const y = pos.getY(i);
      if (y < westMinY) westMinY = y;
      if (y > westMaxY) westMaxY = y;
    }
  }
  assert.ok(westFaceVerts >= 6, `expected west face vertices, got ${westFaceVerts}`);
  assert.ok(Math.abs(westMinY - 0) < 1e-4);
  assert.ok(Math.abs(westMaxY - 6.72) < 1e-4);

  mounted.dispose();
});

test("tyre bands cover rear and front tracks and sit flush on survey surface", () => {
  const parent = new THREE.Group();
  const mounted = mountRamp(parent, makeStandardSurvey());
  const steel = findMesh(parent, "ramp-steel-strips");

  const pos = steel.geometry.getAttribute("position") as THREE.BufferAttribute;
  assert.ok(pos.count > 0);

  let minX = Infinity;
  let maxX = -Infinity;
  let southBandMinZ = Infinity;
  let southBandMaxZ = -Infinity;
  let northBandMinZ = Infinity;
  let northBandMaxZ = -Infinity;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;

    // Flush with surveyed height (zero vertical offset, zero detached geometry)
    const expectedY = expectedFixtureHeightAtEast(x);
    assert.ok(
      Math.abs(y - expectedY) < 1e-4,
      `steel vertex at x=${x} has y=${y}, expected ${expectedY}`,
    );

    if (z > -96.0) {
      if (z < southBandMinZ) southBandMinZ = z;
      if (z > southBandMaxZ) southBandMaxZ = z;
    } else {
      if (z < northBandMinZ) northBandMinZ = z;
      if (z > northBandMaxZ) northBandMaxZ = z;
    }
  }

  // Runs toe to lip
  assert.ok(Math.abs(minX - 236.0) < 1e-4);
  assert.ok(Math.abs(maxX - 268.0) < 1e-4);

  // Rear track half-width 0.83 m (Z=-95.17, -96.83) and front 0.90 m (Z=-95.10, -96.90)
  assert.ok(southBandMinZ <= -95.17 && southBandMaxZ >= -95.10);
  assert.ok(northBandMinZ <= -96.90 && northBandMaxZ >= -96.83);

  mounted.dispose();
});

test("surface heights come strictly from survey, never an alternate generator", () => {
  // 1. Standard fixture deck height conformance
  const parent = new THREE.Group();
  const mounted = mountRamp(parent, makeStandardSurvey());
  const deck = findMesh(parent, "ramp-deck-surface");
  const pos = deck.geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const expectedY = expectedFixtureHeightAtEast(x);
    assert.ok(Math.abs(y - expectedY) < 1e-4, `deck height mismatch at x=${x}`);
  }
  mounted.dispose();

  // 2. Normal 4% graded road control survey (max height 0.80 m, X in [100, 120])
  const ctrlParent = new THREE.Group();
  const ctrlMounted = mountRamp(ctrlParent, makeControlLowSlopeSurvey());
  const ctrlDeck = findMesh(ctrlParent, "ramp-deck-surface");
  ctrlDeck.geometry.computeBoundingBox();
  assert.ok(Math.abs(ctrlDeck.geometry.boundingBox!.max.y - 0.80) < 1e-4);
  assert.ok(Math.abs(ctrlDeck.geometry.boundingBox!.min.x - 100.0) < 1e-4);
  assert.ok(Math.abs(ctrlDeck.geometry.boundingBox!.max.x - 120.0) < 1e-4);
  ctrlMounted.dispose();

  // 3. Empty/missing survey builds no synthetic ramp meshes
  const emptyParent = new THREE.Group();
  const emptyMounted = mountRamp(emptyParent, {
    south: [],
    north: [],
    southFoot: [],
    northFoot: [],
  });
  assert.equal(emptyParent.getObjectByName("ramp-deck-surface"), undefined);
  assert.equal(emptyParent.getObjectByName("ramp-steel-strips"), undefined);
  emptyMounted.draw(makePose({ phase: "air", east: 234.7, up: 7.0 }));
  assert.equal(findMesh(emptyParent, "ramp-air-shadow").visible, false);
  emptyMounted.dispose();

  // 4. Missing station in middle does not interpolate across unknown coverage
  const gappedSurvey = makeStandardSurvey();
  gappedSurvey.south[32] = { east: Number.NaN, north: 93.5, up: Number.NaN, stationM: 16 };
  const gapParent = new THREE.Group();
  const gapMounted = mountRamp(gapParent, gappedSurvey);
  const gapDeck = findMesh(gapParent, "ramp-deck-surface");
  const gapPos = gapDeck.geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < gapPos.count; i += 3) {
    const minTriX = Math.min(gapPos.getX(i), gapPos.getX(i + 1), gapPos.getX(i + 2));
    const maxTriX = Math.max(gapPos.getX(i), gapPos.getX(i + 1), gapPos.getX(i + 2));
    assert.ok(
      !(minTriX < 252.0 && maxTriX > 252.0),
      `triangle bridged missing station at E=252 (${minTriX}..${maxTriX})`,
    );
  }
  gapMounted.dispose();
});

test("finite unit normals and upward orientation on top surface", () => {
  const parent = new THREE.Group();
  const mounted = mountRamp(parent, makeStandardSurvey());

  for (const mesh of getMeshes(parent)) {
    const norm = mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
    assert.ok(norm, `${mesh.name} has normal attribute`);
    for (let i = 0; i < norm.count; i++) {
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);
      assert.ok(Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz));
      const len = Math.hypot(nx, ny, nz);
      assert.ok(Math.abs(len - 1) < 1e-3, `${mesh.name} normal length ${len}`);
      if (mesh.name === "ramp-deck-surface" || mesh.name === "ramp-steel-strips") {
        assert.ok(ny > 0.8, `${mesh.name} normal must point upward, got ny=${ny}`);
      }
    }
  }

  mounted.dispose();
});

test("airborne ground shadow cue respects receivers and hides when ambiguous", () => {
  const parent = new THREE.Group();
  const mounted = mountRamp(parent, makeStandardSurvey());
  const shadow = findMesh(parent, "ramp-air-shadow");

  // Hidden on ground / ramp / roof phases
  mounted.draw(makePose({ phase: "ramp", east: 250, up: 3.0 }));
  assert.equal(shadow.visible, false);
  mounted.draw(makePose({ phase: "roof", east: 225, up: 6.475 }));
  assert.equal(shadow.visible, false);

  // Visible in open 2.5 m gap on ground plane (U=0)
  mounted.draw(makePose({ phase: "air", east: 234.6, north: 96, up: 7.2 }));
  assert.equal(shadow.visible, true);
  assert.ok(Math.abs(shadow.position.x - 234.6) < 1e-4);
  assert.ok(Math.abs(shadow.position.y - 0.03) < 0.02);
  assert.ok(Math.abs(shadow.position.z - -96.0) < 1e-4);

  // Visible over ramp deck interior on the ramp plane (NOT Y=0)
  const expectedRampY = expectedFixtureHeightAtEast(248.0);
  mounted.draw(makePose({ phase: "air", east: 248.0, north: 96, up: expectedRampY + 2.5 }));
  assert.equal(shadow.visible, true);
  assert.ok(Math.abs(shadow.position.y - expectedRampY) < 0.08);

  // Hidden over ambiguous roof/shed zone (E=213.5..233.5, N=93..99)
  mounted.draw(makePose({ phase: "air", east: 225.0, north: 96, up: 8.0 }));
  assert.equal(shadow.visible, false);

  // Hidden over lip breakline transition (split receiver)
  mounted.draw(makePose({ phase: "air", east: 236.0, north: 96, up: 7.5 }));
  assert.equal(shadow.visible, false);

  // Hidden if pose is below receiver
  mounted.draw(makePose({ phase: "air", east: 234.6, north: 96, up: -0.5 }));
  assert.equal(shadow.visible, false);

  mounted.dispose();
});

test("witness ring, parent translations, deterministic rewinds, and null clear", () => {
  const parent = new THREE.Group();
  parent.position.set(10, 2, -5);
  const mounted = mountRamp(parent, makeStandardSurvey());
  const shadow = findMesh(parent, "ramp-air-shadow");
  const ring = findMesh(parent, "ramp-witness-ring");

  assert.equal(ring.visible, false);

  const poseA = makePose({ tick: 40, phase: "air", east: 234.6, north: 96, up: 7.1 });
  const poseB = makePose({ tick: 120, phase: "air", east: 248.0, north: 96, up: 6.0 });
  const witness = makeWitness();

  // Draw poseA freshly and snapshot state
  mounted.draw(poseA);
  const snapPos = shadow.position.clone();
  const snapQuat = shadow.quaternion.clone();
  const snapScale = shadow.scale.clone();
  const snapOpacity = (shadow.material as THREE.MeshBasicMaterial).opacity;

  // Advance to poseB + witness
  mounted.draw(poseB, witness);
  assert.equal(ring.visible, true);
  parent.updateMatrixWorld(true);
  const worldRingPos = new THREE.Vector3();
  ring.getWorldPosition(worldRingPos);
  // Local (236, 6.72 + 0.035, -96) + parent (10, 2, -5)
  assert.ok(Math.abs(worldRingPos.x - 246.0) < 1e-4);
  assert.ok(Math.abs(worldRingPos.y - (6.72 + 0.035 + 2.0)) < 1e-4);
  assert.ok(Math.abs(worldRingPos.z - (-96.0 - 5.0)) < 1e-4);

  // Backward seek to poseA without witness clears witness and matches fresh draw bit-for-bit
  mounted.draw(poseA);
  assert.equal(ring.visible, false);
  assert.equal(shadow.visible, true);
  assert.equal(shadow.position.x, snapPos.x);
  assert.equal(shadow.position.y, snapPos.y);
  assert.equal(shadow.position.z, snapPos.z);
  assert.equal(shadow.quaternion.x, snapQuat.x);
  assert.equal(shadow.quaternion.y, snapQuat.y);
  assert.equal(shadow.quaternion.z, snapQuat.z);
  assert.equal(shadow.quaternion.w, snapQuat.w);
  assert.equal(shadow.scale.x, snapScale.x);
  assert.equal((shadow.material as THREE.MeshBasicMaterial).opacity, snapOpacity);

  // Repeated draw is idempotent
  mounted.draw(poseA);
  assert.equal(shadow.position.x, snapPos.x);
  assert.equal(shadow.position.y, snapPos.y);

  // Null clears all transient effects
  mounted.draw(poseB, witness);
  assert.equal(shadow.visible, true);
  assert.equal(ring.visible, true);
  mounted.draw(null);
  assert.equal(shadow.visible, false);
  assert.equal(ring.visible, false);

  mounted.dispose();
});

test("disposal cleans up scene graph and GPU resources, and budgets stay within limits", () => {
  const parent = new THREE.Group();
  const mounted = mountRamp(parent, makeStandardSurvey());
  const meshes = getMeshes(parent);

  // Budget: <= 10 draw calls (meshes), zero external textures, lean vertex count
  assert.ok(meshes.length <= 10, `expected <= 10 meshes, got ${meshes.length}`);
  assert.equal(meshes.length, 5);

  let totalVertices = 0;
  let geoDisposed = 0;
  let matDisposed = 0;

  for (const mesh of meshes) {
    const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    totalVertices += pos.count;

    const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
    assert.equal(mat.map ?? null, null, `${mesh.name} should not use external texture maps`);

    const origGeoDispose = mesh.geometry.dispose.bind(mesh.geometry);
    mesh.geometry.dispose = () => {
      geoDisposed++;
      origGeoDispose();
    };
    const origMatDispose = mat.dispose.bind(mat);
    mat.dispose = () => {
      matDisposed++;
      origMatDispose();
    };
  }

  assert.ok(totalVertices > 0 && totalVertices < 15000, `totalVertices=${totalVertices}`);

  mounted.dispose();
  assert.equal(parent.children.length, 0);
  assert.equal(geoDisposed, meshes.length);
  assert.equal(matDisposed, meshes.length);

  // Idempotent double-dispose and safe post-dispose draw
  mounted.dispose();
  assert.equal(geoDisposed, meshes.length);
  assert.doesNotThrow(() => mounted.draw(makePose({ phase: "air", east: 234.6, up: 7.2 }), makeWitness()));
});
