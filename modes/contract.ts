/** JSON extension for the host's sequenced referee events. Never consume player-supplied verdicts. */
export type Basis = "certified" | "sampled" | "game rule" | "pending";
export interface Rule { readonly rule: string; readonly basis: Basis }
export interface CrewInfo {
  readonly id: string;
  readonly team: string;
  readonly machine: string;
  readonly role?: "surveyor" | "runner";
}
export interface ModeResult { readonly over: boolean; readonly winner?: string; readonly draw?: boolean; readonly reason: string }
export interface Mode<S> {
  readonly id: string;
  init(seed: number, crews: CrewInfo[]): S;
  onEvent(s: S, e: MatchEvent): S;
  onTick?(s: S, tick: number): S;
  score(s: S): Record<string, number>;
  result(s: S): ModeResult;
  rules(): Rule[];
}
export interface Point { readonly x: number; readonly y: number }
export interface BeaconCrewFrame extends Point {
  readonly onFoot?:boolean;
  readonly id: string; readonly h: number; readonly v: number; readonly holdUntil: number;
}
interface Envelope { readonly tick: number; readonly seq: number; readonly basis: Basis }
export type EventData =
  | { readonly kind: "beacon-frame"; readonly crews: readonly BeaconCrewFrame[]; readonly rng?: number }
  | { readonly kind: "beacon-drop"; readonly crew: string; readonly point: Point }
  | { readonly kind: "tag"; readonly by: string; readonly victim: string; readonly method: "laser" | "confinement"; readonly transmission?: number }
  | { readonly kind: "pour"; readonly crew: string; readonly pourId: string; readonly volumeM3: number; readonly receipt: string }
  | { readonly kind: "commission"; readonly crew: string; readonly item: CommissionItem; readonly receipt?: string }
  | { readonly kind: "travel"; readonly crew: string; readonly fromTick: number; readonly verdict: "clear" | "blocked" | "not-proven"; readonly marginMm?: number; readonly firstContact?: string; readonly receipt: string }
  | { readonly kind: "mast-scan"; readonly crew: string; readonly gate: number; readonly parked: boolean; readonly receipt: string }
  | { readonly kind: "gate"; readonly crew: string; readonly gate: number; readonly receipt: string }
  | { readonly kind: "path-verified"; readonly crew: string; readonly lastMotionSeq: number; readonly receipt: string };
export type MatchEvent = Envelope & EventData;
export type CommissionItem = "hand-crank" | "breakers" | "low-bridge" | "crane-pick" | "step-free" | "photo-eye" | "emergency-lighting" | "cut-door";
export const HZ = 60;
export interface Clock {
  readonly tick: number;
  /** Match-global, monotonically increasing host event ordinal, not commit sequence. */
  readonly seq: number;
  readonly end: ModeResult | null;
}
export const clock = (): Clock => ({tick: 0,seq:-1,end:null});
const nat = (x: number) => Number.isSafeInteger(x) && x >= 0;
export const advance = (s: Clock, tick: number) => !s.end && nat(tick) && tick > s.tick;
export const validEvent = (s: Clock, e: MatchEvent) =>
  !s.end && nat(e.tick) && e.tick >= s.tick && nat(e.seq) && e.seq > s.seq &&
  (e.basis === "certified" || e.basis === "sampled" || e.basis === "game rule" || e.basis === "pending");
export function roster(input: CrewInfo[]) {
  const ids = new Set<string>();
  for (const c of input) {
    if (!c.id || !c.team || !c.machine || ["__proto__", "prototype", "constructor"].includes(c.id) ||
      ["__proto__", "prototype", "constructor"].includes(c.team) || ids.has(c.id)) throw new Error("Invalid or duplicate crew identity");
    ids.add(c.id);
  }
  return input.map(c => ({id:c.id,team:c.team,machine:c.machine,...(c.role ? {role:c.role} : {})}));
}
export function teamIds(crews: readonly CrewInfo[]) { return [...new Set(crews.map(c=>c.team))].sort(); }
export function zeros(ids: readonly string[]): Record<string,number> {
  return Object.fromEntries(ids.map(id=>[id,0]));
}
export const open = (s: Clock, reason: string): ModeResult => s.end ?? {over:false,reason};
export function highest(scores: Record<string,number>, reason: string): ModeResult {
  const ids=Object.keys(scores).sort((a,b)=>scores[b]!-scores[a]!);
  return ids.length && (ids.length===1 || scores[ids[0]!]!>scores[ids[1]!]!)
    ? {over:true,winner:ids[0]!,reason}
    : {over:true,draw:true,reason};
}
export const substantiated = (e: MatchEvent & {receipt: string}) => e.basis === "certified" && typeof e.receipt === "string" && e.receipt.trim().length > 0;
export const seed32 = (seed: number) => seed >>> 0;
export const nextRng = (s: number) => (Math.imul(s,1664525)+1013904223)>>>0;
