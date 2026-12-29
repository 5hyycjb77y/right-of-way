/**
 * Roof Drainage, Overflow Scupper / Weir Hydraulics & ASCE 7-22 §8.3 Rain Loads.
 *
 * Implements monotonic weir-to-orifice discharge rating curves for rectangular
 * parapet scuppers (Kindsvater-Carter / Francis) and circular roof drains /
 * overflow standpipes, plus mandatory primary-drain-blocked and N-1 secondary
 * blockage stress scenarios.
 */

export const WATER_UNIT_WEIGHT_KN_PER_M3 = 9.80665;
export const WATER_UNIT_WEIGHT_N_PER_M3 = 9806.65;
export const GRAVITY_M_PER_S2 = 9.80665;

/** SI sharp-crested rectangular weir coefficient (m^0.5 / s, equivalent to 3.33 ft^0.5/s). */
const WEIR_COEFF_SI = 1.838;
/** Standard sharp-edged orifice discharge coefficient. */
const ORIFICE_CD = 0.61;

export type RoofDrainKind = "primary_drain" | "overflow_drain" | "overflow_scupper" | "free_edge_weir";

export interface RoofDrainOutlet {
  readonly id: string;
  readonly kind: RoofDrainKind;
  /** Elevation of the outlet invert / weir crest above the local low point of the roof bay (mm, >= 0). */
  readonly invertAboveLowPointMm: number;
  /** For circular drains / standpipes: nominal opening diameter (mm). */
  readonly diameterMm?: number;
  /** For rectangular scuppers / free-edge weirs: clear opening width (mm). */
  readonly widthMm?: number;
  /** For closed-top parapet scuppers: clear opening height (mm). Omit for open-top channel scupper / weir. */
  readonly heightMm?: number;
  /** Number of sharp end contractions for rectangular scuppers (default 2 for wall scupper, 0 for suppressed weir). */
  readonly endContractions?: 0 | 1 | 2;
  /** Optional hydraulic clogging / screen reduction factor in (0, 1] (default 1.0). */
  readonly efficiency?: number;
}

export type BlockageScenario =
  | "all_open"
  | "primary_blocked"
  | "primary_plus_worst_secondary_blocked";

export interface RoofDrainageInput {
  /** Horizontal roof catchment area draining to these outlets (m^2). */
  readonly roofAreaM2: number;
  /** Design rainfall intensity (mm/h) — e.g., ASCE 7-22 100-yr 15-min or NBCC 15-min cloudburst. */
  readonly rainfallIntensityMmPerHr: number;
  /**
   * Additional wind-driven rain runoff draining onto this roof from adjacent
   * taller vertical walls (L/s). Per IPC §1106.4 / ASCE 7-22 §8.3, vertical walls
   * adjacent to a lower roof add 50% of their wind-driven rain impingement.
   */
  readonly adjacentWallRunoffLPerS?: number;
  /** Parapet top elevation above the roof low point (mm). If omitted, roof is assumed unbounded or parapet height is unverified. */
  readonly parapetHeightMm?: number;
  /** All primary and secondary outlets serving this roof zone. */
  readonly outlets: readonly RoofDrainOutlet[];
  /** Which blockage scenario to evaluate (default "primary_blocked" per ASCE 7-22 §8.3). */
  readonly scenario?: BlockageScenario;
}

export interface OutletDischargeRow {
  readonly id: string;
  readonly kind: RoofDrainKind;
  readonly active: boolean;
  readonly invertAboveLowPointMm: number;
  readonly headAboveInvertMm: number;
  readonly regime: "blocked" | "dry" | "weir" | "orifice";
  readonly dischargeLPerS: number;
}

export interface RoofDrainageResult {
  readonly scenario: BlockageScenario;
  readonly roofAreaM2: number;
  readonly rainfallIntensityMmPerHr: number;
  readonly roofRunoffLPerS: number;
  readonly adjacentWallRunoffLPerS: number;
  readonly totalInflowLPerS: number;
  /** Static head d_s (mm): lowest active secondary/available outlet invert above roof low point. */
  readonly staticHeadMm: number;
  /** Hydraulic head d_h (mm) above the lowest active outlet invert at equilibrium discharge. */
  readonly hydraulicHeadMm: number;
  /** Total water depth above roof low point: d_s + d_h (mm). */
  readonly totalWaterDepthMm: number;
  /** Equilibrium water surface elevation above roof low point (mm), capped at parapet if overtopping. */
  readonly impoundedDepthMm: number;
  /** True when the required water depth exceeds parapetHeightMm (water spills over parapet top). */
  readonly overtopsParapet: boolean;
  /** Freeboard remaining below parapet top (mm; negative if overtopping). Null if parapetHeightMm not provided. */
  readonly parapetFreeboardMm: number | null;
  /** True when zero active outlets exist under the evaluated scenario (catastrophic bathtub impoundment). */
  readonly bathtubTrapped: boolean;
  /** ASCE 7-22 §8.3 static + hydraulic rain load R = 0.00980665 * impoundedDepthMm (kPa). */
  readonly designRainLoadKpa: number;
  readonly outlets: readonly OutletDischargeRow[];
  readonly warnings: readonly string[];
}

/**
 * Evaluates free-surface discharge Q (m^3/s) through a single roof drain or
 * scupper at head `headM` (m) above its invert/crest.
 *
 * Returns both discharge and dominant hydraulic regime ("dry" | "weir" | "orifice").
 */
export function evaluateOutletDischarge(
  outlet: RoofDrainOutlet,
  headM: number,
): { readonly flowM3PerS: number; readonly regime: "dry" | "weir" | "orifice" } {
  if (!Number.isFinite(headM) || headM <= 0) {
    return { flowM3PerS: 0, regime: "dry" };
  }
  const eff = outlet.efficiency ?? 1.0;
  if (!Number.isFinite(eff) || eff <= 0) {
    return { flowM3PerS: 0, regime: "dry" };
  }

  if (outlet.kind === "overflow_scupper" || outlet.kind === "free_edge_weir") {
    const widthM = (outlet.widthMm ?? 0) / 1000;
    if (widthM <= 0) return { flowM3PerS: 0, regime: "dry" };
    const n = outlet.endContractions ?? (outlet.kind === "free_edge_weir" ? 0 : 2);
    // Francis end-contraction reduction clamped at 20% of width to preserve monotonicity at high head
    const effectiveWidthM = Math.max(0.2 * widthM, widthM - 0.1 * n * headM);
    const qWeir = eff * WEIR_COEFF_SI * effectiveWidthM * Math.pow(headM, 1.5);

    if (outlet.heightMm !== undefined && outlet.heightMm > 0) {
      const heightM = outlet.heightMm / 1000;
      if (headM > heightM) {
        const areaM2 = widthM * heightM;
        const hCenter = Math.max(0.5 * heightM, headM - 0.5 * heightM);
        const qOrifice = eff * ORIFICE_CD * areaM2 * Math.sqrt(2 * GRAVITY_M_PER_S2 * hCenter);
        if (qOrifice < qWeir) {
          return { flowM3PerS: qOrifice, regime: "orifice" };
        }
      }
    }
    return { flowM3PerS: qWeir, regime: "weir" };
  }

  // Circular roof drain or overflow standpipe: smooth weir-to-orifice transition
  const diameterM = (outlet.diameterMm ?? 0) / 1000;
  if (diameterM <= 0) return { flowM3PerS: 0, regime: "dry" };
  const perimeterM = Math.PI * diameterM;
  const areaM2 = 0.25 * Math.PI * diameterM * diameterM;
  const qWeir = eff * WEIR_COEFF_SI * perimeterM * Math.pow(headM, 1.5);
  const qOrifice = eff * ORIFICE_CD * areaM2 * Math.sqrt(2 * GRAVITY_M_PER_S2 * headM);
  if (qOrifice <= 0 || qWeir <= 0) return { flowM3PerS: 0, regime: "dry" };
  // Harmonic blend ensures C1 monotonicity and never over-predicts either regime
  const qBlend = 1 / Math.sqrt(1 / (qWeir * qWeir) + 1 / (qOrifice * qOrifice));
  return {
    flowM3PerS: qBlend,
    regime: qOrifice < qWeir ? "orifice" : "weir",
  };
}

/**
 * Inverts the rating curve for a single scupper or drain to find the exact
 * hydraulic head above its invert (m) required to pass `flowM3PerS`.
 */
export function solveOutletHeadM(outlet: RoofDrainOutlet, flowM3PerS: number): number {
  if (!Number.isFinite(flowM3PerS) || flowM3PerS <= 0) return 0;
  let lo = 0;
  let hi = 0.05;
  while (evaluateOutletDischarge(outlet, hi).flowM3PerS < flowM3PerS && hi < 20) {
    hi *= 2;
  }
  if (evaluateOutletDischarge(outlet, hi).flowM3PerS < flowM3PerS) {
    return hi;
  }
  for (let iter = 0; iter < 60; iter++) {
    const mid = 0.5 * (lo + hi);
    if (evaluateOutletDischarge(outlet, mid).flowM3PerS < flowM3PerS) {
      lo = mid;
    } else {
      hi = mid;
    }
    if (hi - lo < 1e-7) break;
  }
  return 0.5 * (lo + hi);
}

function selectActiveOutlets(
  outlets: readonly RoofDrainOutlet[],
  scenario: BlockageScenario,
): ReadonlySet<string> {
  if (scenario === "all_open") {
    return new Set(outlets.map((o) => o.id));
  }
  const secondaries = outlets.filter((o) => o.kind !== "primary_drain");
  if (scenario === "primary_blocked") {
    return new Set(secondaries.map((o) => o.id));
  }
  // primary_plus_worst_secondary_blocked: remove the secondary with the highest capacity at 100mm head
  if (secondaries.length === 0) return new Set();
  let worstId = secondaries[0]!.id;
  let maxCap = -1;
  for (const s of secondaries) {
    const cap = evaluateOutletDischarge(s, 0.1).flowM3PerS;
    if (cap > maxCap) {
      maxCap = cap;
      worstId = s.id;
    }
  }
  return new Set(secondaries.filter((s) => s.id !== worstId).map((s) => s.id));
}

/**
 * Evaluates steady-state roof drainage equilibrium under a design cloudburst
 * and blockage scenario per ASCE 7-22 §8.3 / NBCC.
 */
export function analyzeRoofDrainage(input: RoofDrainageInput): RoofDrainageResult {
  if (!Number.isFinite(input.roofAreaM2) || input.roofAreaM2 <= 0) {
    throw new RangeError("roofAreaM2 must be a positive finite number.");
  }
  if (!Number.isFinite(input.rainfallIntensityMmPerHr) || input.rainfallIntensityMmPerHr < 0) {
    throw new RangeError("rainfallIntensityMmPerHr must be a non-negative finite number.");
  }

  const scenario: BlockageScenario = input.scenario ?? "primary_blocked";
  const roofRunoffM3PerS = (input.rainfallIntensityMmPerHr / 1000 / 3600) * input.roofAreaM2;
  const wallRunoffM3PerS = Math.max(0, input.adjacentWallRunoffLPerS ?? 0) / 1000;
  const totalInflowM3PerS = roofRunoffM3PerS + wallRunoffM3PerS;

  const activeIds = selectActiveOutlets(input.outlets, scenario);
  const activeOutlets = input.outlets.filter((o) => activeIds.has(o.id));
  const warnings: string[] = [];

  if (activeOutlets.length === 0) {
    const impoundedMm = input.parapetHeightMm ?? 300;
    warnings.push(
      `No active overflow outlets remain under scenario "${scenario}" — roof forms a trapped bathtub impounding water up to parapet height (${impoundedMm.toFixed(0)} mm).`,
    );
    return {
      scenario,
      roofAreaM2: input.roofAreaM2,
      rainfallIntensityMmPerHr: input.rainfallIntensityMmPerHr,
      roofRunoffLPerS: roofRunoffM3PerS * 1000,
      adjacentWallRunoffLPerS: wallRunoffM3PerS * 1000,
      totalInflowLPerS: totalInflowM3PerS * 1000,
      staticHeadMm: impoundedMm,
      hydraulicHeadMm: 0,
      totalWaterDepthMm: impoundedMm,
      impoundedDepthMm: impoundedMm,
      overtopsParapet: input.parapetHeightMm !== undefined,
      parapetFreeboardMm: input.parapetHeightMm !== undefined ? 0 : null,
      bathtubTrapped: true,
      designRainLoadKpa: WATER_UNIT_WEIGHT_KN_PER_M3 * (impoundedMm / 1000),
      outlets: input.outlets.map((o) => ({
        id: o.id,
        kind: o.kind,
        active: false,
        invertAboveLowPointMm: o.invertAboveLowPointMm,
        headAboveInvertMm: 0,
        regime: "blocked",
        dischargeLPerS: 0,
      })),
      warnings,
    };
  }

  const minInvertMm = Math.min(...activeOutlets.map((o) => o.invertAboveLowPointMm));
  const totalDischargeAtElevationM = (elevM: number): number => {
    let q = 0;
    for (const o of activeOutlets) {
      const h = elevM - o.invertAboveLowPointMm / 1000;
      if (h > 0) q += evaluateOutletDischarge(o, h).flowM3PerS;
    }
    return q;
  };

  let waterElevM = minInvertMm / 1000;
  if (totalInflowM3PerS > 0) {
    let lo = minInvertMm / 1000;
    let hi = lo + 0.05;
    while (totalDischargeAtElevationM(hi) < totalInflowM3PerS && hi < lo + 10) {
      hi = lo + (hi - lo) * 2;
    }
    for (let iter = 0; iter < 60; iter++) {
      const mid = 0.5 * (lo + hi);
      if (totalDischargeAtElevationM(mid) < totalInflowM3PerS) {
        lo = mid;
      } else {
        hi = mid;
      }
      if (hi - lo < 1e-7) break;
    }
    waterElevM = 0.5 * (lo + hi);
  }

  const totalWaterDepthMm = waterElevM * 1000;
  const hydraulicHeadMm = Math.max(0, totalWaterDepthMm - minInvertMm);
  const parapetMm = input.parapetHeightMm;
  const overtopsParapet = parapetMm !== undefined && totalWaterDepthMm > parapetMm;
  const parapetFreeboardMm = parapetMm !== undefined ? parapetMm - totalWaterDepthMm : null;
  const impoundedDepthMm = overtopsParapet && parapetMm !== undefined ? parapetMm : totalWaterDepthMm;

  if (overtopsParapet && parapetMm !== undefined) {
    warnings.push(
      `Required equilibrium water depth (${totalWaterDepthMm.toFixed(1)} mm) exceeds parapet height (${parapetMm.toFixed(1)} mm) by ${(totalWaterDepthMm - parapetMm).toFixed(1)} mm — secondary overflow capacity is undersized.`,
    );
  } else if (parapetFreeboardMm !== null && parapetFreeboardMm < 25) {
    warnings.push(
      `Parapet freeboard is critically low (${parapetFreeboardMm.toFixed(1)} mm < 25 mm minimum safety margin).`,
    );
  }

  const outletRows: OutletDischargeRow[] = input.outlets.map((o) => {
    const active = activeIds.has(o.id);
    if (!active) {
      return {
        id: o.id,
        kind: o.kind,
        active: false,
        invertAboveLowPointMm: o.invertAboveLowPointMm,
        headAboveInvertMm: 0,
        regime: "blocked",
        dischargeLPerS: 0,
      };
    }
    const hM = Math.max(0, waterElevM - o.invertAboveLowPointMm / 1000);
    const res = evaluateOutletDischarge(o, hM);
    return {
      id: o.id,
      kind: o.kind,
      active: true,
      invertAboveLowPointMm: o.invertAboveLowPointMm,
      headAboveInvertMm: hM * 1000,
      regime: res.regime,
      dischargeLPerS: res.flowM3PerS * 1000,
    };
  });

  if (outletRows.some((r) => r.regime === "orifice")) {
    warnings.push(
      "At least one secondary scupper/drain transitioned to submerged orifice flow; head increases quadratically with flow (H ∝ Q²).",
    );
  }

  return {
    scenario,
    roofAreaM2: input.roofAreaM2,
    rainfallIntensityMmPerHr: input.rainfallIntensityMmPerHr,
    roofRunoffLPerS: roofRunoffM3PerS * 1000,
    adjacentWallRunoffLPerS: wallRunoffM3PerS * 1000,
    totalInflowLPerS: totalInflowM3PerS * 1000,
    staticHeadMm: minInvertMm,
    hydraulicHeadMm,
    totalWaterDepthMm,
    impoundedDepthMm,
    overtopsParapet,
    parapetFreeboardMm,
    bathtubTrapped: false,
    designRainLoadKpa: WATER_UNIT_WEIGHT_KN_PER_M3 * (impoundedDepthMm / 1000),
    outlets: outletRows,
    warnings,
  };
}
