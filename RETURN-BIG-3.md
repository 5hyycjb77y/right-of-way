# Right of Way · BIG-3 · v0.4

[Play offline](Right-of-Way.html) · [Controls and first lap](PLAY.md) · [Watch a match](results/Works-watch.mp4) · [Vehicle table](BALANCE.md) · [Neon beat sheet](results/grades.md)

## Play and review

**Ran.** The offline page includes both maps and all seven addenda. The final browser checks cover eight crew members, the locker room, two-player controls, the night exercises and replay review. A fresh Node process matched both 18,000-tick Chrome saves. [Night readiness](#addendum-6) and [the crew room](#addendum-7) are in the garage.

**Ran.** Three targets remain open. The 30% win-share cap was missed on both maps. One Works stress measurement included a step over 4 ms. All 27 original script beats remain pending after their starting positions failed the placement check. The [scorecard](results/grades.md) separates those failures from the alternative placements.

**Design.** Classic movement remains the default. Surface physics is a preview. A chair user can explore the shed and play at The Works. Both the chair and walking roles rely on a vehicle teammate for Beacon delivery.

## What changed

**Game rule.** The Works is the default in the garage. Crossdock 8 keeps the smaller arena. Both use [the same referee](spine/match.ts) and [the same save contract](spine/record.ts). Choose solo, local split screen or Watch bots. No server is required to play.

**Read.** The W2B source covers 48 ha with 17 roads, seven districts and six laydowns. The v4 build adds a 29 m crane spur extension and a 126 m graded haul lane, bringing the total to 5,520 m. [The source check](results/verify-map-source.txt) counts 729 records in the authored model, 809 after W2B equipment is installed and 328 obstacles in the original snapshot. The commissioned v4 map has 748 base records and 854 before the match sheet. Its [route screen](results/verify-route-fit.txt) uses 331 static obstacles. [The driving adaptation](works-patches/drive.md) separates raised floor supports from collision solids. Both the source and the locally adapted obstacle counts are reported.

**Ran.** [The map checks](results/verify-arenas.txt) exercise 414 eight-crew grids, including every combination of two garage choices in each district and all 21 courses. [The plan check](results/verify-map-source.txt) round-trips all seven gates and six laydown centres through the sheet. [The in-game plan](results/works-plan.png) uses the sheet transform with road and crew symbols drawn on top.

## Match events and game rules

| System | What to try | Basis and evidence |
| --- | --- | --- |
| Capture the Beacon | Park in the gold ring for 42 ticks and return the load to your pad. | Game rule. [Unattended match](results/verify-works-watch.txt) and [split-screen run](results/works-split.png). |
| Yard Tag and Infection | Fire at a runner. In Infection each tag adds a Surveyor. | Game-rule laser sight, scoring and role changes. Only a confinement proof carries a certified tag basis. [Live shots, role swap, ping and mast replay](results/verify-works-play.txt). |
| The Pour | Press P to align and charge, P for the haul and P for discharge. | Game-rule load time and team turns. D14 checks the whole 128.425 m haul and both cargo movements. The unchanged D11 reducer scores unique receipts. [Two complete 8 m³ cycles and replay](results/verify-works-pour.txt) and [D14 host](works-patches/yard-delivery.ts). |
| Certified Time Trial | Pick one of the 21 trips. Stop at gate 5. | Game-rule gates and penalties. Swept movement, continuous tick coverage and a second path check are required. [Mode tests](results/verify-works-modes.txt) and [376 m drive and replay](results/verify-works-trial.txt). |
| Rail, bridge and folding bays | X signals the train, H moves the bridge, O operates the bay. | [Interactive equipment checks](results/verify-works-yard.txt) and [bridge and causeway tests](results/verify-works-drive.txt). A requested raise closes the short crossing immediately. |

**Game rule.** A time trial has one or two entrants. The rest of the eight crews act as course marshals on the north apron. Their bodies stay in the match. The Gate 5 scan is automatic once parked. A named certified contact costs three seconds. An unproven step invalidates the run. On the Dock–Forge test the ten gates and stopped scan verified in 2,935 ticks (48.92 s). [Road lengths](results/works.json) give a 380 m median and 680 m maximum. The Dock–Forge trip changes from 376 to 532 m with the bridge up.

**Game rule.** The mixer is a dispatched machine with a crew operator. The haul is one checked action between two stops. The mixer changes stops in one step. Dispatching a fresh load returns the mixer to Batch. An idle crossing can also receive a scheduled shuttle request. The rail service runs out and back.

## Chair access

**Ran.** The [chair audit](results/works-chair.json) swept the supplied 680 × 1,025 mm occupied layers over 84 directed gate trips, 42 in each bridge state. The chair matched the walker on every route. A separate 760 × 1,220 mm rectangle also cleared those trips. Both fit the Crane Yard lift and cleared the sampled Forge ramp. [Live lift controls](results/verify-works-lift.txt) covered boarding, the rider’s attached pose, travel in both directions and leaving at both stops. The height control steps over 13 mm and stops at 15 mm.

**Read.** The cited 702 × 1,183 mm occupied size exceeds the avatar footprint by 22 mm in width and 158 mm in length. The larger rectangle is a clearance comparison. The ramp rises 1,220 mm over two flights. Its 1-in-12 grade is provisional pending Muse R15. The route checks cover named paths and fixed geometry. They do not establish traction, stability, access through an occupied lane or every possible off-road line.

## D9 cut

**Ran.** The [v4 adapter](works-patches/dig-footprint.ts) measures the changed grading surface in millimetres. On the [expanded Works pad](results/verify-works-dig.txt) at (222, 172) m, a 4,000 × 1,000 mm bottom extends to a 4,200 × 1,200 mm rim. The 1,200 mm deep candidate is refused in the deployed box. A 3,800 × 800 mm bottom gives a 4,000 × 1,000 mm rim and passes both checks. The [legacy discrepancy](results/zones.txt) stays visible. The Works pad exercise runs in the D9 check. At Crossdock, G and T still operate D9. At The Works they operate the East Ring excavation and rail transfer.

## Performance and delivery

**Ran.** [Two identical offline builds](results/build.txt) produced 21,712,210 bytes, an increase of 4,927,808 bytes from the 16,784,402-byte v0.3 file. [The garage](results/works-lobby.png) and [the chair](results/works-chair.png) were captured from the offline file. [The renderer check](results/verify-render-works.txt) audits instancing and model ownership. Works uses logarithmic depth with a view range covering the site. The [browser report](results/browser-report.txt) and [raw windows](results/frames.json) record 1,280 × 800 on the Mac. The two v0.3 rows use the [archived baseline](results/v3-frames.json). Each row summarizes three 3.5-second windows.

| Map | Tier | Median frame (ms) | Median p95 (ms) | Worst frame (ms) |
| --- | --- | --- | --- | --- |
| v0.3 Crossdock | Standard | 16.70 | 16.80 | 83.30 |
| v0.3 Crossdock | Constrained | 16.70 | 16.80 | 50.00 |
| v0.4 Works | Standard | 16.70 | 16.70 | 16.80 |
| v0.4 Works | Constrained | 16.70 | 16.80 | 16.80 |

**Ran.** The [first eight-crew measurement](results/integrated-first-crew.json) missed the 4 ms target once at tick 1,557, which took 4.914 ms. The repeat used the same setup. Eight crews completed 28,800 accepted moves in 3,600 ticks. Six mechanisms each accepted 600 advances. The median was 0.283 ms, p95 was 0.473 ms and the slowest tick was 1.182 ms. No tick exceeded 4 ms. [All 3,600 tick measurements](results/integrated.json) · [warm-up and measured runs](results/integrated.log) · [test source](checks/integrated.ts). The scripted stress run issues controls to eight crews while six W2B mechanisms cycle through the shared referee, D11 scoring, synchronization, ordered events and checkpoint code. It measures the simulation step without drawing frames. In Chrome’s 18,000-tick runs the Works simulation took 0.20 ms at the median, 0.40 ms at p95 and 3.40 ms at the maximum. Crossdock measured 1.10, 1.80 and 13.30 ms respectively. Crossdock exceeded 4 ms. In this Works replay the peak remained below 4 ms. The [Forge view](results/works-events.png) also shows some striping where the pavement meets the yard.

**Ran.** [Watch bots](results/Works-watch.mp4) runs for 36.25 seconds and occupies 3,960,508 bytes. The H.264 file has no audio track. It joins two real-time Watch bots takes from separate matches. The cut switches which crew the spectator follows. [Video probe](results/clip.json).

## Replay and regression

**Ran.** The save holds the arena ID and commissioned model SHA. Every 300 ticks it records both, the current model SHA and a continuation hash. [Substitution tests](results/verify-arenas.txt) refuse a different arena, model, final state or checkpoint. The [door diagnostic](checks/cross-runtime.ts) exercises the second report of the same clearance at tick 9,978. The checker keeps its full precision. Only the logged witness uses millionths of a millimetre.

| Chrome save | Ticks | Checks | Events | Continuation matched in Node |
| --- | --- | --- | --- | --- |
| [Crossdock 8](results/crossdock-18000.json.gz) | 18,000 | 60 | 2,754 | [`dfb2dabaff5091e13ba9920da5ea3fce823846cb117f13e13cfad95781aaf67f`](results/crossdock-node.txt) |
| [The Works](results/works-18000.json.gz) | 18,000 | 60 | 772 | [`3048cdacb967e34ea5807f820017c372f01f58c1617b319fc39abbfeaf577208`](results/works-node.txt) |

**Ran.** [v4 verification](results/verify.txt), [the unmodified W2A and W2B suite in a scratch copy](results/w2a-w2b-regressions.txt), [the historical v0.3 Chrome save](results/v3-reverification.txt) and [source integrity](results/source-integrity.json). [The model worker](results/boot-worker.txt) now reports 62 of 62 Crossdock walls and 52 of 52 original Works walls matching, with level and opening parity. It rejected the changed storey name, missing wall, missing opening and altered wall height. The 240 v0.3 files and 125 W2B files matched their original archives. The engine stayed at `2b4b21b94df56fccb876ae29353712f6add1e1a6`. D11, the director and the original scripts match the v0.3 files.

## Tournament and scripts

**Game rule.** [The active garage values](results/verify-balance.txt) are shown in driving units. Speed, acceleration and beam reach are tuning choices. Turn radius here follows the rear axle at full steering lock. [The geometry audit](results/machine-geometry.json) separately checks the sourced outer turning circles.

| Machine | Speed (km/h) | Acceleration (m/s²) | Axle turn radius (m) | Beam reach (m) |
| --- | --- | --- | --- | --- |
| Flatbed | 28.80 | 4.0 | 4.997 | 36 |
| Tender | 30.24 | 4.8 | 4.971 | 55 |
| Broom | 29.88 | 4.5 | 5.937 | 42 |
| Reach stacker | 30.24 | 4.5 | 3.696 | 50 |
| Telehandler | 27.36 | 4.0 | 1.290 | 38 |

**Ran.** Each map hosted 40 Classic Capture the Beacon duels. A second Crossdock run after the doorway changes reproduced the same win, loss and draw totals. Every pair ran twice per seed, exchanging sides. First delivery wins. A tied score after 18,000 ticks counts as a draw. The share below divides a machine’s wins by all decisive games on that map. [Tuning and draw-adjusted points](BALANCE.md) are recorded separately.

| Map | Flatbed | Tender | Broom | Reach | Telehandler | Draws |
| --- | --- | --- | --- | --- | --- | --- |
| The Works | 5 (15.2%) | 8 (24.2%) | 9 (27.3%) | 10 (30.3%) | 1 (3.0%) | 7 |
| Crossdock 8 | 2 (33.3%) | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) | 4 (66.7%) | 34 |

[The Works](results/tournament-works.json) had 33 decisions and 7 draws. The largest share exceeded 30%. [Crossdock 8](results/tournament-crossdock.json) had 6 decisions and 34 draws. The largest share exceeded 30%. Frequent Crossdock draws leave a small sample of wins. These runs measure the two bots and their routes as well as the machines.

**Ran.** [The original scorecard](results/grades.md) and [full logs](results/script-grade.json) retain all 27 requested beats. The three original grids failed their first placement check. Each nearest-lane diagnostic ran separately without credit. The grade harness requires the named rejected crew and the precise blocked spawn set for each fixture.

| Original | Passed | Failed | Pending |
| --- | --- | --- | --- |
| Match 1 · Crossdock | 0 | 0 | 12 |
| Match 2 · Works | 0 | 0 | 8 |
| Match 3 · Crossdock | 0 | 0 | 7 |

**Ran.** All eight historical Crossdock apron lanes fail the full-fleet check by 220 mm of nominal width after the 60 mm side allowances. The affected lanes are west-south, west-mid-south, west-mid-north, west-north and their four east-side counterparts. They remain usable by smaller rigs where the actual sweep clears. The original amber-3 tender starts with just 9.99 mm at the fence in both Crossdock scripts. The Works script places teal-1 against the Forge ramp edges. The released start grids use the revised positions described below. See the unedited [Match 1](match1.json), [Match 2](match2.json) and [Match 3](match3.json).

## Addendum 1

**Ran.** [One Chrome export](results/works-events.json.gz) follows all four new mechanisms through 900 ticks and three checkpoints. [Node replay](results/events-node.txt) checks the complete log and continuation. The [event view](results/works-events.png) is the Forge at the end of this run.

| Event | Result in the game |
| --- | --- |
| [D15 tower pick](results/verify-d15.txt) | The stock spur fails the road test. A 29 m extension brings the road under the swing. Closed gates stop a flatbed. The hook travels in 13 checked increments, then returns on request. Stored receipt values use the same rounding as the v4 referee. |
| [D16 ladle](results/verify-d16.txt) | Charge, travel, lose power, restore, resume and tip. The Forge ledger prevents a second award for the same charge. This action cannot add mixer points. |
| [D17 trench](results/verify-d17.txt) | A permanent extension of the Dig soil crosses the East Ring at (145, 132) m. Cut and box close that edge. Backfill restores it. The next model, road index, sight, synchronization and pending machinery are checked between ticks before the swap. Preparation pauses play. |
| [D18 transfer](results/verify-d18.txt) | The container moves from the railcar to the truck. D13 and D18 share a scheduler slot and a movement lock. |
| [D19 terrain](results/haul-civil.json) | All five Civil presets passed in both directions with peaks of 10% to floating-point precision. A 5% limit produced a conflict. The wrong surface returned NOT_EVALUATED. This separate read-only Civil run used `e0d51e32`. The game keeps the original pin. [Loaded Works checks](results/verify-haul.txt) use the actual rig envelopes. |

**Ran.** The [combined event run](results/event-times.json) used eight crews, all 900 fixed steps and no trap worker requests. After a complete warm-up match, a fresh match repeated the same final checkpoint and event digest. The table reports every tick in each action window, including unrelated machinery. [The earlier run](results/event-times-before-slew-preparation.json) shows the crane and crossing spikes that prompted the additional preparation.

| Action window | Ticks | Median (ms) | p95 (ms) | Max (ms) | Over 4 ms |
| --- | --- | --- | --- | --- | --- |
| D18 | 0–33 | 0.113 | 0.779 | 0.904 | 0 |
| D15 | 34–67 | 0.127 | 0.315 | 0.316 | 0 |
| D17 | 68–169 | 0.074 | 0.260 | 0.907 | 0 |
| D16 | 170–899 | 0.084 | 0.350 | 1.369 | 0 |
| all | 0–899 | 0.087 | 0.350 | 1.369 | 0 |

**Ran.** Between steps, the game spent 0.82 s preparing the cut, 0.79 s preparing the box and 0.79 s preparing the backfill. Play pauses during this work. The warm-up peaked at 2.347 ms. Both runs are in the trace.

**Ran.** The separate [trench trace](results/verify-d17.txt) captured 61 steps per match. The warm-up peaked at 6.67 ms with one step above 4 ms. The next match peaked at 2.48 ms with no steps above 4 ms. The [Forge replay](results/verify-d16.txt) peaked at 1.878 ms over 565 measured steps. The [12 transfer ticks](results/verify-d18.txt) peaked at 1.081 ms. [Crane preparation](works-patches/d15.md), [Forge controls](works-patches/d16.md), [trench geometry](works-patches/d17.md) and [crossing checks](works-patches/d18.md) document the adapters.

## Addendum 2

**Read.** The supplied [vehicle data](sources/true-stats.json), [site rules](sources/works-rules.json) and [risk areas](sources/safety-zones.json) are the source of record for these game parameters. The [attribution pass](checks/attribute.py) marks the named secondary sources and separates OSHA 1926.651(j)(2) for spoil from 1926.652 for protection. These are game tests. They do not certify a real site.

**Ran.** [The machine checks](results/machine-spec.txt) confirm the 8,540 mm flatbed with a 4,990 mm wheelbase and 2,475 mm height. The tender measures 3,400 mm across and 3,650 mm high on a 4,800 mm wheelbase. The 3,775 mm high broom has a 2,500 mm chassis and its 4,200 or 5,800 mm brush sits between the axles. The telehandler is 2,360 mm wide on a 3,070 mm wheelbase. The reach stacker uses the dimensions below.

**Game rule.** Each machine uses a representative envelope. Interior parts, tyre widths, lateral offsets where unpublished, lift rates and attachments use game geometry. The reach stacker has a 4.2 m chassis, 6.2 m wheelbase, 4.7 m stowed head and a 6.1 m working spreader. The 12.2 m configuration sizes the haul lane. Its high stop places the underside at the 15.19 m first-row lift height, with the game head 590 mm above it. The 6.6 m legacy mast is retired. Source turning circles constrain steering. The tender’s lock and the broom’s wheelbase remain game settings.

**Ran.** The [static route check](results/verify-route-fit.txt) screens 21 district pairs both ways with the bridge down and up. Each of the five default rigs cleared all 84 sets of straight segments. The first pass found the excavator boom over the open East Ring on 24 of 84 routes. Parking the same assembly off the road between jobs cleared those approaches. The screen checks each straight independently. Only a driven trial verifies corners, occupied lanes and continuous control.

| Default rig | 4.27 m bay | 3.6 m alley | 4.8 m alley | 3.6 m rack |
| --- | --- | --- | --- | --- |
| Flatbed | Clear | Clear | Clear | Clear |
| Tender | Clear | Clear | Clear | Blocked |
| Broom | 35 mm each side, under 60 mm | Blocked | Clear | Blocked |
| Reach stacker | Blocked | Blocked | Blocked | Blocked |
| Telehandler | Clear | Clear | Clear | Clear |

**Game rule.** These straight test openings isolate width and height. The [folding door study](results/machine-fit-sweep.json) also accounts for the actual leaves. On Crossdock the 4.2 m brush touched the old 1,173 mm leaves. The four folding leaves are now 1,300 mm each, with the jambs, trim, eyes and crank moved with them. [The live run](results/machine-geometry.json) measured 94 mm clearance at the default setting. The wide brush and reach stacker remain blocked. [The safety run](results/mech-door-safety.txt) still reverses on a beam interruption and reopens by hand without power. A clear tangent through a narrow slot does not imply a loaded turn fits. All 17 original Works lanes have nominal space for the 6.1 m head plus 60 mm each side. None has that space for the optional 12.2 m head, including the ring and both crossings. [The lane table](results/works.json) gives each width and deficit. The wider head is for the dedicated haul lane and open aprons. Take the telehandler into the alleys. The Forge access ramp remains for pedestrians and the chair.

**Ran.** Capture the Beacon needed two changes. The returning tender met its own reach stacker on the causeway, so that machine now guards the east apron. Runners brake using the bed position that the reducer samples. Tag and Infection still transfer roles. The Pour still issues both D14 receipts and the stopped scan still works in Time Trial. The modes share the new height exclusions. On the [Crossdock dig bypass](results/bypass.json), the stowed reach head contacts a post. The same 22 m segment clears with 300 mm to spare at the high stop. This checks game geometry in the stated pose. It does not endorse travel with a raised spreader on an actual site. [Crossdock starts](results/garage-grid.txt) moved 1.3 m in from the fence and Works paired starts now leave 6.5 m between centrelines. [The reach lift check](results/mech-bridge.txt) retains the old mark as a blocked control and verifies the new mark clear.

**Read and ran.** Ontario trench rules set the support threshold above 1.2 m, the spoil setback at 1 m and the locate tolerance at 1 m. The 250 mm demonstration cut stays below the threshold. Tail swing uses a sourced 2.83 m radius. The referee checks the moving envelope over time, consistent with the supplied ISO 21815 discussion. The 60 mm play buffer is a game rule. The single haul lane spans 18.3 m, or 1.5 × the widest head. Its 2% crossfall is within the secondary 1–4% range. Berm height uses half the largest game tyre diameter. RS19 supplies the 10% grade ceiling. Site-specific R17 review is pending.

**Ran.** The [crossing trace](results/verify-works-yard.txt) records 1,203 warning ticks, a 720-tick descent and 300 ticks horizontal before departure. Departure is a conservative proxy for later arrival. The three-second lights lead is sourced (secondary). D18 applies the blue flag throughout the lift. Ontario ladle widths add 600 mm on gangways and 300 mm in pouring aisles. The exclusion radius is a game rule. D15 checks people beneath the load and a 17 m/s tower cut-out, sourced (secondary). The initial 6 m/s wind is game weather.

## Addendum 3

Each referee change has a separate local diff. No commits were made.

- **[RT3](changes/RT3.diff)** came first. [The projection check](results/verify-rt3.txt) measured **153 mm** between representations after opening. The earlier 1,173 mm leaves gave a 138 mm separation. The new 1,300 mm leaves move farther over the same 25 test steps. Both distances use millimetres. All 128 corners were checked. [The automatic director frame](results/rt3-director.png) had 16 projected leaves and zero duplicates.
- **[RT4.01](changes/RT4.01.diff)** carries the laser producer’s game-rule basis through both tag variants with unchanged scoring. [Reducer controls](results/verify-rt4.txt) refuse a mismatched basis. The [historical dispatcher](checks/reference/replay-v3.cjs) preserves v3 tapes and their original labels. A v3 laser tag is historical game evidence only. The [unchanged Beacon archive](results/legacy-chrome-18000.json.gz) still [verifies](results/rt4-legacy.txt) with 2,818 entries and continuation `7bf34db5…`.
- **[RT2](changes/RT2.diff)** snapshots and freezes declared input fields and rejects overlapping steps. [The input test](results/verify-rt2.txt) checks caller mutation, bounds, completeness and ownership. The live Chrome and 18,000-tick replay results above exercise the same path.
- **[RT5](changes/RT5.diff)** caps the worker at eight requests, one per crew. Its [deadline test](results/verify-worker-scope.txt) checks the 30-second fail-closed response and a late reply. Each crew has one receipt slot tied to its current geometry. Works runs its own mechanisms and does not dispatch Crossdock trap jobs.
- **[RT1 bounds](changes/RT1-bounds.diff)** were the first intake change. This historical diff records the size, depth and decode limits. Addendum 5 supersedes that reader with RT1b and RT6, retaining the bounds and independently checking worker evidence.
- **RT4.02** stays deferred. The original D11 Pour reducer and state contract are preserved.

## Addendum 4

**Design.** Accessibility opens from the garage and the pause menu. Each of the 28 original bindings and five additional Works keys can be reassigned. Actions that share a key between maps are named together. A duplicate leaves the old key in place and identifies the conflict. The panel also offers hold or toggle steering, driving and cranking, independent glance sensitivity, vertical inversion, field of view, reduced motion, captions, sound, palette and type scale. Double-click returns the view to centre. Pausing, losing focus and leaving a manual chain stop a latched crank.

| Visible verdict | Shape | Sound when enabled |
| --- | --- | --- |
| CLEAR | Circle | Rising double chime |
| BLOCKED | Octagon | Low falling double tone |
| NOT PROVEN | Triangle | Two descending, separated tones |

**Read.** Opus reported a CIE76 colour separation of 64 → 111 under simulated deuteranopia and 52 → 101 under simulated protanopia. The alternate pair’s greyscale contrast is only **1.02∶1**. The game keeps the word and symbol together, including with captions off. The [supplied luminance calculations](sources/colour.json) compare each swatch with the dark backing. They do not establish a difference between two adjacent team colours. These figures do not establish usability with assistive devices.

**Ran.** [Seven contract groups](results/access-controls.txt) checked defaults, conflicts, saved settings, drive latches, camera defaults, verdicts and directional captions. [Twenty-eight DOM assertions](results/access-dom.json) exercised the real UI and match core on both maps. That test substitutes rendering, audio and worker APIs. It does not measure audible output or test a physical assistive device.

**Ran.** [Twenty-three browser checks](evidence/access-browser.json) used the local file in five short Chrome sessions. They covered keyboard focus and conflicts, remapping across maps, a latched drive, pause, settings persistence and the [safety reversal caption](evidence/access-reversal-caption.png). A real bridge verdict retained its word and circular shape in [normal vision](evidence/access-verdict-normal.png), [greyscale](evidence/access-verdict-greyscale.png) and [simulated deuteranopia](evidence/access-verdict-deuteranopia.png). The harness observed no external requests or uncaught page exceptions. Colour simulation cannot establish a player’s experience.

### Seated player

**Ran.** The [seated player audit](results/access-chair.json) found the same Works input verbs, tag adjudication, ten-tag victory and gate plans for both players. [The gap table](works-patches/access-chair.md) separates control, route, reach and scoring results. The Works lift check attaches the rider to the moving platform. It does not simulate coupled rider contacts.

| Remaining gap | Effect in play |
| --- | --- |
| Beacon pickup | Both players can scout, ping and tag. Neither foot role can pick up the Beacon. |
| Beacon win | Neither can score a delivery personally. A machine on the team must carry it. |
| Crossdock stairs | The walker can reach the dock landing. Chair selection is limited to The Works. |

## Addendum 5

### One reader for match saves

**Design.** [The common reader](spine/replay-bounds.ts) handles bounded bytes, decoding and structural limits for both the browser and Node. [Wire and chronology checks](spine/replay-conformance.ts) run before simulation. A classic v4 file uses `right-of-way/4`, a preview uses `right-of-way/4-surface-1` and the historical dispatcher handles `right-of-way/3`. A file with current worker receipts declares `workerSchema: "trap-recheck/1"` independently of the archive version. [The worker check](mech/replay-worker.ts) rebuilds the request from current geometry at the saved tick and crew, compares its digest, runs the local trap proof again and checks the answer. There is a 256-receipt cap. Saving preflights the actual encoded bytes against the 24 MiB limit.

**Design.** A matching replay ends with “Matches this runtime · origin not authenticated”. A successful worker replay also reports the independent recheck. Unsupported or unreproducible worker evidence cannot establish a match. The v0.3 game runs in its historical Node verifier to preserve the old rules and labels.

**Ran.** [Five import cases](results/replay-import.txt) and [12 wire and chronology checks](results/rt6-conformance.txt) include the legacy archive. In a closed test bay, the real worker returned a trap at tick 151. Fresh playback rechecked the geometry and gave a byte-identical save after 360 ticks in [Classic](results/rt1b-classic-save.json) and [Surface](results/rt1b-surface-save.json). A missing worker at tick 150 produced “imported, not rechecked” and no tag-out in [Classic](results/rt1b-classic-unavailable.json) and [Surface](results/rt1b-surface-unavailable.json). [Worker-free saves and bounds](results/verify-worker-save.txt) · [Historical replay](results/rt4-legacy.txt).

**Ran.** [The browser round trip](evidence/rt1b-browser.json) used a [QA-only enclosed bay](checks/rt1b-fixture.ts) and the production worker and save controls. In Chrome, a real worker reported a trapped crew at tick 152. The paused UI saved 365 ticks, one checkpoint and 41 events. A new Chrome process reopened the file and displayed “Matches this runtime · origin not authenticated · worker results independently rechecked”. The earlier tick 151 is the controlled Node run. The asynchronous browser reply arrived one tick later. Neither the test enclosure nor an automatic trap outcome is embedded in the playable map.

### Surface physics

**Design.** **Movement → Surface physics · preview** is opt-in. Classic stays the default. The preview hashes `options.physics = "surface/1"` as part of the continuation. [Vehicle movement](physics/surface.ts) applies traction, rolling resistance and braking before the existing movement check. The checker, margin and witness rules are unchanged. [The surface adapter](physics/yard-surface.ts) uses synthetic Crossdock zones and the apron slope where available. The Works uses compacted ground and slab defaults. This preview does not turn the Works haul-ramp check into a general terrain simulation.

**Read.** The supplied braking reference uses 27.6 m for the secondary brake with a first term of 0.4(v+5). Muse’s source confirmation is pending. **Balance remains open.** The 1,200-match preview cohort is reserved for the cloud. The local tournament uses Classic.

**Ran.** In the [360-tick same-input comparison](results/surface.json), the same flatbed ended at x = −23.327 m in Classic and −32.845 m in the preview, a difference of 9.517 m using unrounded positions. Both passed [save, parse and fresh playback](checks/surface.ts) with byte-identical re-saves. The braking fixtures measured 13.8001 m for service and 27.6000 m for secondary. The apron slope changed from −2.5% to +2.5% when the heading was reversed. These values describe the game fixtures. [Movement assumptions and source notes](physics/SURF-1.md).

**Ran.** [The preview on The Works](evidence/access-surface-preview.png) came from choosing Surface in the lobby and starting a solo match. Chrome reported `surface/1` in both the URL options and match state. The separate lobby check confirmed that Classic starts selected.

### Bot input generation and fixed tapes

**Design.** The new producer is [bots/2](spine/bots.ts). Its [deterministic math functions](spine/deterministic-math.ts) are limited to input generation. The producer version enters new match options and the continuation hash. A fixed tape uses the recorded controls. Older v4 tapes lacking a producer tag keep their original options on playback. The broader rewrite of authored geometry stays out.

**Ran.** [Seed 5308 on the Mac](results/xengine-matrix.json) ran for 600 ticks in Node 22.23.5 and the built-in JavaScriptCore command line. Before the math change, autonomous controls and continuation hashes differed on 468 ticks beginning at tick 4. Gameplay differed on 17 ticks beginning at tick 187. Model differences were zero. With the change all four counts were zero. Fixed-tape playback matched on both engines with either producer. The control holds the version tag constant to isolate the math. [The test](checks/xengine/run.sh) includes a producer-only math lint. JavaScriptCore used the adapters listed in the report. This checks engine arithmetic and playback, without Safari’s DOM or workers.

## Addendum 6

**Design.** The Works garage has its own **Night readiness** panel. A triangle means review, a diamond means the target was met and a dash marks unassessed rows. The two controls let the player change a work light and a crossing warning independently. Even with both targets met, the other rows keep their own results. All targets are game rules. The panel never switches a signal, moves an arm, changes points or enters a replay.

**Ran.** [The site export](checks/night-site.ts) read the seven v4 districts and 18 lanes, including the extended rail spur and access ramp. [The two Python checks](results/night-checks.txt) used [that export](works-patches/night-site.json). The [light map](results/night/light-map.svg) and [task table](results/night/light.csv) show one task meeting its target, five below it and 12 without a placed source. Those 12 stay unassessed. Seven [noise routes](results/night/noise-routes.csv) are within the game target and three exceed it. [Noise map](results/night/noise-map.svg) · [Warning margins](results/night/noise-warnings.csv).

| Scenario run | Initial reading | Changed reading | Control |
| --- | --- | --- | --- |
| Borrow a Pool of Light | 15.464 lx at the coupling pocket | Moving and aiming the tower gives 35.397 lx against the 30 lx target. | Aiming alone falls short. The glare case also fails. |
| The Bell You Can’t Hear | +0.629 dB at 20 m | Bringing the bell to 8 m gives +8.588 dB against the +5 dB target. | With the louder crusher the margin drops to +1.427 dB. The caption says “← West · Crossing bell masked. Wait or reroute via the south road.” |

**Read.** The source check describes an idealized tower and a fixed listener facing north. These are game estimates. The SVGs and the in-game readings make no claim about actual site conditions. [Light calculations](checks/night_light.py) · [Noise calculations](checks/night_noise.py).

## Addendum 7

**Design.** [Crew room](crew-panel.ts) embeds the supplied [runtime kit](crew-assets.ts) in the page. The locker previews the player on a turntable, saves the fitted appearance locally when storage is available and caps the seated build with `chairFit()`. **Walk garage** puts that same body in the shed. The 5 mm tyre gap is a game rule. The highest detail mesh is 1,630,480 bytes. All five runtime GLBs together occupy 3,228,488 bytes before embedding. [Asset credits](CREDITS.md) identify the source packs. The page contains no vendor tree.

**Design.** [Body rules](crew-state.ts) give ranked walkers a 320 mm radius and 1,650 mm eye height. A ranked chair has a 1,280 mm seated eye on the 680 × 1,025 mm footprint. Both move at 1,800 mm/s. Casual and garage exploration use the fitted body. In new personalized Crossdock grids the outer walkers start 250 mm farther in to clear the tunnel wall. Authored script spawns stay fixed. Recordings without crew options retain the earlier setup.

**Ran.** [Four match round trips](results/crew-match.json) covered the two body rules on each map. Each ran 310 ticks, confirmed 56 peer copies of the fitted appearance and reproduced the saved bytes. The seated test player’s eye was at 1,280 mm in Ranked and 1,377 mm in Casual. These were local presence and simulation checks. They do not measure a network connection.

**Design.** The [garage walk](garage-walk.ts) uses the fitted body in free roam. Forward and reverse use straight sweeps, steering changes them to arcs and a turn at rest uses a 5 mm spin radius. A 10 mm margin applies. The same boxes draw and block the added table and low bench. Walkers have a 180 mm step limit in the garage. The chair keeps its 13 mm threshold. The accessibility card reports individual door widths, the straight roll into the crew room and the blocked mezzanine route.

**Ran.** [The native shed check](results/garage-shed.txt) found the two open personnel doors, lockers, original bench and 26 stair risers. The clear span is 890 mm at the crew room. A chair can roll through. The mezzanine blocks the chair at the first stair riser. [Movement checks](results/garage-walk.txt) stop both players at the 720–760 mm table top and the 450 mm seat. They exercise straight, turning and on-the-spot motion. [The contact reader](avatar/wheelchair.ts) narrows the stop to the first contacting pair. The match uses it to name personalized chair contacts while preserving the referee’s movement decision.

**Ran.** All [26 A3 route records](avatar/checks/a3-routes.md) [matched the supplied table](results/add7-a3-compare.log). The separate R1w diagnostic now clears D1. The old reader treated the opening as solid. Only walls hosting openings are split, preserving unrelated wall and jamb IDs. [A5](avatar/checks/a5-walk.md) covered 21 movement cases. The [chair fit sweep](avatar/checks/chair-fit.json) sampled 16,740 bodies. None crossed a tyre, entered the 5 mm gap or lacked a fitted build. The uncapped control found 10,024 failures.

**Ran.** In [headless Chrome at 1,280 × 800](evidence/crew-browser-31fd2d854189-1797617333281/summary.json), the Works garage first painted at 108 ms. The first lit scene was submitted at 1.790 s against the 2 s target. The harness observed ready controls by 2.008 s against the 8 s target. These are different milestones. A separate [garage launch](results/frames.json) in the main suite submitted the first lit scene at 1.383 s.

**Ran.** [Night readiness](evidence/crew-browser-31fd2d854189-1797617333281/night-masked-caption.png) matched all four tower and three warning settings. In [the locker](evidence/crew-browser-31fd2d854189-1797617333281/locker-chair-fit.png) the selected body showed a 2.61 build limit. The editor and preview bounds did not overlap. The tester walked into [the shed](evidence/crew-browser-31fd2d854189-1797617333281/garage-walk-access-card.png), opened the locker with E, saved a wheelchair user, reset to the door and [rolled back inside](evidence/crew-browser-31fd2d854189-1797617333281/garage-walk-chair-entry.png). No external requests or uncaught exceptions were observed.

| Eight skinned crew members | Intervals | Median (ms) | p95 (ms) | Worst (ms) | Over 50 ms |
| --- | --- | --- | --- | --- | --- |
| [Watch bots · Standard](evidence/crew-browser-31fd2d854189-1797617333281/single-standard-eight-skinned.png) | 3,600 | 16.70 | 16.70 | 16.80 | 0 |
| [Split screen · Constrained](evidence/crew-browser-31fd2d854189-1797617333281/split-constrained-eight-skinned.png) | 3,601 | 16.70 | 16.70 | 16.80 | 0 |

**Ran.** Each row pools four independent 15-second sessions including each start countdown. The harness checked that all eight skinned crews were present and the match advanced. Display callbacks held about 60 Hz in both rows, meeting the Standard goal of 60 fps and the Constrained floor of 30 fps at this resolution. These samples measure browser frame intervals. They do not measure the GPU in isolation or constitute a continuous minute of play. The game’s separate 4 ms step target is stricter than the G-lane 6 ms figure. The misses under Performance and delivery still count.

## Reproduction

**Read.** To rebuild, place the unmodified W2B folder at `../right-of-way-works` and the pinned engine with its existing dependencies at `../../moves-answer`, relative to this folder. The HTML and clip play independently of those source trees. The [manifest](MANIFEST.sha256) covers the return files.

**Ran.** Each heavy command used one shared Mac slot. The root verification script acquires its own slots. The Chrome checks use temporary profiles and remove them on exit. The accessibility check reopens its own profile to test persistence. Chrome received a termination signal around 30 seconds into long sessions on this Mac, so the browser runner uses short sessions. Each 18,000-tick export still comes from one uninterrupted match. No package installation, engine edit, commit, push or director change was made.

```sh
zsh heavy.sh zsh checks/release-build.sh
zsh checks/browser-release.sh
zsh heavy.sh zsh checks/clip.sh
zsh verify.sh
zsh checks/verify-ports.sh
zsh heavy.sh zsh checks/run.sh integrated > results/integrated.log
zsh heavy.sh zsh checks/run.sh event-times > results/event-times.log
zsh heavy.sh zsh checks/haul-civil.sh
zsh checks/classic.sh
python3 -I checks/browser-report.py
python3 -I checks/evidence.py
```

## Ideas

- Flag Civil geometry queries that run outside `withModelPacks`. Without the pack scope, a `civil.grading_surface` can disappear from the movement query even though the surface exists in the model.
- Give the walk controller an occupied-height sweep. A ray at eye height can miss a low table, and a tall step allowance can turn a bench into a stair. The game now checks both cases in the shed.
- Make the shadow setup preserve existing material callbacks before the first shader compiles. Overwriting the clothing shader turned the skinned rider white in the yard while the same body retained its colours in the locker.
- Store the physical grading rim alongside the proposed cut so downstream rules can cite the same measured footprint.
- Expose a shared controller interface for the expanded yard. The game currently adapts W2B joint types and explicitly supplies the model pack scope to movement checks.
- Centralize display precision for geometry witnesses. A second door message was enough to produce a cross-runtime discrepancy even when all checkpoint hashes matched.
- Give the scripted driver visible lane and action traces so authors can see the first missed mark without changing their original script.
