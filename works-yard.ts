// Runtime integration for the BIG-W2B Works machinery. The source modules in
// works/ is read-only; only the host adapter lives in v4.
import { withModelPacks } from "../../moves-answer/packages/bim-kernel/src/packs";
import type { PathObstacle } from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Call, CrewState, Input, LogEntry, Match } from "./spine/contract";
import { emitModeEvent } from "./mode-host";
import { crewBoxes } from "./mech/bodies";
import { ToyBank, ToyRig } from "./works/mech/toys/rig";
import type { Match as WorksMatch } from "./works/spine/contract";
import { fourLeafBay, bayToys } from "./works/mech/toys/bay";
import { LiftBridge } from "./works/mech/toys/bridge";
import { ElevenYardsChuteControl, elevenYardsChuteParts, elevenYardsChuteRig, chuteAtSlideEnd } from "./works/mech/toys/chute";
import { createPick } from "./works-patches/d15";
import { createTransfer } from "./works-patches/d18";
import { createForge } from "./works-patches/d16";
import { MIXER } from "./works/mech/toys/pour";
import { platformAccess } from "./works-patches/platform";
import { ScissorLift } from "./works/mech/toys/scissor";
import { BatchBelt } from "./works/mech/toys/belt";
import { BATCH, BatchLoader, type BatchEvent } from "./works/mech/toys/batch";
import { crossingClock } from "./works-patches/crossing-time";
import { RailCrossing, type CrossingEvent } from "./works/mech/toys/crossing";
import { readRailDatum } from "./works/mech/toys/rail";
import { posedDoorLeaves, type DoorRig } from "./works/mech/door";
import { readBox, obstacle as liveBoxObstacle, type LiveBox } from "./works/mech/toys/solids";
import { asWorksMatch, YardDelivery, type VerifiedDeliveryReceipt } from "./works-patches/yard-delivery";
import design from "./works/works-map.v3.json";


const LEVEL = "works-yard", BRIDGE_ID = "d10-bridge-leaf", PLATFORM_ID = "d10-scissor-platform";
const TOP = 3200, MIXER_ID = "works-mixer", MIXER_STOP = BATCH.mixerStop;
type Stop = "yard" | "mezz";
type MixerStage = "idle" | "preparing" | "charging" | "loaded" | "arrived" | "delivered" | "blocked";

export interface WorksActorPose {
  readonly id: string;
  readonly kind: string;
  /** World millimetres. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Heading around Z, in degrees. */
  readonly h: number;
  readonly sizeMm?: readonly [number, number, number];
  readonly tiltDeg?: number;
  readonly basis: "certified" | "game-rule";
  readonly [key: string]: unknown;
}
export interface WorksYardState {
  readonly mapId: "the-works-v3";
  readonly actors: Record<string, WorksActorPose>;
  readonly recentEvents: readonly Record<string, unknown>[];
  readonly rail: Omit<ReturnType<RailCrossing["state"]>,"angles"> & { angles:number[] };
  readonly bridge: { readonly angleDeg: number; readonly targetDeg: number };
  readonly scissor: { readonly heightMm: number; readonly targetMm: number; readonly lowerGateOpen: boolean; readonly upperGateOpen: boolean };
  readonly mixer: {
    readonly id: "works-mixer";
    ownerId: string | null;
    team: number | null;
    stage: MixerStage;
    beltStage: "lane" | "feed" | null;
    volumeM3: number;
    batchId?: string;
    receipt?: VerifiedDeliveryReceipt;
    refusal?: unknown;
    arrivedTick?: number;
  };
  readonly stats: Record<string, unknown>;
  autoTrainLaunched: boolean;
}

function pointBox(id: string, b: { readonly x: readonly [number, number]; readonly y: readonly [number, number]; readonly z: readonly [number, number]; readonly rotDeg?: number; readonly grade?: string }): WorksActorPose {
  return { id, kind: "box", x: (b.x[0] + b.x[1]) / 2, y: (b.y[0] + b.y[1]) / 2, z: (b.z[0] + b.z[1]) / 2,
    h: b.rotDeg ?? 0, sizeMm: [b.x[1] - b.x[0], b.y[1] - b.y[0], b.z[1] - b.z[0]],
    basis: b.grade === "exact" ? "certified" : "game-rule" };
}
function livePose(b: LiveBox, basis: "certified" | "game-rule" = "certified", kind = "box"): WorksActorPose {
  return { id: b.id, kind, x: b.centre[0], y: b.centre[1], z: b.centre[2], h: b.yaw,
    tiltDeg: b.tilt, sizeMm: b.size, basis };
}
function summaryEvent(e: CrossingEvent | BatchEvent): Record<string, unknown> {
  if ("type" in e) return { type: e.type, ordinal: e.ordinal, tick: e.tick, phase: e.phase, basis: e.basis,
    witnessIds: [...e.witnessIds], ...(e.reason ? { reason: e.reason } : {}) };
  return { kind: e.kind, ordinal: e.ordinal, tick: e.tick, ...( "crew" in e && e.crew ? { crew: e.crew } : {}),
    ...(e.kind === "mixer.loaded" ? { m3: e.m3, receipt: e.receipt } : {}),
    ...(e.kind === "gate.refused" ? { reason: e.reason } : {}), ...(e.kind === "belt.refused" ? { reason: e.reason, witness: e.witness } : {}) };
}
function peekOrdinal(m: Match): number {
  const value = m.state.eventOrdinal, modeValue = m.modeState.ordinal;
  const current = Number.isSafeInteger(value) && value >= 0 ? value : Number.isSafeInteger(modeValue) ? modeValue : 0;
  return current + 1;
}

/** Source drivers are wrapped so their complete Moves calls run inside the model's pack scope. */
class PackedWorksRig extends ToyRig {
  constructor(private readonly source: ToyRig) { super(source.driver); }
  override advance(m: WorksMatch): readonly LogEntry[] {
    return withModelPacks(m.model.modelId, () => this.source.advance(m));
  }
}

export interface WorksYard {
  readonly state: WorksYardState;
  /** Advance the bank and mixer receipt clock; ordered log entries are appended here. */
  advance(): void;
  action(c: CrewState, input: Input): void;
  /** Moving Works equipment plus the non-player mixer; roads own static model solids. */
  obstacles(): readonly PathObstacle[];
  /** The mixer actor is remote controlled while charging; player crews remain driveable. */
  canDrive(c: CrewState): boolean;
  access(c:CrewState,obstacles:PathObstacle[]):PathObstacle[];
  stats(): Record<string, unknown>;
  readonly bank: ToyBank;
  readonly crossing: RailCrossing;
  readonly bridge: LiftBridge;
  readonly lift: ScissorLift;
  readonly belt: BatchBelt;
  readonly crane: ReturnType<typeof createForge>;
  readonly transfer:ReturnType<typeof createTransfer>;
  readonly pick: ReturnType<typeof createPick>;
  readonly riderPose: (localX: number, localY: number, widthMm: number, lengthMm: number) => ReturnType<ScissorLift["riderPose"]>;
}

/**
 * Install all eight Works drivers on the already seeded model. `busy` is kept
 * for the agreed host boundary; the six-rig benchmark uses createLoadYard.
 */
export function createWorksYard(m: Match, busy = false): WorksYard {
  if (busy) throw new Error("Use createLoadYard for the six-busy Works profile");
  if (m.model.elements[LEVEL]?.kind !== "level") throw new Error("Works yard needs the seeded Works model");
  const ids = [BRIDGE_ID, PLATFORM_ID, "d13-shunter", BATCH.inlet, "forge-trunnion", "d14-forge-receiver"];
  const missing = ids.filter(id => m.model.elements[id]?.kind !== "part");
  if (missing.length) throw new Error("Seed the Works live machinery first: " + missing.join(", "));

  const eventList: (CrossingEvent | BatchEvent)[] = [];
  const emit = (event: CrossingEvent | BatchEvent) => {
    eventList.push(event);
    const s = m.state.worksYard as WorksYardState;
    m.state.worksYard = { ...s, recentEvents: [...s.recentEvents, summaryEvent(event)].slice(-64) };
    const basis = "type" in event ? event.basis : "game-rule";
    const text = "type" in event ? `D13 ${event.type}` : event.kind === "mixer.loaded"
      ? `D14 batch loaded · ${event.m3} m³` : event.kind === "gate.refused" ? `D14 gate refused · ${event.reason}` : `D14 belt refused · ${event.reason}`;
    m.log.push({ tick: event.tick, ...( "crew" in event && typeof event.crew === "string" ? { crew: event.crew } : {}),
      call: { basis, text, detail: summaryEvent(event) } });
  };
  const port = {
    nextOrdinal: (_match: WorksMatch) => peekOrdinal(m),
    emit: (event: BatchEvent) => emit(event),
  };

  const bayCenter = (design.slots.foldingBay.centerM as number[]).map(n => n * 1000) as [number, number];
  const bay = fourLeafBay({ id: "works-as6-freestanding-bay", levelId: LEVEL, originMm: bayCenter, heightMm: design.slots.foldingBay.heightM * 1000 });
  const doorRigs = bayToys(bay.rigs);
  const chuteOrigin = BATCH.mixerStop.slice(0, 2) as [number, number];
  const chuteParts = elevenYardsChuteParts("works-as6-mixer-chute", chuteOrigin, LEVEL);
  const chuteRig = elevenYardsChuteRig(chuteParts.ids.carrier, "works-as6-chute", chuteOrigin);
  const keeper = { latched: false };
  m.state.worksWindMps ??= 6; // Game weather preset, m/s. D15 checks it at every move.
  const crane = createForge(m, () => mixerActor), pick = createPick(m);
  const lift = new ScissorLift(), bridge = new LiftBridge();
  const datum = readRailDatum(design);
  const clock=crossingClock(m,datum,emit,()=>peekOrdinal(m));
  const crossing = new RailCrossing(datum, { nextOrdinal: (_match: WorksMatch) => peekOrdinal(m), emit: (_match, event) => clock.event(event), links: () => [] });
  clock.bind(crossing);
  const transfer = createTransfer(m,crossing);
  const belt = new BatchBelt(port);

  const mixerDef = { ...MIXER, cabX: 0 };
  type MixerActor = Omit<CrewState, "team"> & { team: number };
  const mixer = (): MixerActor => ({ id: MIXER_ID, team: 0, zones: ["zone-batch"], def: mixerDef, pose: {
    x: MIXER_STOP[0], y: MIXER_STOP[1], z: 0, h: MIXER_STOP[2], level: LEVEL,
  }, v: 0, steer: 0, mast: 0, holdUntil: 0, pinnedSince: null, carrying: false, human: false });
  const mixerActor = mixer();
  if (m.crews.some(c => c.id === mixerActor.id)) throw new Error("Reserved Works actor id: " + mixerActor.id);
  const shadow = new Proxy(m, { get(target, key, receiver) {
    if (key === "crews") return [...target.crews.filter(c => c.id !== mixerActor.id), mixerActor];
    return Reflect.get(target, key, receiver);
  } }) as Match;
  const dock = (_match: WorksMatch) => {
    const worksMatch = asWorksMatch(shadow);
    const seated = chuteRig.control.keeper(worksMatch, chuteParts.ids.keeper, keeper.latched).allowed;
    return { model: seated ? chuteAtSlideEnd(m.model, chuteParts.ids.carrier, chuteOrigin) : m.model,
      ids: { carrier: chuteParts.ids.carrier, keeper: chuteParts.ids.keeper }, keeperInput: keeper.latched,
      origin: chuteOrigin, moving: chuteRig.control.ready(worksMatch) };
  };
  const loader = new BatchLoader(dock, port);
  const platform = platformAccess(m,lift);
  // The two jobs share a slot and cannot start across one another. Keep
  // the original scheduler's single-proposal and six-busy limits intact.
  const deck=platform.rig;
  class CraneYardSlot extends ToyRig {
    override advance(live:WorksMatch):readonly LogEntry[]{
      if(!pick.gatesClosed)return deck.advance(live);
      withModelPacks(live.model.modelId,()=>pick.advance());
      return [];
    }
  }
  const shared=new CraneYardSlot({...deck.driver,
    ready:live=>pick.gatesClosed||deck.driver.ready(live),
    onModelChange:live=>{deck.driver.onModelChange?.(live);pick.onModelChange()}});
  const rigs = [...doorRigs, chuteRig.rig, crane.rig, lift.rig, bridge.rig, transfer.rig, belt.rig].map(r => r===lift.rig ? shared : new PackedWorksRig(r));
  const bank = new ToyBank(rigs);
  const initial: WorksYardState = {
    mapId: "the-works-v3", actors: {}, recentEvents: [], rail: crossing.state(),
    bridge: { angleDeg: bridge.angle(), targetDeg: 0 }, scissor: { heightMm: lift.heightMm(), targetMm: 0, lowerGateOpen: false, upperGateOpen: false },
    mixer: { id: MIXER_ID, ownerId: null, team: null, stage: "idle", beltStage: null, volumeM3: 0 },
    stats: {}, autoTrainLaunched: false,
  };
  m.state.worksYard = initial;
  const schedule={busyTicks:{} as Record<string,number>,scheduled:{} as Record<string,number>,active:[] as string[]};
  m.state.livingYardScheduler=schedule;
  bank.onModelChange(asWorksMatch(m));
  const delivery = new YardDelivery({ match: shadow, mixer: mixerActor, loader, chute: chuteRig.control,
    chuteIds: chuteParts.ids, chuteOrigin, keeper, obstacles: () => bank.obstaclesFor(asWorksMatch(m), mixerActor), nextOrdinal: () => peekOrdinal(m) });
  const observer: CrewState = { id: "works-yard-observer", team: -1, zones: [], def: { type: "observer", name: "observer", maxSpeed: 0, accel: 0,
    cab: 0, cabX: 0, wheelbase: 1, track: 1, maxSteerDeg: 0, layers: [{ id: "observer", x: [0, 1], y: [0, 1], z: [0, 1] }] },
    pose: { x: 0, y: 0, z: 0, h: 0, level: LEVEL }, v: 0, steer: 0, mast: 0, holdUntil: 0, pinnedSince: null, carrying: false, human: false };

  function yardState() { return m.state.worksYard as WorksYardState; }
  function setMixer(patch: Partial<WorksYardState["mixer"]>) {
    const s = yardState();
    m.state.worksYard = { ...s, mixer: { ...s.mixer, ...patch } };
  }
  function log(c: CrewState | undefined, text: string, detail?: unknown, basis: Call["basis"] = "game-rule") {
    m.log.push({ tick: m.tick, ...(c ? { crew: c.id } : {}), call: { basis, text, ...(detail === undefined ? {} : { detail }) } });
  }
  function commandDoor(rig: DoorRig, target: number) {
    const jamb = rig.leaves.find(leaf => leaf.linkId === "jambLeaf");
    if (!jamb) return;
    const old = m.mech.get(jamb.elementId);
    rig.target = target;
    m.mech.set(jamb.elementId, { elementId: jamb.elementId, kind: "fold-door", value: old?.value ?? rig.angle, target });
  }
  let frozen:{model:Match["model"];obstacles:PathObstacle[]}|undefined;
  function writeActors() {
    frozen=undefined;
    const actors: Record<string, WorksActorPose> = {};
    const worksMatch = asWorksMatch(m);
    for (const o of bank.obstaclesFor(worksMatch, observer)) if (o.kind === "box") actors[o.id] = pointBox(o.id, o);
    for (const rig of bay.rigs) for (const leaf of posedDoorLeaves(rig)) {
      const a = leaf.pose.deg * Math.PI / 180, cx = (leaf.local.min.x + leaf.local.max.x) / 2, cy = (leaf.local.min.y + leaf.local.max.y) / 2;
      const sx = leaf.local.max.x - leaf.local.min.x, sy = leaf.local.max.y - leaf.local.min.y, sz = leaf.local.max.z - leaf.local.min.z;
      actors[leaf.elementId] = { id: leaf.elementId, kind: "bay-leaf", x: leaf.pose.x + cx * Math.cos(a) - cy * Math.sin(a),
        y: leaf.pose.y + cx * Math.sin(a) + cy * Math.cos(a), z: leaf.base.z + (leaf.local.min.z + leaf.local.max.z) / 2,
        h: leaf.pose.deg, sizeMm: [sx, sy, sz], basis: "certified" };
    }
    const b = readBox(m.model, BRIDGE_ID), angle = bridge.angle(), half = b.size[0] / 2, halfH = b.size[2] / 2, rad = angle * Math.PI / 180;
    actors[BRIDGE_ID] = { id: BRIDGE_ID, kind: "bridge", x: b.centre[0] - half + half * Math.cos(rad) + halfH * Math.sin(rad),
      y: b.centre[1], z: -0 + half * Math.sin(rad) - halfH * Math.cos(rad), h: 0, tiltDeg: angle,
      sizeMm: angle === 90 ? [b.size[2], b.size[1], b.size[0]] : b.size, basis: angle === 0 ? "game-rule" : "certified" };
    const p = readBox(m.model, PLATFORM_ID), liftHeight = lift.heightMm();
    actors[PLATFORM_ID] = { id: PLATFORM_ID, kind: "scissor-platform", x: p.centre[0], y: p.centre[1], z: p.centre[2] + liftHeight,
      h: p.yaw, liftHeightMm: liftHeight, sizeMm: p.size, basis: "game-rule" };

    const chuteObstacles = chuteRig.rig.driver.obstaclesFor(worksMatch, observer);
    for (const o of chuteObstacles) if (o.kind === "box") actors[o.id] = pointBox(o.id, o);
    for (const box of crossing.boxes(worksMatch)) actors[box.id] = livePose(box, "certified", box.id.startsWith("d13-post-") ? "rail-post" : "rail-toy");
    for (const box of belt.boxes(m.model)) actors[box.id] = livePose(box, "certified", "batch-belt");
    for (const o of [...pick.obstacles(),...(m.state.worksTrench?.driveObstacles??[])]) if(o.kind==="box") actors[o.id]=pointBox(o.id,o);
    for (const box of Object.values(pick.state.actors)) actors[box.id]={...box};
    for (const box of transfer.boxes()) actors[box.id] = livePose(box, "certified", "rail-transfer");
    for (const box of crane.boxes()) actors[box.id] = livePose(box, "certified", "forge-crane");
    for (const gateId of ["d10-scissor-gate-yard", "d10-scissor-gate-mezz"]) {
      const q = readBox(m.model, gateId), open = m.mech.get(gateId)?.value === 1;
      actors[gateId] = { ...livePose(q, "game-rule", "scissor-gate"), open };
    }
    const s = yardState(), mixerLayers = mixerActor.def.layers;
    actors[MIXER_ID] = { id: MIXER_ID, kind: "vehicle", x: mixerActor.pose.x, y: mixerActor.pose.y, z: mixerActor.pose.z, h: mixerActor.pose.h,
      basis: "game-rule", ownerId: s.mixer.ownerId, team: s.mixer.team, stage: s.mixer.stage, layers: mixerLayers };
    const scheduler = m.state.livingYardScheduler as { active?: string[] } | undefined;
    m.state.worksYard = { ...s, actors, d18Transfer:transfer.state(),
      rail: clock.project(crossing,actors), bridge: { angleDeg: bridge.angle(), targetDeg: m.mech.get(BRIDGE_ID)?.target ?? 0 },
      scissor: { heightMm: lift.heightMm(), targetMm: m.mech.get(PLATFORM_ID)?.target ?? 0,
        lowerGateOpen: m.mech.get("d10-scissor-gate-yard")?.value === 1,
        upperGateOpen: m.mech.get("d10-scissor-gate-mezz")?.value === 1 },
      stats: { activeRigIds: [...(scheduler?.active ?? [])], registered: bank.rigs.length } };
  }
  function equipmentObstacles(): PathObstacle[] { return [...bank.obstaclesFor(asWorksMatch(m), observer),...clock.obstacles(),...pick.obstacles(),...(m.state.worksTrench?.driveObstacles??[])]; }
  // One live sample per accepted pose, shared by eight serial vehicle
  // sweeps and line of sight. Crew hulls are still recomputed as they move.
  function obstacles(): PathObstacle[] {
    if(frozen?.model===m.model)return frozen.obstacles;
    frozen={model:m.model,obstacles:[...equipmentObstacles(), ...crewBoxes(mixerActor)]};
    return frozen.obstacles;
  }
  function actorById(id: string) { return m.crews.find(c => c.id === id); }

  function beginMixer(owner: CrewState) {
    if (yardState().mixer.stage === "delivered") {
      mixerActor.pose = { ...mixerActor.pose, x: MIXER_STOP[0], y: MIXER_STOP[1], z: 0, h: MIXER_STOP[2], level: LEVEL };
      log(owner, "D14 dispatch returned the mixer to its loading stop · game rule");
    }
    mixerActor.team = owner.team;
    setMixer({ ownerId: owner.id, team: owner.team, stage: "preparing", beltStage: "lane", volumeM3: 0, batchId: undefined, receipt: undefined, refusal: undefined, arrivedTick: undefined });
    keeper.latched = true;
    chuteRig.control.requestStow();
    try { belt.request(asWorksMatch(m), "lane"); }
    catch (error) { setMixer({ stage: "blocked", beltStage: null, refusal: String(error) }); log(owner, "D14 belt held · model alignment unavailable", String(error)); return; }
    log(owner, "Remote D14 dispatch accepted; chute stow and batch feed requested", { actor: MIXER_ID, stop: MIXER_STOP, basis: "game-rule" });
    writeActors();
  }
  function tryLoad() {
    const s = yardState();
    if (s.mixer.stage !== "preparing" || s.mixer.beltStage !== "feed") return;
    const ready = belt.dischargeReady(m.model);
    if (!ready.aligned || belt.rig.driver.ready(asWorksMatch(m))) return;
    const accepted = loader.request(asWorksMatch(shadow), MIXER_ID, BATCH.capacityM3);
    if (accepted) {
      setMixer({ stage: "charging", volumeM3: 0, batchId: undefined });
      log(actorById(s.mixer.ownerId ?? ""), "D14 charge started · full eight cubic metres", { alignment: ready, basis: "game-rule" });
    } else {
      setMixer({ stage: "blocked", refusal: { reason: "D14 loader refused dispatch", alignment: ready } });
      log(actorById(s.mixer.ownerId ?? ""), "D14 loader refused dispatch", { alignment: ready });
    }
  }

  bank.onModelChange(asWorksMatch(m));
  writeActors();
  return {
    get state() { return yardState(); },
    bank, crossing, bridge, lift, belt, crane, pick, transfer,
    riderPose: (localX: number, localY: number, widthMm: number, lengthMm: number) => lift.riderPose(asWorksMatch(m), localX, localY, widthMm, lengthMm),
    obstacles,
    access: platform.obstacles,
    canDrive(c: CrewState) { return !platform.locked(c) && (c.id !== MIXER_ID || loader.driveAllowed(MIXER_ID)) && !crane.heatHolds(c); },
    stats() {
      const scheduler = m.state.livingYardScheduler as { busyTicks?: Record<string, number>; scheduled?: Record<string, number>; active?: string[] } | undefined;
      const counts = (m.state.worksYard as any).rigCounts as Record<string, { accepted: number; held: number }> | undefined;
      const ticks = (m.state.worksYard as any).elapsedTicks ?? 0;
      const worksMatch = asWorksMatch(m);
      const perRig = Object.fromEntries(bank.rigs.map(r => {
        const busyTicks = scheduler?.busyTicks?.[r.id] ?? 0, calls = scheduler?.scheduled?.[r.id] ?? 0, tally = counts?.[r.id] ?? { accepted: 0, held: 0 };
        return [r.id, { busy: r.driver.ready(worksMatch), busyTicks, calls, accepted: tally.accepted, held: tally.held,
          hz: busyTicks ? Number((calls * 60 / busyTicks).toFixed(3)) : 0,
          elapsedHz: ticks ? Number((calls * 60 / ticks).toFixed(3)) : 0 }];
      }));
      return { ticks, installed: bank.rigs.length, active: scheduler?.active?.length ?? 0, contactHz: 20,
        maxConcurrentBusy: 6, perRig };
    },
    action(c: CrewState, input: Input) {
      const id = input.action?.elementId;
      if (!id) return;
      if (["works-ladle","works-forge-power","d16-forge"].includes(id)) { crane.action(c,input); writeActors(); return; }
      if (id === "works-pick") {
        if(lift.rig.driver.ready(asWorksMatch(m)))log(c,"Crane waits for the lift to reach its landing");
        else pick.action(c,input);
        writeActors(); return;
      }
      if(id===PLATFORM_ID&&pick.gatesClosed){log(c,"Lift waits for the tower pick");return}
      if (id === "d18-transfer") { transfer.action(c,input); writeActors(); return; }
      if (id === "works-bay") {
        const open = input.action?.open ?? bay.rigs.every(r => r.angle <= 1e-8);
        for (const r of bay.rigs) commandDoor(r, open ? 88 : 0);
        log(c, open ? "Works bay doors requested open" : "Works bay doors requested closed"); writeActors(); return;
      }
      if (id === "works-train" || id === "d13-rail-crossing") {
        const service = transfer.requestTrain("shuttle");
        if(service.accepted)m.state.worksYard={...yardState(),autoTrainLaunched:true};
        log(c, service.accepted ? "D13 rail shuttle requested" : `D13 rail request held · ${service.reason}`, service); writeActors(); return;
      }
      if (id === BRIDGE_ID) {
        const target = input.action?.raise ?? input.action?.open ?? ((m.mech.get(BRIDGE_ID)?.target ?? 0) === 0);
        bridge.request(asWorksMatch(m), target); log(c, target ? "Works bridge raise requested" : "Works bridge return requested"); writeActors(); return;
      }
      if (id === PLATFORM_ID) {
        const stop: Stop = (input.action?.raise ?? ((m.mech.get(PLATFORM_ID)?.target ?? 0) === 0)) ? "mezz" : "yard";
        const accepted = lift.request(asWorksMatch(m), stop);
        log(c, accepted ? `Works scissor lift requested · ${stop}` : "Works scissor lift held · close both gates"); writeActors(); return;
      }
      if (id === "d10-scissor-gate" || id === "d10-scissor-gate-yard" || id === "d10-scissor-gate-mezz") {
        const stop: Stop = id.endsWith("mezz") || input.action?.slot === 1 ? "mezz" : id.endsWith("yard") ? "yard" : lift.heightMm() === TOP ? "mezz" : "yard";
        const gateId = stop === "yard" ? "d10-scissor-gate-yard" : "d10-scissor-gate-mezz";
        const open = input.action?.open ?? (m.mech.get(gateId)?.value !== 1);
        const accepted = lift.gate(asWorksMatch(m), stop, open);
        log(c, accepted ? `Works scissor ${stop} gate ${open ? "open" : "closed"}` : "Works scissor gate held · wait for landing"); writeActors(); return;
      }
      if (id === "works-belt") {
        const mode = belt.angleDeg === 0 && belt.extensionMm === 0 ? "lane" : belt.angleDeg === 180 ? "feed" : "yard";
        try { belt.request(asWorksMatch(m), mode); log(c, `D14 belt ${mode} requested`, { basis: "game-rule" }); }
        catch (error) { log(c, "D14 belt held · alignment unavailable", String(error)); }
        writeActors(); return;
      }
      if (id === "works-mixer" || id === "d14-mixer" || id === BATCH.inlet) {
        const current = yardState().mixer;
        if (current.stage === "idle" || current.stage === "delivered") { beginMixer(c); return; }
        if (current.stage === "preparing" || current.stage === "charging") {
          log(c, `D14 mixer ${current.stage}`, { ownerId: current.ownerId, volumeM3: loader.volume(MIXER_ID) }); return;
        }
        if (current.stage === "blocked") {
          if (loader.receipt(MIXER_ID)) setMixer({ stage: "loaded", batchId: loader.receipt(MIXER_ID)!.id, volumeM3: 8 });
          else {
            const s = yardState();
            const accepted = belt.dischargeReady(m.model).aligned && loader.request(asWorksMatch(shadow), MIXER_ID, BATCH.capacityM3);
            if (accepted) setMixer({ stage: "charging", refusal: undefined });
            else log(c, "D14 dispatch still held", { refusal: current.refusal, ownerId: current.ownerId });
            return;
          }
        }
        const stage = yardState().mixer.stage;
        if (stage === "loaded") {
          const heat = crane.state().heat;
          if (heat && m.tick < heat.untilTick) {
            log(c, "Forge mixer route held · 2 s heat game rule", heat);
            return;
          }
          const result = delivery.haul(MIXER_ID);
          if (result?.state === "clear") {
            setMixer({ stage: "arrived", arrivedTick: m.tick, volumeM3: 8, refusal: undefined });
            log(actorById(current.ownerId ?? ""), "D14 mixer route accepted · full path checked", result, "certified");
          } else {
            setMixer({ refusal: result?.state === "held" ? result : "Mixer route preconditions unavailable" });
            log(c, "D14 mixer route held", result);
          }
          writeActors(); return;
        }
        if (stage === "arrived") {
          const owner = current.ownerId ?? c.id;
          const receipt = delivery.discharge(MIXER_ID, owner);
          if (!receipt) {
            setMixer({ refusal: delivery.refusal ?? { reason: "wait for a later tick or clear receiver" } });
            log(c, "D14 discharge held · waiting for a later clear receiver check", delivery.refusal);
          } else {
            const event = emitModeEvent(m, { kind: "pour", crew: owner, pourId: receipt.id, volumeM3: 8,
              receipt: JSON.stringify(receipt), basis: "certified" });
            setMixer({ stage: "delivered", receipt, volumeM3: 0, batchId: undefined, beltStage: null, refusal: undefined });
            log(actorById(owner), "D14 full delivery verified · D11 receipt issued", { receipt, scoredBySelectedMode: !!event }, "certified");
          }
          writeActors(); return;
        }
        log(c, "D14 mixer is waiting for its batch receipt", { stage });
      }
    },
    advance() {
      const s0 = yardState();
      if (!s0.autoTrainLaunched && m.tick >= 180 && crossing.state().phase === "idle") {
        const result = transfer.requestTrain("shuttle");
        if (result.accepted) {
          m.state.worksYard = { ...yardState(), autoTrainLaunched: true };
          log(undefined, "Scheduled Works rail shuttle requested · game rule", { tick: m.tick });
        }
      }
      if (yardState().mixer.stage === "charging" && loader.receipt(MIXER_ID)) {
        const receipt = loader.receipt(MIXER_ID)!;
        setMixer({ stage: "loaded", batchId: receipt.id, volumeM3: receipt.totalM3 });
      } else if (yardState().mixer.stage === "charging" && !loader.charging(MIXER_ID)) {
        setMixer({ stage: "blocked", volumeM3: loader.volume(MIXER_ID), refusal: { reason: "D14 charge did not produce a full receipt" } });
      }
      const worksMatch = asWorksMatch(m);
      if (yardState().mixer.stage === "preparing" && yardState().mixer.beltStage === "lane" &&
        !belt.rig.driver.ready(worksMatch) && belt.extensionMm === 4000 && belt.angleDeg === 180) {
        try { belt.request(worksMatch, "feed"); setMixer({ beltStage: "feed" }); }
        catch (error) { setMixer({ stage: "blocked", refusal: String(error) }); }
      }

      if (yardState().mixer.stage === "preparing" && yardState().mixer.beltStage === "feed" && !belt.rig.driver.ready(worksMatch) &&
        belt.dischargeReady(m.model).aligned && !loader.charging(MIXER_ID) && !loader.receipt(MIXER_ID)) tryLoad();
      loader.advance(asWorksMatch(shadow));
      if (yardState().mixer.stage === "charging" && loader.receipt(MIXER_ID)) {
        const receipt = loader.receipt(MIXER_ID)!;
        setMixer({ stage: "loaded", batchId: receipt.id, volumeM3: receipt.totalM3 });
      } else if (yardState().mixer.stage === "charging" && !loader.charging(MIXER_ID)) {
        setMixer({ stage: "blocked", volumeM3: loader.volume(MIXER_ID), refusal: { reason: "D14 charge was interrupted" } });
      }
      clock.advance(crossing);
      schedule.active=bank.rigs.filter(r=>r.driver.ready(worksMatch)).map(r=>r.id);
      for(const id of schedule.active)schedule.busyTicks[id]=(schedule.busyTicks[id]??0)+1;
      const beforePose=new Map(schedule.active.map(id=>[id,rigPose(id)]));
      const logs = bank.preStep(worksMatch);
      if (logs.length) m.log.push(...logs);
      const scheduled=bank.lastScheduledRig?.id;
      if (scheduled) {
        schedule.scheduled[scheduled]=(schedule.scheduled[scheduled]??0)+1;
        const counts = ((yardState() as any).rigCounts ?? {}) as Record<string, { accepted: number; held: number }>;
        const prior = counts[scheduled] ?? { accepted: 0, held: 0 };
        const next = rigPose(scheduled) !== beforePose.get(scheduled) ? { accepted: prior.accepted + 1, held: prior.held } : { accepted: prior.accepted, held: prior.held + 1 };
        const current = yardState();
        m.state.worksYard = { ...current, rigCounts: { ...counts, [scheduled]: next } };
      }
      const current = yardState();
      m.state.worksYard = { ...current, elapsedTicks: ((current as any).elapsedTicks ?? 0) + 1 };
      writeActors();
    },
  } satisfies WorksYard;

  function rigPose(id: string): string {
    if (id.startsWith("bay-door:")) {
      const rig = bay.rigs.find(r => id.endsWith(r.id)); return rig ? JSON.stringify([rig.angle, rig.target, rig.pose]) : "";
    }
    if (id === "works-as6-chute") return JSON.stringify(chuteRig.control.pose);
    if (id === "forge-carrier") return JSON.stringify([crane.x, crane.angle]);
    if (id === "d10-scissor") return JSON.stringify([lift.heightMm(),pick.angleDeg]);
    if (id === "d10-lift-bridge") return String(bridge.angle());
    if (id === "d13-crossing-consist") return JSON.stringify([crossing.state(),transfer.state().stage,transfer.state().checks]);
    if (id === "d14-batch-belt") return JSON.stringify([belt.angleDeg, belt.extensionMm]);
    return "";
  }
}
