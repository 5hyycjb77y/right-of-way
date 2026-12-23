import {pose} from "../modes/demo-day/clip";
import {bayX, bayZ, count, fail, frames, pieces, remove, rubble, shed} from "../modes/demo-day/shed";
import type {Bay} from "../modes/demo-day/shed";

export type SalvageCut = Readonly<{bay: number; part: number; owner: number}>;
export type SalvageState = "standing" | "falling" | "settled";
/** Conservative bay-local obstacle rectangles, in metres relative to bay zero. */
export type SalvageBounds = {bay: number; minX: number; maxX: number; minZ: number; maxZ: number; state: SalvageState};
type Rect = Pick<SalvageBounds, "minX" | "maxX" | "minZ" | "maxZ">;
type Footprints = {first: Rect; swept: Rect; last: Rect};
const EMPTY = (): Rect => ({minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity});
const union = (into: Rect, other: Rect) => {
  into.minX = Math.min(into.minX, other.minX);
  into.maxX = Math.max(into.maxX, other.maxX);
  into.minZ = Math.min(into.minZ, other.minZ);
  into.maxZ = Math.max(into.maxZ, other.maxZ);
};
const rectangle = (x: number, z: number, hx: number, hz: number): Rect =>
  ({minX: x-hx, maxX: x+hx, minZ: z-hz, maxZ: z+hz});

// Stable source dimensions per bay/part. Do not share live Bay state.
const cache = new Map<string, readonly Footprints[]>();
function footprints(b: Bay): readonly Footprints[] {
  const key = b.id + ":" + b.variant;
  const known = cache.get(key);
  if (known) return known;
  const baked = Array.from({length: count}, (_, part) => {
    const dims = pieces[b.id*count+part];
    const swept = EMPTY();
    let first = EMPTY(), last = EMPTY();
    for (let frame = 0; frame < frames; frame++) {
      const f = pose(b.variant, frame*2, part);
      const [x,y,z,w] = f.q;
      // Absolute rows of the quaternion's rotation matrix project all eight
      // box corners, including vertical half-height rotating into X/Z.
      const hx = (Math.abs(1-2*(y*y+z*z))*dims.w +
        Math.abs(2*(x*y-z*w))*dims.h + Math.abs(2*(x*z+y*w))*dims.d)/2;
      const hz = (Math.abs(2*(x*z-y*w))*dims.w +
        Math.abs(2*(y*z+x*w))*dims.h + Math.abs(1-2*(x*x+y*y))*dims.d)/2;
      // Numerical pad only; these bounds are for the source step-held clip.
      const rect = rectangle(f.x, f.z, hx+1e-9, hz+1e-9);
      if (frame === 0) first = rect;
      if (frame === frames-1) last = rect;
      union(swept, rect);
    }
    return {first,swept,last};
  });
  cache.set(key,baked);
  return baked;
}

export function createSalvage(seed: number) {
  const bays = shed(seed);
  let tick = 0;
  return {
    get bays(): Bay[] { return bays.map(b => ({...b})); },
    get tick() { return tick; },
    /** Put back a saved moment: the bays as `bays` gives them, and the tick. */
    load(at: number, saved: readonly Bay[]) { tick = at; bays.forEach((b, i) => Object.assign(b, saved[i])); },
    step(cuts: readonly SalvageCut[] = [], strike?:{bay:number;owner:number}) {
      ++tick;
      const accepted: SalvageCut[] = [];
      const wasStarted = bays.map(b => b.start >= 0);
      const wasSettled = bays.map(b => b.settled);
      for (const cut of cuts) {
        if (!cut) continue;
        const {bay,part,owner} = cut;
        if (!Number.isInteger(bay) || bay < 0 || bay >= bays.length ||
            !Number.isInteger(part) || part < 1 || part >= count ||
            !Number.isSafeInteger(owner) || owner < 0) continue;
        // Source selects the winner by order; support only changes after all cuts.
        if (remove(bays, bay, part, owner)) accepted.push({bay,part,owner});
      }
      // A failed landing overloads the actual contacted span for one tick.
      // This is a game trigger, not a calculated structural capacity.
      const struck=strike&&bays[strike.bay];
      if(strike&&struck&&struck.start<0){struck.owner=strike.owner;struck.overload+=8}
      fail(bays,tick);
      if(struck&&struck.overload>=8)struck.overload-=8;
      return {accepted, started: bays.filter(b => !wasStarted[b.id] && b.start >= 0).map(b => b.id),
        settled: bays.filter(b => !wasSettled[b.id] && b.settled).map(b => b.id)};
    },
    bounds(): SalvageBounds[] {
      const source = rubble(bays);
      return bays.map(b => {
        const state = b.settled ? "settled" : b.start >= 0 ? "falling" : "standing";
        const box = source[b.id];
        const localX = bayX(b.id)-bayX(0), localZ = bayZ(b.id)-bayZ(0);
        const rect = rectangle(box.x-bayX(0),box.z-bayZ(0),box.l,box.w);
        footprints(b).forEach((fp,part) => {
          if (b.removed & (1 << part)) return;
          const r = state === "falling" ? fp.swept : state === "settled" ? fp.last : fp.first;
          union(rect,{minX:r.minX+localX,maxX:r.maxX+localX,minZ:r.minZ+localZ,maxZ:r.maxZ+localZ});
        });
        return {bay:b.id,state,...rect};
      });
    },
  };
}
