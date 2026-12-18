import site from "../works/works-map.v3.json";
import { roadGraph } from "../works/routes";

export type D17BoundsM = readonly [number, number, number, number];
const meets = ([x0, y0, x1, y1]: D17BoundsM, a: number[], b: number[]) =>
  Math.max(a[0]!, b[0]!) >= x0 && Math.min(a[0]!, b[0]!) <= x1 &&
  Math.max(a[1]!, b[1]!) >= y0 && Math.min(a[1]!, b[1]!) <= y1;

/** Game-route graph after the one signed East Ring edge closes around the D17 work pad. */
export function d17Routes(bridgeDown: boolean, cut?: D17BoundsM) {
  const { edges, points } = roadGraph(site.lanes.filter(lane => bridgeDown || !site.slots.bridge.downOnly.includes(lane.id)));
  const blocked: { a: number[]; b: number[]; lane: string; lengthM: number }[] = [];
  const keys = [...points.keys()];
  if (cut) for (const u of keys) for (const [v, edge] of edges.get(u)!) if (u < v && meets(cut, points.get(u)!, points.get(v)!)) {
    edges.get(u)!.delete(v); edges.get(v)!.delete(u);
    blocked.push({ a: points.get(u)!, b: points.get(v)!, lane: edge.lane, lengthM: edge.m });
  }
  const gates = Object.entries(site.gatesM), trips = [];
  for (const [i, [from, origin]] of gates.entries()) {
    const source = origin.join(","), remaining = new Set(keys), dist = new Map([[source, 0]]);
    const via = new Map<string, string>();
    while (remaining.size) {
      let best: string | undefined, cost = Infinity;
      for (const id of remaining) { const next = dist.get(id) ?? Infinity; if (next < cost) { best = id; cost = next; } }
      if (best === undefined) break;
      remaining.delete(best);
      for (const [other, edge] of edges.get(best)!) if (cost + edge.m < (dist.get(other) ?? Infinity)) {
        dist.set(other, cost + edge.m); via.set(other, best);
      }
    }
    for (const [to, destination] of gates.slice(i + 1)) {
      const dest = destination.join(","), lengthM = dist.get(dest) ?? null, path = lengthM === null ? [] : [dest];
      while (path.length && path[0] !== source) path.unshift(via.get(path[0]!)!);
      trips.push({ from, to, lengthM, pathM: path.map(key => points.get(key)!),
        route: path.slice(1).map((key, j) => edges.get(path[j]!)!.get(key)!.lane) });
    }
  }
  const sorted = trips.flatMap(trip => trip.lengthM === null ? [] : [trip.lengthM]).sort((a, b) => a - b);
  return { basis: "game-rule" as const, bridgeDown, blocked, trips, pairs: trips.length, disconnected: trips.length - sorted.length,
    medianM: sorted.length ? sorted[Math.floor(sorted.length / 2)]! : null, longestM: sorted.at(-1) ?? null };
}
