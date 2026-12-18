import assert from "node:assert/strict";
import { buildWorld } from "../world";
import { garage, machine, walker } from "../garage";
import { chair } from "../chair";
import { idle, newMatch } from "../spine/match";
import { roster } from "../spine/bots";
import { checkpoint, digest } from "../spine/history";
import { saveRecord } from "../spine/record";
import { parseReplay, serializeReplay } from "../spine/replay-bounds";
import {
  BENCH_SPEED, BRAKING_DISTANCE, CLASSIC_REPLAY, LEGACY_REPLAY, RAIL_CAP, SURFACES, SURF_REPLAY,
  SURF_VERSION, replayPhysics, surfaceStep,
} from "../physics/surface";
import { classifyYardSurface, lastSurface, readYardSurface, surfaceSnapshot } from "../physics/yard-surface";

const base = { type: "flatbed", surface: "sand" as const, grade: 0, loaded: true, velocity: 0,
  throttle: 1, maxSpeed: 11_000, accel: 5_200 };
const loose = surfaceStep(base);
assert.equal(loose.tractionShare, .1);
assert.equal(loose.rr, .1);
assert.equal(loose.velocity, 0);
assert.equal(loose.regime, "traction");
assert(loose.spin > 0);
assert.equal(surfaceStep({ ...base, grade: .01 }).velocity, 0);
assert(surfaceStep({ ...base, grade: -.01 }).velocity > 0);
assert(surfaceStep({ ...base, loaded: false }).velocity > 0);
assert.equal(surfaceStep({ ...base, surface: "concrete" }).rr, .012);
assert.equal(surfaceStep({ ...base, surface: "mud" }).rr, .20);
assert.equal(surfaceStep({ ...base, type: "excavator", surface: "mud" }).rr, .08);
assert.equal(surfaceStep({ ...base, type: "excavator", surface: "concrete" }).rr, 0);
assert.equal(SURFACES.concrete.rr.bias, .015);
assert.equal(surfaceStep({ ...base, type: "reach", surface: "concrete", grade: .25 }).regime, "grade");
assert.notEqual(surfaceStep({ ...base, type: "reach", surface: "concrete", grade: .25, loaded: false }).regime, "grade");
assert.equal(surfaceStep({ ...base, type: "tender", surface: "concrete", grade: .15 }).regime, "grade");
assert.match(surfaceStep({ ...base, type: "tender" }).basis, /game rule/);
assert.notEqual(surfaceStep({ ...base, surface: "concrete", grade: .151, throttle: -1 }).regime, "grade",
  "reverse projects the signed slope");
assert.equal(surfaceStep({ ...base, type: "rail", rail: true, surface: "concrete", velocity: RAIL_CAP }).velocity, RAIL_CAP);
assert.equal(surfaceStep({ ...base, velocity: 1, throttle: -1 }).velocity, 0);
assert.equal(surfaceStep({ ...base, throttle: 0 }).velocity, 0);

assert.equal(classifyYardSurface({ x: 30_000, y: -23_000, level: "yard" }).surface, "mud");
assert.equal(classifyYardSurface({ x: 30_000, y: -23_000, level: "dock" }).surface, "concrete");
assert.equal(classifyYardSurface({ x: -33_000, y: -25_000, level: "yard" }).surface, "sand");
assert.equal(classifyYardSurface({ x: 0, y: 30_000, level: "yard" }).surface, "gravel");
assert.equal(classifyYardSurface({ x: 0, y: -24_000, level: "yard" }).surface, "compacted");
assert.equal(classifyYardSurface({ x: 35_000, y: -23_000, level: "yard" }).surface, "compacted");

assert.throws(() => replayPhysics(LEGACY_REPLAY, SURF_VERSION), /do not match/);
assert.throws(() => replayPhysics(CLASSIC_REPLAY, SURF_VERSION), /do not match/);
assert.throws(() => replayPhysics(SURF_REPLAY, undefined), /do not match/);
assert.throws(() => replayPhysics("right-of-way/99", SURF_VERSION), /do not match/);
assert.equal(replayPhysics(SURF_REPLAY, SURF_VERSION), SURF_VERSION);
assert.equal(replayPhysics(CLASSIC_REPLAY, undefined), undefined);
assert.equal(replayPhysics(LEGACY_REPLAY, undefined), undefined);

function braking(throttle: number) {
  let velocity = BENCH_SPEED, distance = 0, ticks = 0;
  while (velocity > 0 && ticks < 1_200) {
    velocity = surfaceStep({ ...base, surface: "concrete", velocity, throttle }).velocity;
    distance += velocity / 60;
    ticks++;
  }
  assert.equal(velocity, 0);
  return { ticks, metres: distance / 1_000 };
}
const brakes = { service: braking(0), secondary: braking(-1) };
assert(brakes.service.metres >= BRAKING_DISTANCE.service / 1_000);
assert(brakes.secondary.metres >= BRAKING_DISTANCE.secondary / 1_000);

const model = buildWorld(), probe = roster()[0]!;
probe.pose = { x: 0, y: 26_000, z: 0, h: 90, level: "yard" };
const down = readYardSurface(model, probe, 1);
assert.equal(down.gradeBasis, "derived apron TIN");
assert(Math.abs(down.grade + .025) < 1e-10);
probe.pose.h = 270;
const up = readYardSurface(model, probe, 1);
assert(Math.abs(up.grade - .025) < 1e-10);
assert(down.velocity > up.velocity);
const poseBeforeSnapshot = { ...probe.pose };
const snapshot = surfaceSnapshot(model, probe);
assert.deepEqual(probe.pose, poseBeforeSnapshot, "the HUD surface query is read-only");
assert.equal(snapshot.name, "Loose gravel");
assert.equal(snapshot.gradeBasis, "derived apron TIN");
assert(Math.abs(snapshot.grade - .025) < 1e-10);
assert.equal(snapshot.mu, .35);
assert.equal(snapshot.rr, .10);
const noApronModel = { ...model, modelId: "works-default-ground",
  elements: Object.fromEntries(Object.entries(model.elements).filter(([, element]) => String(element.kind) !== "civil.grading_surface")) };
const worksFallback = surfaceSnapshot(noApronModel, probe);
assert.equal(worksFallback.zone, "yard-default", "other maps do not borrow Crossdock material regions");
assert.equal(worksFallback.surface, "compacted");
assert.equal(worksFallback.grade, 0);
assert.equal(worksFallback.gradeBasis, "flat game datum", "no available Works grade remains an explicit flat datum");

function crews() {
  const [amber, teal] = [roster()[0]!, roster()[4]!];
  amber.human = true;
  teal.human = true;
  amber.def = machine("flatbed");
  amber.pose = { x: -33_000, y: -24_000, z: 0, h: 0, level: "yard" };
  return [amber, teal];
}

async function checkRun(surface: boolean) {
  const options = surface ? { physics: SURF_VERSION } : {};
  const game = await newMatch(5_308, crews(), undefined, undefined, options);
  try {
    game.warmup();
    const crew = game.m.crews[0]!;
    for (let tick = 0; tick < 360; tick++) {
      await game.step({ [crew.id]: { ...idle, throttle: tick < 105 ? 1 : 0 }, [game.m.crews[1]!.id]: idle });
    }
    const record = saveRecord(game.m);
    const serialized = serializeReplay(record);
    const parsed = parseReplay(serialized, record.roster.map((row) => row.id),
      [...garage, walker, chair].map((definition) => definition.type));
    assert.equal(parsed.format, record.format);
    assert.equal(parsed.inputs.length, record.inputs.length);
    assert(parsed.hashes.length > 0, "the short run must include at least one continuation checkpoint");
    const copy = await newMatch(parsed.seed, crews(), undefined, parsed.worker, parsed.options);
    try {
      for (const frame of parsed.inputs) await copy.step(frame, true);
      const actualCheckpoint = copy.m.hashes[0]!, savedCheckpoint = parsed.hashes[0]!;
      assert.equal(actualCheckpoint.tick, savedCheckpoint.tick);
      assert.equal(actualCheckpoint.sha, savedCheckpoint.sha);
      assert.equal(actualCheckpoint.continuation, savedCheckpoint.continuation,
        "fresh replay reproduces a saved checkpoint");
      assert.equal(checkpoint(copy.m).continuation, parsed.final.continuation);
      assert.equal(serializeReplay(saveRecord(copy.m)), serialized, "parse → replay → serialize is byte-exact");
    } finally {
      copy.close();
    }
    if (surface) {
      assert.equal(record.format, SURF_REPLAY);
      assert.equal(record.options.physics, SURF_VERSION);
      const withPhysics = checkpoint(game.m).continuation;
      const physics = game.m.state.options.physics;
      delete game.m.state.options.physics;
      const withoutPhysics = checkpoint(game.m).continuation;
      game.m.state.options.physics = physics;
      assert.notEqual(withoutPhysics, withPhysics, "movement version is included in the continuation hash");
      assert.equal(lastSurface(crew)?.surface, "sand");
    } else {
      assert.equal(record.format, CLASSIC_REPLAY);
      assert.equal("physics" in record.options, false, "Classic keeps the legacy movement contract");
    }
    return { format: record.format, pose: crew.pose, hash: checkpoint(game.m), events: digest(game.m.log) };
  } finally {
    game.close();
  }
}

(async () => {
  const classic = await checkRun(false), surface = await checkRun(true);
  assert.notDeepEqual(classic.pose, surface.pose, "explicit movement rules change the same controls on the yard");
  console.log(JSON.stringify({ loose, brakes, railCapMmPerS: RAIL_CAP,
    gradeTIN: { down: down.grade, up: up.grade }, classic, surface }, null, 2));
})().catch((error) => { console.error(error); process.exitCode = 1; });
