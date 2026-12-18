/**
 * The 13 mm step-up maximum is sourced from ADA §§303/404.2.5 and CSA B651.
 * Applying it to game inputs remains a game rule: 15 mm is an explicit hard-stop
 * boundary for gameplay, not a standards limit. This helper does not certify a
 * route or alter speed.
 */
export const CHAIR_STEP_UP_MAX_MM = 13;
export const CHAIR_STOP_AT_MM = 15;
export const CHAIR_THRESHOLD_SOURCES = {
  maxStepUp: {
    basis: "sourced",
    title: "US Access Board ADA Chapter 4 §§303 and 404.2.5",
    url: "https://www.access-board.gov/ada/chapter/ch04/",
  },
  stopAt: {
    basis: "game-rule",
    note: "15 mm hard stop is a game boundary above the sourced 13 mm maximum.",
  },
} as const;

export type ChairThresholdReason =
  | "within-step-up-limit"
  | "above-step-up-limit"
  | "stop-height-reached";

export interface ChairThresholdDecision {
  readonly actor: "chair";
  readonly basis: "game-rule";
  readonly riseMm: number;
  readonly action: "step" | "stop";
  readonly reason: ChairThresholdReason;
  readonly maxStepUpMm: typeof CHAIR_STEP_UP_MAX_MM;
  readonly stopAtMm: typeof CHAIR_STOP_AT_MM;
  /** This rule has no speed control. */
  readonly speedOverride?: never;
}

export function evaluateChairStepUp(riseMm: number): ChairThresholdDecision {
  if (!Number.isFinite(riseMm) || riseMm < 0) {
    throw new RangeError("chair threshold rise must be a finite non-negative number");
  }

  const action = riseMm <= CHAIR_STEP_UP_MAX_MM ? "step" : "stop";
  const reason: ChairThresholdReason = riseMm >= CHAIR_STOP_AT_MM
    ? "stop-height-reached"
    : riseMm > CHAIR_STEP_UP_MAX_MM
      ? "above-step-up-limit"
      : "within-step-up-limit";

  return {
    actor: "chair",
    basis: "game-rule",
    riseMm,
    action,
    reason,
    maxStepUpMm: CHAIR_STEP_UP_MAX_MM,
    stopAtMm: CHAIR_STOP_AT_MM,
  };
}
