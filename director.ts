import type { LogEntry, Match } from "./spine/contract";

/**
 * The spectator director applies Neon N4's priority/timing rules to the game
 * log. It only selects a crew for the existing watch camera; it never changes
 * match state or claims a result that the referee did not report.
 */
export type DirectorPriority = 0 | 1 | 2 | 3;
export type DirectorCue =
  | "certified-blocked"
  | "boxed-in-tagout"
  | "glass-tag"
  | "wheelchair-route-block"
  | "score"
  | "beacon"
  | "commissioning"
  | "photo-eye"
  | "foam"
  | "blackout-or-crank"
  | "glare-washout"
  | "trench-cut"
  | "boxed-in-sample"
  | "redline-ping"
  | "quiet-flow";

interface CueRule {
  readonly priority: DirectorPriority;
  readonly holdSeconds: number;
  readonly lockDuringDecision?: boolean;
  readonly canInterrupt: readonly DirectorPriority[];
}

// Relevant rows copied from neon-n4/director-rules.json. Camera shot ids are
// deliberately omitted because this game exposes only a crew-follow spectator.
const rules: Readonly<Record<DirectorCue, CueRule>> = {
  "certified-blocked": { priority: 0, holdSeconds: 2.5, lockDuringDecision: true, canInterrupt: [1, 2, 3] },
  "boxed-in-tagout": { priority: 0, holdSeconds: 2.8, lockDuringDecision: true, canInterrupt: [1, 2, 3] },
  "glass-tag": { priority: 0, holdSeconds: 2.2, lockDuringDecision: true, canInterrupt: [2, 3] },
  "wheelchair-route-block": { priority: 0, holdSeconds: 2.4, lockDuringDecision: true, canInterrupt: [2, 3] },
  score: { priority: 1, holdSeconds: 3.0, canInterrupt: [2, 3] },
  beacon: { priority: 1, holdSeconds: 2.5, canInterrupt: [2, 3] },
  commissioning: { priority: 1, holdSeconds: 2.6, canInterrupt: [2, 3] },
  "photo-eye": { priority: 2, holdSeconds: 2.4, canInterrupt: [3] },
  foam: { priority: 2, holdSeconds: 3.0, canInterrupt: [3] },
  "blackout-or-crank": { priority: 2, holdSeconds: 2.8, canInterrupt: [3] },
  "glare-washout": { priority: 2, holdSeconds: 2.5, canInterrupt: [3] },
  "trench-cut": { priority: 2, holdSeconds: 3.0, canInterrupt: [3] },
  "boxed-in-sample": { priority: 2, holdSeconds: 2.2, canInterrupt: [3] },
  "redline-ping": { priority: 2, holdSeconds: 2.0, canInterrupt: [3] },
  "quiet-flow": { priority: 3, holdSeconds: 4.0, canInterrupt: [] },
};

export const DIRECTOR_TIMING = Object.freeze({
  ticksPerSecond: 60,
  minHoldTicks: 2 * 60,
  compoundSubCutTicks: 1.5 * 60,
  maxDecisionLockTicks: 3.5 * 60,
  sameBlockedPairCooldownTicks: 4 * 60,
  captureBeaconMaxIdleTicks: 5 * 60,
});

export interface DirectorState {
  readonly crewId: string;
  /** Index into Match.log. A new state may start at log.length to skip old events. */
  readonly logCursor: number;
  readonly selectedAtTick: number;
  readonly holdUntilTick: number;
  readonly decisionLockUntilTick: number;
  readonly priority: DirectorPriority;
  readonly blockedPairs: Readonly<Record<string, number>>;
}

export interface DirectorResult {
  readonly crewId: string;
  readonly state: DirectorState;
  readonly changed: boolean;
  readonly reason?: DirectorCue;
}

type DirectorMatch = Pick<Match, "tick" | "crews" | "log">;
interface Candidate {
  readonly cue: DirectorCue;
  readonly crewId: string;
  readonly tick: number;
  readonly order: number;
}

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
const pair = (tick: number, crew: string | undefined): string => `${tick}\u0000${crew ?? ""}`;
const textOf = (entry: LogEntry): string => entry.call?.text ?? "";

/** The ordinary two-second hold applies to every cut; only compound sub-cuts may use 1.5 s. */
export function directorHoldTicks(seconds: number, compoundSubCut = false): number {
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError("Invalid director hold");
  const minimum = compoundSubCut ? DIRECTOR_TIMING.compoundSubCutTicks : DIRECTOR_TIMING.minHoldTicks;
  return Math.max(minimum, Math.ceil(seconds * DIRECTOR_TIMING.ticksPerSecond));
}

/** Initialize at the current tick/log length to avoid acting on stale events after a new pick. */
export function createDirectorState(initialCrew: string, tick = 0, logCursor = 0): DirectorState {
  if (!initialCrew) throw new Error("Director needs an initial crew");
  if (!Number.isSafeInteger(tick) || tick < 0 || !Number.isSafeInteger(logCursor) || logCursor < 0)
    throw new RangeError("Invalid director cursor");
  return {
    crewId: initialCrew,
    logCursor,
    selectedAtTick: tick,
    holdUntilTick: tick + DIRECTOR_TIMING.minHoldTicks,
    decisionLockUntilTick: tick,
    priority: 3,
    blockedPairs: {},
  };
}

function isSuppressed(text: string): boolean {
  const lower = text.toLowerCase();
  return [
    "60 mm buffer",
    "held at the door",
    "move within 9 m of a bay switch",
    "park before moving the mast",
  ].some(phrase => lower.includes(phrase));
}

function obstacleOf(entry: LogEntry): string {
  const detail = record(entry.call?.detail);
  if (typeof detail.id === "string" && detail.id) return detail.id;
  if (typeof detail.obstacle === "string" && detail.obstacle) return detail.obstacle;
  return textOf(entry).split("·").slice(1).join("·").trim() || "unknown obstacle";
}

function commandIsPing(entry: LogEntry): boolean {
  const command = entry.command;
  if (command?.type !== "add_sheet_markup") return false;
  const note = command.markup?.note;
  return typeof note === "string" && note.startsWith("ROW ping by ");
}

function collectCandidates(
  entries: readonly LogEntry[],
  blockedPairs: Record<string, number>,
): Candidate[] {
  const candidates: Candidate[] = [];
  const provenBoxed = new Set(entries
    .filter(e => e.call?.basis === "certified" && /^Proven boxed in\b/i.test(textOf(e)))
    .map(e => pair(e.tick, e.crew)));
  const taggedThroughGlass = new Set(entries
    .filter(e => e.shot?.tagged && e.shot.transmission >= 0.5 && e.shot.transmission < 1 && e.shot.hit)
    .map(e => pair(e.tick, e.shot!.crew)));

  entries.forEach((entry, order) => {
    const text = textOf(entry), lower = text.toLowerCase();
    if (isSuppressed(text)) return;
    const target = entry.crew;
    const add = (cue: DirectorCue, crewId = target) => {
      if (crewId) candidates.push({ cue, crewId, tick: entry.tick, order });
    };

    if (entry.tagOut && provenBoxed.has(pair(entry.tick, entry.tagOut.victim))) {
      add("boxed-in-tagout", entry.tagOut.victim);
      return;
    }

    if (entry.call?.basis === "certified" && /^Blocked(?:\b|\s*·)/i.test(text)) {
      if (!target) return;
      const key = `${target}\u0000${obstacleOf(entry)}`;
      const last = blockedPairs[key];
      if (last !== undefined && entry.tick - last < DIRECTOR_TIMING.sameBlockedPairCooldownTicks) return;
      blockedPairs[key] = entry.tick;
      add("certified-blocked");
      return;
    }

    const detail = record(entry.call?.detail);
    if (entry.call?.basis === "certified" && /through glass/i.test(text) &&
        typeof detail.transmittance === "number" && detail.transmittance >= 0.5 && detail.transmittance < 1 &&
        taggedThroughGlass.has(pair(entry.tick, target))) {
      add("glass-tag");
      return;
    }
    if (entry.call?.basis === "certified" && /wheelchair.*route.*block|route.*block.*wheelchair/i.test(text)) {
      add("wheelchair-route-block");
      return;
    }
    if (entry.call?.basis === "certified" && /photo-eye.*interrupt|photo-eye.*reverse/i.test(text)) {
      add("photo-eye");
      return;
    }

    if (/delivered the beacon|pour complete|score(?:d)?\b/i.test(text)) { add("score"); return; }
    if (/picked up the beacon|dropped the beacon/i.test(text)) { add("beacon"); return; }
    if (/commission(?:ing)?[^\n]*stamp|time trial[^\n]*split|split[^\n]*evidence/i.test(text)) {
      add("commissioning"); return;
    }
    if (/foam deployed/i.test(text)) { add("foam"); return; }
    if (/mains off|mains restored|manual chain|hand.?crank/i.test(text)) { add("blackout-or-crank"); return; }
    if (/glare[^\n]*washout|washout[^\n]*glare|gr75/i.test(text)) { add("glare-washout"); return; }
    if (/bite ready[^\n]*tin cut|trench[^\n]*cut|earthwork[^\n]*cut/i.test(text)) { add("trench-cut"); return; }
    if (entry.call?.basis === "sampled" && /\bboxed:/i.test(text)) { add("boxed-in-sample"); return; }
    if (/photo-eye interrupted/i.test(text)) { add("photo-eye"); return; }
    if (/overwatch ping/i.test(text) || commandIsPing(entry)) add("redline-ping");
  });
  return candidates;
}

function result(state: DirectorState, logCursor: number, blockedPairs: Readonly<Record<string, number>>): DirectorResult {
  if (state.logCursor === logCursor && state.blockedPairs === blockedPairs)
    return { crewId: state.crewId, state, changed: false };
  const next = { ...state, logCursor, blockedPairs };
  return { crewId: next.crewId, state: next, changed: false };
}

function flowTarget(crews: DirectorMatch["crews"], current: string): string | undefined {
  if (!crews.length) return;
  const carrier = crews.find(c => c.id === current && c.carrying);
  if (carrier) return carrier.id;
  const carrying = crews.filter(c => c.carrying).sort((a, b) => a.id.localeCompare(b.id))[0];
  if (carrying) return carrying.id;
  const moving = crews.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || a.id.localeCompare(b.id));
  const currentCrew = crews.find(c => c.id === current);
  const currentSpeed = Math.abs(currentCrew?.v ?? 0);
  if (currentSpeed >= 1500 && currentSpeed >= Math.abs(moving[0]?.v ?? 0)) return current;
  const active = moving.find(c => Math.abs(c.v) >= 1500);
  if (active) return active.id;
  if (!currentCrew) return moving[0]?.id;
  return crews[(crews.findIndex(c => c.id === current) + 1) % crews.length]!.id;
}

/** Pure rule evaluation for watch mode. Call after a completed match tick. */
export function updateWatchDirector(
  match: DirectorMatch,
  state: DirectorState,
  enabled: boolean,
): DirectorResult {
  if (!Number.isSafeInteger(match.tick) || match.tick < 0) throw new RangeError("Invalid match tick");
  const logCursor = match.log.length;
  const reset = logCursor < state.logCursor || match.tick < state.selectedAtTick;
  const start = reset
    ? createDirectorState(state.crewId, match.tick, logCursor)
    : state;
  const startIndex = Math.min(start.logCursor, logCursor);
  if (!enabled) return result(start, logCursor, start.blockedPairs);

  const hasNewEntries = startIndex < logCursor;
  const hasExpiredPairs = Object.values(start.blockedPairs).some(tick =>
    match.tick - tick > DIRECTOR_TIMING.sameBlockedPairCooldownTicks);
  const blockedPairs: Record<string, number> = hasNewEntries || hasExpiredPairs
    ? { ...start.blockedPairs }
    : start.blockedPairs as Record<string, number>;
  for (const [key, tick] of Object.entries(blockedPairs))
    if (match.tick - tick > DIRECTOR_TIMING.sameBlockedPairCooldownTicks) delete blockedPairs[key];
  const candidates = hasNewEntries ? collectCandidates(match.log.slice(startIndex), blockedPairs) : [];
  const winner = candidates.reduce<Candidate | undefined>((best, item) => {
    if (!best) return item;
    const a = rules[item.cue], b = rules[best.cue];
    if (a.priority !== b.priority) return a.priority < b.priority ? item : best;
    if (item.tick !== best.tick) return item.tick > best.tick ? item : best;
    return item.order < best.order ? item : best;
  }, undefined);

  if (winner) {
    const rule = rules[winner.cue];
    const held = match.tick < start.holdUntilTick;
    const locked = match.tick < start.decisionLockUntilTick;
    const canInterrupt = rule.canInterrupt.includes(start.priority);
    if ((held || locked) && !canInterrupt) return result(start, logCursor, blockedPairs);
    const hold = directorHoldTicks(rule.holdSeconds);
    const lock = rule.lockDuringDecision
      ? Math.min(hold, DIRECTOR_TIMING.maxDecisionLockTicks)
      : 0;
    const next: DirectorState = {
      crewId: winner.crewId,
      logCursor,
      selectedAtTick: match.tick,
      holdUntilTick: match.tick + hold,
      decisionLockUntilTick: match.tick + lock,
      priority: rule.priority,
      blockedPairs,
    };
    return { crewId: next.crewId, state: next, changed: next.crewId !== state.crewId, reason: winner.cue };
  }

  const held = match.tick < start.holdUntilTick;
  const locked = match.tick < start.decisionLockUntilTick;
  if (!held && !locked && match.tick - start.selectedAtTick >= DIRECTOR_TIMING.captureBeaconMaxIdleTicks) {
    const target = flowTarget(match.crews, start.crewId);
    if (target) {
      const rule = rules["quiet-flow"], hold = directorHoldTicks(rule.holdSeconds);
      const next: DirectorState = {
        ...start,
        crewId: target,
        logCursor,
        selectedAtTick: match.tick,
        holdUntilTick: match.tick + hold,
        decisionLockUntilTick: match.tick,
        priority: rule.priority,
        blockedPairs,
      };
      return { crewId: next.crewId, state: next, changed: next.crewId !== state.crewId, reason: "quiet-flow" };
    }
  }
  return result(start, logCursor, blockedPairs);
}
