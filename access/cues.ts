import { direction, names, verdictOf, type Verdict } from "./settings";

type XY = { x: number; y: number };
export type CueMatch = {
  crews: readonly { id: string; pose: XY & { h: number } }[];
  model: { elements: Readonly<Record<string, unknown>> };
  state?: { worksYard?: { actors?: Readonly<Record<string, unknown>> } };
};
export type CueEvent = { crew?: string; call?: { text: string; basis?: string; detail?: unknown }; shot?: unknown };
export type Signal = { label: string; source: string; where?: string; verdict?: Verdict; kind: "verdict" | "alarm" | "bell" | "radio" | "shot" | "foam" };

const object = (x: unknown): Record<string, unknown> => x && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : {};

function point(value: unknown): XY | undefined {
  const v = object(value);
  if (typeof v.x === "number" && Number.isFinite(v.x) && typeof v.y === "number" && Number.isFinite(v.y)) return { x: v.x, y: v.y };
  for (const key of ["position", "centre", "center"] as const) if (v[key] && v[key] !== value) {
    const nested = point(v[key]);
    if (nested) return nested;
  }
}

function average(points: readonly (XY | undefined)[]): XY | undefined {
  const valid = points.filter((p): p is XY => !!p);
  return valid.length ? { x: valid.reduce((sum, p) => sum + p.x, 0) / valid.length,
    y: valid.reduce((sum, p) => sum + p.y, 0) / valid.length } : undefined;
}

function worksPoint(m: CueMatch, actorIds: readonly string[], elementIds: readonly string[] = []): XY | undefined {
  const actors = object(m.state?.worksYard?.actors), elements = m.model.elements;
  const moving = average(actorIds.map(id => point(actors[id])));
  return moving ?? average(elementIds.map(id => point(elements[id])));
}

function recordedSource(detail: Record<string, unknown>, fallback: string): string {
  return typeof detail.source === "string" && detail.source.trim() ? detail.source.trim() : fallback;
}

function namedSourceSignal(m: CueMatch, ids: readonly string[], text: string, detail: Record<string, unknown>): Signal | undefined {
  const observer = m.crews.find(c => c.id === ids[0]);
  const cue = (kind: Signal["kind"], source: string, coords?: XY): Signal => ({ kind, source, label: text,
    where: observer && coords ? direction(observer.pose.x, observer.pose.y, observer.pose.h, coords.x, coords.y) : undefined });
  if (/^D13(?:\s|·)/i.test(text)) {
    return cue("alarm", recordedSource(detail, "Rail spur / Crossing"),
      worksPoint(m, ["d13-arm-north", "d13-arm-south"], ["d13-arm-north", "d13-arm-south"]));
  }
  if (/^D14 full delivery verified\b/i.test(text)) {
    const receipt = object(detail.receipt);
    const receiver = typeof receipt.receiver === "string" ? receipt.receiver : "d14-forge-receiver";
    return cue("bell", recordedSource(detail, "Yard mixer / Forge receiver"),
      worksPoint(m, ["works-mixer"], [receiver, "d14-forge-receiver"]));
  }
  if (/^D18\b/i.test(text)) {
    const kind: Signal["kind"] = /held/i.test(text) ? "alarm" : /delivered/i.test(text) ? "bell" : "radio";
    return cue(kind, recordedSource(detail, "Rail spur / Transfer"),
      worksPoint(m, ["d18-rig-undercarriage", "d18-mast"], ["d18-rig-undercarriage", "d18-mast"]));
  }
}

export function signal(m: CueMatch, e: CueEvent, ids: readonly string[], anchors?: ReadonlyMap<string, XY>): Signal | undefined {
  const text = e.call?.text ?? "", detail = object(e.call?.detail);
  const observer = m.crews.find(c => c.id === ids[0]);
  const crew = e.crew ? m.crews.find(c => c.id === e.crew) : undefined;
  const named = namedSourceSignal(m, ids, text, detail);
  if (named) return named;
  const door = typeof detail.door === "string" ? m.model.elements[detail.door] : undefined;
  const coords = crew?.pose ?? (typeof detail.door === "string" ? anchors?.get(detail.door) : undefined) ?? point(door);
  const where = observer && coords && observer !== crew ? direction(observer.pose.x, observer.pose.y, observer.pose.h, coords.x, coords.y) : undefined;
  if (/^Safety reverse ·/i.test(text)) return { kind: "alarm", source: "Bay alarm", label: text, where };
  if (/delivered/i.test(text)) return { kind: "bell", source: crew?.id ?? "Yard dispatch", label: text, where };
  if (e.crew && !ids.includes(e.crew)) return;
  const verdict = e.call && verdictOf(e.call);
  if (verdict) return { kind: "verdict", source: crew?.id ?? "Yard check", label: names[verdict] + " · " + text, where, verdict };
  if (e.shot) return { kind: "shot", source: crew?.id ?? "Surveyor", label: "Survey pulse", where };
  if (/Beacon|ping/i.test(text)) return { kind: "radio", source: crew?.id ?? "Yard radio", label: text, where };
  if (/^Foam deployed/i.test(text)) return { kind: "foam", source: crew?.id ?? "Yard radio", label: text, where };
}
