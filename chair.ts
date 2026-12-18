import type { VehicleLayer } from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { MachineDef } from "./spine/contract";
import { CHAIR_LAYERS as AVATAR_CHAIR_LAYERS, casterSwingLayer } from "./avatar/wheelchair";
import { walker } from "./garage";

/** The cited UK DfT survey's 95th-percentile occupied size for a chair + user. */
export const CHAIR_OCCUPIED_95TH_MM = {width: 702, length: 1183} as const;

/** ADA clear-floor rectangle, retained as a separate conservative clearance test. */
export const CHAIR_CLEAR_FLOOR_MM = {width: 760, length: 1220} as const;

export const CHAIR_GEOMETRY_SOURCES = {
  occupied: {
    basis: "sourced",
    title: "UK DfT Inclusive Mobility, 95th-percentile occupied wheelchair + user",
    url: "https://assets.publishing.service.gov.uk/media/68ef5ff482670806f9d5e0a6/inclusive-mobility-a-guide-to-best-practice-on-access-to-pedestrian-and-transport-infrastructure-large-print.pdf",
    year: 2021,
  },
  clearFloor: {
    basis: "sourced",
    title: "US Access Board ADA Chapter 3 §304 clear-floor space",
    url: "https://www.access-board.gov/ada/chapter/ch03/",
    year: 2010,
  },
} as const;

/** Exact occupied chair + user bounds derived from the supplied avatar referee (680 × 1,025 mm). */
export const CHAIR_AVATAR_FOOTPRINT_MM = (() => {
  const x = [Math.min(...AVATAR_CHAIR_LAYERS.map(layer => layer.x[0])), Math.max(...AVATAR_CHAIR_LAYERS.map(layer => layer.x[1]))] as const;
  const y = [Math.min(...AVATAR_CHAIR_LAYERS.map(layer => layer.y[0])), Math.max(...AVATAR_CHAIR_LAYERS.map(layer => layer.y[1]))] as const;
  return {x, y, length: x[1] - x[0], width: y[1] - y[0]} as const;
})();

/** Live movement footprint comes from the six exact avatar layers, not a clear-floor rectangle. */
export const CHAIR_FOOTPRINT_MM = {
  ...CHAIR_AVATAR_FOOTPRINT_MM,
  axleToCentreX: -(CHAIR_AVATAR_FOOTPRINT_MM.x[0] + CHAIR_AVATAR_FOOTPRINT_MM.x[1]) / 2,
} as const;

/** Larger ADA clear-floor rectangle around the same axle centre, for conservative clearance checks only. */
export const CHAIR_CLEAR_FLOOR_FOOTPRINT_MM = {
  x: [-CHAIR_FOOTPRINT_MM.axleToCentreX - CHAIR_CLEAR_FLOOR_MM.length / 2,
    -CHAIR_FOOTPRINT_MM.axleToCentreX + CHAIR_CLEAR_FLOOR_MM.length / 2] as const,
  y: [-CHAIR_CLEAR_FLOOR_MM.width / 2, CHAIR_CLEAR_FLOOR_MM.width / 2] as const,
  length: CHAIR_CLEAR_FLOOR_MM.length,
  width: CHAIR_CLEAR_FLOOR_MM.width,
  axleToCentreX: CHAIR_FOOTPRINT_MM.axleToCentreX,
} as const;

export const CHAIR_SOURCE_MM = {
  driveWheelDiameter: 610,
  driveWheelY: 265,
  overallHalfWidth: 310,
  seatHeight: 490,
  seatHalfWidth: 215,
  casterX: 430,
  casterY: 200,
  casterDiameter: 150,
  casterTrail: 50,
  footplateX: [480, 680],
  footplateHalfWidth: 180,
  footplateZ: [100, 130],
  occupantEyeHeight: 1282,
  steeringWheelbase: 430,
  maxSteerDeg: 89.5,
} as const;

/** Renderer-only plan descriptor. The scene poses it about the drive axle with +X forward. */
export const CHAIR_VISUAL = {
  origin: "drive-axle",
  forwardAxis: "+x",
  lengthMm: CHAIR_AVATAR_FOOTPRINT_MM.length,
  widthMm: CHAIR_AVATAR_FOOTPRINT_MM.width,
  footprintXBoundsMm: CHAIR_AVATAR_FOOTPRINT_MM.x,
  footprintYBoundsMm: CHAIR_AVATAR_FOOTPRINT_MM.y,
  driveWheelDiameterMm: CHAIR_SOURCE_MM.driveWheelDiameter,
  driveWheelCentersYmm: [-CHAIR_SOURCE_MM.driveWheelY, CHAIR_SOURCE_MM.driveWheelY],
  seatHeightMm: CHAIR_SOURCE_MM.seatHeight,
  casterDiameterMm: CHAIR_SOURCE_MM.casterDiameter,
  casterCentersMm: [
    [CHAIR_SOURCE_MM.casterX, -CHAIR_SOURCE_MM.casterY],
    [CHAIR_SOURCE_MM.casterX, CHAIR_SOURCE_MM.casterY],
  ],
  footplateXBoundsMm: CHAIR_SOURCE_MM.footplateX,
  footplateHalfWidthMm: CHAIR_SOURCE_MM.footplateHalfWidth,
} as const;

/** Exact referee layers supplied by avatar/wheelchair.ts; caster swing remains opt-in there. */
export const CHAIR_SOURCE_LAYERS: readonly VehicleLayer[] = AVATAR_CHAIR_LAYERS;
export const CHAIR_LAYERS: readonly VehicleLayer[] = AVATAR_CHAIR_LAYERS;
export const CHAIR_CASTER_SWING_LAYER: VehicleLayer = casterSwingLayer();

/** Conservative clear-floor expansion is separate from the live chair's exact occupied layers. */
export const CHAIR_CLEAR_FLOOR_LAYERS: readonly VehicleLayer[] = [
  ...CHAIR_LAYERS,
  {
    id: "chair · Works 760 × 1220 mm conservative clear-floor clearance test",
    x: CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.x,
    y: CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.y,
    z: [0, 1370],
  },
];

/** Playable mover definition. The traversal speed/acceleration are inherited from the walker ruling. */
export const chair: MachineDef = {
  type: "chair",
  name: "Wheelchair",
  wheelbase: CHAIR_SOURCE_MM.steeringWheelbase,
  track: 2 * CHAIR_SOURCE_MM.driveWheelY,
  maxSteerDeg: CHAIR_SOURCE_MM.maxSteerDeg,
  maxSpeed: walker.maxSpeed,
  accel: walker.accel,
  cab: 1280,
  cabX: 60,
  layers: CHAIR_LAYERS,
};
