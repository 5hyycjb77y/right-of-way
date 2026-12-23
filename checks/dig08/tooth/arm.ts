// The bucket's digging edges in local metres, from four joint angles. No assistance here: it says where the steel is, never where it should go.
import { EXCAVATOR as X } from "../earth/src/linkage"; import { TURN } from "./site"; import type { Edge, Joints, P3 } from "./types";
/** Where the root stands: local origin in plan, at the ground's own height there. Plumb; the ground's slight fall under the tracks is not followed. */
export interface Stand { y: number }
/** Bucket-frame lines across the bucket. Tooth tips and the front of the cutting edge as drawn in EARTH-01; the shell line is its lowest drawn corners. */
export const TEETH = [-0.4, -0.2, 0, 0.2, 0.4], TOOTH_HALF = 0.031, LIP = [1.142, 0.03] as const, LIP_HALF = 0.448, SHELL_HALF = 0.42;
/** The drawn bucket's outline side on, from its mouth round to the cutting edge. Copied from earth/src/excavator-parts.ts, which brings a whole picture library with it; test-cut.ts holds the two together. */
export const SHELL: readonly (readonly [number, number])[] = [[0.19, -0.29], [0.182, 0.02], [0.2, 0.13], [0.255, 0.215], [0.36, 0.272], [0.5, 0.29], [0.68, 0.312], [0.8, 0.312], [0.92, 0.272], [1.02, 0.185], [1.1, 0.075], [1.122, 0.04]];
export const SHELL_LINE = [[1.02, 0.185], [0.92, 0.272], [0.8, 0.312], [0.68, 0.312], [0.5, 0.29], [0.36, 0.272]] as const;
export const LINES: readonly { id: string; kind: Edge["kind"]; p: readonly [number, number]; z0: number; z1: number }[] = [
  ...TEETH.map((z, i) => ({ id: `tooth-${i + 1}`, kind: "tooth" as const, p: X.tooth, z0: z - TOOTH_HALF, z1: z + TOOTH_HALF })), { id: "lip", kind: "lip", p: LIP, z0: -LIP_HALF, z1: LIP_HALF },
  ...SHELL_LINE.map((p, i) => ({ id: `shell-${i + 1}`, kind: "shell" as const, p, z0: -SHELL_HALF, z1: SHELL_HALF }))];
export interface Bucket { /** Bucket pin, local metres. */ pin: P3; /** Turn of the bucket in the arm's own plane, radians. */ angle: number; /** Turn of the arm plane about up, counter-clockwise from east. */ plane: number; put(p: readonly [number, number], z: number): P3 }
export function bucketAt(j: Joints, stand: Stand): Bucket {
  const a1 = j.boom, a2 = a1 + j.stick, a3 = a2 + j.bucket, r = X.boomPivot[0] + X.stickPivot[0] * Math.cos(a1) + X.bucketPivot[0] * Math.cos(a2), y = X.boomPivot[1] + X.stickPivot[0] * Math.sin(a1) + X.bucketPivot[0] * Math.sin(a2), plane = TURN + j.yaw, c = Math.cos(plane), s = Math.sin(plane), c3 = Math.cos(a3), s3 = Math.sin(a3);
  const put = (p: readonly [number, number], z: number): P3 => { const f = r + p[0] * c3 - p[1] * s3; return [f * c + z * s, stand.y + y + p[0] * s3 + p[1] * c3, -f * s + z * c]; }; return { pin: put([0, 0], 0), angle: a3, plane, put };
}
export const edgesAt = (j: Joints, stand: Stand, kinds?: readonly Edge["kind"][]): Edge[] => { const b = bucketAt(j, stand); return LINES.filter(l => !kinds || kinds.includes(l.kind)).map(l => ({ id: l.id, kind: l.kind, a: b.put(l.p, l.z0), b: b.put(l.p, l.z1) })); };
export const middleTooth = (j: Joints, stand: Stand): P3 => bucketAt(j, stand).put(X.tooth, 0);
/** Joints part of the way from one tick to the next. The game moves them in straight lines between ticks. */
export const between = (a: Joints, b: Joints, t: number): Joints => ({ yaw: a.yaw + (b.yaw - a.yaw) * t, boom: a.boom + (b.boom - a.boom) * t, stick: a.stick + (b.stick - a.stick) * t, bucket: a.bucket + (b.bucket - a.bucket) * t });
/** No point of the bucket can go faster than this between two ticks, metres. Each joint turns a chain no longer than the arm at full stretch. */
export const reachOf = (a: Joints, b: Joints): number => 10.4 * Math.abs(b.yaw - a.yaw) + 9.8 * Math.abs(b.boom - a.boom) + 4.2 * Math.abs(b.stick - a.stick) + 1.3 * Math.abs(b.bucket - a.bucket);
