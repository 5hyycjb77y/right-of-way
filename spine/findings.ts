// FINDINGS-1 (IDEA-532): a match writes its own punch list.
// FindingsLog takes every call a match made, with its basis, and write() keeps the certified ones only.
// Certified calls are grouped by the model element they name, repeats are folded into one finding
// (first tick, last tick, count, range and worst value of each witness number), and everything that
// was left out is counted in the footer, so nobody mistakes the list for complete.
// Nothing here decides a call. Callers pass what a Mutiny checker already returned (see Call.basis in contract.ts).
// No element id is ever guessed: a certified call that does not carry one is counted as a gap, by site.
import type {Basis} from "./contract";

export const FINDINGS_SCHEMA = "findings/v1" as const;
/** The engine every certified call in this build was decided by. Moves, the MutinyBIM fork. */
export const FINDINGS_ENGINE = {name: "Moves (MutinyBIM fork)", commit: "2b4b21b94df56fccb876ae29353712f6add1e1a6"} as const;

/** A model element (or a machine) a call names. inModel says whether the id was found in Match.model. */
export interface FindingElement { readonly id: string; readonly kind: string; readonly inModel: boolean }
/** One number from the checker's witness, with its unit. worse says which direction is worse, when it is known. */
export interface WitnessNumber { readonly name: string; readonly value: number; readonly unit: string; readonly worse?: "min" | "max" }
/** The source line in this game that made the call, as file:line. */
export type Site = string;
/** "not-proven" is a hold the checker could not settle. It is never a finding. */
export type FindingBasis = Basis | "not-proven";

export interface CallRecord {
  readonly tick: number;
  readonly crew?: string;
  readonly basis: FindingBasis;
  /** The Mutiny function that decided it, package/path.ts:line, as the call carries it. */
  readonly ref?: string;
  readonly site: Site;
  /** Plain words an engineer could act on. The same claim from the same site folds into one finding. */
  readonly claim: string;
  /** "blocked", "stopped", "interrupted", "clear" ... the checker's own state, in its words. */
  readonly outcome: string;
  /** First element is the one the finding is filed under. Empty means the site carries no element id: a gap. */
  readonly elements: readonly FindingElement[];
  readonly witness?: readonly WitnessNumber[];
}

export interface FindingNumber { name: string; unit: string; first: number; min: number; max: number; worst?: number }
export interface Finding {
  claim: string; outcome: string; issue: boolean;
  checker: {ref: string | null; site: Site};
  firstTick: number; lastTick: number; count: number; crews: string[];
  also: FindingElement[];
  numbers: FindingNumber[];
}
export interface FindingsFile {
  schema: typeof FINDINGS_SCHEMA;
  engine: typeof FINDINGS_ENGINE;
  match: Record<string, unknown>;
  elements: {id: string; kind: string; inModel: boolean; findings: Finding[]}[];
  footer: {
    certifiedCalls: number; findings: number; issues: number;
    left_out: {sampled: number; "game-rule": number; "not-proven": number; "certified-no-element": number};
    bySite: Record<Site, {basis: FindingBasis; calls: number; filed: boolean}>;
    note: string;
  };
}

/** Outcomes that are passes, not punch items. Everything else certified is an issue. */
const PASS = new Set(["clear", "verified", "accepted"]);
const round = (v: number) => Math.round(v * 1000) / 1000;

export class FindingsLog {
  private readonly calls: CallRecord[] = [];
  constructor(private readonly match: Record<string, unknown>) {}
  add(call: CallRecord) { this.calls.push(call); }
  get size() { return this.calls.length; }
  /** Every call taken, in order, as given: the ledger behind the list. */
  ledger(): readonly CallRecord[] { return [...this.calls]; }

  write(): FindingsFile {
    const left = {sampled: 0, "game-rule": 0, "not-proven": 0, "certified-no-element": 0};
    const bySite: FindingsFile["footer"]["bySite"] = {};
    const groups = new Map<string, {element: FindingElement; findings: Map<string, Finding>}>();
    let certified = 0;
    for (const c of this.calls) {
      const filed = c.basis === "certified" && c.elements.length > 0;
      const key = c.site + "|" + c.basis;
      const s = bySite[key] ??= {basis: c.basis, calls: 0, filed};
      s.calls++;
      if (c.basis !== "certified") { left[c.basis]++; continue; }
      certified++;
      if (!filed) { left["certified-no-element"]++; continue; }
      const [element, ...also] = c.elements;
      const g = groups.get(element.id) ?? {element, findings: new Map<string, Finding>()};
      groups.set(element.id, g);
      const fkey = [c.site, c.outcome, c.claim].join("|");
      let f = g.findings.get(fkey);
      if (!f) {
        f = {claim: c.claim, outcome: c.outcome, issue: !PASS.has(c.outcome), checker: {ref: c.ref ?? null, site: c.site},
          firstTick: c.tick, lastTick: c.tick, count: 0, crews: [], also: [], numbers: []};
        g.findings.set(fkey, f);
      }
      f.count++;
      f.firstTick = Math.min(f.firstTick, c.tick);
      f.lastTick = Math.max(f.lastTick, c.tick);
      if (c.crew && !f.crews.includes(c.crew)) f.crews.push(c.crew);
      for (const e of also) if (!f.also.some(a => a.id === e.id)) f.also.push(e);
      for (const w of c.witness ?? []) {
        if (!Number.isFinite(w.value)) continue;
        const v = round(w.value);
        let n = f.numbers.find(x => x.name === w.name && x.unit === w.unit);
        if (!n) { n = {name: w.name, unit: w.unit, first: v, min: v, max: v, ...(w.worse ? {worst: v} : {})}; f.numbers.push(n); continue; }
        n.min = Math.min(n.min, v); n.max = Math.max(n.max, v);
        if (w.worse) n.worst = w.worse === "min" ? n.min : n.max;
      }
    }
    // Model elements first, then other named things (course gates, door portals), then machines; by id within each.
    const rank = (e: FindingElement) => e.inModel ? 0 : e.id.startsWith("machine:") ? 2 : 1;
    const elements = [...groups.values()].sort((a, b) => rank(a.element) - rank(b.element) || (a.element.id < b.element.id ? -1 : a.element.id > b.element.id ? 1 : 0)).map(g => ({
      ...g.element,
      findings: [...g.findings.values()].map(f => ({...f, crews: [...f.crews].sort(), also: [...f.also].sort((a, b) => a.id < b.id ? -1 : 1)}))
        .sort((a, b) => Number(b.issue) - Number(a.issue) || a.firstTick - b.firstTick || (a.claim < b.claim ? -1 : 1)),
    }));
    const findings = elements.reduce((n, e) => n + e.findings.length, 0);
    const issues = elements.reduce((n, e) => n + e.findings.filter(f => f.issue).length, 0);
    return {
      schema: FINDINGS_SCHEMA, engine: FINDINGS_ENGINE, match: this.match, elements,
      footer: {certifiedCalls: certified, findings, issues, left_out: left, bySite: sortKeys(bySite),
        note: "Certified calls only. Sampled, game-rule and not-proven calls, and certified calls whose site carries no element id, are counted here and left out of the list."},
    };
  }
}

/** Stable JSON: object keys sorted at every level, two-space indent, trailing newline. The digest pins this text. */
export function findingsJson(file: FindingsFile): string {
  return JSON.stringify(sortDeep(file), null, 2) + "\n";
}

/** The punch list as plain text, issues first. Passes are summarised, never listed as items. */
export function punchList(file: FindingsFile, title: string): string {
  const out: string[] = [title, "=".repeat(title.length), ""];
  let n = 0;
  for (const e of file.elements) for (const f of e.findings) if (f.issue) {
    const nums = f.numbers.map(x => `${x.name} ${fmt(x.worst ?? x.first)} ${x.unit}` + (x.min !== x.max ? ` (range ${fmt(x.min)} to ${fmt(x.max)})` : "")).join("; ");
    out.push(`${++n}. [${e.id} · ${e.kind}] ${f.claim}`);
    out.push(`   ${f.count}× from tick ${f.firstTick}${f.lastTick !== f.firstTick ? " to " + f.lastTick : ""} · crews ${f.crews.join(", ") || "none"}` + (nums ? ` · ${nums}` : ""));
    out.push(`   checker ${f.checker.ref ?? "none"} · called at ${f.checker.site}`);
  }
  if (!n) out.push("No certified issues in this match.");
  const passes = file.elements.flatMap(e => e.findings.filter(f => !f.issue).map(f => ({e, f})));
  if (passes.length) {
    out.push("", `Certified passes, not punch items: ${passes.reduce((t, p) => t + p.f.count, 0)} calls on ${new Set(passes.map(p => p.e.id)).size} elements.`);
  }
  const l = file.footer.left_out;
  out.push("", `Left out: ${l.sampled} sampled, ${l["game-rule"]} game-rule, ${l["not-proven"]} not proven, ${l["certified-no-element"]} certified without an element id.`);
  out.push(`Engine ${file.engine.name} at ${file.engine.commit.slice(0, 8)} · ${file.schema}`, "");
  return out.join("\n");
}

const fmt = (v: number) => Number.isInteger(v) ? String(v) : v.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
function sortKeys<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]])) as T;
}
function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map(k => [k, sortDeep((v as any)[k])]));
  return v;
}
