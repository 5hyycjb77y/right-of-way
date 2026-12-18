import type { ModelState } from "../../../../moves-answer/packages/bim-kernel/src/index";
import type { PathObstacle } from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { MoveLink } from "../../../../moves-answer/packages/bim-lint/src/moves";
import { TICK_HZ, type Call, type CrewState, type LogEntry, type Match, type MechState } from "../../spine/contract";
import { heldMachines, type BeamPoint } from "../door";
import { dispatchToyMove, type ToyMove, type ToyVerdict } from "./movers";
import { withMachines } from "./parts";

export const CONTACT_HZ = 20;
export const MAX_LIVE_RIGS = 8;
export const MAX_BUSY_RIGS = 6;
export const MIN_BUSY_HZ = 10;
/** Legacy joint kinds are widened here until the host contract owns toy joints. */
export type ToyJoint = Omit<MechState, "kind"> & { kind: MechState["kind"] | "toy-slide" | "toy-turn" | "toy-dock" };
const INTERVAL = Math.ceil(TICK_HZ / CONTACT_HZ);
const installed = new WeakMap<Match, ToyBank>();
type Sight = { readonly transmittance: number; readonly call?: Call };

export interface ToyContext {
  /** The scene contains every relevant model body, before any machine filtering. One proposal per slot. */
  check(scene: ModelState, move: ToyMove, links?: readonly MoveLink[]): ToyVerdict;
}
export interface ToyDriver {
  readonly id: string;
  ready(m: Match): boolean;
  step(m: Match, ctx: ToyContext): readonly LogEntry[];
  obstaclesFor(m: Match, c: CrewState): readonly PathObstacle[];
  sight(m: Match, a: BeamPoint, b: BeamPoint): Sight;
  onModelChange?(m: Match): void;
  hud?(m: Match, c: CrewState): readonly Call[];
}
export interface Proposal {
  readonly scene: ModelState;
  readonly move: ToyMove;
  readonly links?: readonly MoveLink[];
  /** The owner understands its joint coordinates. Never interpret a prefix as an accepted endpoint. */
  accept(verdict: ToyVerdict): readonly LogEntry[];
  hold(verdict: ToyVerdict): readonly LogEntry[];
}
export type ToyControl = Omit<ToyDriver, "step"> & { propose(m: Match): Proposal };

export class ToyRig {
  readonly id: string;
  constructor(readonly driver: ToyDriver) { this.id = driver.id; }
  static controlled(controller: ToyControl): ToyRig {
    return new ToyRig({
      id: controller.id, ready: m => controller.ready(m),
      onModelChange: m => controller.onModelChange?.(m),
      obstaclesFor: (m, c) => controller.obstaclesFor(m, c),
      sight: (m, a, b) => controller.sight(m, a, b),
      hud: (m, c) => controller.hud?.(m, c) ?? [],
      step(m, ctx) {
        const request = controller.propose(m);
        const result = ctx.check(request.scene, request.move, request.links);
        return result.state === "clear" ? request.accept(result) : request.hold(result);
      },
    });
  }
  advance(m: Match) {
    let used = false;
    return this.driver.step(m, {
      check(scene, move, links = []) {
        if (used) throw new Error("Only one contact refinement per tick");
        used = true;
        try {
          if (move.kind === "chain") return dispatchToyMove(scene, move, links, heldMachines(m.crews));
          return dispatchToyMove(withMachines(scene, m.crews), move, links);
        } catch (error) {
          return { kind: "refused", requestedKind: move.kind, state: "refused",
            reason: "unresolved-machine-scene", detail: error instanceof Error ? error.message : String(error) };
        }
      },
    });
  }
}

interface SchedulerState {
  cursor: number;
  lastTick: number;
  due: Record<string, number>;
  active: string[];
  denied: string[];
  busyTicks: Record<string, number>;
  scheduled: Record<string, number>;
}
function schedulerState(m: Match): SchedulerState {
  const state = m.state.livingYardScheduler as SchedulerState | undefined;
  if (state && Number.isInteger(state.cursor) && Number.isInteger(state.lastTick) && state.due && state.active) return state;
  const initial: SchedulerState = { cursor: 0, lastTick: -1, due: {}, active: [], denied: [], busyTicks: {}, scheduled: {} };
  m.state.livingYardScheduler = initial;
  return initial;
}

/** One match has one bank. Slot state lives in Match.state, so a replay uses the same fair schedule. */
export class ToyBank {
  readonly id = "living-yard";
  private registered: ToyRig[];
  private source?: ModelState;
  private match?: Match;
  constructor(rigs: readonly ToyRig[]) {
    if (rigs.length > MAX_LIVE_RIGS || new Set(rigs.map(r => r.id)).size !== rigs.length)
      throw new RangeError(`Use at most ${MAX_LIVE_RIGS} uniquely named registered rigs per map`);
    this.registered = [...rigs];
  }
  get rigs(): readonly ToyRig[] { return this.registered; }

  /** Register a rig dynamically. A seventh busy rig is refused; idle registered rigs cost no slots. */
  register(m: Match, rig: ToyRig): void {
    if (this.registered.length >= MAX_LIVE_RIGS) throw new RangeError(`ToyBank refuses more than ${MAX_LIVE_RIGS} registered rigs`);
    if (this.registered.some(r => r.id === rig.id)) throw new RangeError("ToyBank requires uniquely named rigs");
    const busyNow = this.registered.filter(r => r.driver.ready(m)).length;
    if (rig.driver.ready(m) && busyNow >= MAX_BUSY_RIGS)
      throw new RangeError(`ToyBank refuses busy rig ${rig.id}: ${MAX_BUSY_RIGS} are already busy`);
    this.registered.push(rig);
    if (this.match === m) {
      const state = schedulerState(m);
      if (rig.driver.ready(m)) state.active.push(rig.id);
      rig.driver.onModelChange?.(m);
    }
  }

  onModelChange(m: Match): void {
    if ((this.match && this.match !== m) || (installed.has(m) && installed.get(m) !== this))
      throw new Error("Install exactly one ToyBank for each live match");
    this.match = m;
    installed.set(m, this);
    for (const r of this.registered) r.driver.onModelChange?.(m);
    this.source = m.model;
  }

  preStep(m: Match): readonly LogEntry[] {
    if (this.match !== m || this.source !== m.model) this.onModelChange(m);
    const state = schedulerState(m);
    if (m.tick <= state.lastTick) return [];
    state.lastTick = m.tick;

    // Keep already admitted busy rigs first. Admit new requests only while one of the six busy
    // slots is free; a refused request is visible as a game-rule receipt and can retry next tick.
    const previouslyActive = new Set(state.active);
    const ready = this.registered.filter(r => r.driver.ready(m));
    const active = ready.filter(r => previouslyActive.has(r.id));
    const activeIds = new Set(active.map(r => r.id));
    for (let offset = 0; offset < this.registered.length && active.length < MAX_BUSY_RIGS; offset++) {
      const index = (state.cursor + offset) % this.registered.length;
      const rig = this.registered[index]!;
      if (ready.includes(rig) && !activeIds.has(rig.id)) { active.push(rig); activeIds.add(rig.id); }
    }
    const denied = ready.filter(r => !activeIds.has(r.id)).map(r => r.id);
    const newlyDenied = denied.filter(id => !state.denied.includes(id));
    state.active = active.map(r => r.id);
    state.denied = denied;
    for (const rig of active) state.busyTicks[rig.id] = (state.busyTicks[rig.id] ?? 0) + 1;
    const capacityReceipts: LogEntry[] = newlyDenied.map(id => ({ tick: m.tick, call: {
      basis: "game-rule", text: `Toy bank holds ${id}: six rigs are already busy`,
      detail: { code: "toy-bank-busy-capacity", registered: this.registered.length, busy: active.length, refused: id },
    } }));
    if (!this.registered.length) return capacityReceipts;

    const due = new Set(state.active);
    for (let offset = 0; offset < this.registered.length; offset++) {
      const index = (state.cursor + offset) % this.registered.length;
      const rig = this.registered[index]!;
      if (!due.has(rig.id) || m.tick < (state.due[rig.id] ?? 0)) continue;
      state.cursor = (index + 1) % this.registered.length;
      state.due[rig.id] = m.tick + INTERVAL;
      state.scheduled[rig.id] = (state.scheduled[rig.id] ?? 0) + 1;
      return [...capacityReceipts, ...rig.advance(m)];
    }
    return capacityReceipts;
  }

  /** Observed schedule rates, in Hz, suitable for load receipts and diagnostics. */
  loadStats(m: Match): { registered: number; active: number; perRigHz: Record<string, number> } {
    const state = schedulerState(m);
    const perRigHz: Record<string, number> = {};
    for (const rig of this.registered) {
      const busyTicks = state.busyTicks[rig.id] ?? 0;
      perRigHz[rig.id] = busyTicks ? ((state.scheduled[rig.id] ?? 0) * TICK_HZ) / busyTicks : 0;
    }
    return { registered: this.registered.length, active: state.active.length, perRigHz };
  }

  obstaclesFor(m: Match, c: CrewState): readonly PathObstacle[] {
    return this.registered.flatMap(r => r.driver.obstaclesFor(m, c));
  }
  hud(m: Match, c: CrewState): readonly Call[] {
    return this.registered.flatMap(r => r.driver.hud?.(m, c) ?? []);
  }
  sight(m: Match, a: BeamPoint, b: BeamPoint): Sight {
    // Drivers may each include static glazing. Do not apply the same pane more than once.
    // The host referee already combines static model transmission before asking mechanics.
    // Start transparent here so the same glazing is not multiplied twice.
    let answer: Sight = { transmittance: 1 };
    for (const rig of this.registered) {
      const hit = rig.driver.sight(m, a, b);
      if (hit.transmittance < answer.transmittance || (hit.transmittance === answer.transmittance && hit.call && !answer.call)) answer = hit;
    }
    return answer;
  }
}
