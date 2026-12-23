// The frozen contract for OPUS-DIG-05. Lead owns this file. Workers read it and never edit it; ask the lead for a change.
//
// Frames
//   Site      [east, north, up] metres. up is measured from the bowl FLOOR, not from site grade.
//   Renderer  [east, up, -north].
//   Machine   EARTH-01 local [x forward, y up, z right]. The excavator root is at site (0, 6, 0) facing east.
//   Truck     EARTH-01 tray local, origin at the rear axle at grade. Heading h is radians, counter-clockwise from east.
// Time        Fixed ticks, 60 a second. Nothing in motion, witness, soil or app/sim may read a clock or Math.random.
// Words       bank volume = soil measured in the ground before it is cut, m3.
//             fill        = soil drawn in the bucket, m3. Never more than the bucket really holds.
//             credit      = the game's integer litres, 600 a cell. The HOST owns it. This slice only proposes.
//             spill       = soil that left the bucket and did not land in the tray.
export type P3 = [number, number, number];
export interface Joints { yaw: number; boom: number; stick: number; bucket: number }
export type JointName = keyof Joints;
export const JOINTS: readonly JointName[] = ["yaw", "boom", "stick", "bucket"];
export interface Truck { x: number; y: number; h: number }

/** Everything a contact answer depends on. Two snapshots with the same id are the same instant of the same world. */
export interface Snapshot { tick: number; joints: Joints; truck: Truck; tip: number; id: string }

/** What the operator is asking for this tick. Rates are -1..1. */
export interface Intent {
  yaw: number; boom: number; stick: number; bucket: number;
  /** Held: work the cycle for me. Any joint rate beyond 0.1 overrides it at once. */
  cycle: boolean;
  /** Edge, true for one tick. Stop everything and drop any plan. */
  cancel: boolean;
  /** Edges, true for one tick. */
  enter: boolean; inspect: boolean; again: boolean;
  /** Held with cycle: stop pulling early and carry a lighter scoop. */ light?: boolean;
  /** The driver goes, whatever is in the tray. Only heard by a slice made with `leaves`. */ away?: boolean;
}
export const IDLE: Intent = { yaw: 0, boom: 0, stick: 0, bucket: 0, cycle: false, cancel: false, enter: false, inspect: false, again: false };

// ------------------------------------------------------------------ motion (Opus A)
export interface SelfContact { clear: boolean; /** Signed gap, metres. Negative is overlap depth. */ gap: number; pair: [string, string] }
export interface MotionState { joints: Joints; /** rad/s */ rate: Joints; stop: null | { joint: JointName; why: "limit" | "self" } }
export type Task = "cut" | "lift" | "swing" | "dump" | "return";
export interface Plan { ok: true; task: Task; ticks: number; /** Pure. at(0) is the start pose, at(ticks) the end pose. */ at(tick: number): Joints; notes: string[] }
export interface Refusal { ok: false; task: Task; why: string; /** The nearest pose that was tried, if any. */ nearest?: Joints }
export interface MotionModule {
  /** Top joint speeds and ramp time. Assumed, not sourced. */
  readonly speed: { max: Joints; rampTicks: number };
  start(joints: Joints): MotionState;
  /** One tick of direct control. Pure. Stops at joint limits and before self-contact, and says which. */
  step(m: MotionState, want: Joints): MotionState;
  self(j: Joints): SelfContact;
  /** Joint angles that put the TOOTH TIP at a site point with a given absolute bucket angle, or null. */
  toothAt(site: P3, attitude: number): Joints | null;
  plan(task: Task, from: Joints, at: { cell: number; truck: Truck }): Plan | Refusal;
}

// ------------------------------------------------------------------ witness (Opus B)
export type Verdict = "clear" | "graze" | "contact" | "unknown" | "stale" | "bad-transform";
export interface Finding {
  /** Stable: same two shapes, same id, whatever the order or the pose. */
  id: string; pair: [string, string]; verdict: Verdict;
  /** Ticks. For contact: first contact lies inside. For clear: the whole span checked. */
  interval: [number, number];
  /** Metres. low is a safe lower bound on the distance through the interval. */
  gap: { value: number; low: number; error: number };
  /** Nearest points, each in its own shape's link frame, and in site coordinates. */
  points: { a: P3; b: P3; site: P3 } | null;
  provenance: { from: string; to: string; shapes: string; method: string };
  /** Anything uncertain before the finding stays here; a later clear never erases it. */
  earlier: { interval: [number, number]; verdict: Verdict; why: string }[];
}
export interface WitnessModule {
  readonly pairs: readonly { id: string; a: string; b: string; why: string }[];
  /** Everything between two snapshots, joints and truck moving linearly with tick. Worst finding first. */
  sweep(a: Snapshot, b: Snapshot, o?: { tolerance?: number; pairs?: readonly string[]; expect?: { from?: string; to?: string } }): Finding[];
  /** Quick distance at one instant, for a host that wants to stop before steel meets steel. */
  near(s: Snapshot, pairs?: readonly string[]): { id: string; gap: number };
}

// ------------------------------------------------------------------ soil (Opus C)
export interface Capacity { struck: number; heaped: number; error: number; drawnFull: number; closed: boolean }
/** Ground inside the dig limits as a height grid, metres above floor (0 uncut, negative cut). Row by row, south to north. */
export interface Bank { readonly nx: number; readonly ny: number; readonly h: Float64Array; version: number }
export interface Cut { /** m3 leaving the ground this step. */ bank: number; byCell: number[]; /** m3 that stayed in the bucket. */ kept: number; /** m3 pushed aside: loosened, not in the bucket, not measured further. */ pushed: number; /** 0..1, share of the cutting edge in uncut ground. */ bite: number; outside: boolean }
export interface Pour { /** m3 leaving the bucket this step. */ out: number; tray: number; rail: number; ground: number; /** m3 the model cannot place. */ unmeasured: number; /** Where the stream is centred, site metres. */ at: P3 | null }
export interface SoilModule {
  readonly capacity: Capacity;
  create(): Bank;
  /** The bucket moved from a to b with `fill` m3 aboard. Changes the bank. */
  cut(bank: Bank, a: Joints, b: Joints, fill: number): Cut;
  /** What pours out at this pose in one tick. Changes nothing. */
  pour(j: Joints, fill: number, truck: Truck, tip: number): Pour;
  /** Host accepted a cell: lay it flat at the game's 0.5 m depth. A game step, not a measurement. */
  settle(bank: Bank, cell: number): void;
  height(bank: Bank, e: number, n: number): number;
}

// ------------------------------------------------------------------ the slice (lead)
/** One dump, measured. tray + rail + ground + unmeasured = out. */
export interface Outcome { tick: number; from: number; out: number; tray: number; rail: number; ground: number; unmeasured: number; landed: number; spilled: number; /** Steel: how close the arm came to the truck on the way, if that was read. */ closest: { id: string; gap: number; tick: number } | null }
export type Cue = { id: string; text: string; tone: "ask" | "ok" | "no" } | null;
export type Proposal =
  | { type: "bite"; tick: number; cell: number; litres: number; measured: { bank: number; fill: number } }
  | { type: "land"; tick: number; litres: number; measured: { tray: number; out: number } }
  | { type: "spill"; tick: number; litres: number; measured: { rail: number; ground: number; unmeasured: number } }
  | { type: "strike"; tick: number; pair: string; interval: [number, number] };
export interface Frame {
  tick: number; seat: "ground" | "cab"; joints: Joints; rate: Joints; truck: Truck; tip: number;
  /** m3 drawn in the bucket. */ fill: number; /** Integer litres the host says are aboard. */ credit: { bucket: number; bed: number; spilled: number; cells: number[] };
  bank: Bank; cut: Cut | null; pour: Pour | null; stop: null | { why: "limit" | "self" | "steel" | "ground"; what: string };
  task: Task | null; cue: Cue; /** True once the truck has gone for good. */ gone?: boolean; finding: Finding | null; /** How the last finished dump went. Added after v01; optional to read. */ outcome?: Outcome | null; /** Game litres already in the tray from the dump going on now, not yet credited. For drawing only. */ landing?: number; /** While inspecting: joints, truck and fill are those of this moment, not of now. */ moment?: number | null; inspecting: boolean; proposals: Proposal[];
}

// ------------------------------------------------------------------ operator (Sonnet A) and look (Sonnet B)
export interface Operator { /** Called once a tick. Edges are true once. */ poll(): Intent; /** Called once a drawn frame. */ show(f: Frame): void; /** Pause, focus loss or a hidden page: everything returns to rest. */ release(): void; readonly reduced: boolean; dispose(): void }
export interface Counts { draws: number; triangles: number; textures: number; geometries: number; particles: number }
export interface Look { /** Called once a drawn frame. dt is seconds since the last one, for eye-candy only. */ draw(f: Frame, dt: number, reduced: boolean): void; setQuality(q: "full" | "low"): void; counts(): Counts; view: "cab" | "outside" | "truck"; reset(): void; dispose(): void }
/** Litres. Up to this much over the side is an ordinary load, not a mistake. A game choice. */
export const SLID = 100;
