import assert from "node:assert/strict";
import type { LogEntry, Match } from "../spine/contract";
import {
  createDirectorState,
  DIRECTOR_TIMING,
  directorHoldTicks,
  updateWatchDirector,
} from "../director";

type DirectorMatch = Parameters<typeof updateWatchDirector>[0];
const crews = [
  { id: "amber-1", carrying: false, v: 0 },
  { id: "teal-1", carrying: false, v: 0 },
  { id: "teal-2", carrying: true, v: 0 },
] as unknown as Match["crews"];
const match = (tick: number, log: LogEntry[], roster = crews): DirectorMatch =>
  ({ tick, log, crews: roster } as DirectorMatch);
const call = (tick: number, crew: string, text: string, basis: "certified" | "sampled" | "game-rule" = "game-rule", detail?: unknown): LogEntry =>
  ({ tick, crew, call: { basis, text, detail } });
const blocked = (tick: number, crew: string, obstacle: string): LogEntry =>
  call(tick, crew, `Blocked · ${obstacle}`, "certified", { id: obstacle, state: "blocked" });

function main() {
  assert.equal(directorHoldTicks(1), 120, "ordinary cuts must hold for at least 2 s");
  assert.equal(directorHoldTicks(1, true), 90, "only a compound sub-cut may use 1.5 s");
  assert.equal(DIRECTOR_TIMING.maxDecisionLockTicks, 210, "certified decision locks cap at 3.5 s");
  assert.equal(DIRECTOR_TIMING.sameBlockedPairCooldownTicks, 240, "same blocked pair cools down for 4 s");

  let state = createDirectorState("amber-1", 0, 0);
  let out = updateWatchDirector(match(1, [blocked(1, "teal-1", "rack-post-1")]), state, true);
  assert.equal(out.crewId, "teal-1");
  assert.equal(out.reason, "certified-blocked");
  assert.equal(out.state.holdUntilTick, 151);
  assert.equal(out.state.decisionLockUntilTick, 151);
  state = out.state;

  out = updateWatchDirector(match(100, [blocked(1, "teal-1", "rack-post-1"), blocked(100, "teal-1", "rack-post-1")]), state, true);
  assert.equal(out.crewId, "teal-1", "identical Blocked calls within 4 s coalesce");
  assert.equal(out.reason, undefined);
  state = out.state;
  out = updateWatchDirector(match(241, [
    blocked(1, "teal-1", "rack-post-1"),
    blocked(100, "teal-1", "rack-post-1"),
    blocked(241, "teal-1", "rack-post-1"),
  ]), state, true);
  assert.equal(out.reason, "certified-blocked", "the pair is eligible again after 4 s");
  assert.equal(out.crewId, "teal-1");

  state = createDirectorState("amber-1", 0, 0);
  out = updateWatchDirector(match(1, [
    call(1, "teal-1", "Held at the door · passage not proven"),
    call(1, "teal-2", "60 mm buffer · east rack"),
  ]), state, true);
  assert.equal(out.crewId, "amber-1", "door holds and 60 mm buffers never cut");
  assert.equal(out.reason, undefined);

  state = createDirectorState("amber-1", 0, 0);
  out = updateWatchDirector(match(1, [call(1, "amber-1", "Foam deployed · 30 s")]), state, true);
  assert.equal(out.reason, "foam");
  state = out.state;
  out = updateWatchDirector(match(20, [
    call(1, "amber-1", "Foam deployed · 30 s"),
    call(20, "teal-1", "teal-1 delivered the Beacon", "game-rule", { team: 1, score: 1 }),
  ]), state, true);
  assert.equal(out.crewId, "teal-1", "P1 score events may interrupt P2 holds");
  assert.equal(out.reason, "score");

  state = createDirectorState("amber-1", 0, 0);
  out = updateWatchDirector(match(1, [blocked(1, "amber-1", "rack-post-1")]), state, true);
  state = out.state;
  out = updateWatchDirector(match(30, [
    blocked(1, "amber-1", "rack-post-1"),
    blocked(30, "teal-1", "rack-post-2"),
  ]), state, true);
  assert.equal(out.crewId, "amber-1", "a certified decision cannot be cut mid-lock");
  assert.equal(out.reason, undefined);

  state = createDirectorState("amber-1", 0, 0);
  out = updateWatchDirector(match(300, [], crews), state, true);
  assert.equal(out.crewId, "teal-2", "idle watch follows the Beacon carrier");
  assert.equal(out.reason, "quiet-flow");
  assert.equal(out.state.holdUntilTick, 540);

  state = createDirectorState("amber-1", 300, 1);
  out = updateWatchDirector(match(300, [blocked(100, "teal-1", "old-rack")]), state, true);
  assert.equal(out.crewId, "amber-1", "a new pick can skip old log entries");
  assert.equal(out.reason, undefined);

  const proof: LogEntry = call(5, "amber-1", "Proven boxed in · cannot move 3 m away", "certified");
  const tagOut = {
    tick: 5, crew: "amber-1", tagOut: { victim: "amber-1", by: "teal-1" },
    call: { basis: "game-rule" as const, text: "Boxed In tag-out" },
  };
  state = createDirectorState("teal-1", 0, 0);
  out = updateWatchDirector(match(5, [proof, tagOut]), state, true);
  assert.equal(out.reason, "boxed-in-tagout");
  assert.equal(out.crewId, "amber-1");

  const taggedShot = {
    tick: 6,
    crew: "teal-1",
    shot: { tick: 6, crew: "teal-1", team: 1, from: { x: 0, y: 0, z: 1000 },
      to: { x: 1000, y: 0, z: 1000 }, transmission: 0.61, hit: "amber-1", tagged: true },
  } as unknown as LogEntry;
  const glass = call(6, "teal-1", "Through glass (61 %)", "certified", { transmittance: 0.61 });
  state = createDirectorState("amber-1", 0, 0);
  out = updateWatchDirector(match(6, [taggedShot, glass]), state, true);
  assert.equal(out.reason, "glass-tag");
  assert.equal(out.crewId, "teal-1");

  state = createDirectorState("amber-1", 10, 2);
  const disabled = updateWatchDirector(match(11, [call(10, "teal-1", "Foam deployed · 30 s")]), state, false);
  const reenabled = updateWatchDirector(match(11, [call(10, "teal-1", "Foam deployed · 30 s")]), disabled.state, true);
  assert.equal(reenabled.crewId, "amber-1", "disabled mode consumes events rather than replaying stale cues");
  assert.equal(reenabled.reason, undefined);

  console.log("Director priority, suppression, hold, lock, cooldown, idle-follow and reset checks passed");
}

if(process.argv[2]==="--reel")require("./director-reel");
else main();
