// BIG-3's v4 adapter for Dot's D16 Forge ladle. The source W2B mechanism and
// the pinned engine remain read-only; only this Works host adapter is local.
import { withModelPacks } from "../../../moves-answer/packages/bim-kernel/src/packs";
import type { Command, ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { MoveLink } from "../../../moves-answer/packages/bim-lint/src/moves";
import type { Call, CrewState, Input, LogEntry, Match } from "../spine/contract";
import type { MatchEvent } from "../modes/contract";
import { asWorksMatch } from "./yard-delivery";
import { crewBoxes } from "../mech/bodies";
import { ladleDispatch, type Zone } from "../mech/zones";
import {
  rigidSlideScene,
  shifted,
} from "../works/mech/toys/carrier";
import {
  boxPart,
  localScene,
  snapshot,
  withMachines,
  type XYZ,
} from "../works/mech/toys/parts";
import {
  createPour,
  LADLE,
  RECEIVER,
  pourCommands,
} from "../works/mech/toys/pour";
import {
  CONTACT_HZ,
  staticProof,
  ToyRig as WorksToyRig,
  type ToyJoint,
} from "../works/mech/toys/rig";
import {
  boxSight,
  obstacle,
  readBox,
  type LiveBox,
} from "../works/mech/toys/solids";
import {
  dispatchToyMove,
  type ToyMove,
  type ToyVerdict,
} from "../works/mech/toys/movers";
import { shiftMm } from "../works/layout";
import type { Match as WorksMatch } from "../works/spine/contract";

const LEVEL = "works-yard";
const NEAR = "d16-near-casting-bed";
const STOPS = { near: 10_000, far: 20_000 } as const;
const TIP = 105;
type Stop = keyof typeof STOPS;
const D16_RULES = Object.freeze({
  gangway: { basis: "sourced", rule: "Ontario O. Reg. 851 s.90(1), one-way gangway: ladle width + 600 mm",
    url: "https://www.ontario.ca/laws/regulation/900851" },
  pouringAisle: { basis: "sourced", rule: "Ontario O. Reg. 851 s.92: ladle equipment width + 300 mm",
    url: "https://www.ontario.ca/laws/regulation/900851" },
  exclusion: { basis: "game-rule", rule: "D12 moving ladle exclusion zone (3 m travel / 6 m pouring)",
    source: "Works D16 game rule" },
});
type Pour = Extract<MatchEvent, { kind: "pour" }>;
export type D16Charge = Readonly<{ id: string; crew: string; volumeM3: 8 }>;
export type D16Receipt = Readonly<Pour & { readonly seq: number; readonly tick: number }>;
export type ForgeHost = {
  /** Authoritative game power, wet outlines and declared link inventory. */
  powered: (m: Match) => boolean;
  wetZoneIds: (m: Match) => readonly string[];
  links: (m: Match) => readonly MoveLink[];
  witnessCrews?: (m: Match) => readonly CrewState[];
  enhanced?: true;
  nextOrdinal: (m: Match) => number;
  /** Commit into the Forge's own receipt ledger and the match's ordered log. */
  commit: (m: Match, e: D16Receipt) => boolean;
};

const asV4Match = (m: WorksMatch): Match => m as unknown as Match;
const aisleCache = new WeakMap<ModelState, D16AisleCheck>();
function aisleEvidence(model: ModelState, origin: readonly [number, number]): D16AisleCheck {
  const cached = aisleCache.get(model);
  if (cached) return cached;
  const measured = checkD16Aisles(model, origin);
  aisleCache.set(model, measured);
  return measured;
}

export interface D16AisleCheck {
  readonly allowed: boolean;
  readonly modelPath: { readonly id: "forge-pad"; readonly xMm: readonly [number, number]; readonly yCenterMm: number };
  readonly ladleWidthMm: number;
  readonly gangway: { readonly availableMm: number; readonly requiredMm: number; readonly basis: "sourced"; readonly source: string; readonly url: string; readonly passes: boolean };
  readonly pouringAisle: { readonly availableMm: number; readonly requiredMm: number; readonly basis: "sourced"; readonly source: string; readonly url: string; readonly passes: boolean };
  readonly exclusion: typeof D16_RULES.exclusion;
  readonly reason?: string;
}

/** The authored forge-pad is the Works gangway/pouring-aisle envelope. Measure
 * its actual unobstructed transverse span at the ladle route, then apply the
 * sourced Ontario margins. The separate moving-load exclusion remains a game rule. */
export function checkD16Aisles(model: ModelState, origin: readonly [number, number] = forgeOrigin()): D16AisleCheck {
  try {
    const ladle = readBox(model, LADLE), pad = readBox(model, "forge-pad");
    const routeX = [origin[0] + 3_000, origin[0] + 23_000] as const;
    const yCenter = origin[1] + 3_000;
    const xBounds = [pad.centre[0] - pad.size[0] / 2, pad.centre[0] + pad.size[0] / 2] as const;
    const yBounds = [pad.centre[1] - pad.size[1] / 2, pad.centre[1] + pad.size[1] / 2] as const;
    const containsRoute = routeX[0] >= xBounds[0] && routeX[1] <= xBounds[1] && yCenter >= yBounds[0] && yCenter <= yBounds[1];
    const availableMm = containsRoute ? Math.max(0, 2 * Math.min(yCenter - yBounds[0], yBounds[1] - yCenter)) : 0;
    // The pot's transverse width is Y because the authored gantry travels on X.
    const ladleWidthMm = ladle.size[1];
    const gangwayRequiredMm = ladleWidthMm + 600;
    const pouringRequiredMm = ladleWidthMm + 300;
    const gangwayPasses = containsRoute && availableMm >= gangwayRequiredMm;
    const pouringPasses = containsRoute && availableMm >= pouringRequiredMm;
    return {
      allowed: gangwayPasses && pouringPasses,
      modelPath: { id: "forge-pad", xMm: routeX, yCenterMm: yCenter },
      ladleWidthMm,
      gangway: { availableMm, requiredMm: gangwayRequiredMm, basis: "sourced", source: D16_RULES.gangway.rule,
        url: D16_RULES.gangway.url, passes: gangwayPasses },
      pouringAisle: { availableMm, requiredMm: pouringRequiredMm, basis: "sourced", source: D16_RULES.pouringAisle.rule,
        url: D16_RULES.pouringAisle.url, passes: pouringPasses },
      exclusion: D16_RULES.exclusion,
      ...(!containsRoute ? { reason: "the complete ladle route is outside the authored Forge pad" } : {}),
    };
  } catch (error) {
    const missing = { availableMm: 0, requiredMm: 0, basis: "sourced" as const, source: D16_RULES.gangway.rule,
      url: D16_RULES.gangway.url, passes: false };
    return { allowed: false, modelPath: { id: "forge-pad", xMm: [origin[0] + 3_000, origin[0] + 23_000] as const, yCenterMm: origin[1] + 3_000 },
      ladleWidthMm: 0, gangway: { ...missing, requiredMm: 600 },
      pouringAisle: { ...missing, requiredMm: 300, source: D16_RULES.pouringAisle.rule },
      exclusion: D16_RULES.exclusion, reason: String(error) };
  }
}

function forgeOrigin(): readonly [number, number] {
  const [dx, dy] = shiftMm("zone-forge");
  return [41_000 + dx, 2_000 + dy];
}

function fairPartIds(origin: readonly [number, number]): string[] {
  return pourCommands(origin, LEVEL).flatMap(command =>
    command.type === "place_part" && command.partId !== RECEIVER && command.partId !== "forge-pad"
      ? [command.partId] : []);
}

/** The one authored v4 map addition: a second casting bed at the near stop. */
export function d16Commands(origin: readonly [number, number] = forgeOrigin()): Command[] {
  return [boxPart(NEAR, [origin[0] + 14_000, origin[1] + 3_000, 410], [3_000, 3_000, 820], 0, LEVEL)];
}

/** Install the D16 receiver after the normal W2B Works toy parts are seeded. */
export function seedForge(model: ModelState): ModelState {
  for (const id of [LADLE, RECEIVER, "forge-pad"]) {
    if (model.elements[id]?.kind !== "part") throw new Error("Seed the W2B Works toys before D16: " + id);
  }
  if (model.elements[NEAR]) throw new Error("D16 Forge parts already exist: " + NEAR);
  return snapshot(model, d16Commands());
}

/** Squared distance from an accepted, posed OBB centre envelope to the D12
 * centre's translation segment. Bounds conservatively admit false game holds. */
function hazard(z: Zone, b: ReturnType<typeof crewBoxes>[number], nextX: number) {
  const shape = z.shape;
  if (shape.kind !== "cylinder" || b.kind !== "box") throw Error("unsupported D16 hazard body");
  if (b.z[1] < z.z[0] || b.z[0] > z.z[1]) return false;
  const x = (b.x[0] + b.x[1]) / 2, y = (b.y[0] + b.y[1]) / 2;
  const x0 = Math.min(shape.center.x, nextX), x1 = Math.max(shape.center.x, nextX);
  return Math.hypot(x - Math.min(x1, Math.max(x0, x)), y - shape.center.y) <=
    shape.radius + Math.hypot(b.x[1] - b.x[0], b.y[1] - b.y[0]) / 2;
}

/** Reuse static Clear only when every held box is disjoint from the whole move enclosure. */
function mayTouch(box: ReturnType<typeof crewBoxes>[number], enclosure: readonly (readonly [number, number])[]) {
  if (box.kind !== "box" || ![...box.x, ...box.y, ...box.z, box.rotDeg ?? 0].every(Number.isFinite) ||
    box.x[0] >= box.x[1] || box.y[0] >= box.y[1] || box.z[0] >= box.z[1]) return true;
  const x = (box.x[0] + box.x[1]) / 2, y = (box.y[0] + box.y[1]) / 2;
  const r = Math.hypot(box.x[1] - box.x[0], box.y[1] - box.y[0]) / 2;
  const bounds = [[x - r, x + r], [y - r, y + r], box.z] as const;
  return enclosure.every(([lo, hi], i) => bounds[i]![1] >= lo - 1 && bounds[i]![0] <= hi + 1);
}

function detail(v: ToyVerdict): unknown {
  if ((v.kind === "straight" || v.kind === "turn") && v.state !== "refused") {
    return { state: v.state, contacts: v.answer.contacts,
      first: v.kind === "straight" ? v.answer.firstContactMm : v.answer.firstContactDeg,
      basis: v.answer.basis };
  }
  return v;
}

type D16Controller = ReturnType<typeof createD16Forge>;

/** Port of Dot's D16 controller; every moving tick retains the native Moves query. */
export function createD16Forge(m: WorksMatch, origin: readonly [number, number], host: ForgeHost) {
  const ids = fairPartIds(origin);
  const bridge = m.mech.get(ids[0]!) as unknown as ToyJoint | undefined;
  const tilt = m.mech.get(LADLE) as unknown as ToyJoint | undefined;
  if (!bridge || !tilt || bridge.value !== 0 || tilt.value !== 0) throw Error("Bind D16 to the parked W2B Forge joints");
  const bridgeJoint = bridge as ToyJoint, tiltJoint = tilt as ToyJoint;
  const boxes = (model: ModelState) => ids.map(id => readBox(model, id));
  const authored = JSON.stringify(boxes(m.model));
  const beds = JSON.stringify([readBox(m.model, NEAR), readBox(m.model, RECEIVER)]);
  let stock: LiveBox[] = [], travel: ModelState | undefined;
  let aisles = aisleEvidence(m.model, origin);
  const tips = new Map<number, ModelState>();
  let goal: Stop | undefined, needsOperator = false, tipRequested = false, loaded: D16Charge | undefined;
  let last: Call | undefined, verdict: ToyVerdict | undefined;
  const spent = new Set<string>(), ledger: D16Receipt[] = [];
  const stage = { x: origin[0] + 3_000, y: origin[1] + 3_000 };

  function rebuild(match: WorksMatch) {
    travel = undefined; tips.clear();
    aisles = aisleEvidence(match.model, origin);
    try {
      stock = boxes(match.model);
      if (JSON.stringify(stock) !== authored || JSON.stringify([readBox(match.model, NEAR), readBox(match.model, RECEIVER)]) !== beds)
        throw Error("geometry edit; rebind D16");
      const lo: XYZ = [origin[0] - 1_000, origin[1] - 1_500, 1_800];
      const hi: XYZ = [origin[0] + 28_000, origin[1] + 19_500, 11_200];
      const local = withModelPacks(match.model.modelId, () => localScene(match.model, lo, hi, ids));
      travel = rigidSlideScene(local, LADLE, ids);
      for (const dx of Object.values(STOPS)) tips.set(dx, shifted(local, ids, dx));
      last = undefined;
    } catch (error) {
      last = { basis: "game-rule", text: "Forge held: scene unavailable", detail: String(error) };
    }
  }

  const posed = () => stock.map(box => ({ ...box,
    centre: [box.centre[0] + bridgeJoint.value, box.centre[1], box.centre[2]] as XYZ,
    tilt: box.id === LADLE ? tiltJoint.value : 0 }));
  const emit = (call: Call): LogEntry[] => { last = call; return [{ tick: m.tick, call }]; };

  function acceptResult(result: ToyVerdict): LogEntry[] {
    const charge = loaded;
    if (!charge || !m.crews.some(c => c.id === charge.crew) || !goal || result.kind !== "turn" ||
      result.state !== "clear" || tiltJoint.value !== TIP || spent.has(charge.id)) return [];
    if (!aisles.allowed) return emit({ basis: "game-rule", text: "Forge pour held · sourced Ontario aisle clearance not met",
      detail: { aisleChecks: aisles, sourceTags: D16_RULES } });
    const pourId = "d16/forge/" + charge.id;
    const event: D16Receipt = Object.freeze({ kind: "pour", basis: "certified", crew: charge.crew,
      pourId, volumeM3: 8, seq: host.nextOrdinal(asV4Match(m)), tick: m.tick,
      receipt: JSON.stringify({ pourId, charge: charge.id, stop: goal,
        receiver: goal === "near" ? NEAR : RECEIVER, qtyBasis: "game inventory",
        actionBasis: "certified rigid pose", proof: result.answer.basis,
        aisleChecks: aisles, sourceTags: D16_RULES }) });
    if (!host.commit(asV4Match(m), event)) {
      tipRequested = false;
      return emit({ basis: "game-rule", text: "Forge receipt declined; charge retained" });
    }
    spent.add(charge.id); ledger.push(event); loaded = undefined; tipRequested = false;
    return emit({ basis: "certified", text: "D16 Forge accepted delivery " + pourId +
      " · Ontario O. Reg. 851 s.90/s.92 aisle checks · moving-load exclusion is game rule",
      ref: "bim-lint/src/moves.ts:425", detail: { event, sourceTags: D16_RULES, aisleChecks: aisles } });
  }

  rebuild(m);
  const rig = new WorksToyRig({
    id: "forge-carrier",
    onModelChange: rebuild,
    ready: () => !!travel && !!goal && !needsOperator &&
      (bridgeJoint.value !== STOPS[goal] || tiltJoint.value !== 0 || tipRequested),
    step(match, ctx) {
      if (match !== m) throw Error("foreign Forge match");
      const v4Match = asV4Match(match);
      if (!host.powered(v4Match)) {
        needsOperator = true; tipRequested = false;
        return emit({ basis: "game-rule", text: "Forge power lost; joint pose frozen" });
      }
      if (!travel || !goal) return [];
      if (!aisles.allowed) return emit({ basis: "game-rule", text: "Forge held · sourced Ontario O. Reg. 851 aisle clearance not met",
        detail: { aisleChecks: aisles, sourceTags: D16_RULES } });
      const destination = STOPS[goal];
      const tilting = tiltJoint.value !== 0 || bridgeJoint.value === destination;
      const tip = tilting && bridgeJoint.value === destination && tipRequested;
      const angle = tip ? TIP : 0;
      const joint = tilting ? tiltJoint : bridgeJoint, target = tilting ? angle : destination;
      const next = joint.value + Math.sign(target - joint.value) *
        Math.min(Math.abs(joint.value - target), (tilting ? 70 : 5_000) / CONTACT_HZ);
      const oldX = stage.x + bridgeJoint.value, nextX = tilting ? oldX : stage.x + next;
      // Commit only the scheduled increment, but in the new ruleset refuse an
      // occupied remaining hot-ladle stroke before entering its clearance zone.
      const checkedTo = host.enhanced && loaded ? target : next;
      const move: Extract<ToyMove, { kind: "straight" | "turn" }> = tilting
        ? { kind: "turn", partId: LADLE, localAxis: [0, 1, 0], localPivotMm: [0, 0, 0], fromDeg: tiltJoint.value, toDeg: checkedTo }
        : { kind: "straight", mode: "slide", partId: LADLE, localAxis: [1, 0, 0], fromMm: bridgeJoint.value, toMm: checkedTo };
      const scene = tilting ? tips.get(bridgeJoint.value) : travel;
      if (!scene) return emit({ basis: "game-rule", text: "Forge held: tip is outside checked stations" });
      const links = host.links(v4Match);
      const held: { crew: CrewState; bodies: ReturnType<typeof crewBoxes> }[] = [];
      try {
        for (const crew of host.witnessCrews?.(v4Match) ?? match.crews as unknown as CrewState[]) held.push({ crew, bodies: crewBoxes(crew) });
      } catch (error) {
        return emit({ basis: "game-rule", text: "Forge held: unresolved crew envelope", detail: String(error) });
      }
      const pot = stock.find(box => box.id === LADLE)!;
      const sweepEnclosure = (tilting ? (() => {
        const r = Math.hypot(pot.size[0], pot.size[2]) / 2;
        return [[oldX - r, oldX + r], [stage.y - pot.size[1] / 2, stage.y + pot.size[1] / 2],
          [pot.centre[2] - r, pot.centre[2] + r]];
      })() : ([0, 1, 2] as const).map(axis => [
        Math.min(...stock.map(box => box.centre[axis] - box.size[axis] / 2)) + (axis === 0 ? Math.min(bridgeJoint.value, checkedTo) : 0),
        Math.max(...stock.map(box => box.centre[axis] + box.size[axis] / 2)) + (axis === 0 ? Math.max(bridgeJoint.value, checkedTo) : 0),
      ])) as [number, number][];
      const relevant = held.filter(({ bodies }) => bodies.some(body => mayTouch(body, sweepEnclosure))).map(row => row.crew);
      let result: ToyVerdict;
      if (host.enhanced && (links.length || relevant.some(crew =>
        (crew as CrewState & { obstacleGrade?: string }).obstacleGrade === "outer")))
        return emit({ basis: "game-rule", text: "Forge held · machine or link geometry not proven",
          detail: { elementId: LADLE, motion: tilting ? "tip" : "carry" } });
      try {
        // W2B retains its link/outer-body grading; independently culled bodies
        // are reinserted as real model parts before a native move check.
        result = links.length || relevant.some(crew => (crew as CrewState & { obstacleGrade?: string }).obstacleGrade === "outer")
          ? ctx.check(scene, move, links)
          : relevant.length ? withModelPacks(scene.modelId, () => dispatchToyMove(withMachines(scene, relevant), move, []))
            : staticProof(scene, move);
      } catch (error) {
        return emit({ basis: "game-rule", text: "Forge held: native check unavailable", detail: String(error) });
      }
      verdict = result;
      if (result.state !== "clear") {
        if (host.enhanced) {
          const first = result.kind === "straight" && result.state === "blocked"
            ? result.answer.contacts.filter(contact => contact.enterMm === result.answer.firstContactMm)
            : result.kind === "turn" && result.state === "blocked" && result.answer.firstContactDeg
              ? result.answer.contacts.filter(contact => contact.loDeg <= result.answer.firstContactDeg!.hiDeg &&
                contact.hiDeg >= result.answer.firstContactDeg!.loDeg) : [];
          const blockers = [...new Set(first.map(hit => hit.obstacleId))].sort();
          const machineIds = held.filter(({ crew, bodies }) => bodies.some(body =>
            blockers.includes("held/" + crew.id + "/" + JSON.parse(body.id)[2]))).map(({ crew }) => crew.id).sort();
          const call: Call = {
            basis: blockers.length ? "certified" : "game-rule",
            text: blockers.length ? (tilting ? "Tip stopped · " : "Crane waiting · ") + (machineIds.length ? machineIds : blockers).join(", ")
              : "Forge held · movement not proven",
            ...(blockers.length ? { ref: tilting ? "bim-lint/src/moves.ts:425" : "bim-lint/src/moves.ts:291" } : {}),
            detail: { elementId: LADLE, motion: tilting ? "tip" : "carry", machineIds, blockers, verdict: detail(result) },
          };
          return emit(call);
        }
        return emit({ basis: result.kind === "refused" ? "game-rule" : "certified",
          text: "Forge motion held: " + result.state,
          ref: result.kind === "refused" ? undefined : tilting ? "bim-lint/src/moves.ts:425" : "bim-lint/src/moves.ts:291",
          detail: { verdict: detail(result), sourceTags: D16_RULES, aisleChecks: aisles } });
      }
      const zones = ladleDispatch(match.model, { partId: LADLE, pose: { x: oldX, y: stage.y, z: 4_800 }, groundZ: 0,
        pouring: tilting, route: [{ x: tilting ? oldX : stage.x + destination, y: stage.y }],
        wetZoneIds: host.wetZoneIds(v4Match) });
      if (!zones.allowed) return emit({ basis: "game-rule", text: "Forge held: D12 wet route or unresolved zone · exclusion game rule",
        detail: { ...zones, sourceTags: D16_RULES } });
      for (const { crew, bodies } of held) for (const body of bodies) for (const zone of zones.zones) {
        if (hazard(zone, body, nextX)) return emit({ basis: "game-rule", text: "Forge held: " + crew.id + " in D12 exclusion · exclusion is game rule",
          detail: { crew: crew.id, rule: zone.rule, shape: zone.shape, zoneSource: zone.source,
            zoneBasis: zone.basis, sourceTags: D16_RULES } });
      }
      joint.value = next; last = undefined;
      const moved: LogEntry = { tick: match.tick, mech: { elementId: joint.elementId, value: next } };
      return [moved, ...(tip && next === TIP ? acceptResult(result) : [])];
    },
    obstaclesFor: () => travel ? posed().map(obstacle) : [{ id: "d16-unresolved", kind: "box", grade: "outer",
      x: [origin[0] - 1_000, origin[0] + 28_000], y: [origin[1] - 1_500, origin[1] + 19_500], z: [1_800, 11_200] }],
    sight: (_match, a, b) => travel ? boxSight(posed(), a, b) : { transmittance: 0, call: last },
    hud: () => last ? [last] : [],
  });

  return {
    rig,
    /** Positive-only commissioning outside the clock; only Clear answers are cached. */
    prepare() {
      if (!travel) return;
      for (const [a, b] of [[0, 10_000], [0, 20_000], [10_000, 20_000], [20_000, 10_000]]) {
        const dx = Math.sign(b! - a!) * 5_000 / CONTACT_HZ;
        for (let x = a!; x !== b; x += dx) staticProof(travel,
          { kind: "straight", mode: "slide", partId: LADLE, localAxis: [1, 0, 0], fromMm: x, toMm: x + dx });
      }
      for (const scene of tips.values()) for (const [a, b] of [[0, TIP], [TIP, 0]]) {
        const da = Math.sign(b! - a!) * 70 / CONTACT_HZ;
        for (let angle = a!; angle !== b; angle += da) staticProof(scene,
          { kind: "turn", partId: LADLE, localAxis: [0, 1, 0], localPivotMm: [0, 0, 0], fromDeg: angle, toDeg: angle + da });
      }
    },
    travel(stop: Stop) {
      if ((stop !== "near" && stop !== "far") || !travel || !host.powered(asV4Match(m))) return false;
      goal = stop; needsOperator = false; tipRequested = false; return true;
    },
    load(charge: D16Charge) {
      if (loaded || tiltJoint.value !== 0 || !charge.id || charge.volumeM3 !== 8 || spent.has(charge.id) ||
        !m.crews.some(crew => crew.id === charge.crew)) return false;
      loaded = Object.freeze({ ...charge }); return true;
    },
    requestTip() {
      if (!goal || bridgeJoint.value !== STOPS[goal] || !loaded || needsOperator || !travel || !host.powered(asV4Match(m))) return false;
      tipRequested = true; return true;
    },
    get x() { return stage.x + bridgeJoint.value; },
    get angle() { return tiltJoint.value; },
    get hold() { return last; },
    get lastVerdict() { return verdict; },
    get cargoM3() { return loaded?.volumeM3 ?? 0; },
    get events() { return ledger.slice(); },
    get awaitingOperator() { return needsOperator; },
    get stop() { return goal; },
    get loaded() { return loaded; },
    get aisleChecks() { return aisles; },
    boxes() {
      const live = posed();
      return [...live, readBox(m.model, RECEIVER), readBox(m.model, NEAR)];
    },
  };
}

export type WorksForgeState = Readonly<{
  version: 1;
  powered: boolean;
  loaded: D16Charge | null;
  stop: Stop | null;
  nextStop: Stop;
  x: number;
  angleDeg: number;
  cargoM3: number;
  awaitingOperator: boolean;
  aisleChecks: D16AisleCheck;
  sourceTags: typeof D16_RULES;
  receipts: readonly D16Receipt[];
  tallyByTeam: Readonly<Record<string, number>>;
  lastCall?: { readonly basis: Call["basis"]; readonly text: string };
  heat?: Readonly<{ basis: "game-rule"; untilTick: number; x: number; y: number; radiusMm: number }>;
}>;

export type WorksForge = ReturnType<typeof createForge>;

/**
 * Install one game-owned D16 controller into the live v4 Works Match. D16's
 * eight-cubic-metre inventory and receipts stay separate from D14's mixer and
 * from D11's The Pour reducer. Ordered-log entries are still replay evidence.
 */
export function createForge(m: Match, mixer?: () => CrewState): {
  readonly rig: WorksToyRig;
  action(c: CrewState, input: Input): void;
  heatHolds(c: CrewState): boolean;
  boxes(): LiveBox[];
  state(): WorksForgeState;
  readonly x: number;
  readonly angle: number;
  readonly cargoM3: number;
  readonly hold: Call | undefined;
  readonly lastVerdict: ToyVerdict | undefined;
  readonly awaitingOperator: boolean;
} {
  if (m.model.elements[LEVEL]?.kind !== "level") throw new Error("D16 needs the seeded Works level");
  const origin = forgeOrigin();
  // The stock adapter owns the existing two joints. D16 replaces its driver,
  // not its joints or any of the eight Works bank slots.
  createPour(asWorksMatch(m), origin);
  let powered = true, nextStop: Stop = "near", chargeOrdinal = 0;
  let goal: Stop | undefined;
  const receipts: D16Receipt[] = [];
  const tallyByTeam: Record<string, number> = {};
  const originX = origin[0] + 3_000;
  const enhanced = m.state.options?.pourL2 === 1;
  let heat: WorksForgeState["heat"];
  const heatWarnings = new Set<string>();
  function heatHolds(c: CrewState) {
    if (!heat || m.tick >= heat.untilTick) return false;
    const { x, y } = heat;
    // Contact is not tested: use a deliberately conservative 2D keep-out plus
    // one fixed tick of possible motion. Never inject this as a native body.
    const headroom = Math.max(Math.abs(c.v), c.def.maxSpeed) / 60;
    const held = crewBoxes(c).some(box => {
      if (box.kind !== "box") return true;
      const cx = (box.x[0] + box.x[1]) / 2, cy = (box.y[0] + box.y[1]) / 2;
      return Math.hypot(cx - x, cy - y) <= heat!.radiusMm + headroom +
        Math.hypot(box.x[1] - box.x[0], box.y[1] - box.y[0]) / 2;
    });
    if (held && !heatWarnings.has(c.id)) {
      heatWarnings.add(c.id);
      m.log.push({ tick: m.tick, crew: c.id, call: { basis: "game-rule", text: "Too hot, back off · game rule",
        detail: { elementId: LADLE, ...heat } } });
    }
    return held;
  }
  const nextOrdinal = () => {
    const stateOrdinal = m.state.eventOrdinal;
    const modeOrdinal = Number(m.modeState?.ordinal);
    const current = Number.isSafeInteger(stateOrdinal) && stateOrdinal >= 0 ? stateOrdinal
      : Number.isSafeInteger(modeOrdinal) && modeOrdinal >= 0 ? modeOrdinal : 0;
    return current + 1;
  };
  const host: ForgeHost = {
    powered: () => powered,
    ...(enhanced ? { enhanced: true as const, witnessCrews: (match: Match) => [...match.crews, ...(mixer ? [mixer()] : [])] } : {}),
    wetZoneIds: () => [],
    links: () => [],
    nextOrdinal: () => nextOrdinal(),
    commit(match, event) {
      if (match !== m || !powered || event.seq !== nextOrdinal() || event.tick !== m.tick ||
        receipts.some(receipt => receipt.pourId === event.pourId) || !match.crews.some(crew => crew.id === event.crew)) return false;
      // D16 receipt/tally is game state, never a D11 'pour' event. This keeps
      // game inventory from creating a free D14 score in The Pour mode.
      const crew = match.crews.find(item => item.id === event.crew)!;
      receipts.push(event);
      tallyByTeam[String(crew.team)] = (tallyByTeam[String(crew.team)] ?? 0) + 1;
      nextStop = goal === "near" ? "far" : "near";
      match.log.push({ tick: event.tick, crew: event.crew, call: { basis: "certified",
        text: "D16 Forge receipt accepted " + event.pourId +
          " · sourced Ontario O. Reg. 851 s.90/s.92 aisles · exclusion game rule",
        ref: "bim-lint/src/moves.ts:425", detail: { receipt: event, sourceTags: D16_RULES,
          aisleChecks: aisleEvidence(match.model, origin) } } });
      if (match.log[match.log.length - 1]?.ordinal !== event.seq) throw new Error("D16 receipt did not enter the ordered log");
      if (enhanced) {
        heat = { basis: "game-rule", untilTick: m.tick + 120, x: controller.x, y: origin[1] + 3_000, radiusMm: 3_000 };
        heatWarnings.clear();
        match.log.push({ tick: event.tick, call: { basis: "game-rule", text: "Pour heat hold · 2 s game rule",
          detail: { elementId: LADLE, ...heat } } });
      }
      return true;
    },
  };
  const controller: D16Controller = createD16Forge(asWorksMatch(m), origin, host);

  const publish = () => {
    const last = controller.hold;
    const state: WorksForgeState = {
      version: 1,
      powered,
      loaded: controller.loaded ?? null,
      stop: controller.stop ?? null,
      nextStop,
      x: controller.x,
      angleDeg: controller.angle,
      cargoM3: controller.cargoM3,
      awaitingOperator: controller.awaitingOperator,
      aisleChecks: controller.aisleChecks,
      sourceTags: D16_RULES,
      receipts: receipts.map(receipt => ({ ...receipt })),
      tallyByTeam: { ...tallyByTeam },
      ...(heat ? { heat: { ...heat } } : {}),
      ...(last ? { lastCall: { basis: last.basis, text: last.text } } : {}),
    };
    m.state.worksForge = state;
  };

  // Publish after the real W2B driver step so replay state tracks accepted
  // joint poses, holds and receipts, not just user requests.
  const source = controller.rig;
  const rig = new WorksToyRig({
    id: source.id,
    ready: match => source.driver.ready(match),
    onModelChange: match => source.driver.onModelChange?.(match),
    step(match, ctx) {
      const rows = source.driver.step(match, ctx);
      publish();
      return rows;
    },
    obstaclesFor: (match, crew) => source.driver.obstaclesFor(match, crew),
    sight: (match, a, b) => source.driver.sight(match, a, b),
    hud: (match, crew) => source.driver.hud?.(match, crew) ?? [],
  });

  const takeAction = (crew: CrewState, slot: number | undefined) => {
    if (!m.crews.some(item => item.id === crew.id)) return;
    const record = (text: string, detail: unknown = {}) => m.log.push({ tick: m.tick, crew: crew.id,
      call: { basis: "game-rule", text: text + " · sourced Ontario O. Reg. 851 s.90/s.92 aisles; exclusion remains game rule",
        detail: { ...(detail && typeof detail === "object" ? detail as Record<string, unknown> : { detail }),
          aisleChecks: controller.aisleChecks, sourceTags: D16_RULES } } });
    if (slot === 0) {
      if (controller.cargoM3 > 0) { record("D16 charge held · ladle already loaded"); return; }
      const charge: D16Charge = Object.freeze({ id: `works-forge/${crew.id}/${++chargeOrdinal}`, crew: crew.id, volumeM3: 8 });
      if (controller.load(charge)) record("D16 game-inventory charge loaded", { charge });
      else record("D16 game-inventory charge held", { charge });
      publish();
      return;
    }
    if (controller.awaitingOperator || controller.angle !== 0) {
      const stop = slot === 2 ? "far" : slot === 1 ? "near" : nextStop;
      const accepted = controller.travel(stop);
      if (accepted) goal = stop;
      record(accepted ? `D16 resume requested · ${stop}` : `D16 resume held · ${stop}`, { stop, powered });
      publish();
      return;
    }
    if (slot === 1 || slot === 2) {
      const stop = slot === 1 ? "near" : "far";
      const accepted = controller.travel(stop);
      if (accepted) goal = stop;
      record(accepted ? `D16 travel requested · ${stop}` : `D16 travel held · ${stop}`, { stop, powered });
      publish();
      return;
    }
    if (slot === 3) { record(controller.requestTip() ? "D16 tip requested" : "D16 tip held", { stop: goal ?? null }); publish(); return; }
    if (controller.cargoM3 <= 0) {
      const charge: D16Charge = Object.freeze({ id: `works-forge/${crew.id}/${++chargeOrdinal}`, crew: crew.id, volumeM3: 8 });
      const accepted = controller.load(charge);
      record(accepted ? "D16 game-inventory charge loaded" : "D16 game-inventory charge held", { charge });
      publish(); return;
    }
    if (!goal) {
      goal = nextStop;
      const accepted = controller.travel(goal);
      record(accepted ? `D16 travel requested · ${goal}` : `D16 travel held · ${goal}`, { stop: goal, powered });
      publish(); return;
    }
    const targetX = originX + STOPS[goal];
    if (Math.abs(controller.x - targetX) <= 1e-7 && controller.angle === 0) {
      record(controller.requestTip() ? `D16 tip requested · ${goal}` : `D16 tip held · ${goal}`, { stop: goal });
    } else if (controller.angle !== 0) {
      const accepted = controller.travel(goal);
      record(accepted ? `D16 return requested · ${goal}` : `D16 return held · ${goal}`, { stop: goal, powered });
    } else record(`D16 ladle in transit · ${goal}`, { stop: goal, x: controller.x });
    publish();
  };

  function action(c: CrewState, input: Input) {
    const id = input.action?.elementId;
    if (id === "works-forge-power" || (id === "d16-forge" && input.action?.power !== undefined)) {
      powered = input.action?.power ?? !powered;
      m.log.push({ tick: m.tick, crew: c.id, call: { basis: "game-rule",
        text: powered ? "D16 Forge power restored; request resume · game rule" : "D16 Forge power cut; motion frozen · game rule",
        detail: { powered, source: "Works D16 game rule", sourceTags: D16_RULES } } });
      publish(); return;
    }
    if (id === "works-ladle") { takeAction(c, input.action?.slot); return; }
    if (id === "d16-forge") { takeAction(c, input.action?.slot); return; }
  }

  publish();
  return {
    rig,
    action,
    heatHolds,
    boxes: () => controller.boxes(),
    state: () => m.state.worksForge as WorksForgeState,
    get x() { return controller.x; },
    get angle() { return controller.angle; },
    get cargoM3() { return controller.cargoM3; },
    get hold() { return controller.hold; },
    get lastVerdict() { return controller.lastVerdict; },
    get awaitingOperator() { return controller.awaitingOperator; },
  };
}
