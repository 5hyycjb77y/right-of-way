// Portable, minimal extract of the source avatar referee.
// Source: the game's avatar/wheelchair.ts
// SHA-256: f905c5422ee3ca6b180cf7081eb157a31da0158df7563d7a9514a9f86d0afb11
// The layer geometry below is copied from CHAIR_LAYERS / chairVehicle; the
// source footprint is x [-305, 720] mm by y [-340, 340] mm from the drive axle.
// access.ts uses that 1,025 × 680 mm footprint for the Works route envelope.
import CHAIR from "./wheelchair.json";
import {checkSweptPath, type PathObstacle, type PathResult, type PathSegment, type Vehicle, type VehicleLayer} from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

export const CHAIR_LAYERS: readonly VehicleLayer[] = [
  {id: "chair · drive wheels and push rims", x: [-305, 305], y: [-310, 310], z: [0, 610]},
  {id: "chair · frame, seat and casters", x: [-120, 510], y: [-245, 245], z: [0, 920]},
  {id: "chair · footplate", x: [480, 680], y: [-180, 180], z: [60, 160]},
  {id: "occupant · torso, arms and head", x: [-60, 300], y: [-250, 250], z: [490, 1370]},
  {id: "occupant · hands on the push rims", x: [-150, 250], y: [-340, 340], z: [350, 800]},
  {id: "occupant · knees and feet", x: [300, 720], y: [-220, 220], z: [60, 620]},
];

export function casterSwingLayer(): VehicleLayer {
  const c = CHAIR.chair, reach = c.casterTrail + c.casterDiameter / 2;
  return {id: "chair · caster swing (conservative)", x: [c.casterX - reach, c.casterX + reach], y: [-(c.casterY + reach), c.casterY + reach], z: [0, c.casterDiameter]};
}

export function chairVehicle(opts: {casterSwing?: boolean} = {}): Vehicle {
  return {
    wheelbase: CHAIR.steering.wheelbase,
    track: 2 * CHAIR.chair.driveWheelY,
    maxSteerDeg: CHAIR.steering.maxSteerDeg,
    layers: opts.casterSwing ? [...CHAIR_LAYERS, casterSwingLayer()] : CHAIR_LAYERS,
  };
}

export interface ChairPose {readonly x: number; readonly y: number; readonly headingDeg: number}
export function chairReach(vehicle: Vehicle = chairVehicle()): number {
  let reach = 0;
  for (const layer of vehicle.layers) for (const x of layer.x) for (const y of layer.y) reach = Math.max(reach, Math.hypot(x, y));
  return reach;
}

export function nearObstacles(pose: ChairPose, segment: PathSegment, obstacles: readonly PathObstacle[], vehicle: Vehicle): PathObstacle[] {
  const length = segment.kind === "arc" ? segment.radius * Math.abs(segment.deg) * Math.PI / 180 : Math.abs(segment.length);
  const reach = chairReach(vehicle) + length + 1000;
  return obstacles.filter((o) => {
    if (o.kind === "post") return Math.hypot(o.at[0] - pose.x, o.at[1] - pose.y) - o.radius <= reach;
    const x = (o.x[0] + o.x[1]) / 2, y = (o.y[0] + o.y[1]) / 2;
    const radius = Math.hypot(o.x[1] - o.x[0], o.y[1] - o.y[0]) / 2;
    return Math.hypot(x - pose.x, y - pose.y) - radius <= reach;
  });
}

/** One uncut, certified forward step, using the source avatar's six layers plus caller-supplied nominal hull. */
export function chairStep(pose: ChairPose, segment: PathSegment, obstacles: readonly PathObstacle[], vehicle: Vehicle): PathResult {
  return checkSweptPath({vehicle, start: pose, segments: [segment], obstacles: nearObstacles(pose, segment, obstacles, vehicle)});
}
