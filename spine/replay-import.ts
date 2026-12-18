import type {MatchOptions} from "./match";
import type {Input, Match} from "./contract";
import {TRAP_RECEIPTS, type WorkerReceipt} from "../mech/replay-worker";
import {preflightReadback} from "./replay-conformance";
export type {ReplayPreflight} from "./replay-conformance";

export type ReplayCheckpointV3 = {tick: number; sha: string; continuation: string};
export type ReplayCheckpointV4 = ReplayCheckpointV3 & {map: string; mapSha: string};
export type ReplayRosterRow = {id: string; type: string; human: boolean};
export type ReplayArchiveBase = {
  seed: number;
  roster: ReplayRosterRow[];
  inputs: Record<string, Input>[];
  /** Historical archives without worker data are normalized to an empty array. */
  worker: WorkerReceipt[];
  workerSchema?: typeof TRAP_RECEIPTS;
  events: Match["log"];
  policy: string;
};
export type ReplayArchiveV3 = ReplayArchiveBase & {
  format: "right-of-way/3";
  options: {mode: string; variant: "classic" | "infection"};
  hashes: ReplayCheckpointV3[];
  final: ReplayCheckpointV3;
};
export type ReplayArchiveV4 = ReplayArchiveBase & {
  format: "right-of-way/4" | "right-of-way/4-surface-1";
  map: "works" | "crossdock";
  mapSha: string;
  options: MatchOptions & {map: "works" | "crossdock"; botRules?: "bots/2"};
  hashes: ReplayCheckpointV4[];
  final: ReplayCheckpointV4;
};
export type ReplayArchive = ReplayArchiveV3 | ReplayArchiveV4;

/** Apply the read-only conformance guard and normalize a worker-free wire record. */
export function importReplayArchive(value: unknown, crewIds: readonly string[], machineIds: readonly string[]): ReplayArchive {
  preflightReadback(value, crewIds, machineIds);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Choose a supported replay.");
  const record = value as Record<string, unknown>;
  return {...record, worker: Array.isArray(record.worker) ? record.worker : []} as unknown as ReplayArchive;
}
