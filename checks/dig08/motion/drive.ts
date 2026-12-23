// Direct control, one tick at a time. Four independent joints with top speeds, a short ramp, soft ends and a guard against the arm meeting itself.
import { EXCAVATOR as X, clamp } from "../earth/src/linkage"; import { TICKS } from "../contract/site"; import { JOINTS, type JointName, type Joints, type MotionState } from "../contract/types"; import { PAIRS, near, selfGap } from "./shapes";
/** Assumed, not sourced. rad/s. */
export const MAX: Joints = { yaw: 0.9, boom: 0.45, stick: 0.7, bucket: 1.2 }, RAMP = 14;
/** The arm is held this far from itself, metres. Assumed: about the width of a hose. */
export const MARGIN = 0.04;
/** How hard a closing gap may be braked, m/s2. Assumed. */
const EASE = 3, LOOK = 0.7, INF: readonly [number, number] = [-Infinity, Infinity];
export const RANGE: Record<JointName, readonly [number, number]> = { yaw: INF, boom: X.range.boom, stick: X.range.stick, bucket: X.range.bucket };
const gapOf = (j: Joints) => selfGap(j.yaw, j.boom, j.stick, j.bucket), num = (v: number) => (Number.isFinite(v) ? v : 0);
export const start = (joints: Joints): MotionState => { const j = {} as Joints; for (const k of JOINTS) { const v = joints[k]; if (!Number.isFinite(v)) throw new RangeError(`${k} must be a finite number, got ${v}`); j[k] = clamp(v, RANGE[k][0], RANGE[k][1]); } return { joints: j, rate: { yaw: 0, boom: 0, stick: 0, bucket: 0 }, stop: null }; };

/** want is -1..1 of top speed for each joint. */
export function step(m: MotionState, want: Joints): MotionState {
  const joints = { ...m.joints }, rate = {} as Joints, go = {} as Joints; let stop: MotionState["stop"] = null;
  for (const k of JOINTS) {
    const top = MAX[k], a = top / RAMP, w = clamp(num(want[k]), -1, 1) * top, v0 = clamp(num(m.rate[k]), -top, top); let v = v0 + clamp(w - v0, -a, a);
    // Leave room to stop: the fastest speed from which the ramp still ends on the limit.
    const room = v > 0 ? RANGE[k][1] - joints[k] : joints[k] - RANGE[k][0];
    if (v !== 0 && Number.isFinite(room)) { const b = a / 2, most = room <= 1e-9 ? 0 : Math.min(room * TICKS, Math.sqrt(b * b + 2 * a * TICKS * room) - b); if (Math.abs(v) > most) v = Math.sign(v) * most; }
    if (w !== 0 && (w > 0 ? RANGE[k][1] - joints[k] : joints[k] - RANGE[k][0]) <= 1e-6 && !stop) stop = { joint: k, why: "limit" };
    rate[k] = v; go[k] = v / TICKS;
  }
  for (const k of JOINTS) if (go[k]) joints[k] = clamp(joints[k] + go[k], RANGE[k][0], RANGE[k][1]);
  if (gapOf(joints) < LOOK) {
    // Close in: move the joints one at a time, those that open the gap first, and slow or hold the ones that close it.
    for (const k of JOINTS) joints[k] = m.joints[k]; let g = gapOf(joints); const at = joints, wait: JointName[] = [];
    for (const k of JOINTS) { if (!go[k]) continue; const was = at[k]; at[k] = clamp(was + go[k], RANGE[k][0], RANGE[k][1]); const h = gapOf(at); if (h >= g) g = h; else { at[k] = was; wait.push(k); } }
    for (const k of wait) {
      const was = at[k], most = Math.sqrt(2 * EASE * Math.max(0, g - MARGIN)) / TICKS, full = clamp(was + go[k], RANGE[k][0], RANGE[k][1]); let part = 1, h = 0, ok = false;
      for (let n = 0; n < 4 && !ok; n++) { at[k] = was + (full - was) * part; h = gapOf(at); if (h >= g) ok = true; else if (h >= MARGIN && g - h <= most * 1.001 + 1e-5) ok = true; else part *= clamp(Math.min(most, g - MARGIN) / (g - h), 0, 0.98); if (part * Math.abs(full - was) < 1e-7) break; }
      if (ok) { g = h; rate[k] *= part; } else { at[k] = was; rate[k] = 0; }
      if (Math.abs(rate[k]) < 0.02 * MAX[k] && num(want[k]) * go[k] > 0 && g < MARGIN + 0.01) stop = { joint: k, why: "self" };
    }
  }
  return { joints, rate, stop };
}
export const self = (j: Joints) => { const gap = gapOf(j), p = PAIRS[near.pair]; return { clear: gap > 0, gap, pair: [p[0], p[1]] as [string, string] }; };
