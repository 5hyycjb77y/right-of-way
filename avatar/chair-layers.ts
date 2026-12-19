import type { VehicleLayer } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

/** The A-lane's six referee layers (mm, body frame: origin at the drive-axle midpoint on the floor, x forward, y left,
 * z up). The occupant layers and the drive-wheel layer are wheelchair.json's numbers; the frame and footplate layers are
 * padded around the JSON's parts. */
export const CHAIR_LAYERS: readonly VehicleLayer[] = [
  { id: "chair · drive wheels and push rims", x: [-305, 305], y: [-310, 310], z: [0, 610] },
  { id: "chair · frame, seat and casters", x: [-120, 510], y: [-245, 245], z: [0, 920] },
  { id: "chair · footplate", x: [480, 680], y: [-180, 180], z: [60, 160] },
  { id: "occupant · torso, arms and head", x: [-60, 300], y: [-250, 250], z: [490, 1370] },
  { id: "occupant · hands on the push rims", x: [-150, 250], y: [-340, 340], z: [350, 800] },
  { id: "occupant · knees and feet", x: [300, 720], y: [-220, 220], z: [60, 620] },
];
