import assert from "node:assert/strict";
import {newMatch, idle} from "../spine/match";
import {Button} from "../spine/contract";
import {startingGrid} from "../seats";
import {chair, CHAIR_CLEAR_FLOOR_MM, CHAIR_FOOTPRINT_MM} from "../chair";
import {walker} from "../garage";
import {scissorFit} from "../works/mech/toys/scissor";
import {readBox} from "../works/mech/toys/solids";

const failures: string[] = [];
const check = (ok: boolean, message: string) => { if (!ok) failures.push(message); };
async function main() {
  const {crews, ids} = startingGrid(["chair"], "works");
  const chairId = ids[0]!;
  const game = await newMatch(5308, crews, undefined, undefined, {map: "works", district: "zone-crane-yard"});
try {
  const {m} = game;
  const c = m.crews.find(crew => crew.id === chairId)!;
  const platformId = "d10-scissor-platform", lowerGateId = "d10-scissor-gate-yard", upperGateId = "d10-scissor-gate-mezz";
  const platform = readBox(m.model, platformId);
  const occupiedFit = scissorFit(m.model, CHAIR_FOOTPRINT_MM.width, CHAIR_FOOTPRINT_MM.length);
  const conservativeClearanceFit = scissorFit(m.model, CHAIR_CLEAR_FLOOR_MM.width, CHAIR_CLEAR_FLOOR_MM.length);
  const lowerGate = readBox(m.model, lowerGateId);
  const upperGate = readBox(m.model, upperGateId);
  const start = {...c.pose};
  const targetAxleY = platform.centre[1] + CHAIR_FOOTPRINT_MM.axleToCentreX;
  const upperExitY = upperGate.centre[1] + upperGate.size[1] / 2 + 3300;
  const tick = async (input = idle) => game.step({[chairId]: {...idle, ...input}});
  let lastUseTick = -30;

  // Match the UI's keyboard shortcuts: K sends Use/d10-scissor-gate and J
  // sends Use/d10-scissor-platform. Keep the actions on the real match path.
  const useKey = async (key: "KeyK" | "KeyJ") => {
    while (m.tick - lastUseTick < 30) await tick();
    lastUseTick = m.tick;
    return tick({buttons: Button.Use, action: {elementId: key === "KeyK" ? "d10-scissor-gate" : platformId}});
  };
  async function moveAlongY(targetY: number, maxTicks = 650) {
    const direction = Math.sign(targetY - c.pose.y);
    if (!direction) return {fromY: c.pose.y, toY: c.pose.y, ticks: 0, stopped: c.v === 0};
    const maxSpeed = direction > 0 ? c.def.maxSpeed : c.def.maxSpeed * 0.45;
    const brakingMm = maxSpeed * maxSpeed / (2 * c.def.accel) + 40;
    const fromY = c.pose.y;
    let ticks = 0, stalledTicks = 0, previousY = c.pose.y;
    while (direction * (targetY - c.pose.y) > brakingMm && ticks < maxTicks) {
      await tick({throttle: direction, steer: 0});
      ticks++;
      stalledTicks = Math.abs(c.pose.y - previousY) < 1e-6 && Math.abs(c.v) <= 0.1 ? stalledTicks + 1 : 0;
      previousY = c.pose.y;
      if (stalledTicks >= 8) break;
    }
    while (Math.abs(c.v) > 0.1 && ticks < maxTicks) {
      await tick();
      ticks++;
    }
    return {fromY, toY: c.pose.y, ticks, stopped: Math.abs(c.v) <= 0.1, stalled: stalledTicks >= 8};
  }
  async function requestStop(target: number, probeTransit = false, maxTicks = 180) {
    let ticks = 0;
    let transitProbe: null | {input: {throttle: number; steer: number}; before: {x: number; y: number; h: number; v: number}; after: {x: number; y: number; h: number; v: number}; drivingLocked: boolean} = null;
    const start = m.mech.get(platformId)?.value ?? 0;
    if (probeTransit && start !== target) {
      while ((m.mech.get(platformId)?.value ?? start) === start && ticks < 12) { await tick(); ticks++; }
      const value = m.mech.get(platformId)?.value ?? start;
      if (value !== start && value !== target) {
        const before = {x: c.pose.x, y: c.pose.y, h: c.pose.h, v: c.v};
        const input = {throttle: 1, steer: 1};
        await tick(input);
        ticks++;
        const after = {x: c.pose.x, y: c.pose.y, h: c.pose.h, v: c.v};
        transitProbe = {input, before, after,
          drivingLocked: before.x === after.x && before.y === after.y && before.h === after.h && after.v === 0};
      }
    }
    while (m.mech.get(platformId)?.value !== target && ticks < maxTicks) {
      await tick();
      ticks++;
    }
    return {target, value: m.mech.get(platformId)?.value ?? null, ticks, transitProbe};
  }
  const lastCall = () => m.log.slice().reverse().find(row => row.crew === chairId && row.call)?.call ?? null;

  game.warmup();
  check(c.def.type === chair.type, `default access spawn should assign the chair, got ${c.def.type}`);
  check(c.def.cab === 1280, `chair seated sightline must be 1,280 mm, got ${c.def.cab}`);
  check(c.def.maxSpeed === walker.maxSpeed, `chair speed ${c.def.maxSpeed} must match walker speed ${walker.maxSpeed}`);
  check(occupiedFit.fit, `the exact 680 × 1,025 mm avatar chair bounds must fit the lift: ${JSON.stringify(occupiedFit)}`);
  check(conservativeClearanceFit.fit, `the separate 760 × 1,220 mm clear-floor clearance test must fit the lift: ${JSON.stringify(conservativeClearanceFit)}`);
  check(Math.hypot(c.pose.x - (-284000), c.pose.y - 166400) < 1, `unexpected Crane Yard access spawn ${c.pose.x},${c.pose.y}`);
  const spawnEvidence = {pose: start, district: m.state.worksMap?.district, map: m.state.options.map};

  await useKey("KeyK");
  const lowerOpened = m.mech.get(lowerGateId)?.value === 1;
  check(lowerOpened, `K should open the lower gate; ${lastCall()?.text ?? "no call"}`);
  const board = await moveAlongY(targetAxleY);
  const boardFit = Math.abs(c.pose.x - platform.centre[0]) < (platform.size[0] - CHAIR_FOOTPRINT_MM.width) / 2 &&
    Math.abs(c.pose.y - targetAxleY) < (platform.size[1] - CHAIR_FOOTPRINT_MM.length) / 2;
  check(board.stopped && boardFit, `motion inputs did not board the stopped lift: ${JSON.stringify({board, pose: c.pose, platform: platform.centre})}`);
  const boardedPose = {...c.pose};
  await useKey("KeyK");
  const lowerClosed = m.mech.get(lowerGateId)?.value === 0;
  check(lowerClosed, `K should close the lower gate before the lift moves; ${lastCall()?.text ?? "no call"}`);

  // Keep the actual boarding offset attached throughout the ride; the rider
  // need not occupy the deck's centre.
  const upwardRiderOffset = {x: boardedPose.x - platform.centre[0], y: boardedPose.y - platform.centre[1]};
  await useKey("KeyJ");
  const up = await requestStop(3200, boardFit);
  check(up.value === 3200, `J should raise the platform to 3200 mm: ${JSON.stringify({...up, call: lastCall()?.text})}`);
  if (boardFit) check(up.transitProbe?.drivingLocked === true, `lateral driving must be locked while the rider travels: ${JSON.stringify(up.transitProbe)}`);
  const hostRiderPoseTop = game.yard?.riderPose(upwardRiderOffset.x, upwardRiderOffset.y, CHAIR_FOOTPRINT_MM.width, CHAIR_FOOTPRINT_MM.length) ?? null;
  const topPoseMatchesHost = !!hostRiderPoseTop && c.pose.x === hostRiderPoseTop.position[0] &&
    c.pose.y === hostRiderPoseTop.position[1] && c.pose.z === hostRiderPoseTop.position[2];
  const rideAtTop = {
    testable: boardFit,
    preRidePose: boardedPose,
    riderOffsetMm: upwardRiderOffset,
    platformMm: m.mech.get(platformId)?.value ?? null,
    crewPose: {...c.pose},
    hostRiderPose: hostRiderPoseTop,
    matchesHostPose: topPoseMatchesHost,
  };
  const riderAtTop = boardFit && rideAtTop.platformMm === 3200 && topPoseMatchesHost;
  if (boardFit) check(riderAtTop, `a boarded chair must follow the accepted lift to the upper stop: ${JSON.stringify(rideAtTop)}`);

  await useKey("KeyK");
  const upperOpened = m.mech.get(upperGateId)?.value === 1;
  check(upperOpened, `K should open the upper landing gate at the top stop; ${lastCall()?.text ?? "no call"}`);
  const walkOffTop = upperOpened && riderAtTop
    ? {attempted: true, movement: await moveAlongY(upperExitY)}
    : {attempted: false, reason: !upperOpened ? "upper gate did not open" : "chair was not riding at the upper stop"};
  const topLanding = {pose: {...c.pose}, targetY: upperExitY, ...walkOffTop};
  const walkedOffTop = walkOffTop.attempted && "movement" in walkOffTop && walkOffTop.movement.stopped &&
    c.pose.y > boardedPose.y + 1000 && Math.abs(c.pose.z - 3200) <= 1;
  if (walkOffTop.attempted) check(walkedOffTop, `chair should walk off onto the actual upper landing: ${JSON.stringify(topLanding)}`);

  // Return to the platform before lowering, so the same rider is tested in
  // both directions. Reverse motion uses the game referee's real input path.
  const returnToPlatform = riderAtTop
    ? {attempted: true, movement: await moveAlongY(targetAxleY)}
    : {attempted: false, reason: "chair did not board and ride to the upper stop"};
  const reboarded = returnToPlatform.attempted && "movement" in returnToPlatform && returnToPlatform.movement.stopped &&
    Math.abs(c.pose.y - targetAxleY) < (platform.size[1] - CHAIR_FOOTPRINT_MM.length) / 2 && Math.abs(c.pose.z - 3200) <= 1;
  if (returnToPlatform.attempted) check(reboarded, `chair could not return to the upper lift platform: ${JSON.stringify({returnToPlatform, pose: c.pose})}`);
  await useKey("KeyK");
  const upperClosed = m.mech.get(upperGateId)?.value === 0;
  check(upperClosed, `K should close the upper gate before lowering; ${lastCall()?.text ?? "no call"}`);
  const loweredRiderStartPose = {...c.pose};
  const downwardRiderOffset = {x: loweredRiderStartPose.x - platform.centre[0], y: loweredRiderStartPose.y - platform.centre[1]};
  await useKey("KeyJ");
  const down = await requestStop(0, reboarded);
  check(down.value === 0, `J should lower the platform with its rider: ${JSON.stringify({...down, call: lastCall()?.text})}`);
  if (reboarded) check(down.transitProbe?.drivingLocked === true, `lateral driving must stay locked while the rider returns: ${JSON.stringify(down.transitProbe)}`);
  const hostRiderPoseBottom = game.yard?.riderPose(downwardRiderOffset.x, downwardRiderOffset.y, CHAIR_FOOTPRINT_MM.width, CHAIR_FOOTPRINT_MM.length) ?? null;
  const bottomPoseMatchesHost = !!hostRiderPoseBottom && c.pose.x === hostRiderPoseBottom.position[0] &&
    c.pose.y === hostRiderPoseBottom.position[1] && c.pose.z === hostRiderPoseBottom.position[2];
  const rideAtBottom = {preRidePose: loweredRiderStartPose, riderOffsetMm: downwardRiderOffset,
    platformMm: m.mech.get(platformId)?.value ?? null, crewPose: {...c.pose}, hostRiderPose: hostRiderPoseBottom, matchesHostPose: bottomPoseMatchesHost};
  if (reboarded) check(bottomPoseMatchesHost, `a boarded chair must return to the host's yard rider pose: ${JSON.stringify(rideAtBottom)}`);

  await useKey("KeyK");
  const lowerReopened = m.mech.get(lowerGateId)?.value === 1;
  const walkOffBottom = lowerReopened && reboarded
    ? {attempted: true, movement: await moveAlongY(start.y)}
    : {attempted: false, reason: !lowerReopened ? "lower gate did not open" : "chair did not return to the lower lift platform"};
  const finalPose = {...c.pose};
  const walkedOffBottom = walkOffBottom.attempted && "movement" in walkOffBottom && walkOffBottom.movement.stopped &&
    Math.abs(c.pose.y - start.y) < 200 && Math.abs(c.pose.z) <= 1;
  if (walkOffBottom.attempted) check(walkedOffBottom,
    `chair should walk off the lower platform to its access approach: ${JSON.stringify({walkOffBottom, finalPose, lowerReopened})}`);

  const evidence = {
    status: failures.length ? "failed" : "passed",
    spawn: spawnEvidence,
    chair: {footprintMm: {width: CHAIR_FOOTPRINT_MM.width, length: CHAIR_FOOTPRINT_MM.length}, cabMm: c.def.cab,
      speedMmPerSecond: c.def.maxSpeed, walkerSpeedMmPerSecond: walker.maxSpeed},
    lift: {centerMm: platform.centre, sizeMm: platform.size, occupiedFit, conservativeClearanceFit,
      lowerGateCenterMm: lowerGate.centre, upperGateCenterMm: upperGate.centre},
    keys: {K: "Use/d10-scissor-gate", J: "Use/d10-scissor-platform"},
    board: {opened: lowerOpened, movement: board, fit: boardFit, pose: boardedPose, gateClosed: lowerClosed},
    rideAtTop,
    upperGateOpened: upperOpened,
    walkOffTop: topLanding,
    returnToPlatform: {movement: returnToPlatform, reboarded},
    rideAtBottom,
    walkOffBottom: {opened: lowerReopened, movement: walkOffBottom, pose: finalPose},
    liftCalls: m.log.filter(row => row.crew === chairId && row.call && /Works scissor|Lift/.test(row.call.text))
      .map(row => ({tick: row.tick, basis: row.call!.basis, text: row.call!.text})),
    motionCalls: m.log.filter(row => row.crew === chairId && row.call && /Blocked|Not proven|60 mm buffer/.test(row.call.text))
      .map(row => ({tick: row.tick, basis: row.call!.basis, text: row.call!.text, detail: row.call!.detail})).slice(-8),
    failures,
  };
  console.log(JSON.stringify(evidence, null, 2));
  assert.deepEqual(failures, []);
} finally {
  game.close();
}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
