import assert from "node:assert/strict";
import { buildWorks } from "../works/world";
import { deriveRuleZones } from "../works/rules";
import site from "../works/works-map.v3.json";
import { adaptWorkRegistry, guardPreparedCut } from "../zone-host";
import { gradeBite, previewGrade } from "../mech/dig";
import { excavationDecisionForCandidate } from "../works-patches/dig-footprint";

const WORKS_GRADE_LEVEL = "works-yard";
function moved(model: ReturnType<typeof buildWorks>["model"], id: string, dx: number, dy: number, dz: number) {
  const source = model.elements[id] as unknown as { position: { x: number; y: number }; offsetMm?: number };
  if (!source) throw new Error("Missing Works trench-box panel " + id);
  return {
    ...model,
    elements: {
      ...model.elements,
      [id]: { ...source, position: { x: source.position.x + dx, y: source.position.y + dy }, offsetMm: (source.offsetMm ?? 0) + dz },
    },
  } as typeof model;
}

function main() {
  const { model: base } = buildWorks();
  const translation = site.translationsM["zone-dig"] as readonly [number, number];
  assert.equal(translation.length, 2);
  const cutCenter = { x: 62000 + translation[0] * 1000, y: 72000 + translation[1] * 1000 };
  const works = deriveRuleZones(base);
  const adapt = (model: typeof base, zones: typeof works) => adaptWorkRegistry(model, zones, {
    stormDrainPartIds: ["r14-storm-drain-1", "r14-storm-drain-2"], unsloped: true,
  });
  const initialD12 = adapt(base, works);

  const shallowIntent = { depthMm: 1199, bottomElevationMm: -1199, spoilSetbackMm: 1500 } as const;
  const shallow = previewGrade(initialD12.model, gradeBite(WORKS_GRADE_LEVEL, cutCenter.x, cutCenter.y, 4000, 1000, shallowIntent.depthMm));
  const shallowD12 = guardPreparedCut(initialD12.model, shallow, initialD12.dig);
  const shallowWorks = excavationDecisionForCandidate(works, initialD12.model, shallow.candidate, shallowIntent);
  assert.deepEqual(shallowWorks.footprint, { ...cutCenter, lengthMm: 4200, widthMm: 1200, rotationDeg: 0 });
  assert.equal(shallowWorks.decision.allowed, shallowD12.allowed, JSON.stringify({
    failure: "expanded Works: shallow D9 TIN and excavation-rule candidate footprint must agree",
    d12: shallowD12,
    works: shallowWorks,
  }));
  assert.equal(shallowD12.allowed, true);

  const targetX = cutCenter.x, targetY = cutCenter.y;
  const dx = targetX - works.trenchBox.center.x, dy = targetY - works.trenchBox.center.y;
  const panelIds = ["north", "south", "east", "west"].map(side => "r14-trench-box-" + side);
  const deployed = panelIds.reduce((model, id) => moved(model, id, dx, dy, -3600), base);
  const deployedWorks = deriveRuleZones(deployed);
  const deployedD12 = adapt(deployed, deployedWorks);
  assert.equal(deployedWorks.trenchBox.complete, true);

  const deepIntent = {
    depthMm: 1200, bottomElevationMm: -1200, spoilSetbackMm: 1500, trenchBoxId: deployedWorks.trenchBox.id,
  } as const;
  const deep = previewGrade(deployedD12.model, gradeBite(WORKS_GRADE_LEVEL, cutCenter.x, cutCenter.y, 4000, 1000, deepIntent.depthMm));
  const deepD12 = guardPreparedCut(deployedD12.model, deep, deployedD12.dig);
  const deepWorks = excavationDecisionForCandidate(deployedWorks, deployedD12.model, deep.candidate, deepIntent);
  assert.deepEqual(deepWorks.footprint, { ...cutCenter, lengthMm: 4200, widthMm: 1200, rotationDeg: 0 });
  assert.equal(deepWorks.decision.allowed, false, "the 4200x1200 mm candidate rim exceeds the deployed box opening");
  assert.equal(deepD12.allowed, false);
  assert.equal(deepD12.stage, "cut");

  const clearDeep = previewGrade(deployedD12.model, gradeBite(WORKS_GRADE_LEVEL, cutCenter.x, cutCenter.y, 3800, 800, deepIntent.depthMm));
  const clearD12 = guardPreparedCut(deployedD12.model, clearDeep, deployedD12.dig);
  const clearWorks = excavationDecisionForCandidate(deployedWorks, deployedD12.model, clearDeep.candidate, deepIntent);
  assert.deepEqual(clearWorks.footprint, { ...cutCenter, lengthMm: 4000, widthMm: 1000, rotationDeg: 0 });
  assert.equal(clearWorks.decision.allowed, true);
  assert.equal(clearD12.allowed, true);

  console.log(JSON.stringify({
    status: "passed",
    fixture: "expanded buildWorks() WorksDig pad",
    translationM: translation,
    cutCenterMm: cutCenter,
    checks: [
      "candidate TIN footprint includes the 100 mm rim",
      "expanded Works shallow cut agrees with D12",
      "deployed trench box refuses the actual 4200x1200 mm deep cut",
      "equal 4000x1000 mm physical footprint passes both D12 and Works rules",
    ],
  }, null, 2));
}

main();
