import assert from "node:assert/strict";
import * as T from "three";
import { buildWorks } from "../works/world";
import { MACHINE_SPECS } from "../machines/spec";
import { audit } from "../render/provenance";
import { buildModelScene } from "../render/model-scene";
import { createWorksView, WORKS_LOBBY_CAMERA } from "../works-view";

async function main() {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const canvasContext = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, _key) => () => undefined,
    set: () => true,
  });
  Object.defineProperty(globalThis, "document", { configurable: true, value: {
    createElement: () => ({ width: 0, height: 0, getContext: () => canvasContext }),
  } });
  try {
    const model = buildWorks().model;
    const before = JSON.stringify(model);
    assert.equal(Object.keys(model.elements).length, 729, "the renderer fixture is the full W2B record set");
    const saved = buildModelScene(model);
    assert.equal(saved.instancedParts + saved.individualParts, saved.partIds.size);
    assert.ok(saved.instancedParts > 0, "static rectangular Works parts should be instanced");
    assert.ok(saved.individualParts > 0, "live or shaped parts should remain individually addressable");

    const works = createWorksView();
    assert.equal(works.districtCount, 7);
    assert.equal(works.roadCount, 18);
    assert.ok(works.group.getObjectByName("works-route-haul:0"));
    assert.equal(WORKS_LOBBY_CAMERA.fov, 40);
    const scene = new T.Scene();
    scene.add(saved.group, works.group);
    const mixer = { id: "works-mixer", kind: "vehicle", x: 191000, y: -150000, z: 0, h: 90, stage: "haul" };
    works.syncActors({ "works-mixer": mixer }, 12);
    const truck = works.group.getObjectByName("works-moving-mixer")!;
    assert.equal(truck.visible, true);
    assert.equal(truck.position.x, 191);
    assert.equal(truck.position.z, 150);
    const named = new Set<string>();
    works.group.traverse(object => { if (object.name) named.add(object.name); });
    for (const name of ["works-horizon-ridge", "works-road-edge-reflectors", "works-district-sign:zone-forge", "works-batch-silo", "works-forge-stack"]) {
      assert.ok(named.has(name), "missing Works renderer landmark " + name);
    }
    const provenance = audit(scene, model, MACHINE_SPECS);
    assert.deepEqual(provenance.unmapped, [], "all map dressing and instanced model ownership must pass the provenance audit");
    assert.equal(JSON.stringify(model), before, "the site renderer must not mutate the saved Works model");
    console.log(JSON.stringify({ elements: Object.keys(model.elements).length, instancedParts: saved.instancedParts,
      individualParts: saved.individualParts, districts: works.districtCount, routes: works.roadCount, audit: provenance }));
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
