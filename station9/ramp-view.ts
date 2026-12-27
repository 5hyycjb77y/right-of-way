import * as THREE from "three";
import type { RampSample, RampSurvey, RampWitness, RoofRunPose } from "./ramp-contract";

export interface MountedRamp {
  draw(pose: RoofRunPose | null, witness?: RampWitness): void;
  dispose(): void;
}

interface ValidStation {
  south: RampSample;
  north: RampSample;
  southFoot: RampSample;
  northFoot: RampSample;
}

interface RampSurfaceInfo {
  stations: (ValidStation | null)[];
  validCount: number;
  lastValidIndex: number;
  toeEast: number;
  lipEast: number;
  minEast: number;
  maxEast: number;
  deckCenterN: number;
  groundUp: number;
  groundPlaneValid: boolean;
  eastDecreasing: boolean;
}

interface MeshAccumulator {
  positions: number[];
  normals: number[];
  colors: number[];
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

// Lateral deck fractions t in [0, 1] from south (0) to north (1).
// For the 5.0 m nominal deck (N=93.5..98.5, centre N=96.0):
//   hazard edges: 0.22 m each side ([-2.50, -2.28], [+2.28, +2.50])
//   steel wheel strips: 0.84 m wide centred at +/-0.90 m ([-1.32, -0.48], [+0.48, +1.32])
//     covering both rear track (1.66 m -> +/-0.83 m) and front track (1.80 m -> +/-0.90 m)
//   centre dashes: 0.14 m wide ([-0.07, +0.07])
const T_HAZARD_S = 0.044;
const T_STEEL_S_OUT = 0.236;
const T_STEEL_S_MID = 0.320;
const T_STEEL_S_IN = 0.404;
const T_CENTER_S = 0.486;
const T_CENTER_N = 0.514;
const T_STEEL_N_IN = 0.596;
const T_STEEL_N_MID = 0.680;
const T_STEEL_N_OUT = 0.764;
const T_HAZARD_N = 0.956;

// Construction-yard palette (linear-friendly sRGB-like values written to vertex colors)
const COL_EARTH_BASE: readonly [number, number, number] = [0.27, 0.21, 0.16];
const COL_EARTH_MID: readonly [number, number, number] = [0.43, 0.34, 0.25];
const COL_EARTH_TOP: readonly [number, number, number] = [0.50, 0.42, 0.32];
const COL_WEST_BASE: readonly [number, number, number] = [0.16, 0.17, 0.19];
const COL_WEST_TOP: readonly [number, number, number] = [0.30, 0.31, 0.33];

const COL_GRAVEL: readonly [number, number, number] = [0.46, 0.44, 0.40];
const COL_GRAVEL_EDGE: readonly [number, number, number] = [0.37, 0.35, 0.32];
const COL_STEEL_EDGE: readonly [number, number, number] = [0.14, 0.16, 0.18];
const COL_STEEL_WORN: readonly [number, number, number] = [0.25, 0.27, 0.30];
const COL_DASH_PALE: readonly [number, number, number] = [0.85, 0.84, 0.78];
const COL_HAZARD_YELLOW: readonly [number, number, number] = [0.88, 0.67, 0.10];
const COL_HAZARD_DARK: readonly [number, number, number] = [0.12, 0.13, 0.15];
const COL_TICK_MARK: readonly [number, number, number] = [0.82, 0.80, 0.74];

function isFiniteSample(s: RampSample | undefined | null): s is RampSample {
  return (
    s !== undefined &&
    s !== null &&
    Number.isFinite(s.east) &&
    Number.isFinite(s.north) &&
    Number.isFinite(s.up) &&
    Number.isFinite(s.stationM)
  );
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Deterministic micro-variation in [-1, 1] from station index and salt (no Math.random)
function hashNoise(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function shadeColor(
  base: readonly [number, number, number],
  factor: number,
  out: [number, number, number],
): [number, number, number] {
  out[0] = clamp01(base[0] * factor);
  out[1] = clamp01(base[1] * factor);
  out[2] = clamp01(base[2] * factor);
  return out;
}

function mixColor(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
  out: [number, number, number],
): [number, number, number] {
  out[0] = clamp01(lerp(a[0], b[0], t));
  out[1] = clamp01(lerp(a[1], b[1], t));
  out[2] = clamp01(lerp(a[2], b[2], t));
  return out;
}

// XL (east, north, up) -> Three.js (east, up, -north)
function sampleToWorld(
  s: RampSample,
  out: [number, number, number],
): [number, number, number] {
  out[0] = s.east;
  out[1] = s.up;
  out[2] = -s.north;
  return out;
}

function deckPoint(
  st: ValidStation,
  t: number,
  out: [number, number, number],
): [number, number, number] {
  out[0] = lerp(st.south.east, st.north.east, t);
  out[1] = lerp(st.south.up, st.north.up, t);
  out[2] = -lerp(st.south.north, st.north.north, t);
  return out;
}

function lerpPoint3(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  u: number,
  out: [number, number, number],
): [number, number, number] {
  out[0] = lerp(a[0], b[0], u);
  out[1] = lerp(a[1], b[1], u);
  out[2] = lerp(a[2], b[2], u);
  return out;
}

function computeTriNormal(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number],
  fallback: readonly [number, number, number],
  out: [number, number, number],
): [number, number, number] {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const lenSq = nx * nx + ny * ny + nz * nz;
  if (!Number.isFinite(lenSq) || lenSq < 1e-12) {
    out[0] = fallback[0];
    out[1] = fallback[1];
    out[2] = fallback[2];
    return out;
  }
  const inv = 1 / Math.sqrt(lenSq);
  out[0] = nx * inv;
  out[1] = ny * inv;
  out[2] = nz * inv;
  return out;
}

function pushTri(
  acc: MeshAccumulator,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number],
  na: readonly [number, number, number],
  nb: readonly [number, number, number],
  nc: readonly [number, number, number],
  ca: readonly [number, number, number],
  cb: readonly [number, number, number],
  cc: readonly [number, number, number],
): void {
  acc.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  acc.normals.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
  acc.colors.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
}

function pushQuad(
  acc: MeshAccumulator,
  s0: readonly [number, number, number],
  n0: readonly [number, number, number],
  s1: readonly [number, number, number],
  n1: readonly [number, number, number],
  ns0: readonly [number, number, number],
  nn0: readonly [number, number, number],
  ns1: readonly [number, number, number],
  nn1: readonly [number, number, number],
  cs0: readonly [number, number, number],
  cn0: readonly [number, number, number],
  cs1: readonly [number, number, number],
  cn1: readonly [number, number, number],
  flipDiag = false,
): void {
  // Winding (s0, n0, s1) and (s1, n0, n1) gives upward (+Y) normal when
  // s->n goes north (-Z) and 0->1 goes west (-X).
  if (!flipDiag) {
    pushTri(acc, s0, n0, s1, ns0, nn0, ns1, cs0, cn0, cs1);
    pushTri(acc, s1, n0, n1, ns1, nn0, nn1, cs1, cn0, cn1);
  } else {
    pushTri(acc, s0, n0, n1, ns0, nn0, nn1, cs0, cn0, cn1);
    pushTri(acc, s0, n1, s1, ns0, nn1, ns1, cs0, cn1, cs1);
  }
}

function buildBufferGeometry(acc: MeshAccumulator): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(acc.colors, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function parseSurvey(survey: RampSurvey | null | undefined): RampSurfaceInfo | null {
  if (
    !survey ||
    !Array.isArray(survey.south) ||
    !Array.isArray(survey.north) ||
    !Array.isArray(survey.southFoot) ||
    !Array.isArray(survey.northFoot)
  ) {
    return null;
  }

  const count = Math.min(
    survey.south.length,
    survey.north.length,
    survey.southFoot.length,
    survey.northFoot.length,
  );
  if (count < 2) {
    return null;
  }

  const stations: (ValidStation | null)[] = new Array(count);
  let validCount = 0;
  let firstValidIndex = -1;
  let lastValidIndex = -1;
  for (let i = 0; i < count; i++) {
    const south = survey.south[i];
    const north = survey.north[i];
    const southFoot = survey.southFoot[i];
    const northFoot = survey.northFoot[i];
    if (
      isFiniteSample(south) &&
      isFiniteSample(north) &&
      isFiniteSample(southFoot) &&
      isFiniteSample(northFoot)
    ) {
      stations[i] = { south, north, southFoot, northFoot };
      validCount++;
      if (firstValidIndex < 0) firstValidIndex = i;
      lastValidIndex = i;
    } else {
      stations[i] = null;
    }
  }

  if (validCount < 2 || firstValidIndex < 0 || lastValidIndex <= firstValidIndex) {
    return null;
  }

  const first = stations[firstValidIndex]!;
  const last = stations[lastValidIndex]!;
  const toeEast = 0.5 * (first.south.east + first.north.east);
  const lipEast = 0.5 * (last.south.east + last.north.east);
  const minEast = Math.min(toeEast, lipEast);
  const maxEast = Math.max(toeEast, lipEast);
  const deckCenterN = 0.5 * (last.south.north + last.north.north);

  let footMin = Infinity;
  let footMax = -Infinity;
  let footSum = 0;
  for (let i = 0; i < count; i++) {
    const st = stations[i];
    if (!st) continue;
    const sf = st.southFoot.up;
    const nf = st.northFoot.up;
    if (sf < footMin) footMin = sf;
    if (sf > footMax) footMax = sf;
    if (nf < footMin) footMin = nf;
    if (nf > footMax) footMax = nf;
    footSum += sf + nf;
  }
  const groundUp = footSum / (validCount * 2);
  const groundPlaneValid = footMax - footMin <= 0.25;

  return {
    stations,
    validCount,
    lastValidIndex,
    toeEast,
    lipEast,
    minEast,
    maxEast,
    deckCenterN,
    groundUp,
    groundPlaneValid,
    eastDecreasing: lipEast < toeEast,
  };
}

function computeDeckStationNormals(stations: (ValidStation | null)[]): [number, number, number][] {
  const n = stations.length;
  const normals: [number, number, number][] = new Array(n);
  const pPrev: [number, number, number] = [0, 0, 0];
  const pNext: [number, number, number] = [0, 0, 0];
  const pS: [number, number, number] = [0, 0, 0];
  const pN: [number, number, number] = [0, 0, 0];

  for (let i = 0; i < n; i++) {
    const st = stations[i];
    if (!st) {
      normals[i] = [0, 1, 0];
      continue;
    }
    const prevSt = i > 0 && stations[i - 1] !== null ? stations[i - 1]! : st;
    const nextSt = i < n - 1 && stations[i + 1] !== null ? stations[i + 1]! : st;
    deckPoint(prevSt, 0.5, pPrev);
    deckPoint(nextSt, 0.5, pNext);
    sampleToWorld(st.south, pS);
    sampleToWorld(st.north, pN);

    const dsx = pNext[0] - pPrev[0];
    const dsy = pNext[1] - pPrev[1];
    const dsz = pNext[2] - pPrev[2];
    const dtx = pN[0] - pS[0];
    const dty = pN[1] - pS[1];
    const dtz = pN[2] - pS[2];

    // dP/dt x dP/ds points upward (+Y)
    let nx = dty * dsz - dtz * dsy;
    let ny = dtz * dsx - dtx * dsz;
    let nz = dtx * dsy - dty * dsx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (!Number.isFinite(lenSq) || lenSq < 1e-12) {
      normals[i] = [0, 1, 0];
    } else {
      const inv = 1 / Math.sqrt(lenSq);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      if (ny < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      normals[i] = [nx, ny, nz];
    }
  }
  return normals;
}

function buildEarthAndWestFace(
  stations: (ValidStation | null)[],
  lastValidIndex: number,
): THREE.BufferGeometry {
  const acc: MeshAccumulator = { positions: [], normals: [], colors: [] };
  const n = stations.length;

  const sf0: [number, number, number] = [0, 0, 0];
  const sf1: [number, number, number] = [0, 0, 0];
  const s0: [number, number, number] = [0, 0, 0];
  const s1: [number, number, number] = [0, 0, 0];
  const sm0: [number, number, number] = [0, 0, 0];
  const sm1: [number, number, number] = [0, 0, 0];

  const nf0: [number, number, number] = [0, 0, 0];
  const nf1: [number, number, number] = [0, 0, 0];
  const n0: [number, number, number] = [0, 0, 0];
  const n1: [number, number, number] = [0, 0, 0];
  const nm0: [number, number, number] = [0, 0, 0];
  const nm1: [number, number, number] = [0, 0, 0];

  const normS: [number, number, number] = [0, 1, 0];
  const normN: [number, number, number] = [0, 1, 0];
  const cBase0: [number, number, number] = [0, 0, 0];
  const cBase1: [number, number, number] = [0, 0, 0];
  const cMid0: [number, number, number] = [0, 0, 0];
  const cMid1: [number, number, number] = [0, 0, 0];
  const cTop0: [number, number, number] = [0, 0, 0];
  const cTop1: [number, number, number] = [0, 0, 0];

  // Side slopes (southFoot -> south, north -> northFoot) split into 2 bands
  // for baked ground-contact gradient. Never interpolate across missing stations.
  for (let i = 0; i < n - 1; i++) {
    const st0 = stations[i];
    const st1 = stations[i + 1];
    if (!st0 || !st1) continue;

    sampleToWorld(st0.southFoot, sf0);
    sampleToWorld(st1.southFoot, sf1);
    sampleToWorld(st0.south, s0);
    sampleToWorld(st1.south, s1);

    const n0Noise = 1 + hashNoise(i, 1) * 0.06;
    const n1Noise = 1 + hashNoise(i + 1, 1) * 0.06;

    // South slope: only emit when shoulder has non-zero extent
    const southSpan =
      Math.hypot(s0[0] - sf0[0], s0[1] - sf0[1], s0[2] - sf0[2]) +
      Math.hypot(s1[0] - sf1[0], s1[1] - sf1[1], s1[2] - sf1[2]);
    if (southSpan > 1e-5) {
      lerpPoint3(sf0, s0, 0.35, sm0);
      lerpPoint3(sf1, s1, 0.35, sm1);
      computeTriNormal(sf0, s0, sf1, [0, 1, 0], normS);
      if (normS[1] < 0) {
        normS[0] = -normS[0];
        normS[1] = -normS[1];
        normS[2] = -normS[2];
      }
      shadeColor(COL_EARTH_BASE, n0Noise, cBase0);
      shadeColor(COL_EARTH_BASE, n1Noise, cBase1);
      shadeColor(COL_EARTH_MID, n0Noise, cMid0);
      shadeColor(COL_EARTH_MID, n1Noise, cMid1);
      shadeColor(COL_EARTH_TOP, n0Noise, cTop0);
      shadeColor(COL_EARTH_TOP, n1Noise, cTop1);

      pushQuad(acc, sf0, sm0, sf1, sm1, normS, normS, normS, normS, cBase0, cMid0, cBase1, cMid1);
      pushQuad(acc, sm0, s0, sm1, s1, normS, normS, normS, normS, cMid0, cTop0, cMid1, cTop1);
    }

    // North slope
    sampleToWorld(st0.north, n0);
    sampleToWorld(st1.north, n1);
    sampleToWorld(st0.northFoot, nf0);
    sampleToWorld(st1.northFoot, nf1);

    const northSpan =
      Math.hypot(nf0[0] - n0[0], nf0[1] - n0[1], nf0[2] - n0[2]) +
      Math.hypot(nf1[0] - n1[0], nf1[1] - n1[1], nf1[2] - n1[2]);
    if (northSpan > 1e-5) {
      lerpPoint3(n0, nf0, 0.65, nm0);
      lerpPoint3(n1, nf1, 0.65, nm1);
      computeTriNormal(n0, nf0, n1, [0, 1, 0], normN);
      if (normN[1] < 0) {
        normN[0] = -normN[0];
        normN[1] = -normN[1];
        normN[2] = -normN[2];
      }
      const m0Noise = 1 + hashNoise(i, 2) * 0.06;
      const m1Noise = 1 + hashNoise(i + 1, 2) * 0.06;
      shadeColor(COL_EARTH_TOP, m0Noise, cTop0);
      shadeColor(COL_EARTH_TOP, m1Noise, cTop1);
      shadeColor(COL_EARTH_MID, m0Noise, cMid0);
      shadeColor(COL_EARTH_MID, m1Noise, cMid1);
      shadeColor(COL_EARTH_BASE, m0Noise, cBase0);
      shadeColor(COL_EARTH_BASE, m1Noise, cBase1);

      pushQuad(acc, n0, nm0, n1, nm1, normN, normN, normN, normN, cTop0, cMid0, cTop1, cMid1);
      pushQuad(acc, nm0, nf0, nm1, nf1, normN, normN, normN, normN, cMid0, cBase0, cMid1, cBase1);
    }
  }

  // Close west face at the final valid (lip) station: trapezoid SF -> S -> N -> NF
  const lip = stations[lastValidIndex]!;
  const wSF: [number, number, number] = [0, 0, 0];
  const wS: [number, number, number] = [0, 0, 0];
  const wN: [number, number, number] = [0, 0, 0];
  const wNF: [number, number, number] = [0, 0, 0];
  sampleToWorld(lip.southFoot, wSF);
  sampleToWorld(lip.south, wS);
  sampleToWorld(lip.north, wN);
  sampleToWorld(lip.northFoot, wNF);

  const totalZSpan = wNF[2] - wSF[2];
  const fracS = Math.abs(totalZSpan) > 1e-6 ? clamp01((wS[2] - wSF[2]) / totalZSpan) : 0;
  const fracN = Math.abs(totalZSpan) > 1e-6 ? clamp01((wN[2] - wSF[2]) / totalZSpan) : 1;

  const wSB: [number, number, number] = [
    lerp(wSF[0], wNF[0], fracS),
    lerp(wSF[1], wNF[1], fracS),
    wS[2],
  ];
  const wNB: [number, number, number] = [
    lerp(wSF[0], wNF[0], fracN),
    lerp(wSF[1], wNF[1], fracN),
    wN[2],
  ];

  const westNorm: [number, number, number] = [0, 0, 0];
  computeTriNormal(wSB, wS, wN, [-1, 0, 0], westNorm);

  // South earth wing on west face
  if (Math.hypot(wS[1] - wSF[1], wS[2] - wSF[2]) > 1e-4) {
    pushTri(
      acc,
      wSF,
      wS,
      wSB,
      westNorm,
      westNorm,
      westNorm,
      COL_EARTH_BASE,
      COL_EARTH_TOP,
      COL_EARTH_BASE,
    );
  }
  // Centre retaining abutment bulkhead under the deck
  if (Math.abs(wS[1] - wSB[1]) > 1e-4 || Math.abs(wN[1] - wNB[1]) > 1e-4) {
    pushTri(
      acc,
      wSB,
      wS,
      wN,
      westNorm,
      westNorm,
      westNorm,
      COL_WEST_BASE,
      COL_WEST_TOP,
      COL_WEST_TOP,
    );
    pushTri(
      acc,
      wSB,
      wN,
      wNB,
      westNorm,
      westNorm,
      westNorm,
      COL_WEST_BASE,
      COL_WEST_TOP,
      COL_WEST_BASE,
    );
  }
  // North earth wing on west face
  if (Math.hypot(wN[1] - wNF[1], wN[2] - wNF[2]) > 1e-4) {
    pushTri(
      acc,
      wNB,
      wN,
      wNF,
      westNorm,
      westNorm,
      westNorm,
      COL_EARTH_BASE,
      COL_EARTH_TOP,
      COL_EARTH_BASE,
    );
  }

  return buildBufferGeometry(acc);
}

function emitDeckStrip(
  acc: MeshAccumulator,
  st0: ValidStation,
  st1: ValidStation,
  n0: readonly [number, number, number],
  n1: readonly [number, number, number],
  u0: number,
  u1: number,
  tA: number,
  tB: number,
  cSA: readonly [number, number, number],
  cSB: readonly [number, number, number],
  cEA: readonly [number, number, number],
  cEB: readonly [number, number, number],
  flipDiag = false,
): void {
  const a0: [number, number, number] = [0, 0, 0];
  const b0: [number, number, number] = [0, 0, 0];
  const a1: [number, number, number] = [0, 0, 0];
  const b1: [number, number, number] = [0, 0, 0];
  deckPoint(st0, tA, a0);
  deckPoint(st0, tB, b0);
  deckPoint(st1, tA, a1);
  deckPoint(st1, tB, b1);

  const p00: [number, number, number] = [0, 0, 0];
  const p01: [number, number, number] = [0, 0, 0];
  const p10: [number, number, number] = [0, 0, 0];
  const p11: [number, number, number] = [0, 0, 0];
  lerpPoint3(a0, a1, u0, p00);
  lerpPoint3(b0, b1, u0, p01);
  lerpPoint3(a0, a1, u1, p10);
  lerpPoint3(b0, b1, u1, p11);

  const nu0: [number, number, number] = [
    lerp(n0[0], n1[0], u0),
    lerp(n0[1], n1[1], u0),
    lerp(n0[2], n1[2], u0),
  ];
  const nu1: [number, number, number] = [
    lerp(n0[0], n1[0], u1),
    lerp(n0[1], n1[1], u1),
    lerp(n0[2], n1[2], u1),
  ];
  const l0 = Math.hypot(nu0[0], nu0[1], nu0[2]);
  if (l0 > 1e-6) {
    nu0[0] /= l0;
    nu0[1] /= l0;
    nu0[2] /= l0;
  } else {
    nu0[0] = 0;
    nu0[1] = 1;
    nu0[2] = 0;
  }
  const l1 = Math.hypot(nu1[0], nu1[1], nu1[2]);
  if (l1 > 1e-6) {
    nu1[0] /= l1;
    nu1[1] /= l1;
    nu1[2] /= l1;
  } else {
    nu1[0] = 0;
    nu1[1] = 1;
    nu1[2] = 0;
  }

  pushQuad(acc, p00, p01, p10, p11, nu0, nu0, nu1, nu1, cSA, cSB, cEA, cEB, flipDiag);
}

function buildDeckAndSteelMeshes(
  stations: (ValidStation | null)[],
  lastValidIndex: number,
  deckNormals: [number, number, number][],
): { deckGeo: THREE.BufferGeometry; steelGeo: THREE.BufferGeometry } {
  const deckAcc: MeshAccumulator = { positions: [], normals: [], colors: [] };
  const steelAcc: MeshAccumulator = { positions: [], normals: [], colors: [] };

  const n = stations.length;
  const lipStation = stations[lastValidIndex]!.south.stationM;
  const chevronStartS = lipStation - 3.0;

  const cA: [number, number, number] = [0, 0, 0];
  const cB: [number, number, number] = [0, 0, 0];
  const cC: [number, number, number] = [0, 0, 0];
  const cD: [number, number, number] = [0, 0, 0];
  const cSteelMid: [number, number, number] = [0, 0, 0];

  for (let i = 0; i < n - 1; i++) {
    const st0 = stations[i];
    const st1 = stations[i + 1];
    if (!st0 || !st1) continue;
    const n0 = deckNormals[i];
    const n1 = deckNormals[i + 1];
    const s0 = st0.south.stationM;
    const s1 = st1.south.stationM;
    const segMidS = 0.5 * (s0 + s1);
    const inChevronZone = segMidS >= chevronStartS;

    // Subtle dust/contact darkening near toe (s=0..2.5m)
    const toeBlend0 = clamp01(s0 / 2.5);
    const toeBlend1 = clamp01(s1 / 2.5);
    const gShade0 = (0.86 + 0.14 * toeBlend0) * (1 + hashNoise(i, 3) * 0.045);
    const gShade1 = (0.86 + 0.14 * toeBlend1) * (1 + hashNoise(i + 1, 3) * 0.045);

    // 1. Yellow hazard edges (south [0, T_HAZARD_S], north [T_HAZARD_N, 1])
    // Alternate yellow & dark charcoal every 1.0 m in lip zone, solid hazard yellow with subtle curb shading elsewhere
    const hazAlt = inChevronZone && Math.floor(segMidS * 2) % 2 === 1;
    const hazCol = hazAlt ? COL_HAZARD_DARK : COL_HAZARD_YELLOW;
    shadeColor(hazCol, 0.88, cA);
    shadeColor(hazCol, 1.0, cB);
    emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, 1, 0, T_HAZARD_S, cA, cB, cA, cB);
    emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, 1, T_HAZARD_N, 1, cB, cA, cB, cA);

    // 2. Outer gravel aprons (south [T_HAZARD_S, T_STEEL_S_OUT], north [T_STEEL_N_OUT, T_HAZARD_N])
    if (inChevronZone) {
      // Stylish V-pointing lip chevrons flush on the surface
      const isYellow = Math.floor((lipStation - segMidS) * 2) % 2 === 0;
      const chevA = isYellow ? COL_HAZARD_YELLOW : COL_HAZARD_DARK;
      const chevB = isYellow ? COL_HAZARD_DARK : COL_HAZARD_YELLOW;

      // South apron chevron: diagonal points inward-west
      const sa0: [number, number, number] = [0, 0, 0];
      const sb0: [number, number, number] = [0, 0, 0];
      const sa1: [number, number, number] = [0, 0, 0];
      const sb1: [number, number, number] = [0, 0, 0];
      deckPoint(st0, T_HAZARD_S, sa0);
      deckPoint(st0, T_STEEL_S_OUT, sb0);
      deckPoint(st1, T_HAZARD_S, sa1);
      deckPoint(st1, T_STEEL_S_OUT, sb1);
      pushTri(deckAcc, sa0, sb0, sb1, n0, n0, n1, chevA, chevA, chevA);
      pushTri(deckAcc, sa0, sb1, sa1, n0, n1, n1, chevB, chevB, chevB);

      // North apron chevron: mirrored diagonal points inward-west
      deckPoint(st0, T_STEEL_N_OUT, sa0);
      deckPoint(st0, T_HAZARD_N, sb0);
      deckPoint(st1, T_STEEL_N_OUT, sa1);
      deckPoint(st1, T_HAZARD_N, sb1);
      pushTri(deckAcc, sa0, sb0, sa1, n0, n0, n1, chevA, chevA, chevA);
      pushTri(deckAcc, sa1, sb0, sb1, n1, n0, n1, chevB, chevB, chevB);
    } else {
      // Check for integer metre station mark at s0 (s0 >= 1)
      const nearestM = Math.round(s0);
      const hasTick = nearestM >= 1 && Math.abs(s0 - nearestM) < 1e-3 && s1 > s0;
      const isMajorTick = hasTick && nearestM % 5 === 0;

      shadeColor(COL_GRAVEL_EDGE, gShade0, cA);
      shadeColor(COL_GRAVEL, gShade0, cB);
      shadeColor(COL_GRAVEL_EDGE, gShade1, cC);
      shadeColor(COL_GRAVEL, gShade1, cD);

      if (hasTick) {
        const tickU = clamp01(0.14 / Math.max(0.14, s1 - s0));
        const tickWidthT = isMajorTick ? 0.095 : 0.055;
        const tickSEnd = T_HAZARD_S + tickWidthT;
        const tickNStart = T_HAZARD_N - tickWidthT;

        // South apron: tick sub-band + gravel remainder
        emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, tickU, T_HAZARD_S, tickSEnd, COL_TICK_MARK, COL_TICK_MARK, COL_TICK_MARK, COL_TICK_MARK);
        emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, tickU, tickSEnd, T_STEEL_S_OUT, cB, cA, cB, cA);
        emitDeckStrip(deckAcc, st0, st1, n0, n1, tickU, 1, T_HAZARD_S, T_STEEL_S_OUT, cA, cB, cC, cD);

        // North apron: tick sub-band + gravel remainder
        emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, tickU, T_STEEL_N_OUT, tickNStart, cA, cB, cA, cB);
        emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, tickU, tickNStart, T_HAZARD_N, COL_TICK_MARK, COL_TICK_MARK, COL_TICK_MARK, COL_TICK_MARK);
        emitDeckStrip(deckAcc, st0, st1, n0, n1, tickU, 1, T_STEEL_N_OUT, T_HAZARD_N, cB, cA, cD, cC);
      } else {
        emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, 1, T_HAZARD_S, T_STEEL_S_OUT, cA, cB, cC, cD);
        emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, 1, T_STEEL_N_OUT, T_HAZARD_N, cB, cA, cD, cC);
      }
    }

    // 3. Worn dark steel wheel strips (continuous toe to lip, 2 sub-bands each for tyre-wear sheen)
    const steelVar0 = 1 + hashNoise(i, 4) * 0.06;
    const steelVar1 = 1 + hashNoise(i + 1, 4) * 0.06;
    shadeColor(COL_STEEL_EDGE, steelVar0, cA);
    shadeColor(COL_STEEL_WORN, steelVar0, cB);
    shadeColor(COL_STEEL_EDGE, steelVar1, cC);
    shadeColor(COL_STEEL_WORN, steelVar1, cD);
    // Subtle worn yellow edge hint on steel in the final 0.5 m launch lip
    if (s1 >= lipStation - 0.01) {
      mixColor(cD, COL_HAZARD_YELLOW, 0.25, cSteelMid);
      emitDeckStrip(steelAcc, st0, st1, n0, n1, 0, 1, T_STEEL_S_OUT, T_STEEL_S_MID, cA, cB, cC, cSteelMid);
      emitDeckStrip(steelAcc, st0, st1, n0, n1, 0, 1, T_STEEL_S_MID, T_STEEL_S_IN, cB, cA, cSteelMid, cC);
      emitDeckStrip(steelAcc, st0, st1, n0, n1, 0, 1, T_STEEL_N_IN, T_STEEL_N_MID, cA, cB, cC, cSteelMid);
      emitDeckStrip(steelAcc, st0, st1, n0, n1, 0, 1, T_STEEL_N_MID, T_STEEL_N_OUT, cB, cA, cSteelMid, cC);
    } else {
      emitDeckStrip(steelAcc, st0, st1, n0, n1, 0, 1, T_STEEL_S_OUT, T_STEEL_S_MID, cA, cB, cC, cD);
      emitDeckStrip(steelAcc, st0, st1, n0, n1, 0, 1, T_STEEL_S_MID, T_STEEL_S_IN, cB, cA, cD, cC);
      emitDeckStrip(steelAcc, st0, st1, n0, n1, 0, 1, T_STEEL_N_IN, T_STEEL_N_MID, cA, cB, cC, cD);
      emitDeckStrip(steelAcc, st0, st1, n0, n1, 0, 1, T_STEEL_N_MID, T_STEEL_N_OUT, cB, cA, cD, cC);
    }

    // 4. Inner gravel + centreline dashes (or centre chevron bar in lip zone)
    shadeColor(COL_GRAVEL_EDGE, gShade0, cA);
    shadeColor(COL_GRAVEL, gShade0, cB);
    shadeColor(COL_GRAVEL_EDGE, gShade1, cC);
    shadeColor(COL_GRAVEL, gShade1, cD);

    if (inChevronZone) {
      const isYellow = Math.floor((lipStation - segMidS) * 2) % 2 === 0;
      const chevA = isYellow ? COL_HAZARD_YELLOW : COL_HAZARD_DARK;
      const chevB = isYellow ? COL_HAZARD_DARK : COL_HAZARD_YELLOW;

      const pL0: [number, number, number] = [0, 0, 0];
      const pM0: [number, number, number] = [0, 0, 0];
      const pR0: [number, number, number] = [0, 0, 0];
      const pL1: [number, number, number] = [0, 0, 0];
      const pM1: [number, number, number] = [0, 0, 0];
      const pR1: [number, number, number] = [0, 0, 0];
      deckPoint(st0, T_STEEL_S_IN, pL0);
      deckPoint(st0, 0.5, pM0);
      deckPoint(st0, T_STEEL_N_IN, pR0);
      deckPoint(st1, T_STEEL_S_IN, pL1);
      deckPoint(st1, 0.5, pM1);
      deckPoint(st1, T_STEEL_N_IN, pR1);

      // Symmetrical V-arrow pointing west along centre lane
      pushTri(deckAcc, pL0, pM0, pM1, n0, n0, n1, chevA, chevA, chevA);
      pushTri(deckAcc, pL0, pM1, pL1, n0, n1, n1, chevB, chevB, chevB);
      pushTri(deckAcc, pM0, pR0, pM1, n0, n0, n1, chevA, chevA, chevA);
      pushTri(deckAcc, pM1, pR0, pR1, n1, n0, n1, chevB, chevB, chevB);
    } else {
      // Inner gravel flanking centre dash
      emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, 1, T_STEEL_S_IN, T_CENTER_S, cA, cB, cC, cD);
      emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, 1, T_CENTER_N, T_STEEL_N_IN, cB, cA, cD, cC);

      // Pale centre dashes: 1.5 m dash, 1.5 m gap
      const dashCycle = ((segMidS % 3.0) + 3.0) % 3.0;
      if (dashCycle < 1.5) {
        emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, 1, T_CENTER_S, T_CENTER_N, COL_DASH_PALE, COL_DASH_PALE, COL_DASH_PALE, COL_DASH_PALE);
      } else {
        emitDeckStrip(deckAcc, st0, st1, n0, n1, 0, 1, T_CENTER_S, T_CENTER_N, cB, cB, cD, cD);
      }
    }
  }

  return {
    deckGeo: buildBufferGeometry(deckAcc),
    steelGeo: buildBufferGeometry(steelAcc),
  };
}

// Soft vertex-shaded elliptical ground shadow disc (no textures, no duplicate truck)
function buildAirShadowGeometry(): THREE.BufferGeometry {
  const segs = 24;
  const rxInner = 0.85;
  const rzInner = 0.52;
  const rxOuter = 1.65;
  const rzOuter = 1.02;

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  // Inner core fan: dark charcoal center fading smoothly to outer ring
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    // Centre triangle (winding CCW seen from +Y) with RGBA radial alpha falloff
    positions.push(0, 0, 0, c1 * rxInner, 0, s1 * rzInner, c0 * rxInner, 0, s0 * rzInner);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    colors.push(0.03, 0.03, 0.04, 1.0, 0.05, 0.05, 0.06, 0.65, 0.05, 0.05, 0.06, 0.65);

    // Outer feather ring fading to 0 alpha at perimeter
    const ix0 = c0 * rxInner;
    const iz0 = s0 * rzInner;
    const ix1 = c1 * rxInner;
    const iz1 = s1 * rzInner;
    const ox0 = c0 * rxOuter;
    const oz0 = s0 * rzOuter;
    const ox1 = c1 * rxOuter;
    const oz1 = s1 * rzOuter;

    positions.push(ix0, 0, iz0, ix1, 0, iz1, ox1, 0, oz1);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    colors.push(0.05, 0.05, 0.06, 0.65, 0.05, 0.05, 0.06, 0.65, 0.08, 0.08, 0.09, 0.0);

    positions.push(ix0, 0, iz0, ox1, 0, oz1, ox0, 0, oz0);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    colors.push(0.05, 0.05, 0.06, 0.65, 0.08, 0.08, 0.09, 0.0, 0.08, 0.08, 0.09, 0.0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// Tiny crisp amber witness ring lying horizontal in XZ plane
function buildWitnessRingGeometry(): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(0.18, 0.30, 24);
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// Sample ramp deck receiver at (east, north) directly from survey.
// Returns true and writes receiver height + normal when strictly over the surveyed deck interior.
function sampleDeckReceiver(
  info: RampSurfaceInfo,
  east: number,
  north: number,
  outNormal: THREE.Vector3,
): number | null {
  const stations = info.stations;
  const n = stations.length;
  const lipMargin = 0.5;

  if (east <= info.minEast + lipMargin || east >= info.maxEast - lipMargin) {
    return null;
  }

  for (let i = 0; i < n - 1; i++) {
    const st0 = stations[i];
    const st1 = stations[i + 1];
    if (!st0 || !st1) continue;
    const e0 = 0.5 * (st0.south.east + st0.north.east);
    const e1 = 0.5 * (st1.south.east + st1.north.east);
    const segMin = Math.min(e0, e1);
    const segMax = Math.max(e0, e1);
    if (east < segMin || east > segMax) {
      continue;
    }

    const denom = e1 - e0;
    const u = Math.abs(denom) > 1e-6 ? clamp01((east - e0) / denom) : 0;
    const southN = lerp(st0.south.north, st1.south.north, u);
    const northN = lerp(st0.north.north, st1.north.north, u);
    const minN = Math.min(southN, northN);
    const maxN = Math.max(southN, northN);

    // Strictly inside usable deck (excluding side slopes where receiver is tilted/ambiguous)
    if (north < minN + 0.1 || north > maxN - 0.1) {
      return null;
    }

    const t = Math.abs(northN - southN) > 1e-6 ? clamp01((north - southN) / (northN - southN)) : 0.5;
    const u0 = lerp(st0.south.up, st0.north.up, t);
    const u1 = lerp(st1.south.up, st1.north.up, t);
    const up = lerp(u0, u1, u);

    // Compute exact local deck normal without allocations
    const dsx = e1 - e0;
    const dsy = u1 - u0;
    const dtz = -(northN - southN);
    // (0, 0, dtz) x (dsx, dsy, 0) = (-dtz*dsy, dtz*dsx, 0)
    let nx = -dtz * dsy;
    let ny = dtz * dsx;
    const len = Math.hypot(nx, ny);
    if (len > 1e-6) {
      nx /= len;
      ny /= len;
      if (ny < 0) {
        nx = -nx;
        ny = -ny;
      }
      outNormal.set(nx, ny, 0);
    } else {
      outNormal.set(0, 1, 0);
    }
    return up;
  }

  return null;
}

// Check if (east, north) falls inside the ramp footprint (including shoulders + lip edge margin)
function isInsideRampFootprintOrLipEdge(info: RampSurfaceInfo, east: number, north: number): boolean {
  const edgeMargin = 0.55;
  if (east < info.minEast - edgeMargin || east > info.maxEast + edgeMargin) {
    return false;
  }
  const stations = info.stations;
  let minFootN = Infinity;
  let maxFootN = -Infinity;
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    if (!st) continue;
    const sf = st.southFoot.north;
    const nf = st.northFoot.north;
    if (sf < minFootN) minFootN = sf;
    if (sf > maxFootN) maxFootN = sf;
    if (nf < minFootN) minFootN = nf;
    if (nf > maxFootN) maxFootN = nf;
  }
  return north >= minFootN - edgeMargin && north <= maxFootN + edgeMargin;
}

// Check if (east, north) falls over the un-surveyed roof/shed zone west of the 2.5 m gap.
// Ramp view does not own roof slabs, so ground vs roof receiver is ambiguous there.
function isInAmbiguousRoofZone(info: RampSurfaceInfo, east: number, north: number): boolean {
  if (!info.eastDecreasing) {
    return false;
  }
  // Roof slabs span 2.5 m west of lip for 20 m (E=213.5..233.5, N=93..99 for lip at 236, N=96)
  const roofMaxE = info.lipEast - 2.3;
  const roofMinE = info.lipEast - 22.8;
  const roofMinN = info.deckCenterN - 3.6;
  const roofMaxN = info.deckCenterN + 3.6;
  return east >= roofMinE && east <= roofMaxE && north >= roofMinN && north <= roofMaxN;
}

export function mountRamp(parent: THREE.Group, survey: RampSurvey): MountedRamp {
  const root = new THREE.Group();
  root.name = "ramp-view-root";
  parent.add(root);

  const info = parseSurvey(survey);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  if (info !== null) {
    const deckNormals = computeDeckStationNormals(info.stations);

    // 1. Earth fill shoulders + closed west abutment face
    const earthGeo = buildEarthAndWestFace(info.stations, info.lastValidIndex);
    const earthMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });
    // Use survey coordinates so courses meet around the west corners.
    // Derivative filtering keeps the joints and weep holes quiet at distance.
    earthMat.onBeforeCompile = shader => {
      shader.vertexShader = "varying vec3 batter;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\n batter=position;");
      shader.fragmentShader = "varying vec3 batter;\n" + shader.fragmentShader.replace(
        "#include <color_fragment>", `
        #include <color_fragment>
        float level=batter.y*1.45;
        float run=abs(batter.x-236.)<.001 ? batter.z : batter.x;
        vec2 uvCourse=vec2(run*.58,level);
        vec2 pixel=max(fwidth(uvCourse),vec2(.001));
        uvCourse.x+=.5*mod(floor(level),2.);
        vec2 edge=abs(fract(uvCourse+.5)-.5);
        vec2 seam=1.-smoothstep(vec2(.009),vec2(.024)+pixel,edge);
        float hole=length((fract(uvCourse)-vec2(.5,.32))*vec2(2.5,1.));
        float drain=(1.-smoothstep(.067,.088+pixel.y,hole))*step(.5,mod(floor(level),3.));
        float closeUp=1.-smoothstep(.09,.54,max(pixel.x,pixel.y));
        float grain=fract(dot(floor(uvCourse),vec2(.327,.719)));
        diffuseColor.rgb*=mix(vec3(.92),vec3(.92,.97,1.08)*(.82+.24*grain)
          *(1.-.53*max(seam.x,seam.y))*(1.-.83*drain),closeUp);
        `);
    };
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.name = "ramp-earth-shoulders";
    earthMesh.castShadow = false;
    earthMesh.receiveShadow = true;
    root.add(earthMesh);
    geometries.push(earthGeo);
    materials.push(earthMat);

    // 2. Gravel deck + painted markings (hazard edges, dashes, metre ticks, lip chevrons)
    const { deckGeo, steelGeo } = buildDeckAndSteelMeshes(
      info.stations,
      info.lastValidIndex,
      deckNormals,
    );
    const deckMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.04,
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.name = "ramp-deck-surface";
    deckMesh.castShadow = false;
    deckMesh.receiveShadow = true;
    root.add(deckMesh);
    geometries.push(deckGeo);
    materials.push(deckMat);

    // 3. Worn dark steel wheel strips (flush with deck surface)
    const steelMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.72,
    });
    const steelMesh = new THREE.Mesh(steelGeo, steelMat);
    steelMesh.name = "ramp-steel-strips";
    steelMesh.castShadow = false;
    steelMesh.receiveShadow = true;
    root.add(steelMesh);
    geometries.push(steelGeo);
    materials.push(steelMat);
  }

  // 4. Independent, subtle airborne ground shadow cue (hidden by default)
  const shadowGeo = buildAirShadowGeometry();
  const shadowMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.name = "ramp-air-shadow";
  shadowMesh.visible = false;
  shadowMesh.renderOrder = 2;
  root.add(shadowMesh);
  geometries.push(shadowGeo);
  materials.push(shadowMat);

  // 5. Tiny optional amber witness ring (hidden by default)
  const witnessGeo = buildWitnessRingGeometry();
  const witnessMat = new THREE.MeshBasicMaterial({
    color: 0xf5a623,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const witnessMesh = new THREE.Mesh(witnessGeo, witnessMat);
  witnessMesh.name = "ramp-witness-ring";
  witnessMesh.visible = false;
  witnessMesh.renderOrder = 3;
  root.add(witnessMesh);
  geometries.push(witnessGeo);
  materials.push(witnessMat);

  // Pre-allocated scratch objects for zero per-frame allocations in draw()
  const scratchNormal = new THREE.Vector3(0, 1, 0);
  const scratchQuatAlign = new THREE.Quaternion();
  const scratchQuatHeading = new THREE.Quaternion();

  let disposed = false;

  function clearTransients(): void {
    shadowMesh.visible = false;
    shadowMat.opacity = 0;
    shadowMesh.position.set(0, 0, 0);
    shadowMesh.quaternion.identity();
    shadowMesh.scale.set(1, 1, 1);

    witnessMesh.visible = false;
    witnessMesh.position.set(0, 0, 0);
  }

  function draw(pose: RoofRunPose | null, witness?: RampWitness): void {
    if (disposed) {
      return;
    }

    // Pure stateless update: always reset transients first so backward seek,
    // repeated draw, and null pose deterministically clear prior state.
    clearTransients();

    // Optional amber witness ring at explicit witness location only
    if (
      witness !== undefined &&
      witness !== null &&
      Number.isFinite(witness.east) &&
      Number.isFinite(witness.north) &&
      Number.isFinite(witness.up)
    ) {
      witnessMesh.position.set(witness.east, witness.up + 0.035, -witness.north);
      witnessMesh.visible = true;
    }

    // Airborne ground shadow cue driven solely by pose when receiver is unambiguous
    if (
      info === null ||
      pose === null ||
      pose.phase !== "air" ||
      !Number.isFinite(pose.east) ||
      !Number.isFinite(pose.north) ||
      !Number.isFinite(pose.up) ||
      !Number.isFinite(pose.heading)
    ) {
      return;
    }

    let receiverUp: number | null = null;
    scratchNormal.set(0, 1, 0);

    // Check surveyed ramp deck interior first
    const deckUp = sampleDeckReceiver(info, pose.east, pose.north, scratchNormal);
    if (deckUp !== null) {
      receiverUp = deckUp;
    } else if (
      info.groundPlaneValid &&
      !isInsideRampFootprintOrLipEdge(info, pose.east, pose.north) &&
      !isInAmbiguousRoofZone(info, pose.east, pose.north)
    ) {
      // Unambiguous open ground (e.g. open gap or clear yard outside ramp/roof)
      receiverUp = info.groundUp;
      scratchNormal.set(0, 1, 0);
    }

    if (receiverUp === null) {
      return;
    }

    const altitude = pose.up - receiverUp;
    if (!Number.isFinite(altitude) || altitude <= 0.12 || altitude > 24.0) {
      return;
    }

    // Subtle altitude-attenuated shadow cue
    const normAlt = clamp01((altitude - 0.12) / 14.0);
    const opacity = 0.38 * (1 - normAlt * 0.78);
    const spread = 1.0 + normAlt * 0.35;

    shadowMesh.position.set(
      pose.east + scratchNormal.x * 0.03,
      receiverUp + scratchNormal.y * 0.03,
      -pose.north + scratchNormal.z * 0.03,
    );
    scratchQuatAlign.setFromUnitVectors(UP_AXIS, scratchNormal);
    scratchQuatHeading.setFromAxisAngle(UP_AXIS, pose.heading);
    shadowMesh.quaternion.copy(scratchQuatAlign).multiply(scratchQuatHeading);
    shadowMesh.scale.set(spread, 1, spread);
    shadowMat.opacity = opacity;
    shadowMesh.visible = true;
  }

  function dispose(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    clearTransients();
    parent.remove(root);
    for (let i = 0; i < geometries.length; i++) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i++) {
      materials[i].dispose();
    }
    geometries.length = 0;
    materials.length = 0;
  }

  return { draw, dispose };
}
