// Right of Way synthetic gameplay only. Civil preview is native; the game rules below are not site approval.
import { executeCommand, withUpgradePolicy, type Command, type ModelState } from "../../../../moves-answer/packages/bim-kernel/src/index";
import { CIVIL_PACK } from "../../../../moves-answer/packages/bim-pack-civil/src/pack";
import { PackSet, withPackSet } from "../../../../moves-answer/packages/bim-kernel/src/packs";
import { buildConstrainedTin, compositeSurfaces, type BuildGradingSurfaceCommand } from "../../../../moves-answer/packages/bim-pack-civil/src/tin-builder";
import { readGradingSurfaces } from "../../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import { cutFillBetween } from "../../../../moves-answer/packages/bim-pack-civil/src/tin-volume";
import { type PaveMove } from "../../../../moves-answer/packages/bim-lint/src/move-pave";
import type { MoveLink } from "../../../../moves-answer/packages/bim-lint/src/moves";
import { DIG_TIN_ID, biteFootprint, nativeDig } from "./excavator";

const civil = PackSet.create([CIVIL_PACK]);
export const inDigCivil = <T>(fn: () => T): T => withPackSet(civil, fn);
export const PAD = DIG_TIN_ID;
export type DigCall = { readonly basis: "game-rule" | "certified"; readonly text: string; readonly ref?: string; readonly detail?: unknown };
export const NO_GROUND: DigCall = { basis: "game-rule", text: "Trench ahead. Ground support not proven. Use the marked detour or backfill." };
type XY = { x: number; y: number };
const rectangle = (x: number, y: number, hx: number, hy: number): XY[] =>
  [{ x: x - hx, y: y - hy }, { x: x + hx, y: y - hy }, { x: x + hx, y: y + hy }, { x: x - hx, y: y + hy }];
function command(levelId: string, outline: XY[], points: NonNullable<BuildGradingSurfaceCommand["spotPoints"]>, composite = false): BuildGradingSurfaceCommand {
  return {
    type: "civil.build_grading_surface", id: PAD, name: "WorksDig · current terrain",
    role: "proposed", linearUnit: "mm", levelId, featureLineIds: [], spotPoints: points,
    outerBoundary: outline, ...(composite ? { compositeBaseSurfaceId: PAD } : {}),
  };
}
const spots = (outline: XY[], z: number) => outline.map(({ x, y }) => ({ xMm: x, yMm: y, elevationMm: z }));
export function flatPad(levelId: string, x: number, y: number, hx: number, hy: number) {
  const outer = rectangle(x, y, hx, hy);
  return command(levelId, outer, spots(outer, 0));
}
/** A shallow gameplay cut with a flat floor and a taper back to the saved grade. */
export function gradeBite(levelId: string, x: number, y: number, length: number, width: number, depth: number) {
  if (![x, y, length, width, depth].every(Number.isFinite) || length <= 0 || width <= 0 || depth <= 0) {
    throw new RangeError("Invalid synthetic bite footprint.");
  }
  const floor = rectangle(x, y, length / 2, width / 2);
  const rim = rectangle(x, y, length / 2 + 100, width / 2 + 100);
  return command(levelId, rim, [...spots(rim, 0), ...spots(floor, -depth)], true);
}
export const gradeOf = (model: ModelState) => readGradingSurfaces(model.elements).surfaces.find((surface) => surface.id === PAD);

function realCommand(model: ModelState, proposal: BuildGradingSurfaceCommand): ModelState {
  const result = withUpgradePolicy(() => true, () => executeCommand(model, proposal as unknown as Command));
  if (!result.ok) throw new Error(result.error.message);
  return result.model;
}
export function previewGrade(model: ModelState, proposal: BuildGradingSurfaceCommand) {
  const before = gradeOf(model);
  if (!before) throw new Error("WorksDig terrain missing.");
  const t0 = performance.now();
  const stage = buildConstrainedTin({
    id: PAD, name: proposal.name, role: "proposed", linearUnit: "mm",
    points: proposal.spotPoints ?? [], outerBoundary: proposal.outerBoundary ?? [],
    breaklines: [], elements: model.elements,
  });
  const t1 = performance.now();
  const expected = proposal.compositeBaseSurfaceId
    ? compositeSurfaces(before, stage, { id: PAD, name: proposal.name, role: "proposed", linearUnit: "mm" })
    : stage;
  const t2 = performance.now();
  const volume = cutFillBetween(before, expected);
  const t3 = performance.now();
  const candidate = inDigCivil(() => realCommand(model, proposal));
  const after = gradeOf(candidate);
  if (!after || JSON.stringify(after.faces) !== JSON.stringify(expected.faces) ||
      JSON.stringify(after.points.map((p) => [p.easting, p.northing, p.elevation])) !==
      JSON.stringify(expected.points.map((p) => [p.easting, p.northing, p.elevation]))) {
    throw new Error("Grade preview does not match replayed Civil command.");
  }
  return { candidate, volume, ms: { tin: t1 - t0, composite: t2 - t1, cutFill: t3 - t2, commandReplay: performance.now() - t3, total: performance.now() - t0 } };
}
export function earthwork(start: ModelState, current: ModelState) {
  const before = gradeOf(start), after = gradeOf(current);
  if (!before || !after) throw new Error("WorksDig earthwork needs both saved terrain snapshots.");
  return cutFillBetween(before, after);
}
export type PreparedGrade = ReturnType<typeof previewGrade>;
export type GradePlanner = (model: ModelState, proposal: BuildGradingSurfaceCommand) => Promise<PreparedGrade>;
export const localGradePlanner: GradePlanner = async (model, proposal) => previewGrade(model, proposal);
export type DigPlan =
  | { readonly ok: false; readonly call: DigCall }
  | { readonly ok: true; readonly call: DigCall; readonly prepared: PreparedGrade; apply(host: { apply(match: { model: ModelState }, commands: readonly Command[], crew?: string): void }, match: { model: ModelState }, crew?: string): void };
export const GAME_CAPACITY = { bucketM3: 0.6, bedM3: 8 } as const;

/** Native D9 pave-chain contact is preserved. The D12 adapter wraps this before dispatch. */
export async function planBite(
  start: ModelState, head: ModelState, levelId: string, spec: PaveMove,
  target: readonly number[], depthMm: number, links: readonly MoveLink[],
  planner: GradePlanner = localGradePlanner,
  cap: Readonly<{ bucketM3: number; bedM3: number }> = GAME_CAPACITY,
): Promise<DigPlan> {
  const drivers = spec.chain.drivers ?? [];
  const refuse = (text: string): DigPlan => ({ ok: false, call: { basis: "game-rule", text } });
  if (!(target.length === 3 && drivers.length === 3 &&
      target.every((value, i) => Number.isFinite(value) && value >= drivers[i]!.from && value <= drivers[i]!.to))) {
    return refuse("Bucket target lies outside the checked box.");
  }
  if (!(cap.bucketM3 > 0 && Number.isFinite(cap.bucketM3) && cap.bedM3 > 0 && Number.isFinite(cap.bedM3))) {
    return refuse("Invalid game spoil capacity.");
  }
  const footprint = biteFootprint(target, spec.frame.originMm[0], spec.frame.originMm[1]);
  if (!(depthMm > 0 && depthMm <= footprint.maxDepth)) return refuse("Bite depth is outside this parked bucket's modeled reach.");
  const motion = nativeDig(head, spec, links);
  if (motion.state !== "clear" || !motion.everyPoseClear) {
    const hit = motion.cells.find((cell) => cell.verdict === "blocked");
    const outer = motion.coverage.filter((receipt) => receipt.grade === "outer").map((receipt) => receipt.id);
    return {
      ok: false,
      call: {
        basis: "certified", ref: "packages/bim-lint/src/move-pave.ts",
        text: hit ? "Bite held. Witnessed contact: " + hit.obstacleId + "."
          : "Bite held. Motion not proven" + (motion.unresolved.length ? ": " + motion.unresolved.join(", ") : "") + ".",
        detail: { state: motion.state, cell: hit, outerNotAttributed: outer },
      },
    };
  }
  const proposal = gradeBite(levelId, footprint.x, footprint.y, footprint.length, footprint.width, depthMm);
  // Keep composition inside the saved rectangular WorksDig surface.
  const seed = gradeOf(start);
  if (!seed || seed.points.length !== 4 || seed.faces.length !== 2 || seed.points.some((point) => Number(point.elevation) !== 0)) {
    return refuse("Only the unchanged rectangular starting pad is supported.");
  }
  const eastings = seed.points.map((point) => Number(point.easting) * 1000);
  const northings = seed.points.map((point) => Number(point.northing) * 1000);
  if (proposal.outerBoundary!.some((point) => !(Math.min(...eastings) < point.x && point.x < Math.max(...eastings) &&
      Math.min(...northings) < point.y && point.y < Math.max(...northings)))) {
    return refuse("Bite falls outside the authored pad.");
  }
  let prepared: PreparedGrade;
  try {
    prepared = await planner(head, proposal);
  } catch {
    return refuse("Terrain preview unavailable. Nothing was saved.");
  }
  if (!gradeOf(prepared.candidate) || prepared.candidate.modelId !== head.modelId) {
    return refuse("Terrain preview did not return this yard.");
  }
  const cut = Number(prepared.volume.cut), fill = Number(prepared.volume.fill), loaded = Number(earthwork(start, head).cut);
  if (!(cut > 0) || !(fill < 1e-8) || prepared.volume.issues.length) return refuse("Bite would fill, or its cut cannot be read.");
  if (cut > cap.bucketM3 || !Number.isFinite(loaded) || loaded + cut > cap.bedM3) return refuse("Spoil cap reached. Backfill or empty the game bed.");
  return {
    ok: true,
    call: { basis: "game-rule", text: "Bite ready · " + cut.toFixed(3) + " m³ TIN cut · trench closes lane", detail: prepared.volume },
    prepared,
    apply: (host, match, crew) => {
      if (match.model !== head) throw new Error("Terrain changed; recheck the bite.");
      host.apply(match, [proposal as unknown as Command], crew);
    },
  };
}

/** Dedicated host worker seam; request ids keep stale replies from completing a newer bite. */
export type GradeWorkerRequest = { readonly id: number; readonly model: ModelState; readonly command: BuildGradingSurfaceCommand };
export type GradeWorkerReply = { readonly id: number; readonly result: PreparedGrade } | { readonly id: number; readonly error: string };
export interface GradeWorkerPort {
  postMessage(request: GradeWorkerRequest): void;
  addEventListener(event: "message", callback: (event: { data: GradeWorkerReply }) => void): void;
  addEventListener(event: "error" | "messageerror", callback: () => void): void;
}
export function gradeWorkerPlanner(port: GradeWorkerPort, timeoutMs = 10_000): GradePlanner {
  let sequence = 0;
  const pending = new Map<number, { ok: (result: PreparedGrade) => void; fail: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  const settle = (id: number, reply?: GradeWorkerReply) => {
    const item = pending.get(id);
    if (!item) return;
    pending.delete(id);
    clearTimeout(item.timer);
    if (reply && "result" in reply) item.ok(reply.result);
    else item.fail(new Error(reply?.error ?? "Dig worker unavailable; ground was not changed."));
  };
  port.addEventListener("message", ({ data }) => settle(data.id, data));
  const cancel = () => { for (const id of pending.keys()) settle(id); };
  port.addEventListener("error", cancel);
  port.addEventListener("messageerror", cancel);
  return (model, proposal) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { ok: resolve, fail: reject, timer: setTimeout(() => settle(id), timeoutMs) });
    try { port.postMessage({ id, model: JSON.parse(JSON.stringify(model)) as ModelState, command: proposal }); }
    catch { settle(id); }
  });
}
export function gradeWorkerReply({ id, model, command: proposal }: GradeWorkerRequest): GradeWorkerReply {
  try { return { id, result: JSON.parse(JSON.stringify(previewGrade(model, proposal))) as PreparedGrade }; }
  catch (error) { return { id, error: error instanceof Error ? error.message : "Dig preview failed." }; }
}
