import {chairVehicle} from "./wheelchair";
import {chairBands, GAME_DEFAULTS, type ChairWalkBinding} from "./walk";

const SOURCE_FOOTPRINT_X_MM = [-305, 720] as const;
const SOURCE_FOOTPRINT_Y_MM = [-340, 340] as const;

/** The Works route uses the source wheelchair.json footprint from its drive axle. */
export const WORKS_CHAIR = {
  widthMm: SOURCE_FOOTPRINT_Y_MM[1] - SOURCE_FOOTPRINT_Y_MM[0],
  lengthMm: SOURCE_FOOTPRINT_X_MM[1] - SOURCE_FOOTPRINT_X_MM[0],
  footprintXBoundsMm: SOURCE_FOOTPRINT_X_MM,
  footprintYBoundsMm: SOURCE_FOOTPRINT_Y_MM,
  rearOffsetMm: -SOURCE_FOOTPRINT_X_MM[0],
  frontOffsetMm: SOURCE_FOOTPRINT_X_MM[1],
  centeredAxleOffsetMm: -(SOURCE_FOOTPRINT_X_MM[0] + SOURCE_FOOTPRINT_X_MM[1]) / 2,
  eyeHeightMm: 1282,
  stepUpMm: 13,
  stopsAtMm: 15,
  basis: "source avatar wheelchair.json footprint bounds from drive axle: x [-305, 720] mm and y [-340, 340] mm",
} as const;

/** The source avatar's chair bands and controller settings, tied to the Works' specified nominal width. */
export function worksChairBinding(): ChairWalkBinding {
  return {
    config: {
      ...GAME_DEFAULTS,
      eyeHeightM: WORKS_CHAIR.eyeHeightMm / 1000,
      crouchEyeHeightM: WORKS_CHAIR.eyeHeightMm / 1000,
      collisionRadiusM: WORKS_CHAIR.widthMm / 2000,
      maxStepUpM: WORKS_CHAIR.stepUpMm / 1000,
    },
    basis: {
      eyeHeightM: "game rule: seated eye height from AVATAR-RETURN",
      crouchEyeHeightM: "game rule: seated players do not crouch",
      walkSpeedMps: "game rule: wheelchair speed parity",
      sprintSpeedMps: "game rule: wheelchair sprint parity",
      collisionRadiusM: "game rule: half the specified 680 mm chair width",
      maxStepUpM: "read: ruling 32, 13 mm maximum threshold",
      lookSensitivity: "read: upstream avatar walk defaults",
    },
    kerbBands: chairBands(WORKS_CHAIR.stepUpMm / 1000),
  };
}

/** Add the source footprint envelope; upstream occupied layers remain the source geometry. */
export function worksChairVehicle() {
  const source = chairVehicle({casterSwing: true});
  return {
    ...source,
    layers: [...source.layers, {
      id: "chair · Works 680 × 1025 mm source footprint envelope",
      x: WORKS_CHAIR.footprintXBoundsMm,
      y: SOURCE_FOOTPRINT_Y_MM,
      z: [0, 1370] as const,
    }],
  };
}
