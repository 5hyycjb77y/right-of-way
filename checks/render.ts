import assert from "node:assert/strict";
import * as THREE from "three";
import { classifyDeviceTier, type DeviceCapabilitySignals, type DeviceTier } from "../../../moves-answer/packages/bim-viewer-3d/src/device-profile";
import { MACHINE_SPECS } from "../machines/spec";
import { buildWorld } from "../world";
import { buildModelScene, setTowerPower } from "../render/model-scene";
import { audit, effect, registerSharedMaterials, retire } from "../render/provenance";
import { Quality, profile, tiers } from "../render/quality";

function runQualityGate() {
  assert.deepEqual(tiers, ["constrained", "standard", "workstation"]);
  const constrained = profile("constrained", 1);
  const standard = profile("standard", 1);
  const workstation = profile("workstation", 1);
  assert.deepEqual([constrained.shadow, standard.shadow, workstation.shadow], [512, 1024, 2048]);
  assert.deepEqual([constrained.dpr, standard.dpr, workstation.dpr], [1, 1.25, 1.5]);
  assert.equal(constrained.cascades, 1);
  assert.equal(constrained.shadowDistance, 60);
  assert.equal(constrained.post, false);
  assert.equal(constrained.reflection, 256);
  assert.equal(standard.post, true);
  assert.equal(standard.reflection, 384);
  assert.equal(workstation.cascades, 2);
  assert.equal(workstation.spots, 1);
  assert.equal(workstation.post, true);
  assert.equal(workstation.reflection, 640);

  const splitStandard = profile("standard", 2);
  const programWorkstation = profile("workstation", 3);
  assert.equal(splitStandard.cascades, 0);
  assert.equal(splitStandard.post, false);
  assert.equal(splitStandard.reflection, 0);
  assert.equal(programWorkstation.dpr, 1);
  assert.equal(programWorkstation.post, false);
  assert.equal(programWorkstation.reflection, 0);

  const adaptive = new Quality("standard");
  assert.equal(adaptive.target, 60);
  for (let i = 0; i < 121; i++) adaptive.sample(20, false, false, 17);
  assert.equal(adaptive.tier, "constrained", "sustained GPU over-budget time must drop one rung");
  for (let i = 0; i < 100; i++) adaptive.sample(null, false, false, 1000);
  assert.equal(adaptive.tier, "constrained", "missing GPU timers must not count as recovery headroom");
  for (let i = 0; i < 12; i++) adaptive.sample(1, false, false, 1000);
  assert.equal(adaptive.tier, "standard", "12 seconds of measured headroom may recover one rung");

  const pressure = new Quality("workstation");
  pressure.sample(1, false, true);
  assert.equal(pressure.tier, "standard");
  pressure.sample(1, false, true);
  assert.equal(pressure.tier, "constrained");

  const locked = new Quality("standard", true);
  for (let i = 0; i < 200; i++) locked.sample(100, true, true, 1000);
  assert.equal(locked.tier, "standard", "a forced tier must stay locked");
}

function runTierDetectionGate() {
  const GiB = 1024 * 1024 * 1024;
  const signals = (overrides: Partial<DeviceCapabilitySignals> = {}): DeviceCapabilitySignals => ({
    jsHeapSizeLimitBytes: 4 * GiB,
    deviceMemoryGb: 16,
    hardwareConcurrency: 12,
    gpuRenderer: "NVIDIA GeForce RTX",
    isSoftwareGpu: false,
    maxTextureSize: 16384,
    ...overrides,
  });
  assert.equal(classifyDeviceTier(signals()), "workstation");
  assert.equal(classifyDeviceTier(signals({ jsHeapSizeLimitBytes: 3 * GiB })), "standard");
  assert.equal(classifyDeviceTier(signals({ jsHeapSizeLimitBytes: 2 * GiB })), "constrained");
  assert.equal(classifyDeviceTier(signals({ isSoftwareGpu: true })), "constrained");
  assert.equal(classifyDeviceTier(signals({
    jsHeapSizeLimitBytes: 2.6 * GiB,
    gpuRenderer: "Intel(R) Iris Xe",
  })), "constrained");
  // Pinned device-profile.ts:54 matches the literal (R) driver spelling.
  assert.equal(classifyDeviceTier(signals({jsHeapSizeLimitBytes:2.6*GiB,gpuRenderer:"Intel Iris Xe"})), "standard");

  const prior = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { configurable: true, value: { search: "" } });
  try {
    return import("../render/index").then(({ detectedTier }) => {
      assert.equal(detectedTier("Apple M5", "workstation"), "constrained");
      assert.equal(detectedTier("Apple M2 Max", "standard"), "constrained");
      assert.equal(detectedTier("NVIDIA RTX", "workstation"), "workstation");
      console.log("tier detection: classifier signals and Apple M override passed");
    }).finally(() => {
      if (prior) Object.defineProperty(globalThis, "location", prior);
      else Reflect.deleteProperty(globalThis, "location");
    });
  } catch (error) {
    if (prior) Object.defineProperty(globalThis, "location", prior);
    else Reflect.deleteProperty(globalThis, "location");
    throw error;
  }
}

function runModelAndWhitelistGate() {
  const model = buildWorld();
  const before = JSON.stringify(model);
  const savedModelScene = buildModelScene(model);
  assert.equal(JSON.stringify(model), before, "building renderer solids must not edit referee state");
  assert.equal(savedModelScene.instancedParts + savedModelScene.individualParts, savedModelScene.partIds.size,
    "each model part should be rendered once across instance batches and direct objects");
  assert.ok(savedModelScene.instancedParts > 0, "repeated rectangular model parts should use instancing");
  for (const id of ["wl-w", "wl-e"]) {
    const materials = savedModelScene.towerMaterials.get(id);
    assert.ok(materials?.length, id + " has model-backed tower materials");
    setTowerPower(savedModelScene, id, false);
    assert.ok(materials.every(material => material.emissiveIntensity === 0));
    setTowerPower(savedModelScene, id, true);
    assert.ok(materials.every(material => material.emissiveIntensity === 1.25));
    setTowerPower(savedModelScene, id, false);
  }
  assert.equal(JSON.stringify(model), before, "tower glow must remain renderer-only");

  const allowed = [
    "pickup", "drop", "laser", "laser-hit", "foam-spray", "hold", "sky", "wet-apron",
    "rain", "dig-dust", "yard-dressing", "machine-rig", "machine-detail", "crew-avatar",
    "beacon", "ping",
  ];
  for (const name of allowed) {
    const object = new THREE.Group();
    assert.equal(effect(object, name), object);
    assert.equal(object.userData.gfxEffect, name);
  }
  const unknownTag = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  assert.throws(() => effect(unknownTag, "unreviewed-effect"), /Unknown effect/);

  const scene = new THREE.Scene();
  scene.add(savedModelScene.group);
  const tagged = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  tagged.name = "approved yard decoration";
  effect(tagged, "yard-dressing");
  scene.add(tagged);
  const machineName = Object.keys(MACHINE_SPECS)[0]!;
  const legacy = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  legacy.userData.legacyPart = { key: machineName, part: 0 };
  scene.add(legacy);
  const clean = audit(scene, model, MACHINE_SPECS);
  assert.deepEqual(clean.unmapped, []);
  assert.equal(clean.legacyParts, 1);

  const forged = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  forged.name = "forged effect";
  forged.userData.gfxEffect = "unreviewed-effect";
  scene.add(forged);
  assert.deepEqual(audit(scene, model, MACHINE_SPECS).unmapped, ["forged effect"]);
  forged.userData.gfxEffect = "yard-dressing";
  assert.deepEqual(audit(scene, model, MACHINE_SPECS).unmapped, ["forged effect"],"copying an allowed tag must not forge provenance");
  assert.equal(JSON.stringify(model), before, "render provenance audit must not edit referee state");
}

function runSharedMaterialGate() {
  const cached = new THREE.MeshStandardMaterial({ color: 0x345678 });
  let cacheDisposals = 0;
  cached.addEventListener("dispose", () => cacheDisposals++);
  registerSharedMaterials(cached);

  const retiringScene = new THREE.Scene();
  const consumerScene = new THREE.Scene();
  const owner = new THREE.Mesh(new THREE.BoxGeometry(), cached);
  const consumer = new THREE.Mesh(new THREE.BoxGeometry(), cached);
  retiringScene.add(owner);
  consumerScene.add(consumer);
  retire(retiringScene, owner);
  assert.equal(cacheDisposals, 0, "retiring one scene must not dispose a registered shared cache material");
  assert.equal(consumerScene.children.includes(consumer), true);
  retire(consumerScene, consumer);
  assert.equal(cacheDisposals, 0, "retiring the last scene user must leave cache ownership intact");

  const transient = new THREE.MeshBasicMaterial();
  let transientDisposals = 0;
  transient.addEventListener("dispose", () => transientDisposals++);
  const transientMesh = new THREE.Mesh(new THREE.BoxGeometry(), transient);
  const transientScene = new THREE.Scene();
  transientScene.add(transientMesh);
  retire(transientScene, transientMesh);
  assert.equal(transientDisposals, 1, "unregistered transient materials should be released with their mesh");
  cached.dispose();
}

async function main() {
  runQualityGate();
  await runTierDetectionGate();
  runModelAndWhitelistGate();
  runSharedMaterialGate();
  console.log("render: model immutability, effect whitelist, quality ladder, tier detection, and material-cache lifetime passed");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
