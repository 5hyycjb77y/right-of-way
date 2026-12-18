// Adapted from the read-only BIG-W2B D14 delivery path for the v4 match host.
// D11 scoring stays with mode-host; this class only returns a receipt after
// the batch, mixer route, carrier volume, receiver datum and two Moves checks pass.
import { withModelPacks } from "../../../moves-answer/packages/bim-kernel/src/packs";
import type { PathObstacle, VehiclePath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { checkSweptPath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { checkStraightMove } from "../../../moves-answer/packages/bim-lint/src/moves";
import type { CrewState, MachineDef, Match } from "../spine/contract";
import type { Match as W2Match } from "../works/spine/contract";
// W2B narrows the public mech kind union despite its own extended toy joints.
// Preserve the same live identity and sealed loader receipt on every call.
export const asWorksMatch = (m:Match) => m as unknown as W2Match;
import { obstaclesFromModel } from "../works/drive";
import { BATCH, type BatchLoader, type BatchReceipt } from "../works/mech/toys/batch";
import { MIXER } from "../works/mech/toys/pour";
import { crewBoxes } from "../mech/bodies";
import { readBox } from "../works/mech/toys/solids";
import { boxPart, moved, snapshot, withMachines } from "../works/mech/toys/parts";
import type { ChutePartIds, ElevenYardsChuteControl } from "../works/mech/toys/chute";
import design from "../works/works-map.v3.json";

const receiver = "d14-forge-receiver", cargo = "d14-mixer-cargo";
const haulLane = design.lanes.find(l => l.id === "lane-forge-batch")!;
const [fx, fy] = haulLane.polylineM.at(-1)!.map(v => v * 1000);
const [bx, by, bh] = BATCH.mixerStop;
const radius = 6000, lead = bx - fx - radius, run = fy - by - radius;
const distance = lead + Math.PI * radius / 2 + run;
const path: VehiclePath["segments"] = [
  { kind: "straight", length: lead }, { kind: "arc", radius, side: "right", deg: 90 }, { kind: "straight", length: run },
];
const at = (c: CrewState, x: number, y: number, h: number) => c.v === 0 && c.pose.x === x && c.pose.y === y && c.pose.h === h;

export interface YardDeliveryHost {
  readonly match: Match;
  readonly mixer: CrewState;
  readonly loader: BatchLoader;
  readonly chute: ElevenYardsChuteControl;
  readonly chuteIds: ChutePartIds;
  readonly chuteOrigin: readonly [number, number];
  readonly keeper: { latched: boolean };
  /** Moving yard equipment only. Static model bodies and every other crew are added here. */
  obstacles(): readonly PathObstacle[];
  /** Peek the next match-global ordered-log ordinal. */
  nextOrdinal(match: Match): number;
}

type Arrival = { batch: BatchReceipt; crew: CrewState; tick: number; model: Match["model"]; travelMm: number };
export type VerifiedDeliveryReceipt = Readonly<{
  id: string; basis: "certified"; crew: string; volumeM3: 8; batch: string; receiver: string;
  receiverGapMm: 10; arrivalTick: number; travelMm: number; dischargeTick: number; seq: number;
  cargo: string; out: unknown; down: unknown;
}>;

/**
 * One host action at a time. The mixer is a non-player Match actor, while
 * `owner` is the roster crew credited by D11. No supplied verdict/volume is trusted.
 */
export class YardDelivery {
  private arrival?: Arrival;
  refusal?: { stage: string; state: string; contacts: string[] };

  constructor(private readonly host: YardDeliveryHost) {}

  private latched() {
    const h = this.host;
    const m=asWorksMatch(h.match);
    return !h.chute.ready(m) && h.chute.keeper(m, h.chuteIds.keeper, h.keeper.latched).allowed;
  }

  /** Add every model-declared dock component to the mixer envelope at its accepted keeper pose. */
  private rolling(c: CrewState, live: PathObstacle[]) {
    const { match, chuteIds } = this.host;
    const owned = new Set(Object.values(chuteIds).filter(id => match.model.elements[id]?.kind === "part"));
    const layers = [...c.def.layers];
    for (const id of owned) {
      const b = live.find(o => o.id === id);
      if (b && b.kind !== "box") throw Error("Invalid mounted shape");
      const p = readBox(match.model, id);
      if ((!b && p.yaw !== 0) || (b && (![0, 180].includes(b.rotDeg ?? 0) || b.grade !== "exact")) ) throw Error("Unresolved mount");
      const span = (i: number) => [p.centre[i]! - p.size[i]! / 2, p.centre[i]! + p.size[i]! / 2] as const;
      const x = b?.x ?? span(0), y = b?.y ?? span(1);
      layers.push({ id: "mounted/" + id, x: [bx - x[1], bx - x[0]], y: [by - y[1], by - y[0]], z: b?.z ?? span(2) });
    }
    const vehicle: MachineDef = { ...MIXER, cabX: 0, layers };
    const now = new Set(live.map(o => o.id));
    const fixed = obstaclesFromModel(match.model).filter(o => !now.has(o.id) && !owned.has(o.id) &&
      !(o.id === "forge-pad" && o.z[1] === 0));
    return { vehicle, obstacles: [...fixed, ...live.filter(o => !owned.has(o.id)), ...match.crews.filter(a => a !== c).flatMap(crewBoxes)] };
  }

  /** Commit no route prefix. The Moves swept-path answer covers the entire lane and terminal pose. */
  haul(id: string) {
    const { match, loader } = this.host, c = match.crews.find(a => a.id === id), batch = loader.receipt(id);
    if (!c || c !== this.host.mixer || !batch || batch.totalM3 !== 8 || !loader.driveAllowed(id) || this.arrival ||
      !at(c, bx, by, bh) || !this.latched() || c.def.type !== MIXER.type || JSON.stringify(c.def.layers) !== JSON.stringify(MIXER.layers)) return;
    const { vehicle, obstacles } = this.rolling(c, [...this.host.obstacles()]);
    const answer = checkSweptPath({ vehicle, obstacles, start: { x: bx, y: by, headingDeg: bh }, segments: path });
    const end = answer.segments.at(-1)?.end;
    if (answer.state !== "clear" || answer.segments.length !== 3 || answer.validTo < distance - .001 || !end ||
      ![end.x, end.y].every(([a, b], i) => a <= [fx, fy][i]! + 1e-6 && b >= [fx, fy][i]! - 1e-6 && b - a < .01))
      return { state: "held" as const, contact: answer.firstContact, possible: answer.touchPossible.slice(0, 5), halt: answer.halt };
    c.pose = { ...c.pose, x: fx, y: fy, h: 90, z: 0, level: "works-yard" };
    this.arrival = { crew: c, batch, tick: match.tick, model: match.model, travelMm: answer.validTo };
    return { state: "clear" as const, travelMm: answer.validTo, segments: path, end: c.pose, layers: vehicle.layers.length, obstacles: obstacles.length };
  }

  /** Issue the D11 receipt only after the stopped mixer, cargo and receiver checks all succeed. */
  discharge(id: string, owner: string): VerifiedDeliveryReceipt | undefined {
    const a = this.arrival, h = this.host, { match, loader } = h;
    if (!a || a.crew.id !== id || id !== h.mixer.id || match.model !== a.model || match.tick <= a.tick ||
      !at(a.crew, fx, fy, 90) || !match.crews.includes(a.crew) || loader.receipt(id) !== a.batch || !this.latched()) return;
    const bed = readBox(match.model, receiver);
    if (bed.yaw !== 0 || bed.centre[0] !== fx || bed.centre[1] !== fy - 6200 || bed.size.join(",") !== "2600,2600,100" ||
      bed.centre[2] + bed.size[2] / 2 !== -5) return;
    const others = match.crews.filter(c => c !== a.crew), held = withMachines(match.model, others);
    const live = h.obstacles().map((o, i) => {
      if (o.kind !== "box") throw Error("Unresolved live shape");
      return boxPart("frozen/" + i, [(o.x[0] + o.x[1]) / 2, (o.y[0] + o.y[1]) / 2, (o.z[0] + o.z[1]) / 2],
        [o.x[1] - o.x[0], o.y[1] - o.y[0], o.z[1] - o.z[0]], o.rotDeg, "works-yard");
    });
    const loaded = snapshot(held, [...live, boxPart(cargo, [fx, fy - 2900, 2700], [2000, 2000, 2000], 0, "works-yard")]);
    const slide = (scene: typeof loaded, axis: [number, number, number], length: number) =>
      withModelPacks(scene.modelId, () => checkStraightMove(scene, { kind: "slide", partId: cargo, localAxis: axis, fromMm: 0, toMm: length }, []));
    const out = slide(loaded, [0, -1, 0], 3300);
    if (out.state !== "clear") { this.refusal = { stage: "aft", state: out.state, contacts: out.contacts.map(c => c.obstacleId) }; return; }
    const down = slide(moved(loaded, cargo, [fx, bed.centre[1], 2700], 0), [0, 0, -1], 1695);
    if (down.state !== "clear" || !down.coverage.some(o => o.id === receiver && o.grade === "exact")) {
      this.refusal = { stage: "lower", state: down.state, contacts: down.contacts.map(c => c.obstacleId) }; return;
    }
    const seq = h.nextOrdinal(match), idReceipt = "mixer/" + a.batch.id;
    const receipt: VerifiedDeliveryReceipt = Object.freeze({ id: idReceipt, basis: "certified", crew: owner, volumeM3: 8,
      batch: a.batch.id, receiver, receiverGapMm: 10, arrivalTick: a.tick, travelMm: a.travelMm, dischargeTick: match.tick,
      seq, cargo, out: out.basis, down: down.basis });
    if (!loader.consume(asWorksMatch(match), a.batch)) return;
    this.refusal = undefined;
    this.arrival = undefined;
    return receipt;
  }

  arrivedTick() { return this.arrival?.tick; }
}
