// The parked, synthetic excavator and its isolated grade pad are shared by
// setup, the remote dig control and the map acceptance checks.
import type { Command, ModelState, PartTypeDefinition } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { PaveMove } from "../../../moves-answer/packages/bim-lint/src/move-pave";
import type { MoveLink } from "../../../moves-answer/packages/bim-lint/src/moves";
import type { BuildGradingSurfaceCommand } from "../../../moves-answer/packages/bim-pack-civil/src/tin-builder";
import type { Spine, Match, Call } from "../spine/contract";
import { guardPlanBite, guardPreparedCut, type DigZoneRegistries } from "../zone-host";
import { DIG_ENVELOPE, biteFootprint, excavatorParts, excavatorSpec } from "../mech/excavator";
import { flatPad, planBite, submitGrade, type DigPlan, type GradePlanner, type PreparedGrade, NO_GROUND } from "../mech/dig";

export const DIG_RIG_POSE = [10, -105, -10] as const;
export const DIG_RIG_BASE = { x: -5300, y: -27700 } as const;
export const DIG_BUCKET = biteFootprint(DIG_RIG_POSE, DIG_RIG_BASE.x, DIG_RIG_BASE.y);

/** All coordinates and capacities here are synthetic game geometry/rules. */
export const DIG_SITE = {
  id: "d9-yard-grade",
  levelId: "yard",
  rig: { ...DIG_RIG_BASE, angles: DIG_RIG_POSE },
  pad: { x: DIG_BUCKET.x, y: DIG_RIG_BASE.y, halfX: 3200, halfY: 1300 },
  depthMm: 350,
  bypass: { x: [-11000, 11000] as const, y: -11600, widthMm: 4800 },
  paveBudget: 768,
} as const;

export const TRENCH_BOX = {
  partId: "d9-trench-box",
  zoneId: "d9-trench-box-zone",
  partIds: ["d9-trench-box-north", "d9-trench-box-south", "d9-trench-box-west", "d9-trench-box-east"] as const,
  heightMm: 2400,
  wallMm: 160,
  // Center between the track end and the existing shoring face. The
  // 5.54 m assembly leaves 330 mm on both sides for the full bucket sweep.
  x: DIG_RIG_BASE.x + 5300,
  halfX: 2770,
  halfY: 1300,
} as const;

type Primitive = PartTypeDefinition["geometry"][number];
function trenchBoxPart(partId: string, side: "north" | "south" | "west" | "east"): Command {
  const { y } = DIG_SITE.pad, { x, halfX, halfY, heightMm, wallMm } = TRENCH_BOX;
  const z = heightMm / 2;
  const rail = side === "north" || side === "south";
  const position = rail
    ? { x, y: y + (side === "north" ? halfY - wallMm / 2 : -halfY + wallMm / 2) }
    : { x: x + (side === "east" ? halfX - wallMm / 2 : -halfX + wallMm / 2), y };
  const size: [number, number, number] = rail
    ? [2 * halfX, wallMm, heightMm]
    : [wallMm, 2 * (halfY - wallMm), heightMm];
  const geometry: Primitive[] = [{ kind: "box", center: [0, 0, z], size }];
  return {
    type: "place_part", partId, typeId: partId + "-type", levelId: DIG_SITE.levelId,
    position, offsetMm: -heightMm, rotationDeg: 0, mark: `Game trench box · ${side}`,
    partType: {
      familyName: "Dig yard", typeName: "Trench box · 2.4 m panel", category: "mechanical_equipment",
      typeParams: [], typeValues: {}, instanceParams: [], connectors: [], geometry,
      symbol: [{ kind: "rect", center: [0, 0], size: [size[0], size[1]] }], tagFields: [],
      source: { kind: "builtin", libraryVersion: "d9-game" },
    },
  } as unknown as Command;
}

/** Four physical side panels, placed together by one Use action through Spine.apply. */
export function trenchBoxCommands(): Command[] {
  return TRENCH_BOX.partIds.map((id, i) => trenchBoxPart(id, (["north", "south", "west", "east"] as const)[i]!));
}

export function digSiteMove(): PaveMove {
  return excavatorSpec(DIG_ENVELOPE, DIG_RIG_POSE, DIG_RIG_BASE.x, DIG_RIG_BASE.y, DIG_SITE.paveBudget);
}

/** Commands for the host's candidate-world setup. Apply them through Spine.apply. */
export function digSiteCommands(levelId = DIG_SITE.levelId): Command[] {
  return [
    ...excavatorParts(levelId, DIG_RIG_BASE.x, DIG_RIG_BASE.y, DIG_RIG_POSE),
    flatPad(levelId, DIG_SITE.pad.x, DIG_SITE.pad.y, DIG_SITE.pad.halfX, DIG_SITE.pad.halfY) as unknown as Command,
  ];
}

/** One-shot setup hook for a live spine. Civil must be in the model's bound pack set. */
export async function installDigSite(spine: Pick<Spine, "apply">, levelId = DIG_SITE.levelId): Promise<void> {
  await spine.apply(digSiteCommands(levelId));
}

/** Called by the host's off-tick dig request, after capturing the current model head. */
export function planDigSite(
  start: ModelState,
  head: ModelState,
  planner: GradePlanner,
  target: readonly number[] = DIG_RIG_POSE,
  registries: DigZoneRegistries = { locatedRunSegmentIds: [], protection: { boxZoneIds: [], railZoneIds: [], unsloped: true } },
): Promise<DigPlan> {
  const move = digSiteMove();
  const links: readonly MoveLink[] = [];
  const guarded = guardPlanBite(planBite, registries);
  return guarded(start, head, DIG_SITE.levelId, move, target, DIG_SITE.depthMm, links, planner)
    .then((plan) => {
      if (!plan.ok) return plan;
      const decision = guardPreparedCut(start, plan.prepared, registries);
      if (decision.allowed) return plan;
      return { ok: false as const, call: { basis: "game-rule" as const, text: "refusal" in decision ? decision.refusal : "Trench zone check unknown; bite held.", detail: decision } };
    })
    .catch((error) => ({ ok: false as const, call: { basis: "game-rule" as const, text: "Trench zone preflight unknown; bite held.", detail: String(error) } }));
}

export type DigBackfill = { ok: false; call: Call } | {
  ok: true;
  call: Call;
  command: BuildGradingSurfaceCommand;
  prepared: PreparedGrade;
  apply(spine: Pick<Spine, "apply">, match: Match, crew?: string): Promise<void>;
};

/** Preview the authored pad as a TIN fill with the supplied off-tick worker planner. */
export async function backfillDigSite(head: ModelState, planner: GradePlanner): Promise<DigBackfill> {
  const command = flatPad(DIG_SITE.levelId, DIG_SITE.pad.x, DIG_SITE.pad.y, DIG_SITE.pad.halfX, DIG_SITE.pad.halfY);
  let prepared: PreparedGrade;
  try { prepared = await planner(head, command); }
  catch { return { ok: false, call: { ...NO_GROUND, text: `${NO_GROUND.text} Backfill preview unavailable.` } }; }
  if (prepared.candidate.modelId !== head.modelId || !prepared.candidate.elements[DIG_SITE.id])
    return { ok: false, call: { ...NO_GROUND, text: `${NO_GROUND.text} Backfill preview did not return this yard.` } };
  const cut = Number(prepared.volume.cut), fill = Number(prepared.volume.fill);
  if (!(fill > 0) || !(cut < 1e-8) || prepared.volume.issues.length)
    return { ok: false, call: { ...NO_GROUND, text: `${NO_GROUND.text} There is no readable cut to backfill.` } };
  return {
    ok: true,
    call: { basis: "game-rule", text: `Backfill ready · ${fill.toFixed(3)} m³ TIN fill · lane reopens`, detail: prepared.volume },
    command,
    prepared,
    apply: (spine, match, crew) => submitGrade(spine, match, head, command, crew),
  };
}

/** Convenience host hook: failed/refused plans never reach the authoritative spine. */
export async function applyDigPlan(
  plan: DigPlan,
  spine: Pick<Spine, "apply">,
  match: Match,
  crew?: string,
): Promise<boolean> {
  if (!plan.ok) return false;
  await plan.apply(spine, match, crew);
  return true;
}

