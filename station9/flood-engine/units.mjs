// Units. The books are kept in whole numbers so that adding up never loses anything:
//   ground height   whole micrometres (um)
//   water           whole microlitres (uL)       1 um over 1 m2 is 1,000 uL
//   time            whole milliseconds (ms)
// Everything a host or a person sees is in metres, cubic metres and seconds.
// Whole numbers stay exact in a JavaScript number up to 9,007,199,254,740,991, which is 9 million m3 of water.
export const UM_PER_M = 1e6, UL_PER_M3 = 1e9, UL_PER_M2_UM = 1000, MS_PER_S = 1000, FT_TO_M = 0.3048; // the foot is exact
export const LIMIT = Number.MAX_SAFE_INTEGER; // water.mjs stops before its sums get here, and says so
export const toUm = (m) => Math.round(m * UM_PER_M), toM = (um) => um / UM_PER_M;
export const toUl = (m3) => Math.round(m3 * UL_PER_M3), toM3 = (ul) => ul / UL_PER_M3;
export const ftToM = (ft) => ft * FT_TO_M;
export const mmPerHourToMPerS = (r) => r / 3.6e6;
export const whole = (x) => Number.isSafeInteger(x);
