// Every time steel met or left the ground between two ticks. Pure: no arm rules, no picture, so a host can import it alone.
import { LINES, bucketAt, reachOf, between } from "./arm"; import { walk, lookAt, TOUCH } from "./contact"; import { toSurvey } from "./site"; import type { Edge, Ground, Joints, P3, Touch } from "./types";
export interface Event extends Touch { what: "in" | "out"; survey: [number, number, number] | null }
export interface Crossing { events: Event[]; /** Ticks where some of an edge was over no ground at all, or the reader gave up. */ missing: { edge: string; from: number; to: number; why: string }[]; looks: number }
const DIGS = new Set<Edge["kind"]>(["tooth", "lip"]);
/** Every in and out of every edge between tick i and i + 1, in order of time. `under` remembers which edges start in the ground. */
export function crossings(g: Ground, stand: { y: number }, a: Joints, b: Joints, tick: number, under: Map<string, boolean>, lines = LINES): Crossing {
  const events: Event[] = [], missing: Crossing["missing"] = []; let looks = 0; const reach = reachOf(a, b);
  for (const l of lines) {
    const at = (t: number): [P3, P3] => { const k = bucketAt(between(a, b, t), stand); return [k.put(l.p, l.z0), k.put(l.p, l.z1)]; }, m = { id: l.id, kind: l.kind, at, reach }; let t = 0, inside = under.get(l.id) ?? (() => { const [p, q] = at(0); return lookAt(g, p, q).low <= TOUCH; })();
    for (let n = 0; n < 64 && t < 1; n++) { const c = walk(g, m, inside ? "leave" : "touch", t); looks += c.looks; if (c.reading !== "touch") { if (c.reading === "unknown") missing.push({ edge: l.id, from: tick + c.from, to: tick + 1, why: c.bare ? "Some of this edge was over no ground. Nothing is assumed there." : "The reader ran out of looks." }); break; }
      const face = c.triangle < 0 ? null : g.faces[c.triangle]; inside = !inside; events.push({ edge: l.id, kind: l.kind, reading: "touch", what: inside ? "in" : "out", from: tick + c.from, to: tick + c.to, at: c.at, survey: c.at && !g.synthetic ? toSurvey(c.at) : null, face, corners: c.triangle < 0 ? null : g.corners[c.triangle], low: c.low, why: inside ? "First moment on the ground." : "First moment clear of it." }); if (c.to >= 1) break; t = c.to; }
    under.set(l.id, inside);
  } events.sort((p, q) => p.to - q.to || p.edge.localeCompare(q.edge)); return { events, missing, looks };
}
export function crossAll(g: Ground, stand: { y: number }, joints: readonly Joints[], lines = LINES): Crossing { const under = new Map<string, boolean>(), out: Crossing = { events: [], missing: [], looks: 0 }; for (let i = 0; i + 1 < joints.length; i++) { const c = crossings(g, stand, joints[i], joints[i + 1], i, under, lines); out.events.push(...c.events); out.missing.push(...c.missing); out.looks += c.looks; } return out; }
/** First in and last out of the parts that dig. */
export const ends = (e: readonly Event[]) => { const d = e.filter(v => DIGS.has(v.kind)), outs = d.filter(v => v.what === "out"); return { first: d.find(v => v.what === "in") ?? null, last: outs[outs.length - 1] ?? null }; };
