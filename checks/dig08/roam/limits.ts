// How deep digging may go. Four different answers from four different places. They are never averaged, never turned into one another, and where one has nothing to say, nothing may be dug under it.
import { FOOT } from "./frame"; import type { Ground, Limit } from "./types"; import type { Site } from "./civil08";
/** DIG-07's own test limit. */
export const TEST_DEPTH = 0.5, XL_LAYER = 0.3, XL_LAYERS = 2;
export const testLimit = (depth: number = TEST_DEPTH): Limit => ({ name: "test-0.5", source: "OPUS-DIG-07", assumed: `${depth} m under the ground as it lay. An experiment; no sheet gives it.`, floor: (_x, _n, lay) => lay - depth, doubt: { by: 0, why: "It is a rule, so it has no doubt in it." } });
/** XL's two 0.30 m bites, as a depth. XL takes whole square metres and pays by the bite. This only stops steel at the same depth and pays nothing. */
export const xlLimit: Limit = { name: "xl-0.30x2", source: "ASTRA-ROAM-INPUTS-01, crawler.ts canCut and bowl.ts ground", assumed: "Two layers of 0.30 m under the ground as it lay, tile by tile.", floor: (_x, _n, lay) => lay - XL_LAYER * XL_LAYERS, doubt: { by: 0, why: "It is a rule, so it has no doubt in it." } };
/** Which of XL's layers a depth under the ground as it lay is in: 0 none, 1, 2. For showing beside XL, never for paying. */
export const xlLayer = (depth: number) => (depth <= 0 ? 0 : Math.min(XL_LAYERS, Math.ceil(depth / XL_LAYER - 1e-9)));
/** The worst miss of a second blind reading of SW-2, from the Civil return. */
export const SW2_WORST = 1.77 * FOOT;
/** SW-2 as drawn. Silent outside its edge and in the three pits: their floors can't be read, so nothing is carried across them. Where SW-2 is above the ground as it lay it asks for fill, so there is nothing to dig. */
export function drawnLimit(site: Site): Limit { const g: Ground = site.excavation; return { name: "sw2-drawn", source: `${site.pin.archive}, ${site.pin.file}, excavation, ${g.source.slice(0, 12)}`, assumed: "SW-2's plan as drawn is the cut. A design from 1962, not a record of what was dug.", floor: (x, n, lay) => { const a = g.at(x, -n); return a ? Math.min(lay, a.y) : null; }, doubt: { by: SW2_WORST, why: "The worst miss of a second blind reading of the sheet, 1.77 ft, taken as the most this could be off. The whole-sheet figure is 0.36 ft rms." } }; }
/** The open cut the sheet's note may mean. The return counts its volume but no surface came with it, so it can't be dug to. */
export const openCut = { name: "sw2-open-cut" as const, available: false as const, source: "OPUS-CIVIL-01 v08, RETURN.md, decision 1", assumed: "None made here.", why: "The Civil return says the open cut would take up to 10,979 cu yd less, 9,342 of it where no bench is drawn. It delivers no surface for it, so there is no level to stop at. Ask Civil for one; don't guess it from the drawn cut." };
