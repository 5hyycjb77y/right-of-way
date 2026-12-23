// Site fixture and frame changes. Lead owns this file.
import { TIPPER as T } from "../earth/src/linkage";
import type { Joints, P3, Snapshot, Truck } from "./types";
export const TICKS = 60, BITE = 600, BED = 3600;
/** Excavator root, site metres. */
export const PIVOT = { e: 0, n: 6 } as const;
/** Game blockers from the brief. They are rules, not steel: keep them out of steel verdicts. */
export const BLOCKERS = [{ id: "track-base", e: 0, n: 6, width: 4.8, depth: 3 }, { id: "dig-limits", e: 0, n: 11.833333, width: 3.6, depth: 4 }] as const;
export const DIG = { e0: -1.8, e1: 1.8, n0: 9.833333, n1: 13.833333, depth: 0.5, cellE: 0.9, cellN: 4 / 3 } as const;
export const cell = (i: number) => ({ e: (i % 4 - 1.5) * 0.9, n: 10.5 + Math.floor(i / 4) * 4 / 3 });
export const cellAt = (e: number, n: number) => (e < DIG.e0 || e >= DIG.e1 || n < DIG.n0 || n >= DIG.n1 ? -1 : Math.min(3, Math.floor((e - DIG.e0) / 0.9)) + 4 * Math.min(2, Math.floor((n - DIG.n0) / (4 / 3))));
/** The host's own parking rule, centre one metre ahead of the axle. A game rule. */
export const spotted = (t: Truck) => Math.hypot(t.x + Math.cos(t.h), t.y + Math.sin(t.h)) <= 1.65 && Math.abs(Math.sin(t.h)) < 0.34;
/** Where the tray opening really is, in truck-local x, from the EARTH-01 body. */
export const TRAY = { x0: T.hinge[0] + T.bed.tail, x1: T.hinge[0] + T.bed.front, half: T.bed.half, rail: T.hinge[1] + T.bed.floor + T.bed.wall + 0.0725, floor: T.hinge[1] + T.bed.floor } as const;

export const toRender = (p: P3): P3 => [p[0], p[2], -p[1]];
export const fromRender = (p: P3): P3 => [p[0], -p[2], p[1]];
export const exToSite = (p: P3): P3 => [PIVOT.e + p[0], PIVOT.n - p[2], p[1]];
export const siteToEx = (p: P3): P3 => [p[0] - PIVOT.e, p[2], PIVOT.n - p[1]];
export const truckToSite = (t: Truck, p: P3): P3 => { const c = Math.cos(t.h), s = Math.sin(t.h); return [t.x + p[0] * c + p[2] * s, t.y + p[0] * s - p[2] * c, p[1]]; };
export const siteToTruck = (t: Truck, p: P3): P3 => { const c = Math.cos(t.h), s = Math.sin(t.h), e = p[0] - t.x, n = p[1] - t.y; return [e * c + n * s, p[2], e * s - n * c]; };

/** FNV-1a over the exact bits, so any change to any number changes the id. */
export function snapshot(tick: number, joints: Joints, truck: Truck, tip = 0): Snapshot {
  const f = new Float64Array([tick, joints.yaw, joints.boom, joints.stick, joints.bucket, truck.x, truck.y, truck.h, tip]).map(v => v + 0), b = new Uint8Array(f.buffer); let a = 0x811c9dc5, c = 0x1000193;
  for (const v of b) { a = Math.imul(a ^ v, 0x01000193) >>> 0; c = Math.imul(c ^ (v + 7), 0x01000193) >>> 0; }
  return { tick, joints: { ...joints }, truck: { ...truck }, tip, id: `s${tick}-${a.toString(16).padStart(8, "0")}${c.toString(16).padStart(8, "0")}` };
}
/** The waiting truck: rear axle one metre behind the target, so the host's bed centre sits at (0, 0). */
export const SPOTS: Record<"good" | "short" | "wide" | "skew", Truck> = { good: { x: -1, y: 0, h: 0 }, short: { x: -3.6, y: 0, h: 0 }, wide: { x: -1, y: -1.35, h: 0 }, skew: { x: -1.1, y: 0.35, h: 0.3 } };
