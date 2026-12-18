import type {ModelState} from "../../moves-answer/packages/bim-kernel/src/index";
import type {PathObstacle} from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {chairObstacles, chairScene, type ChairScene, type SceneOptions} from "./avatar/wheelchair";
import {buildShed, type ShedPlacement} from "./world-shed";

/** Level IDs and readers for the native R1 garage used by the playable walk. */
export const GARAGE_GROUND_LEVEL = "shed-ground";
export const GARAGE_MEZZ_LEVEL = "shed-mezz";
export const GARAGE_ROOF_LEVEL = "shed-roof";

export type GarageShedSceneOptions = {
  readonly levelId?: string;
  readonly doors?: SceneOptions["doors"];
};

/** Build the authored R1 garage in place; no annex transform or guessed substitute geometry. */
export function buildGarageShed(options: ShedPlacement = {}): ModelState {
  return buildShed(options);
}

/** Opening-aware chair scene for the selected R1 level, including part boxes and native stairs. */
export function garageShedScene(model: ModelState = buildGarageShed(), options: GarageShedSceneOptions = {}): ChairScene {
  const {levelId = GARAGE_GROUND_LEVEL, doors} = options;
  return chairScene(model, {levelId, ...(doors ? {doors} : {})});
}

/** Collision-only convenience for walk or roll callers that do not need the door measurements. */
export function garageShedObstacles(model: ModelState = buildGarageShed(), options: GarageShedSceneOptions = {}): PathObstacle[] {
  const {levelId = GARAGE_GROUND_LEVEL, doors} = options;
  return chairObstacles(model, {levelId, ...(doors ? {doors} : {})});
}
