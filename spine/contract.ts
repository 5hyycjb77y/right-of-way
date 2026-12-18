// Right of Way, Sweet 8: the one contract between the spine (Opus) and the mechanic modules (Astra), and the shape
// Dot's engine pieces plug into. Types only: no behaviour lives here.
//
// Three rules this file exists to hold:
// 1. One geometry truth. Match.model (a MutinyBIM ModelState) is the only world. Render, sight, collision, plan view
//    and IFC all read it. Mechanism poses that the model does not store (a door's fold angle, a mast's height) live in
//    Match.mech, keyed by the model element they pose, and every reader poses from (element, state), never from a copy.
// 2. Every call a player sees says where it came from (Call.basis). "certified" means a Mutiny checker returned it.
//    "sampled" means a Mutiny checker answered each of a finite set of questions and the game reports the set.
//    "game-rule" means the game decided it. The HUD prints the basis. Nothing is promoted.
// 3. The model changes only by kernel commands, through Spine.apply, which logs them. A match is replayable from
//    (seed, model at start, inputs by tick); the log is evidence, not the source.
import type { Command, ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { PathObstacle, Vehicle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { MatchEvent } from "../modes/contract";

export const TICK_HZ = 60;
export const TICK_MS = 1000 / TICK_HZ;

/** Where a verdict came from. See rule 2. */
export type Basis = "certified" | "sampled" | "game-rule";
export interface Call {
  readonly basis: Basis;
  /** Player-facing words, e.g. "door stopped at 74.9° by your flatbed" or "no way out found in 18 checked moves". */
  readonly text: string;
  /** The Mutiny function that decided it, as package/path.ts:line, when basis is certified or sampled. */
  readonly ref?: string;
  readonly detail?: unknown;
}

/** A machine type. Vehicle is the swept-path checker's own type: the referee sees exactly this. */
export interface MachineDef extends Vehicle {
  readonly type: string; // by type, never a make: "yard flatbed", "reach stacker", "walker"
  readonly name: string;
  readonly maxSpeed: number; // mm/s
  readonly accel: number; // mm/s²
  readonly cab: number; // eye height, mm above the machine's ground
  readonly cabX: number; // longitudinal eye offset from rear axle
  /** A mast or boom whose top moves. Its layer's z[1] is posed from CrewState.mast. */
  readonly mast?: { readonly layer: string; readonly loweredTop: number; readonly raisedTop: number; readonly speed: number };
}

export interface Point { x:number; y:number; z:number }
export interface Pose extends Point { h:number; level:string }
export interface Beam { from:Point; to:Point }
export interface Shot extends Beam { tick:number; crew:string; team:number; transmission:number; hit?:string; tagged:boolean }
export interface Sight { transmission:number; stopMm?:number }

export interface CrewState {
  readonly id: string; // stable, unique: obstacle ids and attribution depend on it (see SPINE-3 in the spec)
  readonly team: number;
  /** Geometry and decals visible to this crew. Presence remains global. */
  zones: string[];
  def: MachineDef;
  pose: Pose;
  v: number; // mm/s along heading
  steer: number; // degrees
  mast: number; // current mast top, mm (loweredTop when no mast)
  holdUntil: number; // tick; survey hold from a laser tag
  pinnedSince: number | null; // tick the Boxed In sample first found no way out
  carrying: boolean; // Capture the Beacon
  human: boolean;
}

/** Fixed-step input, one per crew per tick. The only thing a client ever sends. */
export interface Input {
  readonly throttle: number; // -1..1
  readonly steer: number; // -1..1
  readonly buttons: number; // bitmask: Button
  readonly aimYaw?: number; // degrees, relative to heading
  readonly aimPitch?: number;
  readonly action?: { paper?:{x:number;y:number}; elementId?:string; slot?:number; raise?:boolean; open?:boolean; crank?:boolean; power?:boolean };
}
export const enum Button { Laser = 1, Foam = 2, Mast = 4, Use = 8, Ping = 16, Walk = 32 }

/** State of a mechanism the model holds as parts but does not pose. Keyed by the model element it poses. */
export interface MechState {
  readonly elementId: string; // the door, rack or panel in Match.model
  readonly kind: "fold-door" | "breaker" | "worklight" | "exit-door" | "toy-turn" | "toy-slide" | "toy-latch" | "toy-dock";
  value: number; // fold angle in degrees; 1/0 for a breaker closed/open; aim in degrees; latch 1/0
  target: number;
  readonly circuit?: string; // the service_link that powers it, read from the model
}

export interface LogEntry {
  /** Global match order, independent of the hub's command sequence. */
  readonly ordinal?: number;
  /** Host-only scoring evidence, including completed pours, stamps and trial receipts. */
  readonly modeEvent?: MatchEvent;
  readonly challenge?: { item:"hand-crank"|"photo-eye"; part:string };
  readonly tagOut?: {victim:string;by:string};
  readonly stallDrop?: string;
  readonly shot?: Shot;
  readonly seq?: number;
  readonly work?: number;
  readonly tick: number;
  readonly crew?: string;
  readonly command?: Command; // applied to the model through Spine.apply
  readonly call?: Call;
  readonly mech?: { readonly elementId: string; readonly value: number };
}

export interface Match {
  state: Record<string,any>;
  /** Serialized mode-specific continuation state, reserved for the v1.0 mode set. */
  modeState: Record<string,any>;
  scores: number[];
  rng: number;
  seq: number;
  workerResults: import("../mech/replay-worker").WorkerReceipt[];
  replay:boolean;
  last:Record<string,Input>;
  inputs:Record<string,Input>[];
  readonly seed: number;
  model: ModelState;
  tick: number;
  readonly crews: CrewState[];
  readonly mech: Map<string, MechState>;
  readonly log: LogEntry[];
  /** canonicalJson + sha256 of the model every HASH_EVERY ticks; peers compare these. */
  readonly hashes: { readonly tick: number; readonly map:string; readonly mapSha:string; readonly sha: string; readonly continuation:string }[];
}
export const HASH_EVERY = 300;

/**
 * A mechanic. The spine calls these at fixed points in each tick, in this order:
 *   1. preStep for every mechanic (mechanisms move first: doors, masts), each one certified against machines held still
 *   2. machines step, each one certified against the model, every other crew and obstaclesFor (mechanisms held still)
 *   3. actions (laser, foam, use, ping) resolve; their commands apply through Spine.apply; onModelChange runs once
 *   4. hud reads cached state
 * Freezing one side while the other moves is what makes the two checkers sound together (no space-time proof exists).
 * Budget, browser: the fast lane (1, 2, 4) for all mechanics and 8 crews at or under 6 ms per tick.
 */
export interface Mechanic {
  readonly id: string; // "#11 bay-door"
  preStep?(m: Match): readonly LogEntry[];
  /** Obstacles this mechanic adds for one crew's step: posed from model parts and MechState, never hand-placed. */
  obstaclesFor?(m: Match, crew: CrewState): readonly PathObstacle[];
  /** Event lane. Returns commands for Spine.apply and calls for the HUD and log. */
  onAction?(m: Match, crew: CrewState, button: Button, input:Input, shot?:Shot): { readonly commands?: readonly Command[]; readonly calls?: readonly Call[]; readonly mech?: readonly { readonly elementId: string; readonly target: number }[] };
  sight?(m:Match, beam:Beam, purpose?:"laser"|"work-light"):Sight;
  vehicleFor?(m:Match,crew:CrewState):Vehicle;
  /** Event lane, after commands apply: rebuild caches (luminaire set, dead circuits, plan SVG). Never per tick. */
  onModelChange?(m: Match): void;
  hud?(m: Match, crew: CrewState): readonly Call[];
}

/** The spine's side of the contract (implemented in spine/match.ts by Opus). */
export interface Spine {
  readonly m:Match;
  /** Every crew's input for this tick; missing inputs repeat the last one. */
  step(inputs: Record<string, Input>): Promise<void>;
  /** The only way the model changes. Submits through Mutiny's own sync client (bim-sync SyncClient → SyncHub sequencer),
   *  so edit order is the hub's; logs it and invalidates caches. Local play runs the hub in-page over an in-memory pipe. */
  apply(commands: readonly Command[], crew?: string): Promise<void>;
  /** Obstacles for one crew: model walls (void-cut when Dot D7 lands), every other crew, then each mechanic's. */
  obstaclesFor(crew: CrewState): readonly PathObstacle[];
  close():void;
}
