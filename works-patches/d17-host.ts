// D17 lives in the v4 host adapter; the read-only Works authoring source stays untouched.
import type { Command, ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { withModelPacks } from "../../../moves-answer/packages/bim-kernel/src/packs";
import type { PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Call, CrewState } from "../spine/contract";
import { earthwork, flatPad, gradeBite, gradeOf } from "../works/mech/dig";
import { planWorksBite, spoilPlacementDecision } from "../works/rules";
import { snapshot, boxPart } from "../works/mech/toys/parts";
import { biteFootprint, excavatorParts, excavatorSpec, DIG_ENVELOPE } from "../mech/excavator";
import worksMap from "../works/works-map.v3.json";
import { d17Routes, type D17BoundsM } from "./d17-routes";

export type WorksTrenchStage = "open" | "cut" | "boxed";
export type D17Action = "cut" | "box" | "backfill";
export const D17_SOIL = [138, 120, 246, 192] as const; // metres; authored Works v4 game variant.
export const D17_STOCK_SOIL = [198, 158, 246, 192] as const;
export const D17_CENTER = [145000, 132000] as const;
export const D17_TARGET = [10, -105, -10] as const;
export const D17_DEPTH_MM = 250;
export const D17_SAFETY = {
  support: { thresholdMm: 1200, basisLabel: "sourced · Ontario excavation hazards", source: "https://www.ontario.ca/page/excavation-hazards-construction-projects" },
  spoil: { setbackMm: 1000, basisLabel: "sourced · Ontario excavation hazards", source: "https://www.ontario.ca/page/excavation-hazards-construction-projects" },
  locate: { toleranceMm: 1000, basisLabel: "sourced · Enbridge Ontario digging safety", source: "https://www.preprod.enbridgegas.com/ontario/safety/digging-safety-for-contractors" },
  tailSwing: { radiusMm: 2830, basisLabel: "sourced · Cat 320 specifications via Toromont Cat", source: "https://www.toromontcat.com/new-attachments/medium-excavators/126532-320" },
  spoilPad: { widthMm: 2000, lengthMm: 2000, basisLabel: "game-rule · illustrative stockpile footprint" },
} as const;

const zero = biteFootprint(D17_TARGET, 0, 0);
const originX = D17_CENTER[0] - zero.x;
export const D17_PARK_OFFSET_MM = 20000;
export const D17_WORK_X_MM = originX;
export const D17_PARK_X_MM = originX + D17_PARK_OFFSET_MM;
const parkedX = D17_PARK_X_MM;
export const D17_SPEC = excavatorSpec([[9.9, 10.1], [-105.1, -104.9], [-10.1, -9.9]], D17_TARGET, originX, D17_CENTER[1], 32);
const halfX = zero.length / 2 + 100, halfY = zero.width / 2 + 100;
export const D17_CUT: D17BoundsM = [(D17_CENTER[0] - halfX) / 1000, (D17_CENTER[1] - halfY) / 1000,
  (D17_CENTER[0] + halfX) / 1000, (D17_CENTER[1] + halfY) / 1000];
const spoilY0 = D17_CUT[3] * 1000 + D17_SAFETY.spoil.setbackMm + 1;
export const D17_SPOIL_BOUNDS_MM = [D17_CENTER[0] - D17_SAFETY.spoilPad.widthMm / 2, spoilY0,
  D17_CENTER[0] + D17_SAFETY.spoilPad.widthMm / 2, spoilY0 + D17_SAFETY.spoilPad.lengthMm] as const;
const spoilPolygon = [
  { x: D17_SPOIL_BOUNDS_MM[0], y: D17_SPOIL_BOUNDS_MM[1] },
  { x: D17_SPOIL_BOUNDS_MM[2], y: D17_SPOIL_BOUNDS_MM[1] },
  { x: D17_SPOIL_BOUNDS_MM[2], y: D17_SPOIL_BOUNDS_MM[3] },
  { x: D17_SPOIL_BOUNDS_MM[0], y: D17_SPOIL_BOUNDS_MM[3] },
];
const spoilPlacement = spoilPlacementDecision({ x: D17_CENTER[0], y: D17_CENTER[1], lengthMm: zero.length,
  widthMm: zero.width, depthMm: D17_DEPTH_MM, spoilSetbackMm: D17_SAFETY.spoil.setbackMm + 1 }, spoilPolygon);
if (!spoilPlacement.allowed) throw new Error("D17 stockpile footprint violates the sourced 1 m trench-edge setback.");
export const D17_TAIL_SWING = {
  kind: "post", id: "d17-tail-swing", at: [originX, D17_CENTER[1]], radius: D17_SAFETY.tailSwing.radiusMm,
  z: [0, 3200], grade: "exact",
} satisfies PathObstacle;
const D17_SPOIL_PILE: PathObstacle = {
  kind: "box", id: "d17-spoil-pile", x: [D17_SPOIL_BOUNDS_MM[0], D17_SPOIL_BOUNDS_MM[2]],
  y: [D17_SPOIL_BOUNDS_MM[1], D17_SPOIL_BOUNDS_MM[3]], z: [0, 1200], grade: "exact",
};
export const D17_ROAD_CLOSURE: PathObstacle = {
  kind: "box", id: "d17-road-closed", x: [140000, 150000], y: [131300, 132700], z: [0, 1800], grade: "exact",
};
const D17_LEVEL = "works-yard";
const boxCommands: readonly Command[] = [
  boxPart("d17-box-n", [D17_CENTER[0], D17_CENTER[1] + halfY - 25, -125], [2 * halfX, 50, 250], 0, D17_LEVEL),
  boxPart("d17-box-s", [D17_CENTER[0], D17_CENTER[1] - halfY + 25, -125], [2 * halfX, 50, 250], 0, D17_LEVEL),
  boxPart("d17-box-e", [D17_CENTER[0] + halfX - 25, D17_CENTER[1], -125], [50, 2 * halfY - 100, 250], 0, D17_LEVEL),
  boxPart("d17-box-w", [D17_CENTER[0] - halfX + 25, D17_CENTER[1], -125], [50, 2 * halfY - 100, 250], 0, D17_LEVEL),
];
const boxIds = boxCommands.flatMap(command => command.type === "place_part" ? [command.partId] : []);
// The work-pose arm reaches into the East Ring. Commission the same bodies at
// the clear park point, then translate them atomically only after the lane
// closure is staged. Backfill returns them to this pose without deleting IDs.
const plantCommands = excavatorParts(D17_LEVEL, parkedX, D17_CENTER[1], D17_TARGET, true);
export const D17_PLANT_IDS = plantCommands.flatMap(command => command.type === "place_part" ? [command.partId] : []);
const plantIds = D17_PLANT_IDS;
const workWorkspace = { minX: originX - 4000, maxX: originX + 14000, minY: D17_CENTER[1] - 5500, maxY: D17_CENTER[1] + 5500 };
const parkWorkspace = { minX: parkedX - 4000, maxX: parkedX + 10000, minY: D17_CENTER[1] - 5500, maxY: D17_CENTER[1] + 5500 };
for (const [name, bounds] of Object.entries(worksMap.slots.rigWorkspacesM)) {
  const [x0, y0, x1, y1] = bounds;
  const disjoint = (area: typeof workWorkspace) => x1! * 1000 < area.minX || y1! * 1000 < area.minY ||
    x0! * 1000 > area.maxX || y0! * 1000 > area.maxY;
  if (![x0, y0, x1, y1].every(Number.isFinite) ||
      !(disjoint(workWorkspace) && disjoint(parkWorkspace)))
    throw new Error("D17 work envelope intersects the authored " + name + " workspace.");
}

type SlabRecord = ModelState["elements"][string] & {
  readonly kind: "slab";
  readonly id: string;
  readonly placement?: { readonly kind?: string; readonly levelId?: string; readonly outline?: readonly { x: number; y: number }[] };
  readonly outline?: readonly { x: number; y: number }[];
};
function rectangleOf(slab: SlabRecord): readonly [number, number, number, number] | undefined {
  const outline = slab.placement?.outline ?? slab.outline;
  if (!outline || outline.length !== 4 || !outline.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))) return;
  const xs = outline.map(point => point.x), ys = outline.map(point => point.y);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
  if (new Set(outline.map(point => `${point.x},${point.y}`)).size !== 4 ||
      outline.some(point => point.x !== box[0] && point.x !== box[2] || point.y !== box[1] && point.y !== box[3])) return;
  return box;
}
function subtractRect(rectangle: readonly [number, number, number, number], cut: readonly [number, number, number, number]) {
  const [x0, y0, x1, y1] = rectangle, [cx0, cy0, cx1, cy1] = cut;
  const left = Math.max(x0, cx0), bottom = Math.max(y0, cy0), right = Math.min(x1, cx1), top = Math.min(y1, cy1);
  if (left >= right || bottom >= top) return [rectangle];
  return [[x0, y0, left, y1], [right, y0, x1, y1], [left, y0, right, bottom], [left, top, right, y1]]
    .filter(([a, b, c, d]) => c! > a! && d! > b!) as [number, number, number, number][];
}
function withOutline(element: SlabRecord, id: string, bounds: readonly [number, number, number, number]): SlabRecord {
  const [x0, y0, x1, y1] = bounds;
  const outline = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  return { ...element, id, version: 0, authoredRev: {}, outline,
    placement: { ...element.placement, kind: "area", outline } } as unknown as SlabRecord;
}

/** Seed the permanent D17 road-crossing soil variant and its parked D9 plant before Works toys are added. */
export function seedTrench(base: ModelState): ModelState {
  if (!base || typeof base.modelId !== "string") throw new Error("D17 needs a Works base model.");
  const soilMm = D17_SOIL.map(value => value * 1000) as unknown as readonly [number, number, number, number];
  const elements = { ...base.elements } as Record<string, ModelState["elements"][string]>;
  const rawTin = elements["gs-worksdig"] as unknown as { kind?: string; name?: string; linearUnit?: string; points?: readonly { id: string; easting: number; northing: number; elevation: number }[]; faces?: unknown } | undefined;
  const softSoil = elements["soft-soil"] as unknown as { kind?: string; bounds?: { kind?: string; outline?: readonly { x: number; y: number }[] } } | undefined;
  if (rawTin?.kind !== "civil.grading_surface" || rawTin.linearUnit !== "m" || !rawTin.points || !rawTin.faces ||
      softSoil?.kind !== "zone" || softSoil.bounds?.kind !== "outline") throw new Error("D17 requires the stock WorksDig soil and soft-soil zone.");
  const pointBounds = (xs: number[], ys: number[]) => [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const currentBounds = pointBounds(rawTin.points.map(point => point.easting * 1000), rawTin.points.map(point => point.northing * 1000));
  if (JSON.stringify(currentBounds) !== JSON.stringify(D17_STOCK_SOIL.map(m=>m*1000))) throw new Error("D17 seed expects the stock Works v3 Dig TIN; refusing a shifted map.");
  const zoneBounds = pointBounds(softSoil.bounds.outline!.map(point => point.x), softSoil.bounds.outline!.map(point => point.y));
  if (JSON.stringify(zoneBounds) !== JSON.stringify(soilMm.map(value => value === 138000 ? 198000 : value === 120000 ? 158000 : value)))
    throw new Error("D17 seed found a soft-soil registry that does not match stock Works v3.");
  const updatedTin = { ...rawTin, version: 0, points: [
    { ...rawTin.points[0]!, easting: D17_SOIL[0], northing: D17_SOIL[1] },
    { ...rawTin.points[1]!, easting: D17_SOIL[2], northing: D17_SOIL[1] },
    { ...rawTin.points[2]!, easting: D17_SOIL[0], northing: D17_SOIL[3] },
    { ...rawTin.points[3]!, easting: D17_SOIL[2], northing: D17_SOIL[3] },
  ] };
  const updatedZone = { ...softSoil, version: 0, bounds: { ...softSoil.bounds, outline: [
    { x: soilMm[0], y: soilMm[1] }, { x: soilMm[2], y: soilMm[1] },
    { x: soilMm[2], y: soilMm[3] }, { x: soilMm[0], y: soilMm[3] },
  ] } };
  elements["gs-worksdig"] = updatedTin as unknown as ModelState["elements"][string];
  elements["soft-soil"] = updatedZone as unknown as ModelState["elements"][string];

  // Re-tile every concrete apron/transit rectangle crossing the expanded soil. Keep unaffected ids and bodies intact.
  for (const [id, raw] of Object.entries(elements)) {
    if (raw.kind !== "slab" || !(id.startsWith("apron-zone-dig-") || id.startsWith("transit-slab-"))) continue;
    const slab = raw as SlabRecord, rectangle = rectangleOf(slab);
    if (!rectangle) continue;
    const pieces = subtractRect(rectangle, soilMm);
    if (pieces.length === 1 && pieces[0]!.every((value, index) => value === rectangle[index])) continue;
    delete elements[id];
    pieces.forEach((piece, index) => {
      const replacementId = index === 0 ? id : `d17-${id}-${index}`;
      elements[replacementId] = withOutline(slab, replacementId, piece) as unknown as ModelState["elements"][string];
    });
  }
  for (const id of plantIds) if (elements[id]) throw new Error("D17 plant id already exists in the Works seed: " + id);
  const variant: ModelState = { ...base, revision: (Number(base.revision) + 1) as ModelState["revision"], elements };
  return withModelPacks(base.modelId, () => snapshot(variant, plantCommands));
}

export interface WorksTrenchState {
  readonly stage: WorksTrenchStage;
  readonly route: ReturnType<typeof d17Routes>;
  readonly driveObstacles: readonly PathObstacle[];
}
export interface D17Event {
  readonly kind: "trench.closed" | "trench.boxed" | "trench.reopened";
  readonly basis: "game-rule";
  readonly affectedLane: "lane-ring";
  readonly depthMm: number;
  readonly totals: { readonly medianM: number | null; readonly longestM: number | null };
  readonly equipmentPose: "parked" | "working";
  readonly roadClosure: { readonly lane: "lane-ring"; readonly obstacleId: string; readonly active: boolean };
  readonly plantIds: readonly string[];
  readonly safety: {
    readonly support: { readonly basisLabel: string; readonly source: string; readonly thresholdMm: number; readonly required: boolean; readonly status: "required" | "not-triggered" };
    readonly spoil: { readonly basisLabel: string; readonly source: string; readonly setbackMm: number; readonly measuredClearanceMm: number; readonly padBasisLabel: string };
    readonly locate: { readonly basisLabel: string; readonly source: string; readonly toleranceMm: number; readonly gate: "planWorksBite" };
    readonly tailSwing: { readonly basisLabel: string; readonly source: string; readonly radiusMm: number; readonly obstacleId: string; readonly active: boolean };
  };
}
export interface D17SwapPlan<TScene> {
  readonly before: ModelState;
  readonly baseline: ModelState;
  readonly fromStage: WorksTrenchStage;
  readonly action: D17Action;
  readonly bridgeDown: boolean;
  readonly commands: readonly Command[];
  readonly next: ModelState;
  readonly state: WorksTrenchState;
  readonly call: Call;
  readonly event: D17Event;
  readonly scene: TScene;
}
export type D17Preparation<TScene> = { readonly ok: true; readonly plan: D17SwapPlan<TScene> } | { readonly ok: false; readonly call: Call };
export interface D17PrepareInput<TScene> {
  readonly model: ModelState;
  /** Immutable seed after the road-pad soil and Works toys are installed. */
  readonly baseline: ModelState;
  readonly stage: WorksTrenchStage;
  readonly action: D17Action;
  readonly bridgeDown: boolean;
  readonly crews: readonly CrewState[];
  /** Rebuild drive/yard caches and fully revalidate every scene-dependent driver off-tick. */
  readonly prepareScene: (next: ModelState, state: WorksTrenchState, driveObstacles: readonly PathObstacle[]) => TScene | Promise<TScene>;
}
export interface D17Current {
  readonly model: ModelState;
  readonly baseline: ModelState;
  readonly stage: WorksTrenchStage;
  readonly bridgeDown: boolean;
  readonly crews: readonly CrewState[];
}

const refusal = (text: string, detail?: unknown): Call => ({ basis: "game-rule", text, ...(detail === undefined ? {} : { detail }) });
function crewInWorkspace(crew: CrewState): boolean {
  if (!crew?.id || !crew.def?.layers?.length || ![crew.pose?.x, crew.pose?.y, crew.pose?.h].every(Number.isFinite)) return true;
  const radii = crew.def.layers.map(layer => Math.hypot(Math.max(Math.abs(layer.x[0]), Math.abs(layer.x[1])), Math.max(Math.abs(layer.y[0]), Math.abs(layer.y[1]))));
  if (!radii.every(Number.isFinite)) return true;
  const radius = Math.max(...radii);
  const overlaps = (area: typeof workWorkspace) => crew.pose.x + radius >= area.minX && crew.pose.x - radius <= area.maxX &&
    crew.pose.y + radius >= area.minY && crew.pose.y - radius <= area.maxY;
  return overlaps(workWorkspace) || overlaps(parkWorkspace);
}
function plantAt(model: ModelState, x: number): boolean {
  return plantIds.every(id => {
    const part = model.elements[id] as unknown as { kind?: string; position?: { x?: number; y?: number } } | undefined;
    return part?.kind === "part" && Math.abs(Number(part.position?.x) - x) <= 1 && Math.abs(Number(part.position?.y) - D17_CENTER[1]) <= 1;
  });
}
function movePlant(deltaX: number): Command {
  return { type: "move_elements", ids: [...plantIds], delta: { x: deltaX, y: 0 } };
}
function nextStage(stage: WorksTrenchStage, action: D17Action): WorksTrenchStage | undefined {
  if (stage === "open" && action === "cut") return "cut";
  if (stage === "cut" && action === "box") return "boxed";
  if (stage === "boxed" && action === "backfill") return "open";
}
function surfaceStamp(model: ModelState): string[] {
  const surface = gradeOf(model);
  if (!surface) throw new Error("D17 WorksDig surface is unavailable.");
  return surface.points.map(point => [Number(point.easting), Number(point.northing), Number(point.elevation)].join(",")).sort();
}
function sameFlatSurface(baseline: ModelState, candidate: ModelState): boolean {
  const surface = gradeOf(candidate), saved = gradeOf(baseline);
  if (!surface || !saved || surface.points.length !== 4 || surface.faces.length !== 2 || surface.points.some(point => Number(point.elevation) !== 0)) return false;
  const earth = earthwork(baseline, candidate);
  return !earth.issues.length && Math.abs(Number(earth.cut)) < 1e-9 && Math.abs(Number(earth.fill)) < 1e-9 &&
    JSON.stringify(surfaceStamp(baseline)) === JSON.stringify(surfaceStamp(candidate));
}
function transitionCommands(input: D17PrepareInput<unknown>): { commands: readonly Command[]; next: ModelState; call: Call } | Call {
  if (input.action === "cut") {
    let pending!: ReturnType<typeof planWorksBite>;
    withModelPacks(input.model.modelId, () => {
      pending = planWorksBite(input.model, input.model, D17_LEVEL, D17_SPEC, D17_TARGET, D17_DEPTH_MM, []);
    });
    return { commands: [], next: input.model, call: refusal("D17 cut preview pending", pending) };
  }
  const result = input.action === "box"
    ? withModelPacks(input.model.modelId, () => snapshot(input.model, boxCommands))
    : withModelPacks(input.model.modelId, () => snapshot(input.model, [
        { type: "delete_elements", ids: [...boxIds], policy: "refuse" },
        flatPad(D17_LEVEL, 500 * (D17_SOIL[0] + D17_SOIL[2]), 500 * (D17_SOIL[1] + D17_SOIL[3]),
          500 * (D17_SOIL[2] - D17_SOIL[0]), 500 * (D17_SOIL[3] - D17_SOIL[1])) as unknown as Command,
        movePlant(D17_PARK_OFFSET_MM),
      ]));
  return { commands: input.action === "box" ? boxCommands : [
    { type: "delete_elements", ids: [...boxIds], policy: "refuse" },
    flatPad(D17_LEVEL, 500 * (D17_SOIL[0] + D17_SOIL[2]), 500 * (D17_SOIL[1] + D17_SOIL[3]),
      500 * (D17_SOIL[2] - D17_SOIL[0]), 500 * (D17_SOIL[3] - D17_SOIL[1])) as unknown as Command,
    movePlant(D17_PARK_OFFSET_MM),
  ], next: result, call: refusal(input.action === "box" ? "Synthetic D17 trench box staged; east ring remains closed." : "D17 backfill restored; east ring reopens.") };
}

/** Prepare the exact D17 candidate and a fully revalidated next scene outside the fixed-step tick. */
export async function prepareD17Swap<TScene>(input: D17PrepareInput<TScene>): Promise<D17Preparation<TScene>> {
  const fail = (text: string, detail?: unknown): D17Preparation<TScene> => ({ ok: false, call: refusal(text, detail) });
  if (!input.model || !input.baseline || input.model.modelId !== input.baseline.modelId) return fail("D17 host model/base mismatch.");
  const after = nextStage(input.stage, input.action);
  if (!after) return fail("D17 action does not follow the open → cut → box → backfill sequence.");
  const occupied = input.crews.filter(crewInWorkspace).map(crew => crew.id);
  if (occupied.length) return fail("D17 held: a crew occupies the declared work envelope.", occupied);
  if (plantIds.some(id => input.model.elements[id]?.kind !== "part")) return fail("D17 held: parked excavator plant is missing.");
  const expectedPlantX = input.stage === "open" ? parkedX : originX;
  if (!plantAt(input.model, expectedPlantX)) return fail("D17 held: excavator bodies are not in the expected clear park/work pose.",
    { stage: input.stage, expectedX: expectedPlantX, plantIds });
  if (input.stage === "open" && !sameFlatSurface(input.baseline, input.model)) return fail("D17 held: open-stage baseline changed.");
  if (input.stage === "cut" && (boxIds.some(id => input.model.elements[id]) || !(Number(earthwork(input.baseline, input.model).cut) > 0)))
    return fail("D17 held: the cut stage is not the expected unboxed trench.");
  if (input.stage === "boxed" && boxIds.some(id => input.model.elements[id]?.kind !== "part"))
    return fail("D17 held: all four illustrative box sides must be present.");

  let commands: readonly Command[], next: ModelState, call: Call;
  if (input.action === "cut") {
    let pending!: ReturnType<typeof planWorksBite>;
    const workModel = withModelPacks(input.model.modelId, () => snapshot(input.model, [movePlant(-D17_PARK_OFFSET_MM)]));
    withModelPacks(input.model.modelId, () => { pending = planWorksBite(workModel, workModel, D17_LEVEL, D17_SPEC, D17_TARGET, D17_DEPTH_MM, []); });
    const bite = await pending;
    if (!bite.ok) return fail("D17 cut held; the D9/D12 preview refused.", bite.call);
    const footprint = biteFootprint(D17_TARGET, D17_SPEC.frame.originMm[0], D17_SPEC.frame.originMm[1]);
    const command = gradeBite(D17_LEVEL, footprint.x, footprint.y, footprint.length, footprint.width, D17_DEPTH_MM) as unknown as Command;
    commands = [movePlant(-D17_PARK_OFFSET_MM), command];
    next = withModelPacks(input.model.modelId, () => snapshot(input.model, commands));
    call = refusal(bite.call.text, bite.call.detail);
  } else {
    const built = transitionCommands(input as D17PrepareInput<unknown>);
    if ("basis" in built) return fail(built.text, built.detail);
    commands = built.commands; next = built.next; call = built.call;
  }
  if (next.modelId !== input.model.modelId || input.stage === "boxed" && input.action === "backfill" && !sameFlatSurface(input.baseline, next))
    return fail("D17 candidate failed full saved-TIN revalidation.");

  const route = d17Routes(input.bridgeDown, after === "open" ? undefined : D17_CUT);
  if (after !== "open" && (route.blocked.length !== 1 || route.blocked[0]?.lane !== "lane-ring" || route.disconnected !== 0))
    return fail("D17 candidate did not close exactly the intended connected road edge.", route);
  const driveObstacles = after === "open" ? [] : [D17_ROAD_CLOSURE, D17_TAIL_SWING, D17_SPOIL_PILE];
  const state: WorksTrenchState = { stage: after, route, driveObstacles };
  const eventDepthMm = after === "open" ? 0 : D17_DEPTH_MM;
  const event: D17Event = { kind: after === "cut" ? "trench.closed" : after === "boxed" ? "trench.boxed" : "trench.reopened",
    basis: "game-rule", affectedLane: "lane-ring", depthMm: after === "open" ? 0 : D17_DEPTH_MM,
    equipmentPose: after === "open" ? "parked" : "working",
    roadClosure: { lane: "lane-ring", obstacleId: D17_ROAD_CLOSURE.id, active: after !== "open" },
    plantIds,
    totals: { medianM: route.medianM, longestM: route.longestM },
    safety: {
      support: { ...D17_SAFETY.support, required: eventDepthMm > D17_SAFETY.support.thresholdMm,
        status: eventDepthMm > D17_SAFETY.support.thresholdMm ? "required" : "not-triggered" },
      spoil: { ...D17_SAFETY.spoil, setbackMm: D17_SAFETY.spoil.setbackMm,
        measuredClearanceMm: spoilY0 - D17_CUT[3] * 1000, padBasisLabel: D17_SAFETY.spoilPad.basisLabel },
      locate: { ...D17_SAFETY.locate, gate: "planWorksBite" },
      tailSwing: { ...D17_SAFETY.tailSwing, obstacleId: D17_TAIL_SWING.id, active: after !== "open" },
    } };
  try {
    const scene = await input.prepareScene(next, state, driveObstacles);
    return { ok: true, plan: { before: input.model, baseline: input.baseline, fromStage: input.stage, action: input.action,
      bridgeDown: input.bridgeDown, commands, next, state, call, event, scene } };
  } catch (error) {
    return fail("D17 scene preparation/revalidation failed; no model change was published.", String(error));
  }
}

/** Synchronous stale-state gate. The caller publishes model+scene+route as one host transaction. */
export function commitD17Swap<TScene>(plan: D17SwapPlan<TScene>, current: D17Current):
  { readonly ok: true; readonly transition: D17SwapPlan<TScene> } | { readonly ok: false; readonly call: Call } {
  if (current.model !== plan.before || current.baseline !== plan.baseline || current.stage !== plan.fromStage)
    return { ok: false, call: refusal("D17 held: model/base/stage changed after off-tick preparation; re-preview.") };
  if (current.bridgeDown !== plan.bridgeDown) return { ok: false, call: refusal("D17 held: bridge route changed after off-tick preparation; re-preview.") };
  const occupied = current.crews.filter(crewInWorkspace).map(crew => crew.id);
  if (occupied.length) return { ok: false, call: refusal("D17 held: a crew entered the work envelope before publication.", occupied) };
  return { ok: true, transition: plan };
}
