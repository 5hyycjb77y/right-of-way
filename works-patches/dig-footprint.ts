// The Works game consumes this v4-only adapter; the W2B source stays read-only.
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { gradeOf } from "../mech/dig";
import {
  excavationDecision,
  type DerivedRuleZones,
  type ExcavationProposal,
  type RuleDecision,
} from "../works/rules";

export type PhysicalBiteFootprint = Pick<ExcavationProposal, "x" | "y" | "lengthMm" | "widthMm" | "rotationDeg">;
export type CandidateExcavationIntent = Omit<ExcavationProposal, "x" | "y" | "lengthMm" | "widthMm" | "rotationDeg">;

type GradePoint = { readonly easting: number; readonly northing: number; readonly elevation: number };
function pointKey(point: GradePoint): string {
  return [point.easting, point.northing, point.elevation].map(value => Math.round(Number(value) * 1_000_000)).join(":");
}

/** Read the complete changed TIN patch, including D9's 100 mm taper rim. */
export function candidateBiteFootprint(start: ModelState, candidate: ModelState): PhysicalBiteFootprint {
  const before = gradeOf(start);
  const after = gradeOf(candidate);
  if (!before || !after) throw new Error("D9 candidate footprint needs both saved grading surfaces.");
  const original = new Set(before.points.map(pointKey));
  const changed = after.points.filter(point => !original.has(pointKey(point)));
  if (changed.length < 4 || changed.some(point => ![point.easting, point.northing, point.elevation].every(value => Number.isFinite(Number(value)))))
    throw new Error("D9 candidate has no measurable physical bite boundary.");
  // Civil quantities coerce to their SI value (metres), even when the record is authored in mm.
  const xs = changed.map(point => Number(point.easting) * 1000), ys = changed.map(point => Number(point.northing) * 1000);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const lengthMm = maxX - minX, widthMm = maxY - minY;
  if (!(lengthMm > 0 && widthMm > 0)) throw new Error("D9 candidate footprint is degenerate.");
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, lengthMm, widthMm, rotationDeg: 0 };
}

/** Match the Works excavation proposal to actual edited TIN bounds before evaluating it. */
export function excavationDecisionForCandidate(
  zones: DerivedRuleZones,
  start: ModelState,
  candidate: ModelState,
  intent: CandidateExcavationIntent,
): { readonly footprint: PhysicalBiteFootprint; readonly proposal: ExcavationProposal; readonly decision: RuleDecision } {
  const footprint = candidateBiteFootprint(start, candidate);
  const proposal: ExcavationProposal = { ...intent, ...footprint };
  return { footprint, proposal, decision: excavationDecision(zones, proposal) };
}
