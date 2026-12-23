// Where the machine stands on the 1962 sheet, and how to go there and back. Every choice is ours and said here; no number is a survey.
import type { Joints, P3 } from "./types";
export const FOOT = 0.3048, TICKS = 60;
/** The file this ground is read from. Checked before use. */
export const SOURCE = { archive: "OPUS-CIVIL-01-v02-return.zip", archiveSha256: "4591ac3885a98cbb82d36fcb3f0ab74ddead7fdfe108154c5c54da52227a19b0", file: "out/civil.json", sha256: "d83f0b0aa8e1068d8a2dc6ec0bff1ed8356e5ba9cd46e2501aa29700ad2dc195", surface: "existing", phase: "existing ground before construction, interpreted from SW-1's printed contours (1962 sheets)", datum: "project-local: the sheets' own City Datum; no tie to a national datum exists" } as const;
/** Chosen for support: the dig crosses the printed 57.0 ft contour where both ends of the line are readable ink. Feet from the stadium centre. */
export const STAND = { east: -354.7, north: -177.9 } as const;
/** Clockwise from sheet north, degrees. Square to that contour, rounded to a tenth. */
export const HEADING = 61.8;
/** Local y = 0. The contour the strip crosses. */
export const REFERENCE = 57;
/** What the contours themselves can promise: one interval is 0.2 ft, so a height between two of them is good to about half of that. */
export const LEVEL_ERROR = 0.1 * FOOT;
/** The marked strip, metres from the machine: ours, so that a cut has an edge. */
export const STRIP = { u0: 3.6, u1: 9.4, w0: -1.6, w1: 1.6, cell: 0.02 } as const;
/** No excavation surface comes with this ground. This is a limit for a game experiment, not a design depth. Metres below the ground as it lay. */
export const EXPERIMENTAL_DEPTH = 0.5;

export type Survey = readonly [east: number, north: number, el: number];
export const toLocal = ([e, n, el]: Survey): P3 => [(e - STAND.east) * FOOT, (el - REFERENCE) * FOOT, -(n - STAND.north) * FOOT];
export const toSurvey = ([x, y, z]: P3): [number, number, number] => [x / FOOT + STAND.east, -z / FOOT + STAND.north, y / FOOT + REFERENCE];
/** Counter-clockwise from east, radians: the machine root's turn about up in the renderer. */
export const TURN = (90 - HEADING) * Math.PI / 180; const C = Math.cos(TURN), S = Math.sin(TURN);
/** Strip (u, w) to local (x, z), and back. */
export const fromStrip = (u: number, w: number): [number, number] => [u * C + w * S, -u * S + w * C];
export const toStrip = (x: number, z: number): [number, number] => [x * C - z * S, x * S + z * C];
export const HOME: Joints = { yaw: 0, boom: 0, stick: 0, bucket: 0 };
