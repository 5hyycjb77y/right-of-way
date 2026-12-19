# NET-2 · A race survives a dropped driver

**Design** — Live rooms use `row-gp/2` with the explicit `last-gate` item policy. The GP has no separate rules version yet. Unknown versions and unsupported v2 rules fail closed. The v1 replay path retains its original policy. The engine, simulation, fingerprint and historic pins are unchanged.

**Design** — Seat numbers below are zero-based. The UI counts crews from one. A close, hidden tab, 30 input-free bundles (1.5 seconds), or third failed repair in ten seconds transfers control at the next three-tick boundary. The referee records the native bot’s actual keys. A missed deadline before takeover idles. No last key is repeated and no bot supplies a hash vote.

**Design** — A private per-member token stays in the tab’s session storage when available. Only an away driver with the matching member, seat, token and math signature can return. The room sends its latest one-second snapshot and ordered suffix, then hands back two bundles ahead. The first hash report includes the replayed prefix of that window. The token stays out of URLs, rosters and tapes. A driver demoted for failed repairs can only watch.

**Design** — Transfers name the first affected tick. The room stores each change and repair outcome in SQLite. Any takeover marks the result assisted and unranked. The tape records `assisted` and per-seat `awayTicks` at 60 Hz. A missing last report after the 2.5-second drain conservatively marks even a zero-tick transfer assisted. Earlier gaps and observed same-signature conflicts still stop the race.

## Evidence

**Ran** — Based on local `origin/main` at `73a7071`. `zsh checks/all.sh` passed all 23 pins, including `net` and `net-away`. The separate Worker and check TypeScript compilation passed. Only the generated HTML pin changed, to `147b826bdf05f40b926abde24dc90a413ef30a7863a72c3a83fa6fbfba7c1045`. Local only. No installs, push, PR or deployment.

**Ran** — Eight independent Node crews, 720 ticks. Seat 5 left after tick 300, replayed snapshot 480 plus 18 bundles and regained only seat 5 at tick 541. The bot drove 240 ticks. Zero idle frames. Node and macOS JavaScriptCore matched every tick, final `2bee5a008a2599cc33f1654ab77e73541aa57e549fd98b0eb944ec64059894eb`. Seat 2’s permanent loss at tick 200 fell inside the committed 199–201 bundle. The bot took over at 202 and drove 519 ticks. The assisted race finished and replayed in Node.

**Ran** — Seat 3’s token for seat 6, a different signature, a live seat and a duplicate return were refused with no tape change. Silence idled for 30 bundles before tick 91. Both original 720-tick v1 Chrome archives replayed with every hash intact.

**Ran** — The every-call fault with a one-bundle suffix produced three wrong confirmations, demotion and bot control at tick 184. Seven unaffected clients matched through finish. The snapshot-only control confirmed four repairs. Same-signature splits still froze at ticks 74 and 7 in the original trials. A split in the first bundle after handback froze at tick 58.

**Ran** — Local workerd sprint with two drivers and a late spectator. A real socket close produced takeover at tick 301, handback at 538 and 237 ticks away. Six idle bundles at startup, none after. Node replayed 1,800 ticks to `52f42dff65a88393640ac1e376b3736509f9e19babf03c4c0fdd97b23eb8c935`.

**Ran** — After stopping and restarting local Wrangler, the downloaded tape matched the saved sprint in full, including both SQLite transfers, the assisted flag and per-seat totals. A separate mixed-signature sprint confirmed the tick-74 divergence at tick 120 and replayed all 1,800 ticks.

**Sampled** — Two headless Chrome 159 windows, one real tab switch. The hidden driver transferred at tick 193 and returned at 397. Both screens showed assisted and unranked. Zero idle frames. Node replay matched 720 ticks.

**Sampled** — Dot’s simulated blackout, seed 5308, lead 3, real v2 takeover at tick 3694. Both idle arms stopped on missing reports. Poor LTE finished 1/1 with winner changing from seat 2 to 6 against the no-loss control. Mixed finished 1/1 with seat 2 winning both. This models a silent uplink with no authenticated reconnect. No hosted WAN or phone measurement.

## Local reproduction

**Design** — Run `zsh checks/all.sh` for the regular gates. With the existing local tooling, use these extra checks one at a time. For WebSocket checks, keep `WRANGLER=/path/to/wrangler zsh heavy.sh zsh checks/net-dev.sh` running in a separate terminal on loopback. Restart it with the same storage between `--away` and `--cold`.

```sh
zsh heavy.sh zsh checks/run.sh net-wan blackout 0 1 poor,mixed
zsh heavy.sh ../../moves-answer/node_modules/.bin/esbuild checks/net-jsc.ts --define:DATA='"checks/out/net2/away.json"' --bundle --platform=browser --format=iife --target=es2022 --outfile=checks/out/net-jsc.js
zsh heavy.sh /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc checks/xe-prelude.js checks/out/net-jsc.js
zsh heavy.sh zsh checks/run.sh net-workerd --away
# Restart the local server here.
zsh heavy.sh zsh checks/run.sh net-workerd --cold
zsh heavy.sh zsh checks/run.sh net-workerd --mixed
zsh heavy.sh "$HOME/tools/node-v22.23.5-darwin-arm64/bin/node" checks/net-chrome.mjs --away
```
