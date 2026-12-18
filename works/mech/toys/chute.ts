import type { Command, ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import { checkStraightMove, checkTurnMove, type MoveAnswer, type TurnMoveAnswer } from "../../../../../moves-answer/packages/bim-lint/src/moves";
import type { PathObstacle } from "../../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Call, CrewState, LogEntry, Match } from "../../spine/contract";
import type { BeamPoint } from "../door";
import { boxSight, obstacle, readBox, type LiveBox } from "./solids";
import { ToyRig, type Proposal, type ToyControl, type ToyJoint } from "./rig";
import type { ToyVerdict } from "./movers";
import { boxPart, localScene, moved, type XYZ } from "./parts";

const TURN_REF = "bim-lint/src/moves.ts:425";
const SLIDE_REF = "bim-lint/src/moves.ts:291";

/** Dimensions and paths copied from Eleven Yards №192, in the yard's native millimetres. */
export const ELEVEN_YARDS_CHUTE = Object.freeze({
  booster: Object.freeze({ centre: [1700, 0, 900] as XYZ, size: [2800, 2400, 350] as XYZ,
    localPivot: [-1400, 0, 0] as XYZ, localAxis: [0, -1, 0] as XYZ, fromDeg: -8, toDeg: 100 }),
  chute: Object.freeze({ length: 1800, width: 600, height: 300, z: 1950, aftX: 500, stroke: 750,
    deployedCentre: [1400, 0, 1950] as XYZ, stowedCentre: [-1150, 0, 1950] as XYZ,
    yawPivot: [-900, 0, 0] as XYZ, yawAxis: [0, 0, 1] as XYZ }),
  keeperWindowX: [-1190, -1110] as const,
});

export interface ChutePartIds {
  readonly booster: string;
  readonly boosterChute: string;
  readonly carrier: string;
  readonly fenders: string;
  readonly step: string;
  readonly ladder: string;
  readonly hopper: string;
  readonly rearLip: string;
  readonly lowerBooster: string;
  readonly keeper: string;
}

export interface ElevenYardsChuteParts {
  readonly ids: ChutePartIds;
  /** Separate booster + either the deployed or travel-stowed rigid chute envelope. */
  boosterCommands(mode: "out" | "stowed"): readonly Command[];
  /** The independent carrier, declared stationary envelopes and model keeper receiver. */
  readonly dockingCommands: readonly Command[];
}

/** Materialize the toy's moving and fixed boxes as ordinary exact model parts. */
export function elevenYardsChuteParts(prefix = "as6-eleven-yards", originMm: readonly [number,number] = [0,0], levelId = "yard"): ElevenYardsChuteParts {
  const ids: ChutePartIds = {
    booster: `${prefix}/booster`, boosterChute: `${prefix}/booster-chute`, carrier: `${prefix}/chute-carrier`,
    fenders: `${prefix}/fenders`, step: `${prefix}/service-step`, ladder: `${prefix}/ladder`,
    hopper: `${prefix}/hopper`, rearLip: `${prefix}/rear-lip`, lowerBooster: `${prefix}/lower-booster`,
    keeper: `${prefix}/keeper-receiver`,
  };
  const part = (id: string, centre: XYZ, size: XYZ) => boxPart(id,
    [centre[0]+originMm[0],centre[1]+originMm[1],centre[2]],size,0,levelId);
  const boosterCommand = part(ids.booster, ELEVEN_YARDS_CHUTE.booster.centre, ELEVEN_YARDS_CHUTE.booster.size);
  const chuteCommand = (mode: "out" | "stowed") => part(ids.boosterChute,
    mode === "out" ? ELEVEN_YARDS_CHUTE.chute.deployedCentre : ELEVEN_YARDS_CHUTE.chute.stowedCentre,
    [ELEVEN_YARDS_CHUTE.chute.length, ELEVEN_YARDS_CHUTE.chute.width, ELEVEN_YARDS_CHUTE.chute.height]);
  const dockingCommands = [
    part(ids.carrier, ELEVEN_YARDS_CHUTE.chute.deployedCentre,
      [ELEVEN_YARDS_CHUTE.chute.length, ELEVEN_YARDS_CHUTE.chute.width, ELEVEN_YARDS_CHUTE.chute.height]),
    // Original six stationary envelopes from Eleven Yards' independent docking graph.
    part(ids.fenders, [-1120, 960, 1300], [3200, 600, 580]),
    part(ids.step, [-490, 1010, 1540], [760, 540, 500]),
    part(ids.ladder, [-650, -1090, 2140], [210, 500, 1960]),
    part(ids.hopper, [-690, 0, 3350], [480, 1020, 840]),
    part(ids.rearLip, [-834, 0, 3852], [320, 1120, 1120]),
    part(ids.lowerBooster, [1690, 0, 700], [2840, 2400, 760]),
    // A receiver beside the rigid envelope: it is modelled, but sits outside the swept volume.
    part(ids.keeper, [-1150, 350, 2150], [80, 40, 60]),
  ];
  return { ids, boosterCommands: mode => [boosterCommand, chuteCommand(mode)], dockingCommands };
}

export function boosterTurnSpec(partId: string) {
  return { kind: "turn" as const, partId, localAxis: ELEVEN_YARDS_CHUTE.booster.localAxis,
    localPivotMm: ELEVEN_YARDS_CHUTE.booster.localPivot, fromDeg: ELEVEN_YARDS_CHUTE.booster.fromDeg,
    toDeg: ELEVEN_YARDS_CHUTE.booster.toDeg };
}

export function chuteYawSpec(partId: string) {
  return { kind: "turn" as const, partId, localAxis: ELEVEN_YARDS_CHUTE.chute.yawAxis,
    localPivotMm: ELEVEN_YARDS_CHUTE.chute.yawPivot, fromDeg: 0, toDeg: 180 };
}

export function chuteSlideSpec(partId: string) {
  return { kind: "slide" as const, partId, localAxis: [1, 0, 0] as XYZ, fromMm: 0,
    toMm: ELEVEN_YARDS_CHUTE.chute.stroke };
}

const BOOSTER_SWEEP_LO: XYZ = [-5000, -3500, -200];
const BOOSTER_SWEEP_HI: XYZ = [5500, 3500, 5000];
const CHUTE_SWEEP_LO: XYZ = [-3500, -3500, -200];
const CHUTE_SWEEP_HI: XYZ = [3500, 3500, 5000];
const boundsAt=(lo:XYZ,hi:XYZ,origin:readonly [number,number])=>[
  [lo[0]+origin[0],lo[1]+origin[1],lo[2]] as XYZ,
  [hi[0]+origin[0],hi[1]+origin[1],hi[2]] as XYZ,
] as const;

/** Re-read the full booster turn against the chute as a model part. */
export function checkBoosterTurn(model: ModelState, partId: string, origin:readonly [number,number]=[0,0]): TurnMoveAnswer {
  const [lo,hi]=boundsAt(BOOSTER_SWEEP_LO,BOOSTER_SWEEP_HI,origin);
  const scene = localScene(model, lo, hi, [partId]);
  return checkTurnMove(scene, boosterTurnSpec(partId), []);
}

/** Re-read the independent carrier yaw against the model's six declared shop envelopes. */
export function checkChuteYaw(model: ModelState, partId: string, origin:readonly [number,number]=[0,0]): TurnMoveAnswer {
  const [lo,hi]=boundsAt(CHUTE_SWEEP_LO,CHUTE_SWEEP_HI,origin);
  const scene = localScene(model, lo, hi, [partId]);
  return checkTurnMove(scene, chuteYawSpec(partId), []);
}

/** Check the drawbar from the accepted 180° pose; +X in the local carrier frame slides aft. */
export function checkChuteSlide(model: ModelState, partId: string, origin:readonly [number,number]=[0,0]): MoveAnswer {
  const [lo,hi]=boundsAt(CHUTE_SWEEP_LO,CHUTE_SWEEP_HI,origin);
  const scene = localScene(model, lo, hi, [partId]);
  return checkStraightMove(scene, chuteSlideSpec(partId), []);
}

/** Exact temporary poses used to join accepted yaw and slide stages without a pose jump. */
export function chuteAtYawEnd(model: ModelState, partId: string, origin:readonly [number,number]=[0,0]): ModelState {
  return moved(model, partId, [origin[0]-400, origin[1], ELEVEN_YARDS_CHUTE.chute.z], 180);
}
export function chuteAtSlideEnd(model: ModelState, partId: string, origin:readonly [number,number]=[0,0]): ModelState {
  const c=ELEVEN_YARDS_CHUTE.chute.stowedCentre;
  return moved(model, partId, [origin[0]+c[0],origin[1]+c[1],c[2]], 180);
}

export interface KeeperCheck {
  readonly state: "seated" | "refused" | "not-proven";
  readonly allowed: boolean;
  readonly centreX: number | null;
  readonly call: Call;
}

/** The pin input is explicit. Alignment is read from the temporary model part, never inferred from a render. */
export function checkKeeper(model: ModelState, ids: Pick<ChutePartIds, "carrier" | "keeper">,
  keeperInput: boolean, origin:readonly [number,number]=[0,0]): KeeperCheck {
  let carrier: ReturnType<typeof readBox>, receiver: ReturnType<typeof readBox>;
  try { carrier = readBox(model, ids.carrier); receiver = readBox(model, ids.keeper); }
  catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { state: "not-proven", allowed: false, centreX: null,
      call: { basis: "game-rule", text: "Not proven · chute or keeper model is unavailable", detail } };
  }
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-7;
  const expectedReceiver = near(receiver.centre[0]-origin[0], -1150) && near(receiver.centre[1]-origin[1], 350) && near(receiver.centre[2], 2150) &&
    near(receiver.yaw, 0) && receiver.size.every((v, i) => near(v, [80, 40, 60][i]!));
  const expectedCarrier = near(carrier.size[0], 1800) && near(carrier.size[1], 600) && near(carrier.size[2], 300) &&
    near(carrier.tilt, 0) && near(carrier.yaw, 180);
  if (!expectedReceiver || !expectedCarrier) {
    return { state: "not-proven", allowed: false, centreX: carrier.centre[0],
      call: { basis: "game-rule", text: "Not proven · chute or keeper model changed", detail: {
        keeperInput, expectedReceiver, expectedCarrier, receiver, carrier,
      } } };
  }
  const localX=carrier.centre[0]-origin[0], localY=carrier.centre[1]-origin[1];
  const aligned = localX >= ELEVEN_YARDS_CHUTE.keeperWindowX[0] &&
    localX <= ELEVEN_YARDS_CHUTE.keeperWindowX[1] &&
    near(localY, 0) && near(carrier.centre[2], ELEVEN_YARDS_CHUTE.chute.z);
  const allowed = keeperInput === true && aligned;
  const state = allowed ? "seated" : "refused";
  const text = allowed ? "Keeper seated in the model travel receiver" : !keeperInput
    ? "Refused · simulated keeper pin not seated"
    : "Refused · chute outside the model travel receiver";
  return { state, allowed, centreX: carrier.centre[0],
    call: { basis: "game-rule", text, detail: { keeperInput, aligned, receiver, carrier } } };
}

/** The continuous angle returned by the checker already uses the horizontal reference. */
export function firstBoosterContact(answer: TurnMoveAnswer): { loHorizontalDeg: number; hiHorizontalDeg: number; obstacleId: string } | null {
  const hit = answer.contacts[0], bracket = answer.firstContactDeg;
  if (!hit || !bracket) return null;
  return { loHorizontalDeg: bracket.loDeg, hiHorizontalDeg: bracket.hiDeg, obstacleId: hit.obstacleId };
}

export const CHUTE_CHECK_REFS = Object.freeze({ turn: TURN_REF, slide: SLIDE_REF });

export interface ChutePose { readonly yawDeg: number; readonly slideMm: number }

// A posed projection belongs to one immutable local model. Retain the finite
// actuator poses so the native checker can reuse those exact snapshots.
const poses=new WeakMap<ModelState,Map<string,ModelState>>();
const RAD = Math.PI / 180, ANGLE_STEP = 5, SLIDE_STEP = 75, EPS = 1e-8;
const chuteCentre = ({ yawDeg, slideMm }: ChutePose, origin:readonly [number,number]=[0,0]): XYZ => {
  const yaw = yawDeg * RAD;
  return [origin[0]+ELEVEN_YARDS_CHUTE.chute.aftX - slideMm + ELEVEN_YARDS_CHUTE.chute.length / 2 * Math.cos(yaw),
    origin[1]+ELEVEN_YARDS_CHUTE.chute.length / 2 * Math.sin(yaw), ELEVEN_YARDS_CHUTE.chute.z];
};

function sameBoxPose(a: LiveBox, b: LiveBox): boolean {
  return a.centre.every((v, i) => Math.abs(v - b.centre[i]!) <= EPS) &&
    a.size.every((v, i) => Math.abs(v - b.size[i]!) <= EPS) && Math.abs(a.yaw - b.yaw) <= EPS && Math.abs(a.tilt - b.tilt) <= EPS;
}

/**
 * A scheduled driver for the independent chute rig. Each proposal covers one 5° yaw or
 * 75 mm slide interval, so ToyRig publishes only a Move-Clear endpoint. All crews are added
 * by ToyRig.advance; this controller never builds a second copy of the held-machine scene.
 */
export class ElevenYardsChuteControl implements ToyControl {
  readonly id: string;
  private yawDeg = 0;
  private slideMm = 0;
  private targetYawDeg = 0;
  private targetSlideMm = 0;
  private requested = false;
  private initialized = false;
  private authored?: LiveBox;
  private invalid?: string;
  private lastCall?: Call;

  constructor(readonly carrierId: string, rigId = "eleven-yards-chute", readonly originMm:readonly [number,number]=[0,0]) { this.id = rigId; }

  get pose(): ChutePose { return { yawDeg: this.yawDeg, slideMm: this.slideMm }; }

  requestStow(): void {
    this.targetYawDeg = 180; this.targetSlideMm = ELEVEN_YARDS_CHUTE.chute.stroke;
    this.requested = true; this.lastCall = undefined;
  }

  requestDeploy(): void {
    this.targetYawDeg = 0; this.targetSlideMm = 0;
    this.requested = true; this.lastCall = undefined;
  }

  onModelChange(m: Match): void {
    this.invalid = undefined;
    this.observeModel(m.model);
    if (!this.invalid) {
      const [lo,hi]=boundsAt(CHUTE_SWEEP_LO,CHUTE_SWEEP_HI,this.originMm);
      localScene(m.model,lo,hi,[this.carrierId]);
      this.publish(m);
    }
  }

  /** One reversible path coordinate keyed by the carrier part. 0→1 is the yaw, 1→2 the slide. */
  private publish(m: Match) {
    const value = this.yawDeg / 180 + this.slideMm / ELEVEN_YARDS_CHUTE.chute.stroke;
    const target = this.requested ? (this.targetYawDeg === 180 ? 2 : 0) : value;
    const joints: Map<string,ToyJoint> = m.mech;
    joints.set(this.carrierId, { kind:"toy-dock",elementId:this.carrierId,value,target });
    return { elementId:this.carrierId,value };
  }

  keeper(m: Match, keeperId: string, pin: boolean): KeeperCheck {
    this.ensure(m.model);
    if (this.invalid) return { state:"not-proven",allowed:false,centreX:null,
      call:{ basis:"game-rule",text:"Keeper unavailable · " + this.invalid } };
    return checkKeeper(this.posed(m.model), { carrier:this.carrierId,keeper:keeperId },pin,this.originMm);
  }

  private observeModel(model: ModelState): void {
    try {
      const box = readBox(model, this.carrierId);
      if (box.size.some((v, i) => Math.abs(v - [1800, 600, 300][i]!) > EPS) || box.tilt !== 0) {
        this.invalid = "chute envelope changed"; return;
      }
      if (!this.initialized) {
        const pose = this.decode(box);
        if (!pose) { this.invalid = "chute placement is outside the declared yaw/slide path"; return; }
        this.yawDeg = pose.yawDeg; this.slideMm = pose.slideMm; this.authored = box; this.initialized = true;
      } else if (this.authored && !sameBoxPose(box, this.authored)) {
        // The runtime pose is private accepted state. An external model edit invalidates its source.
        this.invalid = "chute model placement changed";
      }
    } catch (error) {
      this.invalid = error instanceof Error ? error.message : String(error);
    }
  }

  private decode(box: LiveBox): ChutePose | null {
    const yaw = ((box.yaw % 360) + 360) % 360;
    const centre = chuteCentre({ yawDeg: yaw, slideMm: 0 },this.originMm);
    const pivotX = box.centre[0] - this.originMm[0] - ELEVEN_YARDS_CHUTE.chute.length / 2 * Math.cos(yaw * RAD);
    const pivotY = box.centre[1] - this.originMm[1] - ELEVEN_YARDS_CHUTE.chute.length / 2 * Math.sin(yaw * RAD);
    const slide = ELEVEN_YARDS_CHUTE.chute.aftX - pivotX;
    if (Math.abs(box.centre[1] - centre[1]) > EPS || Math.abs(pivotY) > EPS ||
        Math.abs(box.centre[2] - ELEVEN_YARDS_CHUTE.chute.z) > EPS ||
        slide < -EPS || slide > ELEVEN_YARDS_CHUTE.chute.stroke + EPS ||
        (slide > EPS && Math.abs(yaw - 180) > EPS)) return null;
    const normalizedYaw = yaw > 180 && yaw < 360 ? yaw - 360 : yaw;
    if (normalizedYaw < -EPS || normalizedYaw > 180 + EPS) return null;
    return { yawDeg: normalizedYaw, slideMm: Math.max(0, Math.min(ELEVEN_YARDS_CHUTE.chute.stroke, slide)) };
  }

  private ensure(model: ModelState): void { if (!this.initialized && !this.invalid) this.observeModel(model); }

  private stage(): "yaw" | "slide" | null {
    const yawPending = Math.abs(this.targetYawDeg - this.yawDeg) > EPS;
    const slidePending = Math.abs(this.targetSlideMm - this.slideMm) > EPS;
    if (!yawPending && !slidePending) return null;
    if (yawPending && slidePending) return this.targetYawDeg > this.yawDeg ? "yaw" : "slide";
    return yawPending ? "yaw" : "slide";
  }

  ready(m: Match): boolean {
    this.ensure(m.model);
    return this.requested && !this.invalid && this.stage() !== null;
  }

  private posed(model: ModelState): ModelState {
    return moved(model, this.carrierId, chuteCentre(this.pose,this.originMm), this.yawDeg);
  }

  propose(m: Match): Proposal {
    this.ensure(m.model);
    if (this.invalid) throw new Error("Chute move is not available: " + this.invalid);
    const stage = this.stage();
    if (!stage || !this.requested) throw new Error("Chute has no requested travel");
    const [lo,hi]=boundsAt(CHUTE_SWEEP_LO,CHUTE_SWEEP_HI,this.originMm);
    // The carrier is always retained. Project the immutable scene before
    // applying its current pose so the static proof survives this tick.
    const base=localScene(m.model,lo,hi,[this.carrierId]);
    let cache=poses.get(base);
    if(!cache){cache=new Map();poses.set(base,cache);}
    const key=JSON.stringify([this.carrierId,this.originMm,this.yawDeg,this.slideMm]);
    const scene=cache.get(key)??this.posed(base);
    if(cache.size<96)cache.set(key,scene);
    const nextYaw = stage === "yaw" ? this.yawDeg + Math.sign(this.targetYawDeg - this.yawDeg) *
      Math.min(ANGLE_STEP, Math.abs(this.targetYawDeg - this.yawDeg)) : this.yawDeg;
    const nextSlide = stage === "slide" ? this.slideMm + Math.sign(this.targetSlideMm - this.slideMm) *
      Math.min(SLIDE_STEP, Math.abs(this.targetSlideMm - this.slideMm)) : this.slideMm;
    const move = stage === "yaw"
      ? { kind: "turn" as const, partId: this.carrierId, localAxis: [0, 0, 1] as XYZ,
        localPivotMm: [-ELEVEN_YARDS_CHUTE.chute.length / 2, 0, 0] as XYZ, fromDeg: 0, toDeg: nextYaw - this.yawDeg }
      : { kind: "straight" as const, mode: "slide" as const, partId: this.carrierId, localAxis: [1, 0, 0] as XYZ,
        fromMm: 0, toMm: nextSlide - this.slideMm };
    const nextPose = { yawDeg: nextYaw, slideMm: nextSlide };
    return {
      scene, move, links: [],
      accept: verdict => this.accept(m, stage, nextPose, verdict),
      hold: verdict => this.hold(m, stage, verdict),
    };
  }

  private accept(m: Match, stage: "yaw" | "slide", pose: ChutePose, verdict: ToyVerdict): readonly LogEntry[] {
    if (!("answer" in verdict) || verdict.state !== "clear") return this.hold(m, stage, verdict);
    this.yawDeg = pose.yawDeg; this.slideMm = pose.slideMm; this.lastCall = undefined;
    const value = stage === "yaw" ? `${this.yawDeg.toFixed(1)}°` : `${this.slideMm.toFixed(0)} mm`;
    return [{ tick: m.tick, mech: this.publish(m), call: { basis: "certified", text: `Chute ${stage} accepted at ${value}`,
      ref: stage === "yaw" ? TURN_REF : SLIDE_REF, detail: verdict.answer } }];
  }

  private hold(m: Match, stage: "yaw" | "slide", verdict: ToyVerdict): readonly LogEntry[] {
    let call: Call;
    if (!("answer" in verdict)) {
      call = { basis: "game-rule", text: `Chute ${stage} refused · ${verdict.reason}`, detail: verdict.detail };
    } else if (verdict.state === "blocked" && verdict.kind === "turn") {
      const answer = verdict.answer as TurnMoveAnswer, hit = answer.contacts[0], bracket = answer.firstContactDeg;
      const knownFirst = !!hit && !!bracket;
      call = { basis: "certified", text: knownFirst
          ? `Chute yaw refused by ${hit.obstacleId} at ${(this.yawDeg + hit.atDeg).toFixed(3)}°`
          : "Chute yaw held · first contact not proven",
        ref: TURN_REF, detail: knownFirst ? { ...hit, firstContactDeg: bracket,
          absoluteYawDeg: this.yawDeg + hit.atDeg } : answer };
    } else if (verdict.state === "blocked" && verdict.kind === "straight") {
      const answer = verdict.answer as MoveAnswer, hit = answer.contacts[0];
      const knownFirst = hit && answer.firstContactMm !== null;
      const absoluteMm = knownFirst ? this.slideMm + Math.sign(this.targetSlideMm - this.slideMm) * answer.firstContactMm! : null;
      call = { basis: "certified", text: knownFirst
          ? `Chute slide refused by ${hit.obstacleId} at ${absoluteMm!.toFixed(1)} mm`
          : "Chute slide held · first contact not proven",
        ref: SLIDE_REF, detail: knownFirst ? { ...hit, firstContactMm: answer.firstContactMm, absoluteSlideMm: absoluteMm } : answer };
    } else {
      call = { basis: "certified", text: `Chute ${stage} held · movement not proven`,
        ref: stage === "yaw" ? TURN_REF : SLIDE_REF, detail: verdict.answer };
    }
    if (this.lastCall?.text === call.text) return [];
    this.lastCall = call;
    return [{ tick: m.tick, call }];
  }

  private liveBox(model: ModelState): LiveBox {
    if (this.invalid) throw new Error(this.invalid);
    const source=readBox(model,this.carrierId);
    return {...source,centre:chuteCentre(this.pose,this.originMm),yaw:this.yawDeg};
  }

  obstaclesFor(m: Match, _crew: CrewState): readonly PathObstacle[] {
    try { return [obstacle(this.liveBox(m.model))]; }
    catch { return [{ id: this.carrierId, kind: "box", x: [this.originMm[0]-2500, this.originMm[0]+2600], y: [this.originMm[1]-2000, this.originMm[1]+2000], z: [1800, 2100], rotDeg: 0, grade: "outer" }]; }
  }

  sight(m: Match, a: BeamPoint, b: BeamPoint): { transmittance: number; call?: Call } {
    try { return boxSight([this.liveBox(m.model)], a, b); }
    catch { return { transmittance: 0, call: { basis: "game-rule", text: "Chute sight held · model envelope unavailable" } }; }
  }

  hud(_m: Match, _crew: CrewState): readonly Call[] {
    return this.invalid ? [{ basis:"game-rule", text:"Chute held · " + this.invalid }] : this.lastCall ? [this.lastCall] : [];
  }
}

export function elevenYardsChuteRig(carrierId: string, rigId?: string, originMm:readonly [number,number]=[0,0]): { control: ElevenYardsChuteControl; rig: ToyRig } {
  const control = new ElevenYardsChuteControl(carrierId, rigId,originMm);
  return { control, rig: ToyRig.controlled(control) };
}
