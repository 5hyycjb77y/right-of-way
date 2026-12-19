import { writeFileSync } from "node:fs";
import { newMatch } from "../spine/match";
import { MODE_OPTIONS } from "../mode-host";
import { startingGrid } from "../seats";
import { survey } from "../prix/course";
import { Race } from "../prix/race";
import { Match as Classic } from "../royale/match";
import { Driven } from "../royale/driven";

type Basis = "certified" | "sampled";
type Logged = { call?: { basis: string; ref?: string } };
const ledger: { mode: string; seed: number; ticks: number; calls: {basis: Basis; ref: string|null}[] }[] = [];
function record(mode: string, seed: number, ticks: number, entries: readonly Logged[]) {
  const calls = entries.flatMap(({ call: c }) => c && (c.basis === "certified" || c.basis === "sampled")
    ? [{basis: c.basis as Basis, ref: c.ref ?? null}] : []);
  ledger.push({mode, seed, ticks, calls});
  console.log(mode, seed, ticks, "ticks;", calls.length, "referee calls");
}

async function main() {
  const cap = 96;
  for (const [i, mode] of MODE_OPTIONS.entries()) {
    const seed = 5308 + i;
    const map = mode.id === "commissioning" || mode.id === "yard-tag" ? "crossdock" : "works";
    const grid = startingGrid(["flatbed","tender"],map);
    const game = await newMatch(seed, grid.crews, undefined, undefined, { map, mode: mode.id, variant: mode.variant });
    try {
      for (let tick = 0; tick < cap; tick++) await game.step();
      record(mode.label, seed, game.m.tick, game.m.log);
    } finally { game.close(); }
  }
  const seed = 5314;
  const race = new Race({ seed, human: false, pick: "flatbed", round: 1, items: true }, survey(false));
  for (let i = 0; i < cap && !race.done; i++) { race.step(0); race.sync(); }
  record("Grand Prix", seed, race.tick, race.pitMatch.log);
  // Royale's scores use a different log schema. Only inspect actual Call-shaped log
  // entries: a scoring event is not promoted into an engine proof by this sampler.
  const classic = new Classic(seed), driven = new Driven(seed);
  for (const [mode, match] of [["Royale Classic",classic],["Royale Driven",driven]] as const) {
    let ticks = 0;
    while (ticks < cap && !match.finished) { match.step(); ticks++; }
    record(mode, seed, ticks, match.log.filter((e): e is typeof e & Logged => "call" in e));
  }
  writeFileSync(process.argv[2] ?? "checks/out/ref-lint-sample.json", JSON.stringify(ledger, null, 2) + "\n");
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
