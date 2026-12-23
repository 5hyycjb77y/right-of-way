// The excavator's motion: direct control, reach, self-contact and the five planned moves. Pure and deterministic.
import type { MotionModule } from "../contract/types"; import { MAX, RAMP, self, start, step } from "./drive"; import { toothAt } from "./reach"; import { plan } from "./plan";
export const motion: MotionModule = { speed: { max: MAX, rampTicks: RAMP }, start, step, self, toothAt, plan };
