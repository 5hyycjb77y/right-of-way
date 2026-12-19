# NET-1 · Right of Way match rooms

## Addendum 1 · Mixed-engine rooms

**Ran** — `zsh checks/all.sh` ended `ALL CHECKS: PASS` with 23 pins. Only the HTML pin changed, to `c45d91a7ab0bdb05dc501fedb21db588ae83262ffd6e83e055a8079a038991b7`. The network gate and separate Worker/check TypeScript compilation passed. The minified Worker measured 3,677,876 bytes locally.

**Ran** — Based on local main `a793944`, including the NET-1 merge. This section supersedes the original user-agent labels and blanket freeze policy below. The simulation, maths implementation and `Race.fingerprint()` are unchanged. No push or deployment.

**Design** — At join each client sends `sig`, the first 16 hex characters of the game's SHA-256 digest of an ordered array of 16-digit big-endian binary64 result words. In order, the probes are cos of bits `bfe921fb54442d17`, atan of `400921fb54442d18`, sin of `400a9165297d48d0`, cos of `c122782f4cc00000`, tan(1), atan2(17, −23), hypot(3, 7, 11), asin(0.7), acos(0.3), pow(1.25, −3.75) and log10(17). The room measures its own signature. Known profiles get a display label. Unknown profiles keep their signature. A signature is a sample and a client claim, never authentication.

**Sampled** — Chrome 159 and local workerd both returned `6a5a2b53d27a5e71`. Node 22.23.5 returned `c172a6d4d525fc10`. Both profiles are V8. Apple JavaScriptCore on this Mac returned `0c04550f1a07d2e8`. The engine name alone cannot choose the split policy.

**Design** — The referee's race is authoritative. Compare only the 60 consecutive Race fingerprints in each report, never additional proof floats, payloads, compression or clocks. A disagreement within one signature, including the referee's, halts the clock. Group witnesses at the first conflicting tick. A different signature alone never stalls the room. Once all reports arrive, send only divergent drivers the latest one-second snapshot plus the ordered suffix, using the spectator catch-up path. Preserve their seats, pending inputs and report cadence. A persistent split can trigger another correction next second. SQLite retains each `resync` rule with member, seat, first differing tick, both signatures and snapshot tick. The authoritative inputs and hashes remain replayable. No majority vote, spectator demotion or maths swap.

**Ran** — Eight-client Node gate, 240 ticks. The last seat alone ran a synchronous test wrapper. The positive control flipped 1,939 of 1,939 results, including the speed quantizer's Math.round during steps to force a fork on straight roads where bounded trig otherwise masks the effect. Its probe was `ac5dea0d2a920ffb`. Splits at ticks 1, 61, 121 and 181 recovered from snapshots 60, 120, 180 and 240. The other seven matched every hash, and the tape replayed. Corrupting a same-signature input still froze at the report for tick 120 and identified tick 74. Two peers that agreed with each other against the referee at tick 2 but diverged from each other at tick 7 froze at tick 7.

**Sampled** — Sparse trial with the ten probe functions only, including an independent course survey. Every 100,000th call flipped its low bit, six flips in 699,039 calls. No differing tick and no resync. This sample does not establish a probability of divergence on a device.

**Ran** — `zsh heavy.sh zsh checks/run.sh net-workerd --mixed` against local Wrangler dev. One driver diverged at tick 74 and alone received the tick-120 repair. All later hashes matched. The spectator caught up from tick 180 to 228. The 1,800-tick tape replayed in Node, final `dd08922999a5946e6f5751e6f71947870d1372708e9342bcc832dfe587aceb96`. The DO shim also verified a two-frame suffix and recovery of the persisted rule on cold read.

**Ran** — Two headless Chrome pages completed Dock Dash in local workerd with zero idle frames or repairs. Node and the macOS JavaScriptCore shell each matched 720 of 720 hashes, zero mismatches, final `c5fbc87931bce6a6d53ce72f9fa26ba97e78e8ecde071100be188de10679e11a`. For the one-off JSC check, use the original addendum's `jsc-prelude.js` as `checks/out/net-jsc-prelude.js` after running the browser gate.

```sh
export NODE_PATH="$PWD/../../moves-answer/node_modules"
zsh heavy.sh "$NODE_PATH/.bin/esbuild" checks/net-jsc.ts --bundle --platform=browser --format=iife --target=es2022 --outfile=checks/out/net-jsc.js
zsh heavy.sh /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc checks/out/net-jsc-prelude.js checks/out/net-jsc.js
```

**Design** — Serve the new page and Worker together. Legacy clients without the signature cannot join. Firefox/SpiderMonkey and a live iPhone plus Chrome laptop remain untested. No Safari automation or system setting changes.

## Original NET-1 report

**Ran** — Mutiny’s actual `SyncHub` ran in a SQLite Durable Object under local workerd. Two Chrome pages raced, the room sequenced their inputs, and Node replayed every hash. The room also ran the Grand Prix simulation as an independent reference. No relay fallback, engine edits, installs, push or deployment.

**Design** — Local proof only. Cross-engine agreement is open for X1. Do not infer Safari or Firefox parity from V8 on this Mac. No production cost, cold-start, WAN or multi-device latency claim.

## What moved

**Ran** — Astra’s `line/net-1` started at `cc692b01f2f1ac0b52536ea716923079543a4189` on main. Engine source was read from `../../moves-answer` at `2b4b21b94df56fccb876ae29353712f6add1e1a6`. The movement is `net/`, `server/`, the two-line `ui.ts` hook, `checks/net*`, one gate registration in `checks/all.sh`, the page pin and this report. Offline play keeps its own `spine/sync.ts` path. No simulation rules, assets, renderers or build scripts changed.

**Design** — Use the online Grand Prix link over HTTP(S). The creator generates a 128-bit random room link at `/?room=<32 hex digits>`. First driver hosts, then the earliest remaining driver if the host leaves before start. Up to eight crews, up to 24 total sockets. Add `&watch=1` to watch. Excess drivers and late arrivals watch automatically. A room holds one race. The link also grants access to its tape.

**Design** — The full event uses 11 gates and a ten-minute cap. Sprint and Dock Dash score the existing standings at 30 and 12 seconds. Fixed rigs, no pit builds, cab swaps, item kits or cup writes. The existing Race has one keyboard slot. Grid overrides its per-runner bot input method for occupied seats, so all eight use the same AI-class pace, miss and route rules. Unoccupied seats use the original bot. W/S drive and brake, A/D choose a line, Space uses an order, H/X/O signal, or use the touch pad. No controller remapping in this first lobby.

## Room contract

**Design** — The Worker gives `/room/*` priority over static assets. Same-origin upgrades at `/room/<code>?v=row-gp/1&engine=V8` bind one socket to a server-selected seat. The log records anonymous member number, seat and claimed engine (V8, JavaScriptCore, SpiderMonkey or unknown). Browser identification is a user-agent heuristic, including WebKit on iOS. No raw user agent, IP, name or account is stored by the game. Inbound limits are 4,608 UTF-8 bytes and 48 messages per socket per one-second window. No public raw hub commands.

**Design** — `lobby` lists seats and host. Host `start` locks the version, seed 5308, seat order and tick limit. One second to prime the queue, then 20 frames/s. Each `input` carries sequence and three integer control words. Sequence n covers ticks 3n+1 through 3n+3. Accept only the first valid packet in the next three slots. The room timer orders frames. Mutiny SyncHub broadcasts the referee’s compact working note through one read-only HubConnection per peer. The hub’s BIM command sequencer does not decide gameplay. The room owns deadlines and the SQLite tape. Only inputs cross the live gameplay channel.

**Design** — Late-input rule **idle three ticks**. Insert [0,0,0] for a missing crew and set its seat bit in the frame’s `idle` mask. A deliberate zero carries no bit. Ignore stale and duplicate packets. Disconnecting a driver seals the match. No reconnect, rollback or host migration mid-race. A budget of nine ticks gives three 50 ms slots. Rollback is deferred until WAN measurements show whether idle rate or response time warrants the extra complexity.

**Design** — Every 60 ticks each driver sends all 60 Race fingerprints, including transient differences. The first contradiction holds the clock. Compare windows in tick order and group observations by hash with crew, engine and referee membership. No majority verdict. A missing report stalls out after three windows of lag or a 2.5 s final wait. If a peer goes silent during a split, retain the earliest observed difference and mark missing witnesses. The detected tick can precede the freeze. The tape keeps the authoritative prefix, hashes, engine log, reason and split groups. Spectators verify catch-up against the room hash and do not vote. A future deterministic maths change belongs inside the shared simulation. Keep version-matched replay code with old tapes.

**Design** — Hibernatable sockets use `acceptWebSocket`, serialized attachments and `getWebSockets`. Only active racing schedules timers. A late watcher restores the last one-second snapshot, reconstructs invariant course data locally and consumes the tape suffix. SQLite stores each frame with its three hashes before broadcast. On unexpected active-object replacement the room seals the prefix as interrupted. Save via `GET /room/<code>/tape`. Tapes currently have no automatic expiry. Set retention and admission limits before opening public traffic.

## Evidence

**Ran** — `zsh checks/all.sh` ended `ALL CHECKS: PASS`. All 22 SHA-256 pins verified. The sole changed pin is the rebuilt HTML, `2cb474810e1fc7f4d5d41b401d5cab52ec60dea88cd8864c9a197afc0af67861`. The existing GP replay matched 18,158 ticks and 203 events. Separate Worker/check TypeScript compilation passed with the installed Workers types in a separate config from browser DOM types.

**Ran** — `zsh heavy.sh zsh checks/run.sh net` exercised eight clients, real hub fan-out, deterministic jitter, 326 out-of-order arrivals, one dropped and one late packet. All eight matched all 240 ticks and Node replay. Changing crew 6’s input at tick 74 froze the match at the tick-120 report and named tick 74. A temporary tick-7 difference that vanished before tick 60 was detected. A missing witness did not hide tick 12. The eight-socket DO wake shim caught crew 7 at tick 39, reopened SQLite and replayed the retained tape. Non-V8 labels in this gate are fixtures.

**Sampled** — Wrangler 4.114.0 local only, Chrome 159.0.8154.108, two pages driving Dock Dash. Both matched all 720 room hashes with zero idle frames. Node replay matched all 720. Final fingerprint `c5fbc87931bce6a6d53ce72f9fa26ba97e78e8ecde071100be188de10679e11a`. The local generated tape is `checks/out/net-tape.json`, SHA-256 `3e139210fe73cb767dbb6d783058ec8f51712f540b3e3eb899897b19e120f6ae`. Earlier 30-second browser attempts ended when Chrome exited early on this Mac. The optional longer browser test remains available with `--sprint`.

**Sampled** — One opening ping per page and 237 send-to-authoritative-frame samples per seat, excluding the three prefilled bundles. Times include intentional delay, exclude physical input sampling and painting.

| Crew | Ping RTT | Median | p95 |
| --- | ---: | ---: | ---: |
| 1 | 7.4 ms | 150.0 ms | 151.2 ms |
| 2 | 4.0 ms | 150.0 ms | 151.1 ms |

**Sampled** — Two Node WebSocket clients completed the 30-second sprint under local workerd. Six frames used the idle rule. Both clients and Node replay matched 1,800 ticks, final `dd08922999a5946e6f5751e6f71947870d1372708e9342bcc832dfe587aceb96`. A spectator restored tick 180, replayed 16 frames to 228 and matched the rest.

**Ran** — Local reproduction from the game root uses the existing Mac tools. Build once. Run dev and one test at a time in separate terminals. Stop dev before starting the full suite. Generated HTML, local SQL, logs and tapes are ignored outputs.

```sh
zsh heavy.sh zsh build.sh
WRANGLER=/path/to/wrangler zsh heavy.sh zsh checks/net-dev.sh
# Second terminal
zsh heavy.sh "$HOME/tools/node-v22.23.5-darwin-arm64/bin/node" checks/net-chrome.mjs
zsh heavy.sh zsh checks/run.sh net checks/out/net-tape.json
zsh heavy.sh zsh checks/run.sh net-workerd
```

## Size, requests and integration

**Sampled** — Browser-targeted esbuild of `server/worker.ts` with `--bundle --format=esm --target=es2022 --minify` produced 3,674,735 bytes, 1,139,383 bytes gzip. Wrangler dev’s unminified local wrapper measured 6,886,019 bytes without its source map. Both fit the [Workers Paid limit of 64 MiB uncompressed](https://developers.cloudflare.com/workers/platform/limits/#worker-size). No upload measurement. Local dev serves the single-file HTML via a test-only gzip asset and wrapper.

**Design** — Eight drivers over T seconds send approximately 8 × (20T inputs + T reports + 1 ping) + 1 start. At 300 seconds that is 50,409 incoming messages. At [20 incoming messages per billed DO request](https://developers.cloudflare.com/durable-objects/platform/pricing/) plus eight upgrades, roughly 2,529 DO requests, excluding spectators, downloads, Worker routing, active duration and storage. Outbound frames are free for this request calculation. Budget about 6,000 frame writes plus metadata for five minutes. Idle hibernation-eligible rooms avoid duration charges. The running clock is active for the race.

**Design** — Opus takes this local branch into main alongside Neon’s WEB-1. Reconcile the UI hook and page hash against the combined build. Keep engine source resolvable, serve `dist/web/index.html` via `server/wrangler.jsonc`, preserve the ROOMS binding, MatchRoom SQLite migration, same-origin WebSocket routing and asset paths. Verify combined assets, edge startup and CPU, storage policy, WAN timing and X1 independently. Deployment waits for the maintainer's go. No lane cleanup or remote publication authorized here.
