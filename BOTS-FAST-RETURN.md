# BOTS-FAST · Right of Way

**Grand Prix met the target. Rolling survival did not.** On 200 held seeds the auto-drive Flatbed finished at a median P5 and the GP field spread fell to 13.22 s. In Rolling the Flatbed reached both late closes every time. It won 109 matches. A win and a surviving crew are different outcomes.

## Demo

Open `Right-of-Way.html` for local solo play. A fresh menu defaults to Fast. **More → Bots → Steady** restores the original pace. A saved choice persists. For a fresh Casual GP on seed 5308, gas alone took the default Flatbed from P1 to P3. Online rooms require the matching page and Worker. No deployment was made.

## Measured before and after

| Metric | 7100–7199 original | 7100–7199 Fast | 7200–7399 original | 7200–7399 Fast |
| --- | ---: | ---: | ---: | ---: |
| GP median place, 8 starters | P1 | P4 | P1 | P5 |
| GP wins | 94/100 | 8/100 | 191/200 | 15/200 |
| GP P1–P8 gap, median | 66.22 s | 15.74 s | 66.50 s | 13.22 s |
| GP P1–P8 gap, 90th percentile | 83.88 s | 27.00 s | 87.10 s | 27.33 s |
| Bot gate misses | 214 | 214 | 432 | 432 |
| Races with a bot miss | 88/100 | 88/100 | 178/200 | 178/200 |
| Rolling alive after close 4 at 229 s | 100/100 | 100/100 | 200/200 | 200/200 |
| Rolling alive after close 5 at 286 s | 100/100 | 100/100 | 200/200 | 200/200 |
| Rolling wins | 61/100 | 47/100 | 138/200 | 109/200 |

Training used 7100–7199 only. The settings were fixed before running 7200–7399. Both runs held gas on the default Flatbed, followed the suggested line or first ticket, and used no manual orders, items or swaps. GP used the first Casual circuit, grid 0 and items on. Each crew had to verify every gate. The gap measures the difference in classified elapsed time including penalties, at 60 ticks per second. Rolling used the live Driven loop and the Flatbed seat for each seed. A close counts only if the match reached that second and the crew survived its zone check.

**Why Rolling missed.** The auto-line driver leaves as soon as a ticket opens. It normally reaches shelter with time to spare. The zone, blocked roads and concrete cause knockouts. Faster opponents can take points without eliminating the driver. Even giving all seven bots the existing Sharp tier left the driver alive at both closes on 100/100 training seeds, with 33 wins. The shipped deal removes Rookie bots and promotes two Steady slots to Sharp, preserving some variation. No new elimination cutoff, change to human controls or change to zone timing was introduced.

## Rules and compatibility

- GP Fast draws a seeded 99–103% driver pace and 98–100% leg multiplier. The earlier 83.5–100% and 80–100% draws compounded. Gate mistakes, braking, rig data and clearance checks are unchanged. In Fast rooms the occupied seats use the solo human multiplier of 1 on both draws. The room adapter routes all controls through the bot hook, so it passes occupied seats explicitly.
- Rolling Fast deals four Steady and four Sharp slots before excluding occupied seats. Occupied seats retain their original skill. Only the resulting crew state enters the existing hash.
- New lobby starts send Fast by default. A host URL with `bots=steady` selects Steady. The Worker validates the choice and stores it in `row-gp/3` with `rules.items` and `rules.bots`, or `row-rolling/2` with `rules.bots`. Legacy starts with no field keep their prior plans. Old GP v1/v2 and Rolling v1 tapes keep their adapters. Solo GP recordings carry the selection in `config.bots`.
- The Worker change is limited to plan creation, validation and retaining assistance metadata for the new versions. No changes to the start barrier, engine, sourced figures, fingerprint, hash, digest or existing net tests.

## Verification

- `zsh checks/all.sh` passed all 23 hashes and all expected lines, including the original 18,158-tick, 203-event Chrome GP, item archives, two GP v1 rooms and assisted GP v2. The provenance check passed 558 pins and 180 geometry contracts. The browser and separate Worker/test TypeScript checks passed.
- Only the generated offline page checksum moved in `checks/expected.sha256`. The clean base reproduced `ac6fbc1a38d5b252b723ad2b864f44ab05008ce84d963ac70be37380da150d3d`. The rebuilt page is `f6e24853f16680d278050f0447086127485ae023e2317dd73d3615238929bdde`. All simulation pins, fixtures and expected lines are intact.
- On all 200 held seeds the clean base, the omitted rule and explicit Steady produced identical benchmark totals and distributions.
- Local Chrome verified the default and saved menu values, URL changes, both GP tape settings and Rolling's starting state. Steady matched the original Rolling hash. Fast differed.
- Two real Chrome clients and local workerd used signature `6a5a2b53d27a5e71` in the existing `checks/net-chrome.mjs` dash. The Fast plan finished 720 ticks with no resync. The unchanged `checks/net.ts` replay in Node `c172a6d4d525fc10` and `checks/net-jsc.ts` in JavaScriptCore `0c04550f1a07d2e8` matched each tick. All three ended at `21c27600d70672122ec9ddc783938bf5774f712eec96e293e407e91fd514be63`.
- The live Rolling check sampled 723 ticks, two cockpits, one Right order, takeover at tick 193 and handback at 394. Its scratch copy required Rolling v2 and Fast in place of the existing v1 assertion. The full simulated Fast room ran 19,800 ticks with zero Node/JSC mismatches and final hash `740cc5c8b6ba68fcb0d2ef124e48c9ad0b72c81ef9a44e5db858513e39f931f1`.

## Reproduction

Base `origin/main` at `e5637e1` on `line/bots-fast`. Checks ran in a clean temporary copy with the project's relative `../../moves-answer` path pointing to engine `2b4b21b9`. The separate worktree does not have that relative engine link. The built offline file runs independently.

```sh
zsh heavy.sh zsh checks/run.sh bots-fast train
zsh heavy.sh zsh checks/run.sh bots-fast held
zsh heavy.sh zsh checks/run.sh bots-fast held steady
zsh heavy.sh zsh checks/run.sh bots-room
zsh checks/all.sh
```

The room check writes `checks/out/bots-gp.json` and `checks/out/bots-rolling.json`. From a checkout with the engine link and the project's Node version on PATH, replay either with the existing shell runner.

```sh
for mode in gp rolling; do
  zsh heavy.sh ../../moves-answer/node_modules/.bin/esbuild checks/net-jsc.ts \
    --define:DATA="\"checks/out/bots-$mode.json\"" --bundle --platform=browser \
    --format=iife --target=es2022 --outfile="checks/out/bots-$mode.js"
  zsh heavy.sh /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc \
    checks/xe-prelude.js "checks/out/bots-$mode.js"
done
```
