import type { ModelState } from "../../moves-answer/packages/bim-kernel/src/index";
import type { Mechanic, Match } from "./spine/contract";
import { BRIDGE_SITE, LiftBridge, bridgeParts, seedBridge } from "./mech/toys/bridge";
import { SCISSOR_SITE, ScissorLift, scissorParts, seedScissor } from "./mech/toys/scissor";
import { ToyBank } from "./mech/toys/rig";

export const LIVING_YARD_PART_IDS = [
  "d10-bridge-leaf", "d10-scissor-platform", "d10-scissor-gate-yard", "d10-scissor-gate-mezz",
] as const;
export const LIVING_YARD_SITE = { bridge: BRIDGE_SITE, scissor: SCISSOR_SITE } as const;

/** Add the authored D10 solids to the initial model before the SyncHub is created. */
export function seedLivingYard(model: ModelState): ModelState {
  const duplicates = LIVING_YARD_PART_IDS.filter(id => model.elements[id] !== undefined);
  if (duplicates.length) throw new Error("Living Yard parts already exist: " + duplicates.join(", "));
  return seedScissor(seedBridge(model, BRIDGE_SITE.nearX, BRIDGE_SITE.y), SCISSOR_SITE.x, SCISSOR_SITE.y);
}

/**
 * One live D10 yard for a match. Add `mechanic` to the match's mechanic list and call its
 * onModelChange hook after Match creation. The bridge/lift controls keep their accepted values
 * in Match.mech; this object only owns the two Move drivers and their deterministic bank.
 */
export function createLivingYard() {
  const bridge = new LiftBridge();
  const scissor = new ScissorLift();
  const bank = new ToyBank([bridge.rig, scissor.rig]);
  // These two rigs have the same collision outline for every crew. Reuse
  // it until the model or any of the four accepted joint states changes.
  let cached: {model: ModelState; joints: number[]; obstacles: ReturnType<ToyBank["obstaclesFor"]>} | undefined;
  const mechanic: Mechanic = {
    id: bank.id,
    preStep: m => bank.preStep(m),
    obstaclesFor: (m,c) => {
      const last = cached;
      if (last && last.model === m.model && LIVING_YARD_PART_IDS.every((id,i) => {
        const joint = m.mech.get(id);
        return joint && joint.value === last.joints[2*i] && joint.target === last.joints[2*i+1];
      })) return last.obstacles;
      const obstacles = bank.obstaclesFor(m,c);
      const joints = LIVING_YARD_PART_IDS.flatMap(id => {
        const joint = m.mech.get(id);
        return joint ? [joint.value,joint.target] : [NaN,NaN];
      });
      cached = {model:m.model,joints,obstacles};
      return obstacles;
    },
    sight: (m,beam) => ({ transmission: bank.sight(m,beam.from,beam.to).transmittance }),
    onModelChange: m => bank.onModelChange(m),
    hud: (m,c) => bank.hud(m,c),
  };
  return { bridge, scissor, bank, mechanic };
}

/** Small local synthetic yard builder for isolated checks or a local play lane. */
export function seedLivingYardParts(model: ModelState, bridgeNearX: number, bridgeY: number, liftX: number, liftY: number): ModelState {
  return seedScissor(seedBridge(model,bridgeNearX,bridgeY),liftX,liftY);
}

export function livingYardMatchState(m: Match) {
  return {
    bridge: { value: m.mech.get("d10-bridge-leaf")?.value ?? 0, target: m.mech.get("d10-bridge-leaf")?.target ?? 0 },
    platform: { value: m.mech.get("d10-scissor-platform")?.value ?? 0, target: m.mech.get("d10-scissor-platform")?.target ?? 0 },
    lowerGate: m.mech.get("d10-scissor-gate-yard")?.value ?? 0,
    upperGate: m.mech.get("d10-scissor-gate-mezz")?.value ?? 0,
  };
}
