// A pass is where the arm began and which levers were held on which tick. Replaying it is the same arithmetic the hands went through.
import { motion } from "../motion/index"; import type { Joints } from "./types";
export type Hands = readonly [yaw: number, boom: number, stick: number, bucket: number];
export interface Tape { schema: "row.lever-tape/1"; start: Joints; ticks: number; /** Only the ticks where the levers changed. */ levers: readonly (readonly [tick: number, ...hands: Hands])[]; by: string }
/** The tooth hangs 0.95 m over the far end of the strip. */
export const START: Joints = { yaw: 0, boom: 0.3630436883861031, stick: -0.9873723721324739, bucket: -0.7370281328092062 };
/** The keys as practised: lever, way, first tick, last tick. The recorded pass was pressed on real keys and has its own ticks; see tape.json. */
export const PRACTICE: readonly (readonly [keyof Joints, 1 | -1, number, number])[] = [["boom", -1, 20, 39], ["stick", -1, 35, 116], ["boom", 1, 44, 63], ["boom", 1, 68, 73], ["boom", -1, 73, 81], ["boom", -1, 98, 103], ["boom", -1, 108, 115], ["bucket", -1, 116, 190], ["boom", 1, 120, 205]];
export function tapeOf(keys: typeof PRACTICE, ticks: number, by: string, start = START): Tape { const levers: [number, number, number, number, number][] = []; let was = ""; for (let t = 0; t < ticks; t++) { const h = { yaw: 0, boom: 0, stick: 0, bucket: 0 }; for (const [k, v, a, b] of keys) if (t >= a && t < b) h[k] += v; const now = [h.yaw, h.boom, h.stick, h.bucket] as const; if (now.join() !== was) { levers.push([t, ...now]); was = now.join(); } } return { schema: "row.lever-tape/1", start, ticks, levers, by }; }
/** Joints after 0, 1, 2 ... ticks, and where the arm's own stops held it. */
export function replay(tape: Tape): { joints: Joints[]; stops: { tick: number; joint: string; why: string }[] } {
  let m = motion.start(tape.start), k = 0, h: Hands = [0, 0, 0, 0]; const joints = [m.joints], stops: { tick: number; joint: string; why: string }[] = []; let last = "";
  for (let t = 0; t < tape.ticks; t++) { while (k < tape.levers.length && tape.levers[k][0] <= t) { const [, ...v] = tape.levers[k++]; h = v; } m = motion.step(m, { yaw: h[0], boom: h[1], stick: h[2], bucket: h[3] }); joints.push(m.joints); const s = m.stop ? `${m.stop.joint} ${m.stop.why}` : ""; if (m.stop && s !== last) stops.push({ tick: t + 1, joint: m.stop.joint, why: m.stop.why }); last = s; } return { joints, stops };
}
