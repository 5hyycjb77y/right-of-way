// The adapter Astra imports. Everything here is plain arithmetic: no page, no clock, no dice, nothing kept between calls except inside the stroke you make yourself. example.ts is a whole loop.
export { readCivil08, ALLOWED, type Site } from "./civil08"; export { toProject, fromProject, toWorld, planOf, heightOf, elOf, survey, STAND, AZIMUTH } from "./frame";
export { dirtOf, nothing, applied, gone, CELL, BLOCK } from "./dirt"; export { fitted, plumb, allowed, TRACK, LEAN, WEIGHTS } from "./support"; export { flat, lean, bucketOf, chain, place, headingOf, pitchOf, rollOf } from "./pose";
export { testLimit, xlLimit, xlLayer, drawnLimit, openCut } from "./limits"; export { pull, check, digestOf, type Host } from "./pull"; export { createStroke } from "./stroke"; export { createHost, audit, type StandIn } from "./host";
export type * from "./types";
