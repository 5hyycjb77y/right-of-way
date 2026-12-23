// Ground in whole um, water in whole uL, time in whole ms. See units.mjs.
export type Side = 'west' | 'east' | 'south' | 'north';
export type Edge = 'closed' | 'open' | 'unknown';
export type CurveName = 'GAME-PUMP-A' | 'GAME-PUMP-B' | 'TEST-CONSTANT';
type Named<T> = Partial<Omit<T, 'state' | 'carry' | 'lastUl'>>;
export interface Runon { id: string; cell: number; m3S: number; carry: number }
export interface Pump { id: string; on: boolean; intake: number; strainerUm: number; curve: CurveName; to: { kind: 'unknown' } | { kind: 'cell'; cell: number; crestUm?: number | null }; blocked: number; state: string; carry: number; lastUl: number }
export interface Outlet { id: string; cell: number; invertUm: number | null; widthM: number; maxM3S: number | null; open: number; status: 'known' | 'unknown'; carry: number; lastUl: number }
export interface Pipe { id: string; a: number; b: number; invertAUm: number | null; invertBUm: number | null; diameterM: number; lengthM: number; open: number; status: 'known' | 'unknown'; lastUl: number }
export interface Flows {
  in: { rain: number; runon: Record<string, number>; soilBrought: number };
  out: { outlets: Record<string, number>; edges: Record<Side, number>; soilTaken: number };
  moved: { soaked: number; released: number; pumped: Record<string, number>; piped: Record<string, number>; dugUp: number; putDown: number };
}
export interface Stores { surface: number; soil: number; carried: number }
/** One tick's books. `residual` is what doesn't add up, and must be 0. */
export interface Balance extends Flows { unit: 'uL'; tick: number; toMs: number; ground: string; before: Stores; after: Stores; residual: number; held: Record<string, string> }
export interface Site {
  terrainId: string; generation: number; revision: number; synthetic: boolean; place: number[];
  nx: number; ny: number; n: number; dx: number; area: number; perUm: number;
  /** Ground height. kind 0 is a cell with no ground known. */ z: Float64Array; kind: Uint8Array;
  /** On the ground, in the soil, in the bucket. */ V: Float64Array; M: Float64Array; carried: { waterUl: number; soilUl: number };
  tick: number; ms: number; step: number; spareMs: number; stepMs: number;
  chezy: number; filmUm: number; soakUmS: number; soakCapUm: number; topUm: number; rainUmS: number;
  runon: Runon[]; pumps: Pump[]; outlets: Outlet[]; pipes: Pipe[]; edges: Record<Side, Edge>;
  carry: { rain: number; soak: number }; boundTo: string; zMark: string;
  fx: Float64Array; fy: Float64Array; qx: Float64Array; qy: Float64Array; was: Float64Array;
  refusals: Record<string, string>; total: Flows; last: Balance | null;
}
export interface SiteOptions extends Partial<Pick<Site, 'terrainId' | 'generation' | 'revision' | 'synthetic' | 'stepMs' | 'chezy' | 'filmUm' | 'soakUmS' | 'soakCapUm' | 'topUm'>> {
  nx: number; ny: number; dx: number; place?: readonly number[]; kind?: ArrayLike<number>; edges?: Partial<Record<Side, Edge>>;
  /** A height for every cell, metres or um. Null where no ground is known. */ zM?: ArrayLike<number | null>; zUm?: ArrayLike<number | null>;
}
export const SIDES: Side[];
export const CURVES: Readonly<Record<CurveName, Readonly<{ fictional: true; qMax: number; liftMax: number }>>>;
/** m3/s. Null for a curve nobody knows. */
export const pumpRate: (name: string, liftM: number) => number | null;
export function makeSite(o: SiteOptions): Site;
export const cellAt: (s: Site, i: number, j: number) => number;
export const depthM: (s: Site, c: number) => number, headUm: (s: Site, c: number) => number;
export const setDepth: (s: Site, c: number, m: number) => void;
export const sum: (a: ArrayLike<number>) => number;
export const stores: (s: Site) => Stores;
export function bind(s: Site): void;
/** What is wrong, or null. */
export function bound(s: Site): string | null;
export function faulty(s: Site): string | null;
/** Each returns the name it went into the books under. */
export function addPump(s: Site, p: Named<Pump>): string;
export function addOutlet(s: Site, p: Named<Outlet>): string;
export function addPipe(s: Site, p: Named<Pipe>): string;
export function addRunon(s: Site, p: Named<Runon>): string;
export const allIn: (f: Flows) => number, allOut: (f: Flows) => number;
export function advance(s: Site, ms: number): Balance;
export function close(s: Site, before: Stores, F: Flows): Balance;
export const emptyFlows: () => Flows;
export function pour(into: Flows, from: Flows): void;
