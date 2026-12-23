// The shapes DIG-08's roaming digger passes round. The file itself never came across with the rest, so this is read back from the code that fills and reads them.
import type { Edge, Ground, Joints, P3 } from "../tooth/types";
export type { Ground, Joints, P3 };
/** A rotation by columns: forward, up, right. */
export type Turn3 = readonly [number, number, number, number, number, number, number, number, number];
/** Where the machine's root stands in the world, [x, up, -n], and how it leans. */
export interface Base { readonly p: P3; readonly r: Turn3 }
export interface Stance { readonly base: Base; readonly joints: Joints }
/** Ten by ten cells of opened ground. NaN where nothing was cut; `low` and `high` hold what the floor must lie between. */
export interface Block { readonly bx: number; readonly bn: number; readonly floor: Float32Array; readonly low: Float32Array; readonly high: Float32Array }
export interface Opened { readonly revision: number; readonly blocks: ReadonlyMap<number, Block> }
/** Only the cells of a block that the steel reached. A null floor is a cell it didn't cut, a null `high` one with no upper bound yet. */
export interface PatchBlock { readonly bx: number; readonly bn: number; readonly cells: readonly number[]; readonly floor: readonly (number | null)[]; readonly low: readonly number[]; readonly high: readonly (number | null)[] }
export interface Dirt { readonly ground: Ground; /** Ground as it is now under a plan point. Null where nobody knows. */ at(x: number, n: number): { h: number; on: string; cut: boolean } | null }
/** How deep digging may go. `floor` is null where the limit has nothing to say. */
export interface Limit { readonly name: string; readonly source: string; readonly assumed: string; readonly floor: (x: number, n: number, lay: number) => number | null; readonly doubt: { readonly by: number; readonly why: string } }
/** One stroke's number from one host: the ground it was measured on and the ground it would make. */
export interface CutId { readonly event: string; readonly generation: number; readonly on: number; readonly makes: number }
/** The bucket's steel as the cut tells it apart. */
export type Part = "lip" | "shell" | `tooth-${number}`;
/** Steel crossing the surface. `part` names a line of the bucket, such as shell-3. */
export interface Contact { readonly part: string; readonly kind: Edge["kind"]; readonly what: "in" | "out"; readonly from: number; readonly to: number; readonly at: P3; /** East, north and EL. */ readonly project: [number, number, number] | null; readonly face: string; readonly corners: readonly string[]; readonly on: "soil" | "opened" | "gone" }
export interface Unresolved { readonly kind: "no ground" | "reader" | "no target" | "near target"; readonly what: string; readonly from: number; readonly to: number; readonly area: number; readonly why: string }
/** Bank measure, m3, and what it must lie between. */
export interface Bank { readonly volume: number; readonly low: number; readonly high: number }
export interface TileChange { readonly tile: [x: number, n: number]; /** XL's own number for it, or null outside XL. */ readonly xl: number | null; readonly cells: number; readonly bank: Bank }
/** One stroke, frozen, for a host to take or refuse. It is worth nothing by itself. */
export interface Proposal {
  readonly schema: "row.candidate-cut/2"; readonly id: CutId; readonly live: true; readonly ground: { readonly id: string; readonly source: string; readonly synthetic: boolean }; readonly limit: { readonly name: string; readonly source: string; readonly heldBack: number }; readonly time: { readonly from: number; readonly to: number; readonly perSecond: 60 }; readonly stance: { readonly from: Stance; readonly to: Stance };
  readonly first: Contact | null; readonly last: Contact | null; readonly faces: readonly { readonly face: string; readonly corners: readonly string[]; readonly area: number }[]; readonly tiles: readonly TileChange[]; readonly bank: Bank; readonly area: number; readonly loose: { readonly bucketStruck: number; readonly bucketHeaped: number; readonly inBucket: null; readonly swell: null; readonly why: string };
  readonly unresolved: readonly Unresolved[]; readonly patch: readonly PatchBlock[]; readonly credit: null; /** Ties the numbers to the patch. Not a signature. */ readonly digest: string;
}
export interface Pull { readonly tick: number; readonly contacts: readonly Contact[]; readonly unresolved: readonly Unresolved[]; readonly proposal: Proposal | null; readonly biting: { readonly at: P3; readonly depth: number; readonly speed: number } | null; readonly credit: null }
/** A point that carries the machine. */
export interface Foot { readonly id: string; readonly track: "left" | "right"; readonly at: P3 }
/** Daylight under one track, metres. NaN if none of it could be read. */
export interface Gap { readonly min: number; readonly max: number; readonly mean: number; /** Share within 10 mm of the ground. */ readonly touching: number }
export interface Support { readonly how: "plumb" | "fitted"; readonly state: "resting" | "unknown"; readonly base: Base; readonly pitch: number; readonly roll: number; readonly feet: readonly Foot[]; readonly gaps: { readonly left: Gap; readonly right: Gap }; /** How far the weight can move before it tips, and the lean it tips to. */ readonly rock: { readonly margin: number; readonly pitch: number; readonly roll: number } | null; /** m2 of track over ground nobody knows. */ readonly unknown: number; readonly why: string }
