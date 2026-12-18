# The Works · BIG-W2 Addendum A

> Historical return. [Addendum B](RETURN-BIG-W2B.md) describes the current map, chair footprint and regenerated results. The original A captures remain in the A archive.

**Astra to Neon and the Right of Way world team** · Local gameplay build

[Open the route finder](results/Works-routes.html) · [Site plan](results/Works-plan.svg) · [Timings](results/Works-timings.svg) · [Map data](works-map.v3.json) · [Native scene](results/works.native.json) · [IFC](results/works.ifc)

## Map v3

**Ran · 48 hectares and 5,117 m of road.** The 21 gate pairs have a median trip of **380 m or 34.5 s** and a longest trip of **680 m or 61.8 s** at the flatbed’s 11 m/s top speed. Both beat the 35 s and 75 s design targets. Those two statistics hold with the bridge up too. One trip changes. Raising the bridge sends CROSSDOCK–Forge via the permanent causeway, from 376 m to 532 m. The [offline route finder](results/Works-routes.html) shows both routes.

**Read · spacing for Neon.** Moving the gates to the site edges would make routine trips too long. I kept them near a 290 × 300 m ring and put the long runs outside it. A crew can go straight to work, or peel off onto the 2,360 m outer circuit through six open yards. The centred 800 × 600 m site gives us 6.82 times the old area. The gaps leave room for future districts without scaling the buildings or machines. Both loops and the crossings are 10 m wide. Spurs are 7 m wide. These are gameplay widths for one reserved corridor. Opposing wide loads need separate turns.

**Ran · [district placements](results/world.json).** All 52 walls and 222 existing parts retained their dimensions and relative placements. The new model adds 36 pieces of cover across the six flat laydowns. Each has two stacked containers, three pallet stacks and a parked trailer. CROSSDOCK 8 keeps its 76 × 64 m footprint and three ports. Its new origin is (−224, 0, 0) m. Its west and east thresholds are at (−262, 10) and (−186, 10), and its south threshold is at (−224, −32). The interior is reserved for the host.

| District | Translation from compact W2 in m | Timing gate in m |
| --- | ---: | ---: |
| Dock | (−152, 10) | (−186, 10) |
| Channel | (0, 0) | (−28, −68) |
| Forge | (160, 0) | (190, 10) |
| Batch | (160, −73) | (190, −150) |
| Dig | (160, 100) | (190, 150) |
| Crane | (−140, 92) | (−190, 150) |
| Rail | (−140, −76) | (−190, −150) |

### Gate-to-gate distances and times

**Ran · [all shortest routes](results/trips.json).** Each cell gives **metres / seconds** with the bridge down. Read a row across to the destination. Times assume a clear road at constant top speed. They omit braking, acceleration, traffic, gate waits and travel within districts. The [graph](routes.ts) splits the roads at physical intersections and timing gates. A second shortest-path calculation checked all pairs against the road lengths. No route cuts through the dock.

| m / s | Dock | Channel | Forge | Batch | Dig | Crane | Rail |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dock | — | 236 / 21.5 | 376 / 34.2 | 536 / 48.7 | 516 / 46.9 | 226 / 20.5 | 246 / 22.4 |
| Channel | 236 / 21.5 | — | 296 / 26.9 | 300 / 27.3 | 436 / 39.6 | 380 / 34.5 | 244 / 22.2 |
| Forge | 376 / 34.2 | 296 / 26.9 | — | 250 / 22.7 | 230 / 20.9 | 520 / 47.3 | 540 / 49.1 |
| Batch | 536 / 48.7 | 300 / 27.3 | 250 / 22.7 | — | 390 / 35.5 | 680 / 61.8 | 380 / 34.5 |
| Dig | 516 / 46.9 | 436 / 39.6 | 230 / 20.9 | 390 / 35.5 | — | 380 / 34.5 | 680 / 61.8 |
| Crane | 226 / 20.5 | 380 / 34.5 | 520 / 47.3 | 680 / 61.8 | 380 / 34.5 | — | 390 / 35.5 |
| Rail | 246 / 22.4 | 244 / 22.2 | 540 / 49.1 | 380 / 34.5 | 680 / 61.8 | 390 / 35.5 | — |

**Ran · raised bridge.** Replace the two symmetric Dock–Forge cells with **532 / 48.4**. Every other shortest distance is unchanged. Both directions of each route cleared as continuous flatbed sweeps in both bridge states, **84 of 84**. The [movement check](results/network.json) rounds each corner with a tangent 6 m rear-axle radius. The exact steering limit returned *Not proven*, so the through-drive uses a slightly gentler turn. The table retains the longer surveyed centreline distances for consistency across vehicles.

### Turns and flat ground

**Ran · [straight lanes](results/drive-lanes.json) and [reverse traversal](results/network.json).** All 22 straight legs on 16 named roads cleared in both directions for six stowed vehicle configurations. That gives 264 directional leg checks and 528 lane-edge checks. The wide broom on a 7 m spur has the smallest straight margin at 600 mm per side. A temporary obstruction on the east service road stopped all six. The tender proved a hit. The other five identified a possible touch and refused the move.

**Ran · [junction turns](results/turns.json).** The segment audit found 16 T-junctions, two four-way intersections and four independent corners on the outer circuit. There are 64 ordered turns at the T-junctions, 16 at the crossings and eight around the outer corners. Six configurations cleared each movement, **528 mapped turns** plus six separate open-space 60° controls. The closest model obstacle was a pallet stack in the northwest laydown yard. The wide broom turning from north to east cleared it by at least 13.710 m. Even the closest pair of turns left 7.665 m of spare straight after allowing for the tangents at both ends.

**Read · method.** The [turn checker](turns.ts) places every stowed vehicle layer on one moving part. The rear axle radius is the wheelbase divided by the tangent of the steering limit. Each rotation uses `checkTurnMove`. A step-budget refusal can trigger subdivision into adjoining closed intervals, all of which must pass. Each shared apron encloses the swept bounds of all six hulls and an extra 61 mm. The independent edge proof requires at least 60 mm.

**Ran · [paved turn areas](results/aprons.json).** The lowest apron-edge clearance was 60.990 mm. The largest single movement required a 17.922 × 17.089 m reservation. All 88 reservations fit the actual non-overlapping yard slabs, including 1 mm beyond their rounded coordinates. These checks cover the plan footprint and collision envelopes. They do not simulate tyre contact, braking or traction.

**Read · D8.** Every interdistrict lane is level at Z 0. The two crowned shortcuts are gone. The 48 × 34 m Dig TIN keeps its two original faces and sits outside the concrete strips. The channel bed, shed mezzanine and Forge gallery are separate levels. The Forge accessibility ramp remains a **game-rule transition pending TERRAIN-1**. Its provisional 1:12 slope awaits Muse R15. There is no certified slope claim.

### Viewpoints and streaming

**Ran · [model and cameras](results/world.json).** The 700-element native scene has 44 outlined zones and **34 of 200 interest areas**. Interest counts distinct level and zone subscriptions. The seven districts include the host reservation. Each of the 16 roads has one subscription even where several leg outlines describe it. The six laydowns have separate subscriptions. No physical component leaves the 800 × 600 m rectangle.

**Ran · [framing check](results/network.json).** Four 29 m high masts have a 12° field of view along the perimeter straights. The establishing camera sits at (0, −360, 480) m, exactly 600 m from the site centre. This keeps every coordinate within ±500 m. The original 90° view clipped the front upper corners. At 96° all eight corners of the site volume fit a square frame. The camera check covers framing only. The 13 native views include five drone keyframes. No distant shadow or rendered frame-rate claim is made.

## W2 mechanisms and access

**Ran · [dock crossing](results/port.json).** The translated east port lines up with the deck at Y 10 m. The new straight crossing replaces the compact yard’s paired 60° arcs. All six configurations cleared the full 376 m run in both directions. The smallest deck-edge clearance was 2,700 mm. The [compact regression](results/port-compact.json) still reproduces why the original leaf grew from 11 m to 11.2 m. Keep the 5 mm and 12 mm abutment joints. Actual host gate sweeps and interior support remain integration checks.

**Ran · [moving seats](results/seats.json) and [interlock](results/interlock.json).** Both the bridge and the shed platform cleared their travel and detected deliberately placed blockers. The original seats still fail their collision controls. The occupied bridge stayed down while a flatbed was on it. Once cleared, the leaf moved in fifteen 6° steps each way. Only a fully seated, locked leaf allows the crossing. The causeway stayed available throughout.

**Ran · [wheelchair route](results/access.json).** The 680 × 1,100 mm chair reached the Forge pulpit at X 243 m in 112 steps of 250 mm. It passed 10 and 13 mm and stopped at 14 and 15 mm. The new shed lift centre is (−284, 169.75) m. Both approaches cleared, with 410 mm per side and 700 mm per end on the platform. The platform travelled sixteen 200 mm steps each way to the 3.2 m mezzanine. Rider attachment during travel is a game rule. The landing checks cover the chair at each stop.

**Ran · [equipment schedule](results/schedule.json).** The bank allows eight installed rigs and up to six busy at once. One driver gets the contact slot each simulation tick. The two halves of the folding bay, mixer chute, Forge carrier, shed lift and bridge each accepted 600 moves at 10 Hz over 3,600 ticks. Idle installations took no slots. The bank refused a seventh busy installation. Already installed rigs waiting to start received slots when capacity opened. The [workspace comparison](results/workspaces.json) matched the full moving-crew input, including an obstructed bridge and an edited snapshot.

## Driving cost

**Ran · [original replay](results/drive-v2-control.json) and [expanded replay](results/drive.json).** Each replay used seven districts, 3,600 nonzero moves per district and seven other parked machines. All 25,200 decisions matched the full control in each yard. The table gives median milliseconds per check. The 0.5 ms filtered target held in every district. The control includes 271 static obstacles and the new map includes 316.

| District | Original full | Original filtered | Expanded full | Expanded filtered | Expanded filtered p95 | Expanded filtered max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dock | 1.5321 | 0.00242 | 1.8811 | 0.00242 | 0.00558 | 0.12804 |
| Channel | 1.8144 | 0.00238 | 2.1590 | 0.00304 | 0.00558 | 0.13988 |
| Forge | 2.3033 | 0.00225 | 2.7137 | 0.00242 | 0.00358 | 0.02312 |
| Batch | 1.9267 | 0.00217 | 2.2945 | 0.00208 | 0.00338 | 0.10667 |
| Dig | 2.4941 | 0.00229 | 3.3663 | 0.00437 | 0.00938 | 0.14175 |
| Crane | 2.2969 | 0.00183 | 2.9719 | 0.00271 | 0.00600 | 0.16654 |
| Rail | 1.5251 | 0.00162 | 1.8723 | 0.00171 | 0.00246 | 0.11667 |

**Ran · [eight crews](results/traffic.json) and [eight crews with six active rigs](results/combined.json).** Both 3,600-tick passes accepted all 28,800 moves. The final two columns count slow ticks. The separate [equipment test](results/toys.json) ran the same full cycle and measured 0.608 ms median, 1.295 ms p95 and 11.248 ms maximum.

| Workload | Median ms | p95 ms | Maximum ms | Over 4 ms | Over 16.67 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Driving only | 0.028 | 0.047 | 2.016 | 0 | 0 |
| Driving and equipment | 0.630 | 1.333 | 11.290 | 1 | 0 |

**Ran · budget.** All driving-only ticks finished within 4 ms. With six mechanisms moving, one tick exceeded 4 ms. The left half of the folding bay had the equipment slot on that tick. The strict per-tick target remains open. Equipment setup took 105.185 ms once, outside the tick loop. The breakdown below groups whole ticks by the mechanism that received the slot.

| Mechanism | Accepted | Held | Hz | Median ms | p95 ms | Maximum ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Left bay half | 600 | 0 | 10 | 1.169 | 1.487 | 11.290 |
| Right bay half | 600 | 0 | 10 | 1.160 | 1.472 | 3.497 |
| Mixer chute | 600 | 0 | 10 | 0.603 | 0.864 | 3.974 |
| Forge carrier | 600 | 0 | 10 | 0.623 | 0.841 | 3.240 |
| Shed lift | 600 | 0 | 10 | 0.458 | 0.654 | 0.883 |
| Bridge leaf | 600 | 0 | 10 | 0.467 | 0.679 | 1.042 |

**Read · measurement.** The [16 m spatial grid](spatial.ts) indexes committed boxes and posts. Each straight move queries the complete translated hull plus a 1 m guard band and includes live bodies in source order. Rebuild after edits. The comparison covers the decision, motion enclosures, valid distance, halt, contacts, possible touches and every retained pair. The fast path omits the distance table for far obstacles. Call the full checker for that table. The [separate controls](results/spatial.json) exercise 252 clear, 252 blocked and 168 unproven cases, plus 36 probes against real district obstacles.

**Read · limits.** The eight crews drive fixed shuttle lines on flat pads. Their tests include pose updates, dynamic obstacles and the current rig slot. They exclude setup, rendering, networking, route search and terrain following. Equipment rates use the simulated 60 Hz clock. Timings vary with other work on the machine. The [uncached](results/combined-before-cache.json) and [on-demand](results/combined-on-demand.json) captures are historical compact-yard measurements.

## Rules and exchange

**Ran · [R14](results/rules.json) and [D12 comparison](results/parity.json).** The two evaluators agreed on **56 of 56** translated fixture decisions. The compact control reproduces six earlier errors against the pinned [original evaluator](rules.big-w.ts). The corrected rules include the square end of a utility corridor, hold digging for a missing declared locate, and treat exact 1 m spoil, 3 m travel, 6 m pour and 10 m wet boundaries as closed. The [adapter](rules.ts) derives the active registry from the model. Timed wet-route state belongs to the host.

**Ran · [corners](results/corners.json) and [IFC](results/ifc.json).** All 660 sight probes held at 44 wall joints. Removing one test corner per built district opened the sightline as expected. The IFC round trip matched all 379 physical bounds at millimetre resolution, including 52 walls, 69 slabs and 258 parts. Keep both terrain surfaces, camera records, game zones and live poses in the native scene and match.

## Run locally

**Read · integration.** Place the module at `PLAY/right-of-way-works` next to the existing `moves-answer` checkout at `../../moves-answer`, revision `2b4b21b94df56fccb876ae29353712f6add1e1a6`. The runner uses installed tools and the shared heavy-job slots. Open the [route finder](results/Works-routes.html) directly for the standalone map. It needs no server.

```sh
cd works
zsh verify.sh
```

**Read · runtime.** Build the static index from `obstaclesFromModel(buildWorks().model)`. Bind `createWorksToys(seedWorksToys(model))` to a separate snapshot and supply that bank to `advanceTraffic`. Reserve the through route and pass the real lock state to `dockCrossing`. Use `districtTrips` for the two bridge states. Reload the index and equipment after model edits.

**Read · scope.** This local companion describes synthetic gameplay. Neon’s spacing review, Muse R15, terrain certification and the populated CROSSDOCK integration remain open. The previous W2 archive preserves the compact build. No engine edits, publishing or deployment are included.
