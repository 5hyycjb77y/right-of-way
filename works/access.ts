import type {Command} from "../../../moves-answer/packages/bim-kernel/src/index";
import {rect, tin} from "./author";
import {shiftM, shiftMm} from "./layout";

const FORGE = "zone-forge";
const YARD = "works-yard";
const GALLERY = "works-gallery";
const FORGE_SHIFT_M = shiftM(FORGE);
const FORGE_SHIFT_MM = shiftMm(FORGE);
const CENTER_X_M = 83;
const CLEAR_WIDTH_M = 1.5;
const X0_M = CENTER_X_M - CLEAR_WIDTH_M / 2;
const X1_M = CENTER_X_M + CLEAR_WIDTH_M / 2;
const START_Y_M = 8;
const RAMP_SLOPE_DENOMINATOR = 12;
const RISE_PER_RUN = 1 / RAMP_SLOPE_DENOMINATOR;
const FLIGHT_RISE_M = 0.61;
const FLIGHT_RUN_M = FLIGHT_RISE_M / RISE_PER_RUN;
const LANDING_LENGTH_M = 1.525;
const FLIGHT_1_END_M = START_Y_M + FLIGHT_RUN_M;
const FLIGHT_2_START_M = FLIGHT_1_END_M + LANDING_LENGTH_M;
const FLIGHT_2_END_M = FLIGHT_2_START_M + FLIGHT_RUN_M;
const TOP_LANDING_END_M = FLIGHT_2_END_M + LANDING_LENGTH_M;
const PULPIT_OPENING_Y_M = 28;

export interface StepFreeAccessCommand {
  command: Command;
  district: string;
}

function slab(id: string, levelId: string, y0: number, y1: number, baseOffsetMm = 0): Command {
  return {
    type: "create_element",
    elementId: id,
    kind: "slab",
    levelId,
    placement: {kind: "area", outline: rect(
      X0_M + FORGE_SHIFT_M[0], y0 + FORGE_SHIFT_M[1],
      X1_M + FORGE_SHIFT_M[0], y1 + FORGE_SHIFT_M[1],
    )},
    size: {thicknessMm: 150},
    ...(baseOffsetMm ? {baseOffsetMm} : {}),
  } as Command;
}

/** Build the Forge's two-flight ramp and its continuous route into the actual gallery wall opening. */
export function buildStepFreeAccess(): {
  commands: StepFreeAccessCommand[];
  report: {
    slope: {ratio: `1:${number}`; risePerRun: number; status: "pending Muse R15"};
    ramp: {id: string; clearWidthMm: number; centerlineXmm: number; startYmm: number; endYmm: number; flights: {runMm: number; riseMm: number}[]; landings: {lengthMm: number; elevationMm: number}[]};
    route: {from: {xMm: number; yMm: number; elevationMm: number}; to: {xMm: number; yMm: number; elevationMm: number}; galleryLevelId: string; galleryElevationMm: number; opening: {wall: string; type: "modeled wall void"; clearWidthMm: number; centerXmm: number; yMm: number}; vehicleRoutesKeptClear: string[]};
    limitations: string[];
  };
} {
  const profile: number[][] = [
    [START_Y_M - LANDING_LENGTH_M, 0],
    [START_Y_M, 0],
    [FLIGHT_1_END_M, FLIGHT_RISE_M],
    [FLIGHT_2_START_M, FLIGHT_RISE_M],
    [FLIGHT_2_END_M, FLIGHT_RISE_M * 2],
    [TOP_LANDING_END_M, FLIGHT_RISE_M * 2],
    [PULPIT_OPENING_Y_M, FLIGHT_RISE_M * 2],
  ].map(([y, elevation]) => [y! + FORGE_SHIFT_M[1], elevation!]);
  const commands: StepFreeAccessCommand[] = [
    {command: tin("ForgeStepFreeRamp", X0_M + FORGE_SHIFT_M[0], X1_M + FORGE_SHIFT_M[0], profile), district: FORGE},
    {command: slab("forge-ramp-mid-landing", YARD, FLIGHT_1_END_M, FLIGHT_2_START_M, 610), district: FORGE},
    {command: slab("forge-ramp-top-landing", GALLERY, FLIGHT_2_END_M, TOP_LANDING_END_M), district: FORGE},
    {command: slab("forge-gallery-walkway", GALLERY, TOP_LANDING_END_M, PULPIT_OPENING_Y_M), district: FORGE},
  ];
  return {
    commands,
    report: {
      slope: {ratio: `1:${RAMP_SLOPE_DENOMINATOR}`, risePerRun: RISE_PER_RUN, status: "pending Muse R15"},
      ramp: {
        id: "ForgeStepFreeRamp",
        clearWidthMm: Math.round(CLEAR_WIDTH_M * 1000),
        centerlineXmm: Math.round(CENTER_X_M * 1000) + FORGE_SHIFT_MM[0],
        startYmm: Math.round((START_Y_M - LANDING_LENGTH_M) * 1000) + FORGE_SHIFT_MM[1],
        endYmm: Math.round(PULPIT_OPENING_Y_M * 1000) + FORGE_SHIFT_MM[1],
        flights: [1, 2].map(() => ({runMm: Math.round(FLIGHT_RUN_M * 1000), riseMm: Math.round(FLIGHT_RISE_M * 1000)})),
        landings: [
          {lengthMm: Math.round(LANDING_LENGTH_M * 1000), elevationMm: 610},
          {lengthMm: Math.round(LANDING_LENGTH_M * 1000), elevationMm: 1220},
        ],
      },
      route: {
        from: {xMm: 83000 + FORGE_SHIFT_MM[0], yMm: Math.round((START_Y_M - LANDING_LENGTH_M) * 1000) + FORGE_SHIFT_MM[1], elevationMm: 0},
        to: {xMm: 83000 + FORGE_SHIFT_MM[0], yMm: 32000 + FORGE_SHIFT_MM[1], elevationMm: 1220},
        galleryLevelId: GALLERY,
        galleryElevationMm: 1220,
        opening: {wall: "control-pulpit south wall", type: "modeled wall void", clearWidthMm: 2000, centerXmm: 83000 + FORGE_SHIFT_MM[0], yMm: 28000 + FORGE_SHIFT_MM[1]},
        vehicleRoutesKeptClear: ["lane-forge-spur along y=10000 mm from x=145000 to 190000 mm; it ends west of the ramp at x=243000 mm"],
      },
      limitations: [
        "The source ramp slope and 1,525 mm landings remain pending Muse R15; 1:12 and dimensions are the current game model.",
        "The pulpit entrance is the existing 2,000 mm modeled wall void; there is no hosted door leaf in that void.",
        "The Forge ramp grade is authored as a proposed TIN support surface; the avatar route referee checks plan movement and model obstructions, not chair traction, braking, cross-slope, or dynamic stability on the grade.",
      ],
    },
  };
}
