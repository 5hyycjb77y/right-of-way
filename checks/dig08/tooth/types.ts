// The shapes DIG-07's tooth passes round. The file itself never came across with the rest, so this is read back from the code that fills and reads them.
import type { Joints, P3 } from "../contract/types";
export type { Joints, P3 };
type Corners = readonly [string, string, string];
/** One digging line of the bucket at one instant, end to end. */
export interface Edge { readonly id: string; readonly kind: "tooth" | "lip" | "shell"; readonly a: P3; readonly b: P3 }
/** Triangles in local metres, [x, up, -north]. Frozen by makeGround. */
export interface Ground {
  readonly id: string; readonly source: string; readonly synthetic: boolean; readonly points: Float64Array; /** Three points to a triangle, by number. */ readonly triangles: Uint32Array; readonly faces: readonly string[]; readonly corners: readonly Corners[];
  /** Height and triangle under a plan point. Null where there is no ground. */ at(x: number, z: number): { y: number; triangle: number } | null; /** Triangles whose boxes meet this one, lowest number first. */ near(x0: number, z0: number, x1: number, z1: number): number[];
}
/** The marked strip as opened so far. `floor` is NaN where nothing was cut. */
export interface Opened { readonly u0: number; readonly w0: number; readonly cell: number; readonly nu: number; readonly nw: number; readonly floor: Float32Array; version: number }
/** Steel meeting the ground or leaving it. `from` and `to` are ticks: the change lies between them. */
export interface Touch { readonly edge: string; readonly kind: Edge["kind"]; readonly reading: "touch" | "miss" | "unknown"; readonly from: number; readonly to: number; readonly at: P3 | null; readonly face: string | null; readonly corners: Corners | null; readonly low: number; readonly why: string }
/** The host's name for a cut. It is copied whole and nothing here reads inside it. */
export type CutId = Readonly<Record<string, string | number>>;
/** One stroke, frozen, for a host to take or refuse. */
export interface CandidateCut {
  readonly schema: "row.candidate-cut/1"; readonly id: CutId; readonly live: true; readonly ground: { readonly id: string; readonly source: string; readonly synthetic: boolean }; readonly time: { readonly from: number; readonly to: number; readonly perSecond: 60 }; readonly touched: { readonly first: Touch | null; readonly last: Touch | null };
  readonly faces: readonly { readonly face: string; readonly corners: Corners; readonly area: number }[]; readonly footprint: { readonly rings: readonly (readonly (readonly [u: number, w: number])[])[]; readonly survey: readonly (readonly (readonly [east: number, north: number])[])[]; readonly area: number; readonly error: number };
  readonly requestedBank: { readonly volume: number; readonly error: number; readonly method: string }; readonly limit: { readonly kind: "experimental"; readonly depth: number; readonly heldBack: number }; readonly loose: { readonly bucketStruck: number; readonly bucketHeaped: number; readonly inBucket: null; readonly swell: null; readonly why: string };
  readonly missing: readonly string[]; readonly credit: null;
}
