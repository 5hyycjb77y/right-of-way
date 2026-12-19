# ROYALE-NET · Last Crew Rolling in rooms

**Design** — A host can choose Last Crew Rolling or a GP race from the same `?room=<code>` link. The lobby handshake uses `row-room/1` so that the mode is chosen after join. Serve the new page and Worker together. Older live clients need the new page. Plans and tapes retain their own versions. Rolling uses `row-rolling/1`, seed 389 from the existing Driven reel, human seats in join order, and the native 330-second limit. The game may finish earlier under its own last-standing rule.

**Design** — The room records three named ticks every 50 ms. Gas and Brake stay held. On each tick the adapter issues Left, Right, Cab and Safe in that order, by ascending seat, then calls `Driven.tick` with only the pedals. During takeover it asks the native planner for a scratch crew’s preferred post and service, and sends ordinary pedal and order bits. A seated crew stays seated. Unoccupied crews run native AI. No AI decisions are regenerated for a seated crew during replay.

**Design** — The snapshot uses the existing number codec for infinity and signed zero. Two methods in `royale/driven.ts` serialize the private lane queues by crew ID and relink them in admission order after restore. The same live match drives the cockpit after corrections. The cockpit hook bypasses its local clock and keyboard handlers in a room. Online controls are W/S, A/D, E for service, F for refuge, Tab for dispatch and V to change the crew when watching.

**Sampled** — On this Mac, 400 calls to unmodified `Match.hash()` at each of ticks 60, 6,600 and 18,000 averaged 0.149, 0.171 and 0.199 ms per call in Node 22. The room keeps a hash for every tick.

## What carried over

**Ran** — Line counts use `wc -l` on this branch, compared with local base `a498658`. “Generalized” includes the new common adapter interface. SyncHub, its bindings, the seat and repair state machine, signature probe and engine sources are unchanged.

| File | Lines | Classification | Responsibility |
|---|---:|---|---|
| `net/client.ts` | 112 | Generalized | Connect, sample each mode’s held controls, catch up and confirm |
| `net/game.ts` | 38 | Generalized, new | Adapter interface, construction, catch-up and replay |
| `net/lobby.ts` | 167 | Generalized | Host choice, mode controls, presentation and assisted results |
| `net/perturb.ts` | 27 | Reused unchanged | Test-only numerical fault |
| `net/protocol.ts` | 67 | Generalized | Lobby version, typed plans and validation |
| `net/race.ts` | 64 | Generalized | GP adapter with shared work extracted |
| `net/rolling.ts` | 79 | Rolling-only | Driven state, seat bot, order and pedal handling |
| `net/signature.ts` | 28 | Reused unchanged | Math signatures and engine labels |
| `server/hub.ts` | 29 | Reused unchanged | SyncHub frame delivery |
| `server/lockstep.ts` | 127 | Generalized | Adapter selection, deadlines, votes and corrections |
| `server/seats.ts` | 84 | Reused unchanged | Tokens, transfer timing and repair budget |
| `server/worker.ts` | 246 | Generalized | Durable Object start, transport and durable results |
| `server/wrangler.jsonc` | 14 | Reused unchanged | Worker and room bindings |
| `spine/sync.ts` | 84 | Reused unchanged | Existing game-world sync, separate from the room hub |

## Gates

**Ran** — `zsh checks/all.sh` passed all 23 pins, including the original Royale and Driven gates, `net`, `net-away` and the new `net-rolling`. Only the page pin moved, to `f375909499eb476cbc48c31c54e67b53b858a0fd274bb11ebb8b4775e43dda37`. The browser and Worker/test projects passed separate TypeScript checks. A combined scratch check conflicted on the two runtimes’ definitions of `Element`, so each was checked with its own runtime types.

**Ran** — Both GP v1 archives and NET-2’s assisted v2 archive replayed all 720 ticks each. The seeded GP blackout sweep produced byte-identical output to NET-2. The GP and Rolling adapters reject each other’s plans.

**Ran** — The existing `replayInput` reel on seat 7 matched offline Driven through all 19,800 ticks, including Left and Cab on the first tick of the final phase. Seat 7 won. Final `4447b7568756b37ec70a18c050e3904ac1902850237b42a490236e80ce34ec35`.

**Ran** — Four scripted drivers and four native AI crews reached 19,800 ticks with zero idle bundles. All four client copies matched every tick. Node and the macOS JavaScriptCore shell each replayed 19,800/19,800 hashes. Seat 6 won. Final `5b426707dacf99d2c78c31f7fa0e3f8ce24981886039b4d084874e16043638ea`.

**Ran** — In the assisted run seat 1 was hidden for ticks 301–540. Seat 3 left permanently at tick 721 and the referee drove its remaining 19,080 ticks. The tape included substitute orders and pedals, with no change in the seated crew list. Node and JavaScriptCore matched 19,800/19,800 hashes. Final `a7f613ad97df3f42ea97f50c2a74ebd69fde8045ca5738022c806616215b93d5`. Both trials restored a JSON snapshot at tick 6,600 and reproduced all 600 subsequent hashes.

**Ran** — Two out-of-order seat IDs received four simultaneous orders at tick 2. Both clients and an independent Driven instance matched. Moving one seat’s orders to tick 3 changed the hash at tick 2. Invalid keys, duplicate seats, unknown versions and both cross-mode constructions were refused.

**Ran** — A test-only low-bit perturbation of a trip start first differed at tick 13. With a different math signature the affected peer restored tick 60 plus two bundles, confirmed its local hash at 66 and matched the next bundle. The same-signature trial froze at 13. This trial tests recovery from an injected fault.

**Ran** — Full local workerd match with two drivers, a spectator joining at tick 228 and a real socket close. The bot took over at 301 and the driver regained the same seat at 538. Zero idle bundles. The saved 19,800-tick tape matched in full after stopping and restarting Wrangler, and replayed again in Node. Final `2b807f57991477e2ff9fc5a22ea7b7a9748768163faeedf88f5dc2c03d1d5ab5`.

**Sampled** — Two headless Chrome 159 windows rendered the cockpit, drove and recorded one Right order. A real tab switch produced takeover at 187 and handback at 385. The 732-tick prefix replayed in Node and had one idle bundle at startup, sequence 3, and no repairs. Chrome was sampled for a short interval. The workerd and Node matches ran to completion.

**Sampled** — The initial GP Chrome check revealed that computing the course and parts tables after room start triggered two silent takeovers. The lobby now prepares them and the crew kit before connecting, including for hosts who later choose Rolling. That shifts the work to lobby entry. The unchanged 1.5-second timeout stayed in place. The GP rerun had two startup idles, the single deliberate hidden transfer at 184 and handback at 403. Its 720-tick tape replayed in Node.

## Run locally

**Design** — `zsh checks/all.sh` includes `net-rolling` and produces the full four-seat tape. Replay in the macOS shell with the checked-in prelude.

```sh
zsh heavy.sh ../../moves-answer/node_modules/.bin/esbuild checks/net-jsc.ts --define:DATA='"checks/out/rolling/four.json"' --bundle --platform=browser --format=iife --target=es2022 --outfile=checks/out/rolling/four.js
zsh heavy.sh /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc checks/xe-prelude.js checks/out/rolling/four.js
```

**Design** — Run `WRANGLER=/path/to/wrangler zsh heavy.sh zsh checks/net-dev.sh` in a second terminal, with one remaining heavy slot for each check. Restart that server using the same storage before the cold read.

```sh
zsh heavy.sh zsh checks/run.sh net-workerd --rolling
# Restart local Wrangler here.
zsh heavy.sh zsh checks/run.sh net-workerd --rolling --cold
zsh heavy.sh "$HOME/tools/node-v22.23.5-darwin-arm64/bin/node" checks/net-chrome.mjs --rolling
```

**Ran** — Local only. No install, login, push, PR or deployment.

**Design** — No hosting, ranked results, matchmaking or Classic dispatch mode. A local restart recovers a recorded tape. It does not resume an interrupted live match.
