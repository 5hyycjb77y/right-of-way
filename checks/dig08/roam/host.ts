// A stand-in host, so a stroke can leave a hole. A real host brings its own rules. This one checks a proposal against its own ground before taking it, takes each once, and gives no credit.
import { AREA, SIDE, applied, keyOf, layOf } from "./dirt"; import { digestOf } from "./pull"; import type { CutId, Ground, Limit, Opened, Proposal } from "./types";
export interface Answer { readonly event: string; readonly taken: boolean; readonly on: number; readonly now: number; readonly why: string; /** What this host's own cells changed by, m3 of bank. Null when refused. */ readonly removed: number | null }
export interface StandIn { readonly opened: Opened; readonly generation: number; readonly log: readonly Answer[]; issue(): CutId; offer(p: Proposal): Answer; /** Puts all the ground back. Numbers still only go up. */ putBack(): void }
/** Floors are kept in single precision, so far from level 0 two honest numbers can differ by this much more than the 0.01 mm allowed at it. */
const grain = (v: number) => 1e-5 + Math.abs(v) * 1.3e-7;
/** What a patch would take from this ground, counted by the host itself, and why it can't be used if it can't. */
export function audit(g: Ground, opened: Opened, limit: Limit, p: Proposal): { removed: number; why: string } {
  let removed = 0; for (const b of p.patch) { const lay = layOf(g, b.bx, b.bn), was = opened.blocks.get(keyOf(b.bx, b.bn)); if (new Set(b.cells).size !== b.cells.length) return { removed: 0, why: "A cell is in it twice." }; if (b.floor.length !== b.cells.length || b.cells.some(q => !Number.isInteger(q) || q < 0 || q >= SIDE * SIDE) || b.floor.some(f => f !== null && !Number.isFinite(f))) return { removed: 0, why: "A cell or a floor in it is not a number." }; for (let i = 0; i < b.cells.length; i++) { const q = b.cells[i], f = b.floor[i], cut = !!was && was.floor[q] === was.floor[q], old = cut ? was!.floor[q] : lay.h[q]; if (f === null) { if (cut) return { removed: 0, why: "It would raise the ground." }; continue; } if (!(old === old)) return { removed: 0, why: "It cuts where there is no evidence of ground." }; if (f > old + grain(old)) return { removed: 0, why: "It would raise the ground." }; const x = (b.bx * SIDE + Math.floor(q / SIDE) + 0.5) / 50, n = (b.bn * SIDE + (q % SIDE) + 0.5) / 50, L = limit.floor(x, n, lay.h[q]); if (L === null || f < L - grain(L)) return { removed: 0, why: L === null ? "It cuts where the limit has nothing to say." : "It goes below the limit." }; removed += Math.max(0, old - f); } }
  return { removed: removed * AREA, why: !(Math.abs(removed * AREA - p.bank.volume) <= 1e-6) ? `Its volume is ${Number(p.bank.volume).toFixed(6)} m3, and this ground would lose ${(removed * AREA).toFixed(6)}.` : "" };
}
/** `opened` starts it on ground that was dug before, as a copy of its own. `name` goes in front of every number it gives out, so two hosts can't be taken for each other. */
export function createHost(o: { ground: Ground; limit: Limit; opened?: Opened; name?: string }): StandIn {
  let opened: Opened = Object.freeze({ revision: o.opened?.revision ?? 1, blocks: new Map(o.opened?.blocks) }), generation = 1, high = opened.revision, strokes = 0; const name = o.name ?? ""; const log: Answer[] = [], issued = new Map<string, CutId>(), answered = new Set<string>();
  return {
    get opened() { return opened; }, get generation() { return generation; }, log,
    issue() { const id = Object.freeze({ event: `${name}g${generation}-e${++strokes}`, generation, on: opened.revision, makes: ++high }); issued.set(id.event, id); return id; },
    offer(p) {
      const say = (taken: boolean, why: string, removed: number | null = null) => { const a = { event: String(p?.id?.event), taken, on: p?.id?.on, now: opened.revision, why, removed }; log.push(a); return a; }, mine = issued.get(p?.id?.event);
      if (p?.schema !== "row.candidate-cut/2" || p.live !== true || !Object.isFrozen(p) || p.credit !== null) return say(false, "Not a finished live cut."); if (!mine || mine.on !== p.id.on || mine.makes !== p.id.makes || mine.generation !== p.id.generation) return say(false, "This ground never gave out that number."); if (answered.has(p.id.event)) return say(false, "Already answered.");
      if (p.id.generation !== generation) return say(false, "The ground has been put back since."); if (p.id.on !== opened.revision) return say(false, "The ground has changed since."); if (p.ground.source !== o.ground.source || p.ground.id !== o.ground.id) return say(false, "Measured on another surface."); if (p.limit.name !== o.limit.name) return say(false, "Measured to another limit."); if (digestOf(p) !== p.digest) return say(false, "Its numbers and its patch don't belong together.");
      const a = audit(o.ground, opened, o.limit, p); if (a.why) return say(false, a.why); answered.add(p.id.event); opened = applied(opened, p.patch, p.id.makes); return say(true, "Taken. Worth nothing by itself.", a.removed);
    },
    putBack() { generation++; opened = Object.freeze({ revision: ++high, blocks: new Map() }); },
  };
}
