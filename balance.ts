/**
 * Game-rule vehicle tuning. Collision and turning geometry stay sourced from
 * MachineSpec; these values only affect driving performance and laser reach.
 */
export const DEFAULT_LASER_REACH_MM = 45_000;

export const RIG_BALANCE = {
  flatbed:     { maxSpeed: 8_000, accel: 4_000, laserReachMm: 36_000 },
  tender:      { maxSpeed: 8_400, accel: 4_800, laserReachMm: 55_000 },
  broom:       { maxSpeed: 8_300, accel: 4_500, laserReachMm: 42_000 },
  reach:       { maxSpeed: 8_400, accel: 4_500, laserReachMm: 50_000 },
  telehandler: { maxSpeed: 7_600, accel: 4_000, laserReachMm: 38_000 },
} as const;

export type BalancedRig = keyof typeof RIG_BALANCE;
export type RigTuning = (typeof RIG_BALANCE)[BalancedRig];

/** Laser operating range in millimetres. Walkers and non-garage types use the standard 45 m rule. */
export function laserReachMm(type: string): number {
  return type in RIG_BALANCE
    ? RIG_BALANCE[type as BalancedRig].laserReachMm
    : DEFAULT_LASER_REACH_MM;
}

/** The drive lock is one degree below maxSteerDeg, as used by spine/referee.drive. */
export function minimumTurnRadiusMm(wheelbase: number, maxSteerDeg: number): number {
  const driveLockDeg = maxSteerDeg - 1;
  if (!(wheelbase > 0) || !(driveLockDeg > 0 && driveLockDeg < 90)) {
    throw new RangeError(`Invalid steering geometry: wheelbase=${wheelbase}, lock=${driveLockDeg}`);
  }
  return Math.ceil(wheelbase / Math.tan(driveLockDeg * Math.PI / 180));
}

/**
 * Steering angle for a sourced outer-tyre turn circle in the rear-axle bicycle
 * model. `lateralOffsetMm` is the front tyre's lateral distance from the
 * vehicle centreline. The referee adds a one-degree margin between the drive
 * lock and displayed maximum steering angle.
 */
export function steeringAngleForOuterTurnMm(
  wheelbaseMm: number,
  outerRadiusMm: number,
  lateralOffsetMm: number,
): number {
  if (!Number.isFinite(wheelbaseMm) || !Number.isFinite(outerRadiusMm) ||
      !Number.isFinite(lateralOffsetMm) || wheelbaseMm <= 0 ||
      outerRadiusMm <= wheelbaseMm || lateralOffsetMm < 0) {
    throw new RangeError(`Invalid outer-turn geometry: wheelbase=${wheelbaseMm}, radius=${outerRadiusMm}, offset=${lateralOffsetMm}`);
  }
  // Pythagoras gives the radius from the turn centre to the front outer tyre;
  // subtract the tyre's lateral offset to recover the bicycle-model axle path.
  const axleRadiusMm = Math.sqrt((outerRadiusMm - wheelbaseMm) * (outerRadiusMm + wheelbaseMm)) - lateralOffsetMm;
  if (!(Number.isFinite(axleRadiusMm) && axleRadiusMm > 0)) {
    throw new RangeError(`Outer-turn geometry leaves no positive axle radius: wheelbase=${wheelbaseMm}, radius=${outerRadiusMm}, offset=${lateralOffsetMm}`);
  }
  const driveLockDeg = Math.atan(wheelbaseMm / axleRadiusMm) * 180 / Math.PI;
  const maxSteerDeg = driveLockDeg + 1;
  if (!(maxSteerDeg > 0 && maxSteerDeg < 90)) {
    throw new RangeError(`Invalid derived steering angle: wheelbase=${wheelbaseMm}, radius=${outerRadiusMm}, offset=${lateralOffsetMm}, angle=${maxSteerDeg}`);
  }
  return maxSteerDeg;
}
