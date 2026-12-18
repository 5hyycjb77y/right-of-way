// D15 crane-pick adapter for the v4 Works host. The authored road extension is
// native model geometry; hook/load pose and gates are deterministic match state.
import { canonicalJson, partDefinition, sha256HexOf, type ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { withModelPacks } from "../../../moves-answer/packages/bim-kernel/src/packs";
import type { PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { MoveLink } from "../../../moves-answer/packages/bim-lint/src/moves";
import { rect, slab, zone } from "../works/author";
import { boxSight, obstacle, readBox, type LiveBox } from "../works/mech/toys/solids";
import { localScene, snapshot, underHookReservations, withMachines, type XYZ } from "../works/mech/toys/parts";
import { dispatchToyMove, type ToyVerdict } from "../works/mech/toys/movers";
import { staticProof } from "../works/mech/toys/rig";
import { crewBoxes } from "../mech/bodies";
import { emitModeEvent } from "../mode-host";
import { Button, type Call, type CrewState, type Input, type Match } from "../spine/contract";
import { replayWitness } from "../spine/witness";
import design from "../works/works-map.v3.json";

export const D15_SPUR_SUPPORT_ID = "d15-crane-spur-support";
export const D15_SPUR_ZONE_ID = "lane-crane-spur-extension";
export const D15_MOVING_PART_ID = "d15-hook-load";
export const D15_MAST_ID = "d15-tower-mast";
export const D15_DYNAMIC_MODEL_IDS = new Set([D15_MOVING_PART_ID]);
const LEVEL = "works-yard";
const ROAD = "lane-crane-spur";
const RADIUS_MM = 22_000;
const CHECK_RADIUS_MM = 22_850;
const HOOK_BOTTOM_MM = 3_100;
const HOOK_TOP_MM = 4_850;
const END_DEG = -65;
const STEP_DEG = 5;
const EXTENSION_MM = 29_000;
export const D15_SAFETY = {
  noLoadOverPeople: {
    tag: "sourced",
    rule: "Keep the suspended load clear of people; only hook, guide, or landing crew may enter the load/fall zone.",
    source: "OSHA 1926.1425 interpretation",
    url: "https://www.osha.gov/laws-regs/standardinterpretations/2019-05-06",
  },
  towerWindCutoutMps: {
    value: 17,
    unit: "m/s",
    tag: "sourced (secondary)",
    source: "CPA tower-crane wind limit summary via HSE Hub",
    url: "https://hsehub.org/crane-wind-speed-limits",
  },
} as const;

const MOVERS = [
  { center: [RADIUS_MM, 0, 4_550] as XYZ, size: [500, 500, 600] as XYZ },
  { center: [RADIUS_MM, 0, 3_550] as XYZ, size: [1_600, 1_200, 900] as XYZ },
] as const;

interface MapShape {
  districts: readonly { zoneId: string; toys?: readonly { id: string; posM?: readonly number[] }[] }[];
  lanes: readonly { id: string; widthM: number; polylineM: readonly (readonly number[])[] }[];
}
export interface D15Site {
  readonly x: number;
  readonly y: number;
  readonly roadMin: number;
  readonly roadMax: number;
  readonly laneY: number;
  readonly laneHalf: number;
  readonly amended: boolean;
  readonly canArm: boolean;
}

/** Read the crane and straight spur from the immutable W2B source map. */
export function craneSite(map: MapShape = design as unknown as MapShape, useProposedSpur = false): D15Site {
  const origin = map.districts.find(d => d.zoneId === "zone-crane-yard")?.toys?.find(t => t.id === "toy-yard-tower-crane")?.posM;
  const road = map.lanes.find(l => l.id === ROAD);
  if (!origin || origin.length !== 3 || origin[2] !== 0 || !road || road.polylineM.length !== 2 ||
      road.polylineM[0]![1] !== road.polylineM[1]![1]) throw new Error("Unsupported D15 crane/spur datum");
  const x = origin[0]! * 1000, y = origin[1]! * 1000;
  const sourceMin = Math.min(...road.polylineM.map(p => p[0]!)) * 1000;
  const roadMax = Math.max(...road.polylineM.map(p => p[0]!)) * 1000;
  const laneY = road.polylineM[0]![1]! * 1000, laneHalf = road.widthM * 500;
  const roadMin = sourceMin - (useProposedSpur ? EXTENSION_MM : 0);
  const crossX = x + Math.sqrt(RADIUS_MM * RADIUS_MM - (laneY - y) * (laneY - y));
  const canArm = Number.isFinite(crossX) && crossX > roadMin + 1_800 && crossX < roadMax - 1_800 &&
    y - 900 > laneY + laneHalf && y + Math.sin(END_DEG * Math.PI / 180) * RADIUS_MM + 1_000 < laneY - laneHalf;
  return { x, y, roadMin, roadMax, laneY, laneHalf, amended: useProposedSpur, canArm };
}

function spurBounds(site: D15Site) {
  return [site.roadMin / 1000, site.laneY / 1000 - site.laneHalf / 1000,
    (site.roadMin + EXTENSION_MM) / 1000, site.laneY / 1000 + site.laneHalf / 1000] as const;
}

/** Add the permanent lane-zone and level-zero support slab before Works machinery is seeded. */
export function seedSpur(model: ModelState): ModelState {
  if (model.elements[LEVEL]?.kind !== "level" || model.elements[LEVEL]?.elevationMm !== 0)
    throw new Error("D15 spur needs the native zero-elevation Works Yard level");
  const site = craneSite(design as unknown as MapShape, true);
  if (!site.canArm) throw new Error("The authored D15 extended spur does not reach the crane swing");
  const existing = [D15_SPUR_SUPPORT_ID, D15_SPUR_ZONE_ID].filter(id => model.elements[id]);
  if (existing.length) throw new Error("D15 spur already exists or is incomplete: " + existing.join(", "));
  const [x0, y0, x1, y1] = spurBounds(site);
  return snapshot(model, [
    slab(D15_SPUR_SUPPORT_ID, [x0, y0, x1, y1], LEVEL, 180),
    zone(D15_SPUR_ZONE_ID, "D15 permanent crane spur extension", rect(x0, y0, x1, y1), "works_lane", LEVEL),
  ]);
}

function craneParts(site: D15Site) {
  const movingType = partDefinition("D15 Works crane pick", {
    typeName: D15_MOVING_PART_ID, category: "generic", typeParams: [], typeValues: {}, instanceParams: [], connectors: [],
    geometry: MOVERS.map(b => ({ kind: "box" as const, center: [...b.center] as [number, number, number],
      size: [...b.size] as [number, number, number] })),
    symbol: [{ kind: "rect" as const, center: [RADIUS_MM, 0], size: [1_600, 1_200] }],
    tagFields: ["mark"], source: { kind: "builtin" as const, libraryVersion: "d15-game-fixture" },
  });
  return [
    { type: "place_part", partId: D15_MOVING_PART_ID, typeId: D15_MOVING_PART_ID + "-type", partType: movingType,
      levelId: LEVEL, position: { x: site.x, y: site.y }, offsetMm: 0, rotationDeg: 0, mark: D15_MOVING_PART_ID },
    // The tower mast is a literal native body. The synthetic hook/load are two
    // exact native pieces in one moving part, posed by the controller below.
    { type: "place_part", partId: D15_MAST_ID, typeId: D15_MAST_ID + "-type",
      partType: partDefinition("D15 Works crane pick", {
        typeName: D15_MAST_ID, category: "generic", typeParams: [], typeValues: {}, instanceParams: [], connectors: [],
        geometry: [{ kind: "box" as const, center: [0, 0, 0], size: [1_500, 1_500, 17_000] }],
        symbol: [{ kind: "rect" as const, center: [0, 0], size: [1_500, 1_500] }],
        tagFields: ["mark"], source: { kind: "builtin" as const, libraryVersion: "d15-game-fixture" },
      }), levelId: LEVEL, position: { x: site.x, y: site.y }, offsetMm: 8_500, rotationDeg: 0, mark: D15_MAST_ID },
  ] as const;
}

/** Add D15 native plant bodies after `seedWorksToys`; the moving body is not a static driving obstacle. */
export function seedPick(model: ModelState): ModelState {
  if (model.elements[LEVEL]?.kind !== "level" || model.elements[LEVEL]?.elevationMm !== 0)
    throw new Error("D15 pick needs the native zero-elevation Works Yard level");
  const existing = [D15_MOVING_PART_ID, D15_MAST_ID].filter(id => model.elements[id]);
  if (existing.length) throw new Error("D15 pick plant already exists or is incomplete: " + existing.join(", "));
  return snapshot(model, craneParts(craneSite()));
}

export interface D15ActorPose {
  readonly id: "d15-hook" | "d15-load";
  readonly kind: "d15-hook" | "d15-load";
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly h: number;
  readonly sizeMm: XYZ;
  readonly basis: "certified";
}
export interface WorksPickState {
  readonly elementId: "works-pick";
  readonly angleDeg: number;
  readonly targetDeg: number;
  readonly crewId?: string;
  readonly gatesClosed: boolean;
  readonly canArm: boolean;
  readonly phase: "idle" | "moving" | "held" | "landed";
  readonly actors: Readonly<Record<"d15-hook" | "d15-load", D15ActorPose>>;
  readonly safety: typeof D15_SAFETY;
  readonly windSamplesMps: readonly number[];
  readonly windMps?: number;
  readonly call?: Call;
  readonly verdict?: ToyVerdict;
  readonly receipt?: string;
}

export interface PickOptions {
  /** A complete authoritative link inventory; absent means the v4 local model is self-contained. */
  readonly links?: () => readonly MoveLink[] | undefined;
  /** Current tower-crane wind reading in m/s; absent readings hold the pick closed. */
  readonly windMps?: () => number | undefined;
  /** Test-only parity control; production uses the spatially filtered crew set. */
  readonly unfilteredCrews?: boolean;
}
export interface WorksPick {
  readonly state: WorksPickState;
  readonly angleDeg: number;
  readonly targetDeg: number;
  readonly gatesClosed: boolean;
  readonly obstacles: () => readonly PathObstacle[];
  readonly action: (c: CrewState, input: Input) => void;
  /** Perform at most one native Moves check. The Works host owns slot timing/interlock. */
  readonly advance: () => void;
  /** Prepare the current immutable local scene after model edits; the next tick never rebuilds it. */
  readonly onModelChange: () => void;
}

function pointBox(id: string, center: XYZ, size: XYZ, yaw: number): LiveBox {
  return { id, centre: center, size, yaw, tilt: 0 };
}
function storedVerdict(verdict: ToyVerdict): ToyVerdict {
  if (verdict.kind !== "turn" || !("answer" in verdict) || !verdict.answer.minimumClearance) return verdict;
  const clearance = verdict.answer.minimumClearance;
  // `replayWitness` rounds the canonical witness fields to six decimals. Map the
  // checker names through it; calculations above always retain full precision.
  const rounded = replayWitness({
    ...(typeof clearance.lowerMm === "number" ? { lower: clearance.lowerMm } : {}),
    ...(typeof clearance.upperMm === "number" ? { upper: clearance.upperMm } : {}),
    ...(typeof clearance.atDeg === "number" ? { at: clearance.atDeg } : {}),
  });
  return { ...verdict, answer: { ...verdict.answer, minimumClearance: {
    ...clearance,
    ...(typeof rounded.lower === "number" ? { lowerMm: rounded.lower } : {}),
    ...(typeof rounded.upper === "number" ? { upperMm: rounded.upper } : {}),
    ...(typeof rounded.at === "number" ? { atDeg: rounded.at } : {}),
  } } } as ToyVerdict;
}

function movingPose(site: D15Site, angleDeg: number): [LiveBox, LiveBox] {
  const a = angleDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return MOVERS.map((b, i) => pointBox(i === 0 ? "d15-hook" : "d15-load",
    [site.x + b.center[0] * c, site.y + b.center[0] * s, b.center[2]], b.size, angleDeg)) as [LiveBox, LiveBox];
}
function actorPoses(site: D15Site, angleDeg: number): WorksPickState["actors"] {
  const boxes = movingPose(site, angleDeg);
  return Object.fromEntries(boxes.map(b => [b.id, {
    id: b.id as D15ActorPose["id"], kind: b.id as D15ActorPose["kind"],
    x: b.centre[0], y: b.centre[1], z: b.centre[2], h: b.yaw, sizeMm: b.size, basis: "certified" as const,
  }])) as WorksPickState["actors"];
}

/**
 * Host adapter for the D15 event. Use `action` from the ordinary Works action
 * phase and call `advance` only from the existing interlocked ToyBank slot.
 */
export function createPick(m: Match, options: PickOptions = {}): WorksPick {
  const initial = m.state.worksPick as Partial<WorksPickState> | undefined;
  let angle = Number.isFinite(initial?.angleDeg) ? Number(initial!.angleDeg) : 0;
  let target = Number.isFinite(initial?.targetDeg) ? Number(initial!.targetDeg) : 0;
  let crewId = typeof initial?.crewId === "string" ? initial.crewId : undefined;
  let call = initial?.call;
  let last: ToyVerdict | undefined = initial?.verdict;
  let receipt = typeof initial?.receipt === "string" ? initial.receipt : undefined;
  let windSamples = Array.isArray(initial?.windSamplesMps) ? [...initial.windSamplesMps] as number[] : [];
  let currentWind: number | undefined;
  let preparedFor: ModelState | undefined;
  let preparedScene: ModelState | undefined;
  let prepareError: string | undefined;
  let lastAdvancedTick = -1;

  const spurReady = (model: ModelState) => model.elements[D15_SPUR_SUPPORT_ID]?.kind === "slab" &&
    !!model.elements[D15_SPUR_ZONE_ID];
  const site = craneSite(design as unknown as MapShape, spurReady(m.model));
  const gatesClosed = () => angle !== target;
  const phase = (): WorksPickState["phase"] => !gatesClosed() ? (angle === END_DEG && receipt ? "landed" : "idle") :
    last && last.state !== "clear" ? "held" : "moving";
  const windReading = () => {
    const value = options.windMps ? options.windMps() : m.state.worksWindMps;
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
  };
  const windDetail = (value: number | undefined) => ({
    thresholdMps: D15_SAFETY.towerWindCutoutMps.value,
    observedMps: value ?? null,
    basisTag: D15_SAFETY.towerWindCutoutMps.tag,
    source: D15_SAFETY.towerWindCutoutMps.source,
    url: D15_SAFETY.towerWindCutoutMps.url,
  });
  const state = (): WorksPickState => ({
    elementId: "works-pick", angleDeg: angle, targetDeg: target, ...(crewId ? { crewId } : {}),
    gatesClosed: gatesClosed(), canArm: site.canArm, phase: phase(), actors: actorPoses(site, angle),
    safety: D15_SAFETY, windSamplesMps: [...windSamples], ...(currentWind === undefined ? {} : { windMps: currentWind }),
    ...(call ? { call } : {}), ...(last ? { verdict: storedVerdict(last) } : {}), ...(receipt ? { receipt } : {}),
  });
  const publish = () => { m.state.worksPick = state(); };
  const log = (c: CrewState | undefined, next: Call, verdict?: ToyVerdict) => {
    call = next;
    if (verdict) last = verdict;
    publish();
    const detail = verdict
      ? next.detail && typeof next.detail === "object" && !Array.isArray(next.detail)
        ? { ...(next.detail as Record<string, unknown>), verdict: storedVerdict(verdict) }
        : { ...(next.detail === undefined ? {} : { detail: next.detail }), verdict: storedVerdict(verdict) }
      : next.detail;
    m.log.push({ tick: m.tick, ...(c ? { crew: c.id } : {}), call: { ...next, ...(detail === undefined ? {} : { detail }) } });
  };

  function validatePlant(model: ModelState) {
    const moving = model.elements[D15_MOVING_PART_ID], type = moving?.kind === "part" ? model.elements[moving.typeId] : undefined;
    const level = model.elements[LEVEL];
    if (moving?.kind !== "part" || moving.mount || moving.levelId !== LEVEL || moving.position.x !== site.x || moving.position.y !== site.y ||
        moving.offsetMm !== 0 || moving.rotationDeg !== 0 || level?.kind !== "level" || level.elevationMm !== 0 ||
        type?.kind !== "part_type" || type.definition.geometry.length !== MOVERS.length || type.definition.geometry.some((g, i) =>
          g.kind !== "box" || g.center.some((v, k) => v !== MOVERS[i]!.center[k]) || g.size.some((v, k) => v !== MOVERS[i]!.size[k])))
      throw new Error("Moving geometry does not match the declared rigid hook/load assembly");
    const mast = readBox(model, D15_MAST_ID);
    if (mast.centre[0] !== site.x || mast.centre[1] !== site.y || mast.centre[2] !== 8_500 || mast.size.join(",") !== "1500,1500,17000")
      throw new Error("D15 tower mast datum changed");
  }

  function slew(fromDeg:number,toDeg:number){
    return {kind:"turn" as const,partId:D15_MOVING_PART_ID,localAxis:[0,0,1] as const,
      localPivotMm:[0,0,0] as const,fromDeg,toDeg};
  }
  function prepare() {
    preparedFor = m.model;
    preparedScene = undefined;
    prepareError = undefined;
    try {
      validatePlant(m.model);
      preparedScene = localScene(m.model,
        [site.x - CHECK_RADIUS_MM, site.y - CHECK_RADIUS_MM, HOOK_BOTTOM_MM],
        [site.x + CHECK_RADIUS_MM, site.y + CHECK_RADIUS_MM, HOOK_TOP_MM], [D15_MOVING_PART_ID]);
      // The first step checks the whole departure arc. Commission both
      // directions and their exact increments on this immutable model.
      // Live occupants or links always force a fresh native calculation.
      const commissioned=preparedScene;
      withModelPacks(commissioned.modelId,()=>{
        for(const [start,finish] of [[0,END_DEG],[END_DEG,0]] as const){
          staticProof(commissioned,slew(start,finish));
          const delta=Math.sign(finish-start)*STEP_DEG;
          for(let a:number=start+delta;a!==finish;a+=delta)staticProof(commissioned,slew(a,a+delta));
        }
      });
    } catch (error) {
      prepareError = String(error);
    }
  }
  function ensurePrepared() { if (preparedFor !== m.model) prepare(); }
  function onModelChange() { prepare(); publish(); }

  // Restore only allowed joint endpoints. An invalid continuation holds the gates.
  if (![0, END_DEG].includes(angle) || ![0, END_DEG].includes(target)) {
    angle = 0; target = END_DEG; prepareError = "Invalid D15 saved angle; hold pending review";
  }
  onModelChange();

  function request(c: CrewState, to: "land" | "return") {
    ensurePrepared();
    if (!site.canArm) {
      log(c, { basis: "game-rule", text: "Stock crane spur does not reach the pick envelope", detail: { road: ROAD } });
      return false;
    }
    if (prepareError || !preparedScene) {
      log(c, { basis: "game-rule", text: "Pick held: native crane geometry is unavailable", detail: prepareError });
      return false;
    }
    currentWind = windReading();
    if (currentWind === undefined || currentWind >= D15_SAFETY.towerWindCutoutMps.value) {
      log(c, { basis: "game-rule", text: "Sourced (secondary) tower-crane wind cut-out: hold at 17 m/s",
        detail: windDetail(currentWind) });
      return false;
    }
    if (angle !== target || !m.crews.includes(c)) return false;
    const nextTarget = to === "land" ? END_DEG : 0;
    if (angle === nextTarget || (to === "land" && receipt)) return false;
    target = nextTarget; crewId = c.id; last = undefined;
    if (to === "land") m.state.worksPickStamps = [];
    call = { basis: "game-rule", text: "Road gates closed before the suspended load moves",
      detail: { road: ROAD, safety: D15_SAFETY, wind: windDetail(currentWind) } };
    publish();
    m.log.push({ tick: m.tick, crew: c.id, call });
    return true;
  }

  function action(c: CrewState, input: Input) {
    if (!(input.buttons & Button.Use) || input.action?.elementId !== "works-pick") return;
    if (input.action?.raise === true) { request(c, "land"); return; }
    if (input.action?.raise === false) { request(c, "return"); return; }
    request(c, angle === END_DEG ? "return" : "land");
  }

  function nearbyCrews(): CrewState[] {
    if (options.unfilteredCrews) return [...m.crews];
    return m.crews.filter(c => crewBoxes(c).some(box => {
      if (box.kind !== "box") return true;
      const cx = (box.x[0] + box.x[1]) / 2, cy = (box.y[0] + box.y[1]) / 2;
      const radius = Math.hypot(box.x[1] - box.x[0], box.y[1] - box.y[0]) / 2;
      return !Number.isFinite(radius + cx + cy) || Math.hypot(cx - site.x, cy - site.y) <= CHECK_RADIUS_MM + radius + 1;
    }));
  }

  function checkedMove(from: number, to: number): ToyVerdict {
    ensurePrepared();
    if (prepareError || !preparedScene) return { kind: "refused", state: "refused", requestedKind: "turn", reason: "d15-native-scene-unavailable", detail: prepareError };
    const links = options.links ? options.links() : [];
    if (links === undefined) return { kind: "turn", state: "not-proven", answer: {
      kind: "turn", state: "not-proven", contacts: [], firstContactDeg: null, unresolved: ["linked-move-inventory"],
      unresolvedEvidence: [{ obstacleId: "linked-move-inventory", reason: "authoritative link inventory unavailable", travelDeg: 0 }],
      prefix: { travelDeg: 0, includesLimit: false, limits: [{ kind: "uncertainty", obstacleId: "linked-move-inventory" }] },
      coverage: [], basis: { modelId: m.model.modelId, revision: Number(m.model.revision), moveKey: "", geometryKey: "", contact: "closed", toleranceMm: 0 },
      minimumClearance: null,
    } } as ToyVerdict;
    const move=slew(from,to);
    const near = nearbyCrews();
    const verdict = withModelPacks(preparedScene.modelId, () => !near.length && !links.length
      ? staticProof(preparedScene!, move)
      : dispatchToyMove(withMachines(underHookReservations(preparedScene!, near, HOOK_BOTTOM_MM), near), move, links));
    if (verdict.state === "blocked" && verdict.kind === "turn" && "answer" in verdict && verdict.answer.firstContactDeg) {
      const bracket = verdict.answer.firstContactDeg;
      const first = verdict.answer.contacts.filter(contact => contact.loDeg <= bracket.hiDeg && contact.hiDeg >= bracket.loDeg);
      const outerFirst = first.length > 0 && first.every(contact => near.some(c =>
        (c as CrewState & { obstacleGrade?: "outer" | "exact" }).obstacleGrade === "outer" &&
        contact.obstacleId.startsWith("held/" + c.id + "/")));
      if (outerFirst) return { ...verdict, state: "not-proven" };
    }
    return verdict;
  }

  function arrivalEvent() {
    if (angle !== END_DEG || !crewId || receipt) return;
    receipt = "d15/" + m.seed + "/" + sha256HexOf(canonicalJson([crewId, m.state.worksPickStamps ?? []]));
    // D11 emits scoring events only in Commissioning mode; other modes retain
    // the certified host call and continuation receipt without scoring.
    if (m.modeState?.mode === "commissioning") {
      const evidence = { kind: "commission" as const, item: "crane-pick" as const, crew: crewId, receipt,
        basis: "certified" as const, tick: m.tick,
        safety: { rules: D15_SAFETY, windSamplesMps: [...windSamples], windCutoutMps: D15_SAFETY.towerWindCutoutMps.value } };
      emitModeEvent(m, evidence as Parameters<typeof emitModeEvent>[1]);
    }
  }

  function advance() {
    if (!gatesClosed() || lastAdvancedTick === m.tick) return;
    lastAdvancedTick = m.tick;
    if (!crewId || !m.crews.some(c => c.id === crewId)) {
      log(undefined, { basis: "game-rule", text: "Pick held: requesting crew no longer present" });
      return;
    }
    currentWind = windReading();
    if (currentWind === undefined || currentWind >= D15_SAFETY.towerWindCutoutMps.value) {
      last = undefined;
      log(m.crews.find(c => c.id === crewId), {
        basis: "game-rule", text: "Sourced (secondary) tower-crane wind cut-out: hold at 17 m/s",
        detail: { ...windDetail(currentWind), gatesClosed: true },
      });
      return;
    }
    const next = angle + Math.sign(target - angle) * Math.min(STEP_DEG, Math.abs(target - angle));
    const departure = angle === 0 || angle === END_DEG;
    const v = checkedMove(angle, departure ? target : next);
    last = v;
    if (v.kind === "turn" && "answer" in v && v.state === "clear") {
      windSamples.push(currentWind);
      const stamps = Array.isArray(m.state.worksPickStamps) ? [...m.state.worksPickStamps] as string[] : [];
      stamps.push(sha256HexOf(canonicalJson([m.tick, angle, next, v.answer.basis])));
      m.state.worksPickStamps = stamps;
      angle = next;
      arrivalEvent();
      const call: Call = { basis: "certified", text: "Hook and load followed the checked slew within sourced crane limits",
        ref: "bim-lint/src/moves.ts:425", detail: { witness: storedVerdict(v), safety: D15_SAFETY, wind: windDetail(currentWind) } };
      log(m.crews.find(c => c.id === crewId), call, v);
      return;
    }
    if (v.kind === "turn" && "answer" in v && v.state === "blocked") {
      const answer = v.answer;
      const reservation = answer.contacts.find(contact => contact.obstacleId.startsWith("reservation/"));
      const physical = answer.contacts.find(contact => contact.obstacleId.startsWith("held/"));
      log(m.crews.find(c => c.id === crewId), {
        basis: reservation && !physical ? "game-rule" : "certified",
        text: reservation && !physical ? "Sourced rule: no suspended load over people; held at " + reservation.obstacleId :
          "Pick held: blocked" + (physical ? " at " + physical.obstacleId : ""),
        ref: "bim-lint/src/moves.ts:425", detail: { witness: storedVerdict(v), safety: D15_SAFETY,
          enforcement: reservation && !physical ? "game-rule reservation prism under the load" : "certified native contact" },
      }, v);
      return;
    }
    log(m.crews.find(c => c.id === crewId), { basis: "game-rule", text: "Pick held: motion is not proven",
      detail: { witness: storedVerdict(v), safety: D15_SAFETY } }, v);
  }

  function obstacles(): readonly PathObstacle[] {
    let mast: PathObstacle;
    try { mast = obstacle(readBox(m.model, D15_MAST_ID)); }
    catch { mast = { ...obstacle(pointBox(D15_MAST_ID, [site.x, site.y, 8_500], [1_500, 1_500, 17_000], 0)), grade: "outer" }; }
    const gates: PathObstacle[] = gatesClosed() ? [-218_000, -198_000].map((x, i) => ({
      kind: "box" as const, id: "d15-road-game-gate-" + i,
      x: [x - 150, x + 150] as const, y: [site.laneY - site.laneHalf, site.laneY + site.laneHalf] as const,
      z: [0, 5_300] as const, grade: "exact" as const,
    })) : [];
    return [mast, ...movingPose(site, angle).map(obstacle), ...gates];
  }

  return {
    get state() { return state(); }, get angleDeg() { return angle; }, get targetDeg() { return target; },
    get gatesClosed() { return gatesClosed(); }, obstacles, action, advance, onModelChange,
  };
}

/** Sight uses the same posed hook and payload bodies returned by `obstacles()`. */
export function pickSight(site: D15Site, angleDeg: number, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) {
  return boxSight(movingPose(site, angleDeg), from, to);
}
