import { row } from "../modes/demo-day/quay";
import { bayBox, bayCount, bayX, bayZ } from "../modes/demo-day/shed";
import { salvageSite } from "./salvage-site";

/**
 * Axis-aligned world rectangle in XL metres (East, North).
 * Three.js world mapping is [east, up, -north].
 */
export type WorldRect = Readonly<{
  minEast: number;
  maxEast: number;
  minNorth: number;
  maxNorth: number;
}>;

export type OccupantRole = "restoring-rig" | "partner-rig" | "walker";

export type YardOccupant = Readonly<{
  id: string;
  role: OccupantRole;
  rect: WorldRect;
}>;

export type YardScoreSummary = Readonly<{
  freightDown: number;
  salvageDown: number;
  delivered: number;
  score: number;
}>;

export type YardResetFrame = Readonly<{
  tick: number;
  pressed: boolean;
  paused: boolean;
  falling: boolean;
  carriedLoad: boolean;
  pendingScoop: boolean;
  currentGeneration: number;
  occupants: readonly YardOccupant[];
  scoreSummary?: YardScoreSummary;
  baseSeed?: number;
}>;

export type YardResetReason =
  | "accepted"
  | "idle"
  | "held"
  | "paused"
  | "falling"
  | "active-load"
  | "occupied"
  | "stale"
  | "invalid"
  | "incomplete"
  | "generation-mismatch";

export type RespawnVolume = Readonly<{
  id: string;
  zone: "freight" | "salvage";
  rect: WorldRect;
}>;

export type OccupancyConflict = Readonly<{
  occupantId: string;
  role: OccupantRole;
  volumeId: string;
  zone: "freight" | "salvage";
}>;

export type YardResetResult = Readonly<{
  accepted: boolean;
  generation: number;
  reason: YardResetReason;
  tick: number;
  propSeed?: number;
  preservedSummary?: YardScoreSummary | null;
  conflict?: OccupancyConflict;
}>;

export type YardResetSnapshot = Readonly<{
  tick: number;
  generation: number;
  held: boolean;
  lastResetTick: number | null;
  lastPropSeed: number | null;
  lastSummary: YardScoreSummary | null;
}>;

/**
 * Shared constants matching station9/impact.ts, station9/salvage-drive.ts,
 * and station9/salvage-site.ts (kept standalone from full-game imports).
 */
export const YARD_RESET_RULES = Object.freeze({
  edgeClearanceM: 0.06, // 60 mm buffer matching driving referee
  posEps: 1e-9,
  freightOrigin: Object.freeze({ east: 175, north: 70 }),
  freightNorthOffsetM: 26,
  freightHalfEastM: 3.029,
  freightHalfNorthM: 1.219,
  salvageToeMaxZM: 3.46, // painted south toe strip in salvage-drive.ts
  defaultBaseSeed: 5308,
});

const VALID_ROLES = new Set<OccupantRole>(["restoring-rig", "partner-rig", "walker"]);

/**
 * Conservative world rectangles (East/North metres) for:
 * - 5 standing Freight stacks from quay.row()
 * - 4 standing East Salvage bays including their south toe strip (local maxZ = 3.46 m)
 */
export const YARD_RESPAWN_VOLUMES: readonly RespawnVolume[] = Object.freeze([
  ...row().map((p): RespawnVolume => {
    const centerNorth = YARD_RESET_RULES.freightOrigin.north + p.x + YARD_RESET_RULES.freightNorthOffsetM;
    return Object.freeze({
      id: `Freight 0${p.id + 1}`,
      zone: "freight" as const,
      rect: Object.freeze({
        minEast: YARD_RESET_RULES.freightOrigin.east - YARD_RESET_RULES.freightHalfEastM,
        maxEast: YARD_RESET_RULES.freightOrigin.east + YARD_RESET_RULES.freightHalfEastM,
        minNorth: centerNorth - YARD_RESET_RULES.freightHalfNorthM,
        maxNorth: centerNorth + YARD_RESET_RULES.freightHalfNorthM,
      }),
    });
  }),
  ...Array.from({ length: bayCount }, (_, bay): RespawnVolume => {
    const box = bayBox(bay);
    const localX = box.x - bayX(0);
    const localZ = box.z - bayZ(0);
    const minLocalX = localX - box.l;
    const maxLocalX = localX + box.l;
    const minLocalZ = localZ - box.w;
    const maxLocalZ = Math.max(YARD_RESET_RULES.salvageToeMaxZM, localZ + box.w);
    return Object.freeze({
      id: `Salvage 0${bay + 1}`,
      zone: "salvage" as const,
      rect: Object.freeze({
        minEast: salvageSite.east + minLocalX,
        maxEast: salvageSite.east + maxLocalX,
        minNorth: salvageSite.north - maxLocalZ,
        maxNorth: salvageSite.north - minLocalZ,
      }),
    });
  }),
]);

function isFiniteRect(r: unknown): r is WorldRect {
  if (!r || typeof r !== "object") return false;
  const x = r as Record<string, unknown>;
  return (
    typeof x.minEast === "number" &&
    typeof x.maxEast === "number" &&
    typeof x.minNorth === "number" &&
    typeof x.maxNorth === "number" &&
    Number.isFinite(x.minEast) &&
    Number.isFinite(x.maxEast) &&
    Number.isFinite(x.minNorth) &&
    Number.isFinite(x.maxNorth) &&
    x.minEast <= x.maxEast &&
    x.minNorth <= x.maxNorth
  );
}

function isValidScoreSummary(s: unknown): s is YardScoreSummary {
  if (!s || typeof s !== "object") return false;
  const x = s as Record<string, unknown>;
  return (
    typeof x.freightDown === "number" &&
    typeof x.salvageDown === "number" &&
    typeof x.delivered === "number" &&
    typeof x.score === "number" &&
    Number.isFinite(x.freightDown) &&
    Number.isFinite(x.salvageDown) &&
    Number.isFinite(x.delivered) &&
    Number.isFinite(x.score) &&
    x.freightDown >= 0 &&
    x.salvageDown >= 0 &&
    x.delivered >= 0
  );
}

/**
 * Conservative AABB overlap check with 60 mm edge clearance (inclusive boundary).
 * Occupant must be strictly outside [min - 0.06, max + 0.06] on at least one axis.
 */
export function rectsConflict(
  occupant: WorldRect,
  volume: WorldRect,
  clearanceM = YARD_RESET_RULES.edgeClearanceM
): boolean {
  const pad = clearanceM + YARD_RESET_RULES.posEps;
  return (
    occupant.minEast <= volume.maxEast + pad &&
    occupant.maxEast >= volume.minEast - pad &&
    occupant.minNorth <= volume.maxNorth + pad &&
    occupant.maxNorth >= volume.minNorth - pad
  );
}

function derivePropSeed(baseSeed: number, generation: number): number {
  let x = ((baseSeed >>> 0) ^ Math.imul(generation >>> 0, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

export function createYardReset(initialGeneration = 0) {
  if (!Number.isSafeInteger(initialGeneration) || initialGeneration < 0) {
    throw new RangeError("initialGeneration must be a non-negative safe integer");
  }

  let lastTick = -1;
  let generation = initialGeneration;
  let held = false;
  let lastResetTick: number | null = null;
  let lastPropSeed: number | null = null;
  let lastSummary: YardScoreSummary | null = null;

  function snapshot(): YardResetSnapshot {
    return Object.freeze({
      tick: lastTick,
      generation,
      held,
      lastResetTick,
      lastPropSeed,
      lastSummary: lastSummary ? Object.freeze({ ...lastSummary }) : null,
    });
  }

  function step(frame: YardResetFrame): YardResetResult {
    const reject = (
      reason: YardResetReason,
      extra?: { conflict?: OccupancyConflict }
    ): YardResetResult =>
      Object.freeze({
        accepted: false,
        generation,
        reason,
        tick: lastTick,
        ...(extra?.conflict ? { conflict: extra.conflict } : {}),
      });

    // 1. Structural & type validation (atomic: never advances tick or key state)
    if (!frame || typeof frame !== "object") return reject("invalid");
    if (!Number.isSafeInteger(frame.tick) || frame.tick < 0) return reject("invalid");
    if (
      typeof frame.pressed !== "boolean" ||
      typeof frame.paused !== "boolean" ||
      typeof frame.falling !== "boolean" ||
      typeof frame.carriedLoad !== "boolean" ||
      typeof frame.pendingScoop !== "boolean" ||
      !Number.isSafeInteger(frame.currentGeneration) ||
      frame.currentGeneration < 0 ||
      !Array.isArray(frame.occupants)
    ) {
      return reject("invalid");
    }
    if (frame.scoreSummary !== undefined && !isValidScoreSummary(frame.scoreSummary)) {
      return reject("invalid");
    }
    if (
      frame.baseSeed !== undefined &&
      (!Number.isSafeInteger(frame.baseSeed) || frame.baseSeed < 0)
    ) {
      return reject("invalid");
    }

    // 2. Stale tick guard (atomic)
    if (frame.tick <= lastTick) return reject("stale");

    // 3. Generation authority guard (atomic)
    if (frame.currentGeneration !== generation) return reject("generation-mismatch");

    // 4. Complete occupant validation (must include both rigs + optional walker)
    const seenIds = new Set<string>();
    let hasRestoringRig = false;
    let hasPartnerRig = false;
    for (const occ of frame.occupants) {
      if (!occ || typeof occ !== "object") return reject("invalid");
      if (typeof occ.id !== "string" || occ.id.length === 0 || seenIds.has(occ.id)) {
        return reject("invalid");
      }
      if (!VALID_ROLES.has(occ.role)) return reject("invalid");
      if (!isFiniteRect(occ.rect)) return reject("invalid");
      seenIds.add(occ.id);
      if (occ.role === "restoring-rig") hasRestoringRig = true;
      if (occ.role === "partner-rig") hasPartnerRig = true;
    }
    if (!hasRestoringRig || !hasPartnerRig) return reject("incomplete");

    // Valid authoritative frame: commit clock and edge state
    lastTick = frame.tick;
    const risingEdge = frame.pressed && !held;
    held = frame.pressed;

    // 5. Pause handling (tracks press/release so held key never auto-fires on unpause)
    if (frame.paused) return reject("paused");

    // 6. Edge-triggered button semantics
    if (!frame.pressed) return reject("idle");
    if (!risingEdge) return reject("held");

    // 7. Active fall / carried load / pending scoop holds
    if (frame.falling) return reject("falling");
    if (frame.carriedLoad || frame.pendingScoop) return reject("active-load");

    // 8. Order-independent occupancy check across all 9 respawn volumes
    const orderedOccupants = [...frame.occupants].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    );
    for (const occ of orderedOccupants) {
      for (const vol of YARD_RESPAWN_VOLUMES) {
        if (rectsConflict(occ.rect, vol.rect)) {
          return reject("occupied", {
            conflict: Object.freeze({
              occupantId: occ.id,
              role: occ.role,
              volumeId: vol.id,
              zone: vol.zone,
            }),
          });
        }
      }
    }

    // 9. Accept reset on tick boundary
    generation += 1;
    lastResetTick = frame.tick;
    lastPropSeed = derivePropSeed(frame.baseSeed ?? YARD_RESET_RULES.defaultBaseSeed, generation);
    if (frame.scoreSummary) {
      lastSummary = { ...frame.scoreSummary };
    }

    return Object.freeze({
      accepted: true,
      generation,
      reason: "accepted",
      tick: lastTick,
      propSeed: lastPropSeed,
      preservedSummary: lastSummary ? Object.freeze({ ...lastSummary }) : null,
    });
  }

  /** Take up again from an earlier snapshot. */
  function load(s: YardResetSnapshot): void {
    lastTick = s.tick;
    generation = s.generation;
    held = s.held;
    lastResetTick = s.lastResetTick;
    lastPropSeed = s.lastPropSeed;
    lastSummary = s.lastSummary && { ...s.lastSummary };
  }

  return { step, snapshot, load };
}
