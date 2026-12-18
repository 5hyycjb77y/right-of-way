import type { Command, ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import { checkStraightMove, type MoveAnswer } from "../../../../../moves-answer/packages/bim-lint/src/moves";
import { boxPart, localScene } from "./parts";

/** Model-part ids for the five rigid boxes in the Forge Bay overhead crane. */
export const FORGE_PART_IDS = {
  bridgeLeft: "forge-bridge-left",
  bridgeRight: "forge-bridge-right",
  trolleyUpper: "forge-trolley-upper",
  trolleyLower: "forge-trolley-lower",
  hook: "forge-hook-block",
} as const;

/** Reference values transcribed from moves-answer/tools/forge-bay/model.ts and plant.ts. */
export const FORGE_M096 = {
  drivers: [
    { id: "bridge", rangeMm: [2000, 28000], axis: [1, 0, 0] },
    { id: "trolley", rangeMm: [2000, 16000], axis: [0, 1, 0] },
    { id: "hook", rangeMm: [500, 8000], axis: [0, 0, 1] },
  ] as const,
  keyframesMm: [
    { seconds: 0, pose: [3000, 3000, 5600] },
    { seconds: 2, pose: [3000, 3000, 6800] },
    { seconds: 14, pose: [23000, 13000, 6800] },
    { seconds: 16, pose: [23000, 13000, 6800] },
  ] as const,
} as const;

/**
 * Author the reference crane as five exact box parts, in mm, at the pickup pose.
 * The beam, trolley and hook dimensions follow the source toy's rendered boxes;
 * the reference's 3D clearance answer remains the fixture-only graph proof.
 * hookZ is the hook datum, before the 266 mm offset to the hook-block centre.
 */
export function forgeGantryCommands(levelId = "yard", hookZ = 5600, originMm:readonly [number,number]=[0,0]): Command[] {
  if (!Number.isFinite(hookZ) || hookZ < FORGE_M096.drivers[2].rangeMm[0] || hookZ > FORGE_M096.drivers[2].rangeMm[1]) {
    throw new RangeError("Hook datum is outside M096's declared 0.5–8 m range");
  }
  const at=(x:number,y:number,z:number):XYZ=>[x+originMm[0],y+originMm[1],z];
  return [
    boxPart(FORGE_PART_IDS.bridgeLeft, at(2300, 9000, 9450), [480, 18700, 640], 0, levelId),
    boxPart(FORGE_PART_IDS.bridgeRight, at(3700, 9000, 9450), [480, 18700, 640], 0, levelId),
    boxPart(FORGE_PART_IDS.trolleyUpper, at(3000, 3000, 9960), [2080, 1490, 410], 0, levelId),
    boxPart(FORGE_PART_IDS.trolleyLower, at(3000, 3000, 9590), [870, 1210, 750], 0, levelId),
    boxPart(FORGE_PART_IDS.hook, at(3000, 3000, hookZ + 266), [620, 550, 517], 0, levelId),
  ];
}
type XYZ = readonly [number,number,number];

type PartId = (typeof FORGE_PART_IDS)[keyof typeof FORGE_PART_IDS];
const PART_IDS = Object.values(FORGE_PART_IDS) as PartId[];
type Axis = "bridge" | "trolley" | "hoist";
export interface ForgeAxisPartAnswer { readonly partId: PartId; readonly answer: MoveAnswer }
export interface ForgeAxisAnswer {
  readonly state: MoveAnswer["state"];
  readonly parts: readonly ForgeAxisPartAnswer[];
  /** These are independent, one-part model sweeps; there is no combined XYZ proof. */
  readonly scope: "independent model-part sweep";
}
export type ForgePrismaticAnswers = Readonly<Record<Axis, ForgeAxisAnswer>>;

const COMPONENTS = {
  bridgeLeft: { centre: [2300, 9000, 9450], size: [480, 18700, 640], axis: [1, 0, 0], travel: 20000, group: "bridge" },
  bridgeRight: { centre: [3700, 9000, 9450], size: [480, 18700, 640], axis: [1, 0, 0], travel: 20000, group: "bridge" },
  trolleyUpper: { centre: [3000, 3000, 9960], size: [2080, 1490, 410], axis: [0, 1, 0], travel: 10000, group: "trolley" },
  trolleyLower: { centre: [3000, 3000, 9590], size: [870, 1210, 750], axis: [0, 1, 0], travel: 10000, group: "trolley" },
  hook: { centre: [3000, 3000, 5866], size: [620, 550, 517], axis: [0, 0, 1], travel: 1200, group: "hoist" },
} as const;

const equal = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((n, i) => n === b[i]);

/** Reject a changed placement or solid before binding a fixture result to this model port. */
export function assertForgeGantryModel(model: ModelState, hookZ = 5600, originMm:readonly [number,number]=[0,0]): void {
  if (!Number.isFinite(hookZ) || hookZ < 500 || hookZ > 8000) throw new RangeError("Hook datum is outside M096's declared 0.5–8 m range");
  for (const [key, id] of Object.entries(FORGE_PART_IDS) as [keyof typeof FORGE_PART_IDS, PartId][]) {
    const spec = COMPONENTS[key];
    const baseCentre = key === "hook" ? [3000, 3000, hookZ + 266] : spec.centre;
    const centre = [baseCentre[0]+originMm[0],baseCentre[1]+originMm[1],baseCentre[2]];
    const part = model.elements[id];
    if (part?.kind !== "part") throw new Error(`Forge model part missing: ${id}`);
    const level = model.elements[part.levelId];
    const type = model.elements[part.typeId];
    if (level?.kind !== "level" || level.elevationMm !== 0 || type?.kind !== "part_type" || part.mount || part.rotationDeg !== 0 ||
        part.position.x !== centre[0] || part.position.y !== centre[1] || part.offsetMm !== centre[2] ||
        type.definition.geometry.length !== 1) throw new Error(`Forge model placement mismatch: ${id}`);
    const geometry = type.definition.geometry[0];
    if (geometry?.kind !== "box" || !equal(geometry.center, [0, 0, 0]) || !equal(geometry.size, spec.size)) {
      throw new Error(`Forge model box mismatch: ${id}`);
    }
  }
}

function withoutOtherRigParts(model: ModelState, movingId: PartId): ModelState {
  const elements = Object.fromEntries(Object.entries(model.elements).filter(([id]) => !PART_IDS.includes(id as PartId) || id === movingId));
  return { ...model, elements, connections: model.connections.filter(c => elements[c.a.elementId] && elements[c.b.elementId]) };
}

function sweepBounds(centre: readonly number[], size: readonly number[], axis: readonly number[], travel: number) {
  const lo = [0, 1, 2].map(i => {
    const half = size[i]! / 2 + 1000;
    const end = centre[i]! + axis[i]! * travel;
    return Math.min(centre[i]!, end) - half;
  });
  const hi = [0, 1, 2].map(i => {
    const half = size[i]! / 2 + 1000;
    const end = centre[i]! + axis[i]! * travel;
    return Math.max(centre[i]!, end) + half;
  });
  return { lo: lo as [number, number, number], hi: hi as [number, number, number] };
}

function checkPart(model: ModelState, id: PartId, spec: (typeof COMPONENTS)[keyof typeof COMPONENTS], centre: readonly number[]): MoveAnswer {
  const { lo, hi } = sweepBounds(centre, spec.size, spec.axis, spec.travel);
  const scene = localScene(withoutOtherRigParts(model, id), lo, hi, [id]);
  return checkStraightMove(scene, { partId: id, kind: "slide", localAxis: spec.axis, fromMm: 0, toMm: spec.travel }, []);
}

function axisAnswer(parts: readonly ForgeAxisPartAnswer[]): ForgeAxisAnswer {
  const state = parts.some(p => p.answer.state === "blocked") ? "blocked"
    : parts.some(p => p.answer.state === "not-proven") ? "not-proven" : "clear";
  return { state, parts, scope: "independent model-part sweep" };
}

/**
 * Run three separate model-level prismatic strokes. Sibling crane parts are
 * removed from each stroke because the current single-part mover cannot model
 * their rigid coupling/contact interfaces. This is not the reference's 3D
 * coupled travel proof; `checks/toy-forge.ts` runs that source fixture separately.
 */
export function checkForgePrismaticAxes(model: ModelState, hookZ = 5600, originMm:readonly [number,number]=[0,0]): ForgePrismaticAnswers {
  assertForgeGantryModel(model, hookZ,originMm);
  const one = (key: keyof typeof COMPONENTS) => {
    const spec = COMPONENTS[key];
    const baseCentre = key === "hook" ? [3000, 3000, hookZ + 266] : spec.centre;
    const centre = [baseCentre[0]+originMm[0],baseCentre[1]+originMm[1],baseCentre[2]];
    return { partId: FORGE_PART_IDS[key], answer: checkPart(model, FORGE_PART_IDS[key], spec, centre) };
  };
  return {
    bridge: axisAnswer([one("bridgeLeft"), one("bridgeRight")]),
    trolley: axisAnswer([one("trolleyUpper"), one("trolleyLower")]),
    hoist: axisAnswer([one("hook")]),
  };
}
