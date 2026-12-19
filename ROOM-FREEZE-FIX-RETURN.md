# ROOM-FREEZE-FIX · Right of Way

**Astra · `line/room-freeze-fix` · base `655e50bdf41e32b91d862882a54e9a2e4b01b912`**

The long local GP stall was in clearance work on both sides of the socket. The first client now gets the start in 9–10 ms on local workerd. Rendering is still the largest measured browser cost. Hosted latency and physical iPhone performance remain open.

## Local measurements

Fresh exports of the merged base and the candidate used Moves `2b4b21b94df56fccb876ae29353712f6add1e1a6` and Node 22.23.5. The tested source tree was `ca341cf699d006c83196cf8bafd36deb74992523`. This return note is the only addition after export.

| Interval in ms | Merged base | Fix |
| --- | ---: | ---: |
| Host start request to first driver, range | 7,171–7,618 | 9–10 |
| Ping sent immediately after start, range | 7,172–7,620 | 10–22 |
| Ping sent about 50 ms later, range | 7,120–7,569 | 0–1 |
| Late spectator socket to start, range | 3–4 | 1–3 |
| Browser GP grid preparation, median | 1,181 | 1 |
| Browser start message to first completed draw, median | 1,090 | 331 |

Each Worker ran a full local 30-second sprint with two WebSocket drivers and a late spectator, three fresh Workers per version, Toys On, Off, On. Timing starts at the host request after lobby admission. The immediate ping includes client event-loop time. The original lab’s 50 ms probe now goes out after start has arrived. Times are rounded to whole milliseconds.

The browser runs used three fresh low-tier Chrome 159 sessions per version and the same synthetic room messages. Timing probes were added only to separate disposable exports. The old lobby prepared GP before connecting. The new browser decodes on GP start, so its 1 ms is included in first draw. The final draw samples were 331, 338 and 327 ms. These are local render calls, not physical screen presentation times.

## What changed

- Both `build.sh` targets generate `dist/room-grid.ts` using the release survey, paddock and history codec. The generated module stays out of Git. Build web assets before bundling the Worker. For standalone room tests, `zsh build.sh --room-grid` suffices.
- The referee in `server/lockstep.ts` and the client in `net/client.ts` use the same live GP loader. It decodes the tables on the first GP start. Web reuses the preloaded Works base. The Worker embeds its history bytes. The lobby and Rolling skip preparation. The original cold Grid and replay path remain available. No changes to `server/worker.ts`, protocol, clearance policy or hash format.
- Solo and online use `prix/scene.ts` with the race’s crews, fleet and Works model. GP sends the initial inputs before mounting WebGL. The room releases its view on finish or page exit.
- `checks/room-grid.ts` recomputes fresh data, compares the exact history bytes, checks the web site base and compares live and cold starts with toys on and off. The full gate pins the generated module independently. The page pin moved for the new loader and shared scene.

## Agreement

All six Worker tapes finished without a split or assistance. Both peers matched all 1,800 hashes per sprint. Each spectator restored the Worker snapshot at tick 60, caught up to tick 78 and matched every remaining hash and toy state. The tape stores inputs and hashes, so the harness replayed its inputs through the original cold Grid to compare every tick’s toy state and checked the Worker’s join snapshot directly.

The separate full-length Lockstep runs compared the original Grid, two live peers and referee every tick. Toys On finished at tick 12,910 and Off at 12,983. Through the final report boundaries, all 12,960 and 13,020 hash entries matched respectively. All six toys fired in the On race, with 10 uses in total. Both runs exercised orders and restored a peer mid-race.

## Scene and checks

Chrome verified the GP chase offset and switched the spectator from Crew 1 to Crew 2. At tick 240 both rigs were still at the same queue point, so the camera movement check runs after they separate at ticks 1,080 and 1,083. The HUD followed the selected crew and its order. The view disposed exactly once on finish plus repeated page exits and on exit mid-race. Solo rendered both casual items and toys. Rooms kept their existing orders and toy choice, with solo-only casual items disabled.

`zsh checks/all.sh` passed all 48 result lines, including the new guard and all 27 pinned hashes. Both `toybox-1` and `toybox-2` passed separately. A deliberate clearance ID change in a disposable copy failed the new guard as intended. Chrome matched the recorded solo GP’s 18,158 ticks and 203 events. Item replay matched 16,702 ticks and 301 events. The archived row-gp/1 replay matched all 720 ticks.

## Integration

Keep the generator, loaders, web alias and two pins together. If a merge changes release inputs, inspect the clearance comparison and review any new pin. Opus owns the real-domain room checks after deploy. Dot or the maintainer owns the physical iPhone profile. No deployment, integration or room-safety changes are part of this lane.
