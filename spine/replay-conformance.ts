import {MAX_WORKER_KEY, MAX_WORKER_RECEIPTS, TRAP_RECEIPTS, WorkerReceiptNotRechecked} from "../mech/replay-worker";
import {WALK_CIRCLE_RULE} from "../avatar/walk-rule";
import {CLASSIC_REPLAY, SURF_REPLAY, replayPhysics} from "../physics/surface";

const MAX_TICKS = 18_000, MAX_EVENTS = 36_000;
const controlKeys = ["throttle", "steer", "buttons", "aimYaw", "aimPitch", "action"];
const actionKeys = ["paper", "elementId", "slot", "raise", "open", "crank", "power"];
const modes = ["capture-the-beacon", "yard-tag", "the-pour", "commissioning", "certified-time-trial"];
const topKeys = ["format", "seed", "map", "mapSha", "options", "roster", "inputs", "worker", "workerSchema", "hashes", "events", "policy", "final"];
const legacyTopKeys = ["format", "seed", "options", "roster", "inputs", "worker", "workerSchema", "hashes", "events", "policy", "final"];
const v4OptionKeys = ["walkRule", "boarding", "map", "mode", "variant", "scriptId", "customGrid", "busyRigs", "trip", "district", "physics", "botRules", "bodyMode", "crewLooks"];
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const own = (o: Record<string, unknown>, key: string) => Object.prototype.hasOwnProperty.call(o, key);
const only = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every(k => keys.includes(k));
const boundedString = (v: unknown, max: number) => typeof v === "string" && v.length > 0 && v.length <= max;
const numberValue = (v: unknown): unknown => isObject(v) && Object.keys(v).length === 1 && v.$rowNumber === "-0" ? -0 : v;
const num = (v: unknown, lo: number, hi: number) => {
  const n = numberValue(v);
  return typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi;
};
const int = (v: unknown, lo: number, hi: number) => Number.isSafeInteger(v) && (v as number) >= lo && (v as number) <= hi;
const hex = (v: unknown) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
function fail(message: string): never { throw Error(message); }

export type ReplayPreflight = Readonly<{
  format: "right-of-way/3" | "right-of-way/4" | "right-of-way/4-surface-1";
  ticks: number;
  events: number;
  checkpoints: number;
  workers: number;
  workerEvidence: "none" | "present";
}>;

function control(value: unknown): boolean {
  if (!isObject(value) || !only(value, controlKeys) || !num(value.throttle, -1, 1) || !num(value.steer, -1, 1) ||
      !int(value.buttons, 0, 63) || (value.aimYaw !== undefined && !num(value.aimYaw, -360, 360)) ||
      (value.aimPitch !== undefined && !num(value.aimPitch, -90, 90))) return false;
  const action = value.action;
  return action === undefined || (isObject(action) && only(action, actionKeys) &&
    (action.elementId === undefined || boundedString(action.elementId, 128)) &&
    (action.slot === undefined || int(action.slot, 0, 63)) &&
    ["raise", "open", "crank", "power"].every(key => action[key] === undefined || typeof action[key] === "boolean") &&
    (action.paper === undefined || (isObject(action.paper) && only(action.paper, ["x", "y"]) &&
      num(action.paper.x, -1e6, 1e6) && num(action.paper.y, -1e6, 1e6))));
}

export function checkpointMatches(saved: unknown, actual: unknown): boolean {
  return isObject(saved) && isObject(actual) && int(saved.tick, 1, MAX_TICKS) && saved.tick === actual.tick &&
    hex(saved.sha) && saved.sha === actual.sha && hex(saved.continuation) && saved.continuation === actual.continuation;
}

/** Logged host events may consume unlogged ordinals, so gaps are valid. */
export function nextLogPosition(previousTick: number, previousOrdinal: number, nextTick: unknown, nextOrdinal: unknown, ticks: number): boolean {
  return int(nextTick, previousTick, ticks) && int(nextOrdinal, previousOrdinal + 1, Number.MAX_SAFE_INTEGER);
}

function checkpointAt(value: unknown, tick: number, map?: string, mapSha?: string): boolean {
  if (!isObject(value)) return false;
  if (map === undefined) return only(value, ["tick", "sha", "continuation"]) && value.tick === tick && hex(value.sha) && hex(value.continuation);
  return only(value, ["tick", "map", "mapSha", "sha", "continuation"]) && value.tick === tick && value.map === map && value.mapSha === mapSha &&
    hex(value.sha) && hex(value.continuation);
}

function validOptionsV3(value: unknown): value is Record<string, unknown> {
  return isObject(value) && only(value, ["mode", "variant"]) && typeof value.mode === "string" && modes.includes(value.mode) &&
    (value.variant === "classic" || value.variant === "infection");
}

function validOptionsV4(value: unknown, format: string, map: string): value is Record<string, unknown> {
  if (!isObject(value) || !only(value, v4OptionKeys) || value.map !== map || !modes.includes(String(value.mode)) ||
      (value.variant !== "classic" && value.variant !== "infection") ||
      (own(value,"walkRule") && value.walkRule !== WALK_CIRCLE_RULE) ||
      (value.boarding !== undefined && typeof value.boarding !== "boolean") ||
      (value.scriptId !== undefined && !boundedString(value.scriptId, 128)) ||
      (value.customGrid !== undefined && typeof value.customGrid !== "boolean") ||
      (value.busyRigs !== undefined && typeof value.busyRigs !== "boolean") ||
      (value.trip !== undefined && !int(value.trip, 0, 20)) ||
      (value.district !== undefined && !boundedString(value.district, 128)) ||
      (value.botRules !== undefined && value.botRules !== "bots/2")) return false;
  const hasBodyMode = own(value, "bodyMode"), hasCrewLooks = own(value, "crewLooks");
  if (hasBodyMode !== hasCrewLooks || (hasBodyMode &&
      ((value.bodyMode !== "ranked" && value.bodyMode !== "casual") || !isObject(value.crewLooks) ||
       Object.keys(value.crewLooks).length < 1 || Object.keys(value.crewLooks).length > 8))) return false;
  try { replayPhysics(format, value.physics); } catch { return false; }
  return true;
}

function validTrapResult(value: unknown): boolean {
  return isObject(value) && only(value, ["status", "reason", "radiusMm", "visited", "blocked", "refined", "work", "witness"]) &&
    (value.status === "trapped" || value.status === "not-proven") && value.radiusMm === 3000 && typeof value.reason === "string" &&
    ["flood-reached-radius", "component-enclosed", "roomy-escape", "budget", "invalid-input", "start-not-clear", "worker-unavailable"].includes(value.reason) &&
    [value.visited, value.blocked, value.refined, value.work].every(v => int(v, 0, 100_000)) &&
    (value.witness === undefined || (isObject(value.witness) && only(value.witness, ["ix", "iy", "ih"]) &&
      [value.witness.ix, value.witness.iy, value.witness.ih].every(v => int(v, -360, 360))));
}

function validateWorkers(record: Record<string, unknown>, worker: unknown[], crewIds: readonly string[], ticks: number) {
  const schema = record.workerSchema;
  if (worker.length === 0) {
    if (schema !== undefined) throw new WorkerReceiptNotRechecked("schema is present without receipts");
    return;
  }
  if (schema !== TRAP_RECEIPTS) throw new WorkerReceiptNotRechecked("older or unknown receipt format");
  if (worker.length > MAX_WORKER_RECEIPTS) throw new WorkerReceiptNotRechecked("receipt limit exceeded");
  const seen = new Set<string>();
  let lastTick = -1;
  for (const item of worker) {
    if (!isObject(item) || !only(item, ["tick", "crew", "key", "geometryDigest", "result"]) ||
        !int(item.tick, 0, ticks - 1) || (item.tick as number) < lastTick || typeof item.crew !== "string" || !crewIds.includes(item.crew) ||
        !boundedString(item.key, MAX_WORKER_KEY) || !hex(item.geometryDigest) || !validTrapResult(item.result))
      throw new WorkerReceiptNotRechecked("unsupported receipt in timeline");
    const id = `${item.tick}:${item.crew}`;
    if (seen.has(id)) throw new WorkerReceiptNotRechecked("duplicate crew receipt");
    seen.add(id);
    lastTick = item.tick as number;
  }
}

/** Validate archive structure and chronology before warmup or simulation. */
export function preflightReadback(value: unknown, crewIds: readonly string[], machineIds: readonly string[]): ReplayPreflight {
  if (!isObject(value)) return fail("Choose a supported replay.");
  const record = value;
  const format = record.format;
  const isV3 = format === "right-of-way/3";
  const isV4 = format === CLASSIC_REPLAY || format === SURF_REPLAY;
  if (!isV3 && !isV4) return fail("Choose a supported replay version.");
  if (!only(record, isV3 ? legacyTopKeys : topKeys) || !int(record.seed, 0, 0xffffffff) || !boundedString(record.policy, 128))
    return fail("Choose a supported replay.");
  if (isV3 && (own(record, "map") || own(record, "mapSha"))) fail("A v3 replay cannot select a v4 map.");
  const map = record.map;
  const mapSha = record.mapSha;
  if (isV4 && ((map !== "works" && map !== "crossdock") || !hex(mapSha) || !validOptionsV4(record.options, String(format), String(map))))
    fail("Replay uses an unsupported v4 map or option set.");
  if (isV3 && !validOptionsV3(record.options)) fail("Replay uses an unsupported historical mode.");

  if (!Array.isArray(crewIds) || crewIds.length < 2 || crewIds.length > 8 || new Set(crewIds).size !== crewIds.length ||
      !Array.isArray(machineIds) || machineIds.length < 1 || new Set(machineIds).size !== machineIds.length ||
      !Array.isArray(record.roster) || record.roster.length !== crewIds.length ||
      !Array.isArray(record.inputs) || record.inputs.length < 1 || record.inputs.length > MAX_TICKS ||
      !Array.isArray(record.hashes) || !Array.isArray(record.events) || record.events.length > MAX_EVENTS)
    fail("Replay roster or timeline is unsupported.");

  for (const [index, row] of record.roster.entries()) {
    if (!isObject(row) || !only(row, ["id", "type", "human"]) || row.id !== crewIds[index] ||
        typeof row.type !== "string" || !machineIds.includes(row.type) || typeof row.human !== "boolean" ||
        (isV3 && row.type === "chair")) fail("Replay roster does not match this runtime.");
  }
  if (isV4 && map === "crossdock" && record.roster.some((row: unknown) => isObject(row) && row.type === "chair"))
    fail("The chair roster requires the Works map.");

  const worker = record.worker === undefined ? [] : record.worker;
  if (!Array.isArray(worker)) fail("Replay worker history is malformed.");
  const ticks = record.inputs.length;
  for (const [index, frame] of record.inputs.entries()) {
    if (!isObject(frame) || Object.keys(frame).length !== crewIds.length ||
        !crewIds.every(id => own(frame, id) && control(frame[id]))) fail(`Invalid recorded controls at tick ${index}.`);
  }

  const checkpointMap = isV4 ? String(map) : undefined;
  const checkpointMapSha = isV4 ? String(mapSha) : undefined;
  if (!checkpointAt(record.final, ticks, checkpointMap, checkpointMapSha) || record.hashes.length !== Math.floor(ticks / 300) ||
      record.hashes.some((point, index) => !checkpointAt(point, (index + 1) * 300, checkpointMap, checkpointMapSha)))
    fail("Replay checkpoint positions do not match its timeline.");

  let tick = 0, ordinal = 0;
  for (const event of record.events) {
    if (!isObject(event) || !nextLogPosition(tick, ordinal, event.tick, event.ordinal, ticks))
      fail("Replay evidence has an invalid tick or event order.");
    const modeEvent = event.modeEvent;
    if (modeEvent !== undefined && (!isObject(modeEvent) || modeEvent.tick !== event.tick || modeEvent.seq !== event.ordinal))
      fail("Scoring evidence does not match its log position.");
    tick = event.tick as number;
    ordinal = event.ordinal as number;
  }

  validateWorkers(record, worker, crewIds, ticks);
  return {format: format as ReplayPreflight["format"], ticks, events: record.events.length, checkpoints: record.hashes.length,
    workers: worker.length, workerEvidence: worker.length === 0 ? "none" : "present"};
}
