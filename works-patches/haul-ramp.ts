import type { Command, ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { apply } from "../works/author";
import { MACHINE_SPECS } from "../machines/spec";

const MM = 1000;
const SPREADER_20FT_WIDTH_MM = 6_100;
const SPREADER_40FT_WIDTH_MM = 12_200;
const SINGLE_LANE_FACTOR = 1.5;
const SELECTED_OPERATING_WIDTH_MM = SPREADER_40FT_WIDTH_MM;
const LANE_WIDTH_MM = Math.ceil(SELECTED_OPERATING_WIDTH_MM * SINGLE_LANE_FACTOR);
const CROSS_FALL_FRACTION = 0.02;
const SHOULDER_SLOPE_WIDTH_MM = 20_000;
const BERM_BASE_WIDTH_MM = 2_000;
const BERM_CREST_RISE_WIDTH_MM = 500;
const BERM_CREST_WIDTH_MM = 1_000;
const largestV4TyreDiameterMm = Math.max(...Object.values(MACHINE_SPECS).flatMap((machine) =>
  machine.parts.filter((part) => part.id.startsWith("wheel-")).map((part) => part.bounds.z[1] - part.bounds.z[0])));
if (!(largestV4TyreDiameterMm > 0)) throw new Error("Works garage has no wheel dimensions for haul-road berm sizing");
const BERM_HEIGHT_MM = Math.ceil(largestV4TyreDiameterMm / 2);
const roadWestMm = 300_000 - LANE_WIDTH_MM / 2;
const roadEastMm = 300_000 + LANE_WIDTH_MM / 2;
const outerWestMm = roadWestMm - SHOULDER_SLOPE_WIDTH_MM;
const outerEastMm = roadEastMm + SHOULDER_SLOPE_WIDTH_MM;
const xRowsMm = [
  outerWestMm,
  roadWestMm - BERM_BASE_WIDTH_MM,
  roadWestMm - BERM_BASE_WIDTH_MM + BERM_CREST_RISE_WIDTH_MM,
  roadWestMm - BERM_BASE_WIDTH_MM + BERM_CREST_RISE_WIDTH_MM + BERM_CREST_WIDTH_MM,
  roadWestMm,
  300_000,
  roadEastMm,
  roadEastMm + BERM_CREST_RISE_WIDTH_MM,
  roadEastMm + BERM_CREST_RISE_WIDTH_MM + BERM_CREST_WIDTH_MM,
  roadEastMm + BERM_BASE_WIDTH_MM,
  outerEastMm,
] as const;

/**
 * Model-authored Works haul ramp. RS19's 10% typical maximum is the sourced
 * grade limit; Works-specific R17 design review remains outstanding. Route
 * endpoints are on yard grade, with level approaches and 25 m TIN margins.
 */
export const HAUL_RAMP = {
  surfaceName: "Works Haul Ramp",
  surfaceId: "gs-works-haul-ramp",
  centerXmm: 300_000,
  centerlineMm: [[300_000, -30_000], [300_000, 96_000]] as const,
  centerlineEndpointsMm: [
    { x: 300_000, y: -30_000, z: 0, label: "south route endpoint / yard grade" },
    { x: 300_000, y: 96_000, z: 0, label: "north route endpoint / yard grade" },
  ],
  surfaceBoundsMm: { minX: outerWestMm, maxX: outerEastMm, minY: -55_000, maxY: 121_000 },
  deckBoundsMm: { minX: roadWestMm, maxX: roadEastMm },
  roadWidthMm: LANE_WIDTH_MM,
  laneFactor: SINGLE_LANE_FACTOR,
  selectedOperatingWidthMm: SELECTED_OPERATING_WIDTH_MM,
  standard20FtLaneWidthMm: Math.ceil(SPREADER_20FT_WIDTH_MM * SINGLE_LANE_FACTOR),
  crossfallPct: 2,
  crossfallDirection: "falls east" as const,
  bermHeightMm: BERM_HEIGHT_MM,
  bermShape: "trapezoidal" as const,
  bermBasis: "sourced RS19 ratio; height uses game-rule v4 garage tyre geometry" as const,
  maxGradePct: 10,
  gradeStatus: "sourced RS19; Works-specific R17 review pending" as const,
  sources: {
    grade: "sourced · Queensland RS19 (2019), 10% typical maximum",
    width: "sourced · RS19 single-lane 1.5×; spreader dimensions from Hyster RS46 guide",
    crossfall: "sourced (secondary) · RS19 summary via Hazview; 2% within 1–4%",
    berm: "sourced · RS19 trapezoidal berm ≥50% tyre diameter when drop-off exceeds 0.5 m",
    tyreDiameter: "game-rule · maximum wheel bounds in the v4 Works vehicle specs; no source-pack tyre diameter published",
  },
  /** Full longitudinal design breakpoints, including the level yard tie-ins. */
  profileStationsMm: [
    { y: -55_000, z: 0, label: "TIN south boundary / yard grade" },
    { y: -30_000, z: 0, label: "south route endpoint / yard grade" },
    { y: 0, z: 0, label: "ramp toe / yard grade" },
    { y: 10_000, z: 0, label: "10% vertical transition starts" },
    { y: 18_000, z: 400, label: "transition reaches 10%" },
    { y: 26_000, z: 1_200, label: "crest transition starts" },
    { y: 34_000, z: 1_600, label: "crest reaches level" },
    { y: 42_000, z: 1_600, label: "descent transition starts" },
    { y: 50_000, z: 1_200, label: "descent reaches 10%" },
    { y: 58_000, z: 400, label: "yard tie-in transition starts" },
    { y: 66_000, z: 0, label: "ramp foot / yard grade" },
    { y: 76_000, z: 0, label: "level run-out ends" },
    { y: 96_000, z: 0, label: "north route endpoint / yard grade" },
    { y: 121_000, z: 0, label: "TIN north boundary / yard grade" },
  ],
} as const;

const yMinM = HAUL_RAMP.surfaceBoundsMm.minY / MM;
const yMaxM = HAUL_RAMP.surfaceBoundsMm.maxY / MM;

/** Parabolic 8 m vertical curves, 8 m 10% tangents, and an 8 m level crest. */
export function haulRampElevationMm(yM: number): number {
  if (!Number.isFinite(yM)) throw new RangeError("Haul ramp station must be finite");
  if (yM <= 10 || yM >= 66) return 0;
  if (yM <= 18) return Math.round(6.25 * (yM - 10) ** 2); // 0 -> 400 mm, 0 -> 10%
  if (yM <= 26) return Math.round(400 + 100 * (yM - 18));
  if (yM <= 34) {
    const t = yM - 26;
    return Math.round(1_200 + 100 * t - 6.25 * t ** 2); // 10% -> 0%
  }
  if (yM <= 42) return 1_600;
  if (yM <= 50) return Math.round(1_600 - 6.25 * (yM - 42) ** 2); // 0 -> -10%
  if (yM <= 58) return Math.round(1_200 - 100 * (yM - 50));
  const t = yM - 58;
  return Math.round(400 - 100 * t + 6.25 * t ** 2); // -10% -> 0%
}

function roadEdgeElevationMm(yM: number, edgeXmm: number): number {
  return Math.round(haulRampElevationMm(yM) + CROSS_FALL_FRACTION * (300_000 - edgeXmm));
}

function bermHeightAtDropMm(dropMm: number): number {
  // Taper the game-rule berm before the sourced >0.5 m drop-off threshold;
  // it reaches the full 50% tyre-height dimension at exactly 0.5 m.
  return Math.round(BERM_HEIGHT_MM * Math.max(0, Math.min(1, (dropMm - 250) / 250)));
}

function crossSectionMm(yM: number): number[] {
  const westRoadZ = roadEdgeElevationMm(yM, roadWestMm);
  const eastRoadZ = roadEdgeElevationMm(yM, roadEastMm);
  const westBerm = bermHeightAtDropMm(westRoadZ);
  const eastBerm = bermHeightAtDropMm(eastRoadZ);
  return [
    0,
    westRoadZ,
    westRoadZ + westBerm,
    westRoadZ + westBerm,
    westRoadZ,
    haulRampElevationMm(yM),
    eastRoadZ,
    eastRoadZ + eastBerm,
    eastRoadZ + eastBerm,
    eastRoadZ,
    0,
  ];
}

function landXml(): string {
  const ys: number[] = [];
  for (let y = yMinM; y <= yMaxM; y += 1) ys.push(y);
  const pointXml: string[] = [];
  const faceXml: string[] = [];
  for (const [rowIndex, y] of ys.entries()) {
    const section = crossSectionMm(y);
    for (const [columnIndex, x] of xRowsMm.entries()) {
      const z = section[columnIndex];
      if (z === undefined || !Number.isFinite(z)) throw new Error("Invalid haul ramp cross-section");
      const id = rowIndex * xRowsMm.length + columnIndex + 1;
      pointXml.push(`<P id="${id}">${y} ${x / MM} ${(z / MM).toFixed(3)}</P>`);
    }
  }
  for (let row = 0; row + 1 < ys.length; row += 1) {
    for (let column = 0; column + 1 < xRowsMm.length; column += 1) {
      const a = row * xRowsMm.length + column + 1;
      const b = a + 1;
      const c = a + xRowsMm.length;
      const d = c + 1;
      // Counter-clockwise in plan, matching the Works LandXML authoring helper.
      faceXml.push(`<F>${a} ${b} ${d}</F><F>${a} ${d} ${c}</F>`);
    }
  }
  return `<LandXML version="1.2"><Units><Metric linearUnit="meter"/></Units><Surfaces><Surface name="${HAUL_RAMP.surfaceName}"><Definition surfType="TIN"><Pnts>${pointXml.join("")}</Pnts><Faces>${faceXml.join("")}</Faces></Definition></Surface></Surfaces></LandXML>`;
}

/** Add the native TIN before Works toys are seeded. The input model is immutable. */
export function seedHaul(model: ModelState): ModelState {
  if (model.elements[HAUL_RAMP.surfaceId] || Object.values(model.elements).some((element) =>
    String(element.kind) === "civil.grading_surface" && (element as unknown as { name?: string }).name === HAUL_RAMP.surfaceName))
    throw new Error("Works haul ramp is already seeded");

  const command = {
    type: "civil.import_landxml_surfaces",
    landXml: landXml(),
    levelId: "works-yard",
    roles: { [HAUL_RAMP.surfaceName]: "proposed" },
  } as unknown as Command;
  const seeded = apply(model, command);
  const surface = seeded.elements[HAUL_RAMP.surfaceId];
  if (String(surface?.kind) !== "civil.grading_surface" ||
      (surface as unknown as { name?: string }).name !== HAUL_RAMP.surfaceName)
    throw new Error(`Civil import did not produce ${HAUL_RAMP.surfaceId}`);
  return seeded;
}
