import {
  buildSheetSceneFor,
  documentIndex,
  frameForViewport,
  markupViewportContext,
  modelToPaper,
  paperToModel,
  querySurfaceElevation,
  sceneToSvg,
  sheetPaper,
  sheetViewports,
  type Command,
  type ModelState,
  type Vec2,
  type ViewElement,
  type ViewFrame,
  type Viewport,
  type Sheet,
} from "../../../moves-answer/packages/bim-kernel/src/index";
import { Button, type Call, type CrewState, type Mechanic } from "../spine/contract";
import { withModelStatePacks } from "../../../moves-answer/packages/bim-kernel/src/packs";

/** A plan ping becomes a world marker only after the kernel stored and read it back. */
export interface Ping {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly paperX: number;
  readonly paperY: number;
  readonly markupId: string;
  readonly author: string;
  readonly color: string;
}

export interface PendingPing {
  readonly itemId: string;
  readonly paper: Vec2;
  readonly tick: number;
}

export interface OverwatchState {
  readonly viewId: string;
  readonly sheetId: string;
  readonly viewportId: string;
  readonly levelName: string;
  svg: string;
  lastBuildTick: number;
  lastModel: ModelState | null;
  lastPingModel: ModelState | null;
  readonly pings: Ping[];
  readonly queuedClicks: Map<string, Vec2>;
  readonly pending: Map<string, PendingPing>;
  readonly lastPingTick: Map<string, number>;
}

export interface OverwatchSetup {
  readonly state: OverwatchState;
  /** These must be applied through Spine.apply so setup is captured by the match log. */
  readonly commands: readonly Command[];
}

export const OVERWATCH_PAPER = { x: 431.8, y: 279.4 } as const;
export const OVERWATCH_CROP = { min: { x: -46_000, y: -33_000 }, max: { x: 46_000, y: 33_000 } } as const;
export const OVERWATCH_SCALE = 280;
export const OVERWATCH_PERIOD_TICKS = 15; // no more than four plan rebuilds per second
export const PING_NOTE_PREFIX = "ROW ping by ";
const TEAM_COLORS = ["#ff7a1a", "#19c3b3", "#a78bfa", "#facc15"] as const;

function uniqueId(model: ModelState, base: string): string {
  if (!model.elements[base]) return base;
  let i = 2;
  while (model.elements[`${base}-${i}`]) i++;
  return `${base}-${i}`;
}

function yardLevel(model: ModelState): { readonly id: string; readonly name: string; readonly elevationMm: number } {
  const levels = Object.values(model.elements).filter((el) => el.kind === "level");
  const level = levels.find((el) => el.kind === "level" && el.name === "Yard") ?? levels[0];
  if (!level || level.kind !== "level") throw new Error("Overwatch requires a model level for its floor plan");
  return level;
}

/** Prepare the real plan, sheet and viewport as logged kernel commands. */
export function createOverwatch(model: ModelState): OverwatchSetup {
  const level = yardLevel(model);
  const works = !!model.elements["works-yard"];
  const scale = works ? 2450 : OVERWATCH_SCALE;
  const viewId = uniqueId(model, "row-overwatch-view");
  const sheetId = uniqueId(model, "row-overwatch-sheet");
  const viewportId = uniqueId(model, "row-overwatch-viewport");
  const commands: Command[] = [
    {
      type: "create_view",
      viewId,
      name: "Right of Way — Overwatch",
      viewType: "floor_plan",
      crop: works ? {min:{x:-405000,y:-305000},max:{x:405000,y:305000}} : OVERWATCH_CROP,
      props: { level: level.name, scale },
    },
    {
      type: "create_sheet",
      sheetId,
      number: "ROW-01",
      name: "Right of Way Overwatch",
      titleBlock: "ansi_b_mutinybim",
      discipline: "general",
      group: "Coordination",
      sortOrder: 9401,
    },
    {
      type: "place_viewport",
      viewportId,
      sheetId,
      viewId,
      center: { x: OVERWATCH_PAPER.x / 2, y: OVERWATCH_PAPER.y / 2 },
      scale,
      title: "none",
    },
  ];
  return {
    state: {
      viewId,
      sheetId,
      viewportId,
      levelName: level.name,
      svg: "",
      lastBuildTick: Number.NEGATIVE_INFINITY,
      lastModel: null,
      lastPingModel: null,
      pings: [],
      queuedClicks: new Map(),
      pending: new Map(),
      lastPingTick: new Map(),
    },
    commands,
  };
}

function viewFrame(model: ModelState, state: OverwatchState): { viewport: Viewport; view: ViewElement; frame: ViewFrame } {
  const sheet = model.elements[state.sheetId];
  if (!sheet || sheet.kind !== "sheet" || sheet.deleted) throw new Error("Overwatch sheet has not been applied to the match model");
  const entry = sheetViewports(model, sheet as Sheet).find(({ viewport, view }) => viewport.id === state.viewportId && view.id === state.viewId);
  if (!entry) throw new Error("Overwatch viewport has not been applied to the match model");
  return { ...entry, frame: frameForViewport(model, entry.viewport, entry.view) };
}

/** Translate a rendered SVG click into paper mm using the SVG's own screen matrix. */
export function svgClientToPaper(
  svg: Pick<SVGSVGElement, "createSVGPoint" | "getScreenCTM">,
  clientX: number,
  clientY: number,
): Vec2 | null {
  const matrix = svg.getScreenCTM();
  if (!matrix) return null;
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  const paper = point.matrixTransform(matrix.inverse());
  return Number.isFinite(paper.x) && Number.isFinite(paper.y) ? { x: paper.x, y: paper.y } : null;
}

/** Screen-independent paper-to-model mapping from Mutiny's saved viewport frame. */
export function paperPointToModel(model: ModelState, state: OverwatchState, paper: Vec2): Vec2 {
  return paperToModel(viewFrame(model, state).frame, paper);
}

/** Use the same view transform to project crew icons and default ping locations onto paper. */
export function modelPointToPaper(model: ModelState, state: OverwatchState, point: Vec2): Vec2 {
  return modelToPaper(viewFrame(model, state).frame, point);
}

/** Queue a paper click for the next Button.Ping action, rejecting clicks outside this viewport. */
export function queuePaperClick(model: ModelState, state: OverwatchState, crewId: string, paper: Vec2): boolean {
  const { viewport } = viewFrame(model, state);
  const inside =
    paper.x >= viewport.center.x - viewport.size.x / 2 &&
    paper.x <= viewport.center.x + viewport.size.x / 2 &&
    paper.y >= viewport.center.y - viewport.size.y / 2 &&
    paper.y <= viewport.center.y + viewport.size.y / 2;
  if (!inside || !Number.isFinite(paper.x) || !Number.isFinite(paper.y)) return false;
  state.queuedClicks.set(crewId, { x: paper.x, y: paper.y });
  return true;
}

function panelSvg(model: ModelState, state: OverwatchState): string {
  return sceneToSvg(buildSheetSceneFor(model, state.sheetId, {
    projectName: "Right of Way",
    includeMarkups: true,
    includeResolvedMarkups: false,
  }));
}

/** Rebuilds only after model changes and no more often than once per 15 match ticks. */
export function rebuildOverwatch(state: OverwatchState, model: ModelState, tick: number, force = false): string {
  if (state.lastModel === model) return state.svg;
  if (!force && tick - state.lastBuildTick < OVERWATCH_PERIOD_TICKS) return state.svg;
  state.svg = panelSvg(model, state);
  state.lastBuildTick = tick;
  state.lastModel = model;
  return state.svg;
}

function centerOf(points: readonly Vec2[]): Vec2 | null {
  if (!points.length) return null;
  const closes = points.length > 2 && points[0]!.x === points[points.length - 1]!.x && points[0]!.y === points[points.length - 1]!.y;
  const vertices = closes ? points.slice(0, -1) : points;
  const sum = vertices.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / vertices.length, y: sum.y / vertices.length };
}

/** Read committed Mutiny drawing items back through their actual sheet viewport. */
export function readOverwatchPings(state: OverwatchState, model: ModelState, force = false): readonly Ping[] {
  if (!force && state.lastPingModel === model) return state.pings;
  const items = documentIndex(model).markupsBySheet.get(state.sheetId) ?? [];
  const pings: Ping[] = [];
  for (const item of items) {
    if (!item.markup?.note?.startsWith(PING_NOTE_PREFIX)) continue;
    const hit = markupViewportContext(model, state.sheetId, item)[0];
    if (!hit || hit.viewId !== state.viewId) continue;
    const world = centerOf(hit.modelPointsMm);
    const paper = centerOf(item.points);
    if (!world || !paper) continue;
    const surface = withModelStatePacks(model, () => querySurfaceElevation(model.elements, world.x, world.y, { includeSlope: false }));
    const level = Object.values(model.elements).find((el) => el.kind === "level" && el.name === hit.level);
    const z = hit.level==="Yard" && world.y>=20000 && surface ? surface.elevationMm : (level?.kind === "level" ? level.elevationMm : 0);
    pings.push({
      x: world.x,
      y: world.y,
      z,
      paperX: paper.x,
      paperY: paper.y,
      markupId: item.id,
      author: item.markup.author ?? "crew",
      color: item.markup.color,
    });
  }
  pings.sort((a, b) => a.markupId.localeCompare(b.markupId));
  state.pings.splice(0, state.pings.length, ...pings);
  state.lastPingModel = model;
  for (const [crewId, pending] of state.pending) {
    if (model.elements[pending.itemId]?.kind === "drawing_item") {
      state.pending.delete(crewId);
      state.queuedClicks.delete(crewId);
      state.lastPingTick.set(crewId, pending.tick);
    }
  }
  return state.pings;
}

function nextItemId(model: ModelState, crew: CrewState, tick: number): string {
  const base = `row-ping-${crew.id.replace(/[^a-z0-9_-]/gi, "-")}-${tick}`;
  return uniqueId(model, base);
}

function commentPoints(at: Vec2): Vec2[] {
  const r = 3;
  return [
    { x: at.x, y: at.y - r },
    { x: at.x + r, y: at.y },
    { x: at.x, y: at.y + r },
    { x: at.x - r, y: at.y },
    { x: at.x, y: at.y - r },
  ];
}

function commandForPing(state: OverwatchState, model: ModelState, crew: CrewState, tick: number, paper: Vec2): Extract<Command, { type: "add_sheet_markup" }> {
  const { viewport } = viewFrame(model, state);
  const margin = 50;
  const sheet = model.elements[state.sheetId];
  if (!sheet || sheet.kind !== "sheet") throw new Error("Overwatch sheet is missing");
  const size = sheetPaper(sheet);
  if (paper.x < -margin || paper.y < -margin || paper.x > size.x + margin || paper.y > size.y + margin) {
    throw new RangeError("Overwatch ping falls outside the sheet margin");
  }
  if (
    paper.x < viewport.center.x - viewport.size.x / 2 ||
    paper.x > viewport.center.x + viewport.size.x / 2 ||
    paper.y < viewport.center.y - viewport.size.y / 2 ||
    paper.y > viewport.center.y + viewport.size.y / 2
  ) throw new RangeError("Overwatch ping falls outside its plan viewport");

  const itemId = nextItemId(model, crew, tick);
  const color = TEAM_COLORS[((crew.team % TEAM_COLORS.length) + TEAM_COLORS.length) % TEAM_COLORS.length]!;
  return {
    type: "add_sheet_markup",
    itemId,
    sheetId: state.sheetId,
    points: commentPoints(paper),
    markup: {
      tool: "marker",
      color,
      widthMm: 1.4,
      status: "open",
      author: crew.id,
      note: `${PING_NOTE_PREFIX}${crew.id} at tick ${tick}`,
      markupKind: "comment",
    },
  };
}

/** Mechanic integration. The UI calls queuePaperClick before dispatching Button.Ping. */
export function overwatchMechanic(state: OverwatchState): Mechanic {
  return {
    id: "#94-overwatch",
    onAction(m, crew, button, input) {
      if (button !== Button.Ping) return {};
      const calls: Call[] = [{ basis: "game-rule", text: "Overwatch pings are drawn and stored by Mutiny, not refereed" }];
      const pending = state.pending.get(crew.id);
      if (pending && m.model.elements[pending.itemId]?.kind === "drawing_item") {
        readOverwatchPings(state, m.model, true);
        return { calls };
      }
      if (pending && m.tick <= pending.tick) return { calls };
      if (pending) state.pending.delete(crew.id); // A refused command cannot leave this crew stuck.
      const last = state.lastPingTick.get(crew.id);
      if (last === m.tick) return { calls };
      const paper = input.action?.paper && queuePaperClick(m.model,state,crew.id,input.action.paper) ? state.queuedClicks.get(crew.id) : undefined;
      if (!paper) return { calls: [{ basis: "game-rule", text: "Click the Overwatch plan to place a ping" }] };
      const command = commandForPing(state, m.model, crew, m.tick, paper);
      const queued: PendingPing = { itemId: command.itemId, paper, tick: m.tick };
      state.pending.set(crew.id, queued);
      return { commands: [command], calls };
    },
    onModelChange(m) {
      readOverwatchPings(state, m.model);

    },
    hud(): readonly Call[] {
      return [{
        basis: "game-rule",
        text: `Overwatch: ${state.pings.length} pings drawn and stored by Mutiny, not refereed`,
      }];
    },
  };
}
