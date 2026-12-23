// XL plan metres, world metres and project feet, there and back. Where the machine starts on the 1962 sheet is a choice made for the game. No survey ties it to anything.
import type { P3 } from "./types";
export const FOOT = 0.3048, TICKS = 60, DEG = Math.PI / 180;
/** Clockwise from sheet north, degrees: the way +n runs. */
export const AZIMUTH = 61.8;
/** Where XL's plan point (0, 6) lies, feet from the stadium centre. */
export const STAND = { x: 0, n: 6, heading: Math.PI / 2, east: -354.7, north: -177.9 } as const;
const S = Math.sin(AZIMUTH * DEG), C = Math.cos(AZIMUTH * DEG);
export const toProject = (x: number, n: number): [east: number, north: number] => { const v = n - STAND.n, u = x - STAND.x; return [STAND.east + (v * S + u * C) / FOOT, STAND.north + (v * C - u * S) / FOOT]; };
export const fromProject = (east: number, north: number): [x: number, n: number] => { const e = (east - STAND.east) * FOOT, m = (north - STAND.north) * FOOT; return [STAND.x + e * C - m * S, STAND.n + e * S + m * C]; };
/** World height from EL and back. `zero` is the EL that XL calls 0: SW-1's level at the stand. */
export const heightOf = (el: number, zero: number) => (el - zero) * FOOT, elOf = (h: number, zero: number) => zero + h / FOOT;
export const toWorld = (x: number, n: number, h: number): P3 => [x, h, -n], planOf = (p: P3): [x: number, n: number, h: number] => [p[0], -p[2], p[1]];
/** East, north and EL of a world point. */
export const survey = (p: P3, zero: number): [number, number, number] => [...toProject(p[0], -p[2]), elOf(p[1], zero)];
/** Compass bearing of a heading, degrees clockwise from sheet north, 0 to 360. */
export const bearing = (heading: number) => ((90 + AZIMUTH - heading / DEG) % 360 + 360) % 360;
/** DIG-07's own frame: [east - E0, EL - 57 ft, -(north - N0)] in metres. Same scale, turned about up and shifted. */
export const toDig07 = (p: P3, zero: number): P3 => { const [e, n, el] = survey(p, zero); return [(e - STAND.east) * FOOT, (el - 57) * FOOT, -(n - STAND.north) * FOOT]; };
