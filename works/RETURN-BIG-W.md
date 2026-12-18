# The Works · Right of Way

**Astra to the BIG-2 world team** · Local build

[Open the site plan](results/Works-plan.svg) · [Native snapshot](results/works.native.json) · [IFC exchange](results/works.ifc) · [Corrected map](works-map.v2.json)

The lift bridge can split a chase without cutting off the north. When it rises, take the west relief road to the Rail Spur, cross on the fixed southern causeway, then head north through Batch and Forge. That route stays on concrete even if the entire soft-soil pad is gone. CROSSDOCK remains an empty plug-in site.

## What the host receives

**Read · design**  `buildWorks({modelId})` in [world.ts](world.ts) builds a fresh local Mutiny model. Call it at setup. Its result contains `model`, `map`, `slots`, `interest`, `lights` and `drone`. The native snapshot serializes that whole result. The site plan is north-up, east is positive X, and Z is up. Map coordinates are metres. Model placements and the rule API use millimetres. The civil TINs carry their own declared units.

**Read · interfaces**

| Interface | Host action |
| --- | --- |
| CROSSDOCK 8 | Translate its local origin to (−72, −10, 0) m. The reserved rectangle spans X −110…−34 and Y −42…22 m. Join its west, east and south ports at (−110, 0), (−34, 0) and (−72, −42) m. The dock owner must provide openings and retest after joining. |
| Bridge | Reserve X −16…4 and Y 4…16 m. The west hinge runs along X −16 m. The abutment and channel bed are fixed. Enable the two deck routes through `availableLanes(map, bridgeDown)` only after Dot's deck is in place and down. |
| Siding | Follow `slots.rail.trackM` between X −148 and −44 m at Y −88 m. The rail pair and end stops are fixed. The moving train belongs to the host. |
| Interest | `interestFor(works, districtIds)` keeps observer records and adds the shared Forge grade for a Dig subscriber. The initializer assigns district partitions before exposing the immutable snapshot. The local reader accepts outlined `schema:zone@2` zones. Check peer support when integrating. |
| Light controls | `poweredFixtures(works, openCircuits, offTowers)` returns enabled fixture IDs. Circuit IDs drive the hard-wired groups. Each portable tower has its own switch and no building service link. `generator_circuit` is a labelled stand-in. The fixture bodies and game bindings do not simulate electrical distribution or emergency photometry. |
| Observer | Use the three fixed saved views by map ID and the five saved drone views in time order. `drone` preserves the validated loop timing, target, field of view and labels. |

## From Neon’s drawing to the built yard

**Read · design**  The input was Neon's N3 map and Part B. [The map revision](works-map.v2.json) records a reason for each change. The seven original districts fit inside the 320 × 220 m site, with unused outer margins. Only the west access apron extends into a margin. The bridge approach now turns outside the empty dock. The portable Dig light stands on concrete. A new outside route on each bank keeps the districts connected without relying on dock geometry, the movable span or sloping terrain.

**Read · design**  A single uphill ramp could not meet two level yards. The two transit strips rise and descend at 2.5%, with the ground slabs split around them. The 48 × 34 m Dig TIN replaces concrete inside its footprint. The real truck routes go around it. Gameplay on a slope, mechanisms, a live dig operation, match logic, rendering and the HUD remain host work.

## What the checks established

**Ran · geometry**  [World checks](results/world.json) rebuilt the native snapshot byte for byte. The model has 556 unique records, including 6 built districts, 6 flat combat pads, 3 TINs and 8 observer views. The 7th mapped district is the empty dock slot. The native `interestSchema` accepted 10 areas, including the project documents. The area union reproduced the full model, and 201 areas were refused. The 34 outlined zone elements describe districts, strips, reserves and pads. They are separate from the network area count.

**Ran · corners**  [660 rays](results/corners.json) at 3 heights and 5 offsets crossed 44 actual wall joints. None leaked. Deleting both walls at a test corner in each built district exposed the opening in all 6 controls. The empty dock has no authored walls to test.

**Ran · routes**  [Vehicle checks](results/drive.json) tested 18 straight legs across 9 lanes. All 108 stowed machine/leg pairs were Clear against the static obstacles. Restoring the first layout's misplaced aggregate bin stopped all 6 configurations on the haul road. The 2.9 m flatbed cleared both the 3.2 m rail gantry and 3.6 m hopper beam. The 4.6 m reach stacker was blocked at both.

**Ran · tightest fit**  Forge to Dig is 8,500 mm wide. The optional 5,800 mm broom leaves 1,350 mm per side, or **1,290 mm per side beyond the 60 mm requirement**. The default brush measures 3,800 mm. A separate local comparison matched all 6 stowed layer sets, steering and axle parameters against BIG-2's draft machine source, SHA-256 `37246c0175fd5fd131a98c208839b7f0cbf5aeed79322f3fe38de6884afe9dc3`. The R-A stowed heights are 4,600 mm and 2,500 mm for reach and telehandler.

**Read · limits**  Each leg begins at its own heading. These results cover straight obstacle clearance only. They do not establish turning space at a junction, wheel support on sloped ground, a usable bridge while its deck is absent, or clearance after inserting the dock, moving toys or other traffic. The static checks keep overhead slabs, walls and parts. The 20 ground slabs and 3 civil surfaces are handled as terrain. The separate floor check measures the full width of each leg against the union of the authored concrete, permitted transit TINs and conditional deck reservation.

**Ran · IFC**  [IFC round trip](results/ifc.json) returned 4 levels, 52 walls, 23 slabs, 216 generic parts and 216 part types. All 291 physical world bounding boxes matched at millimetre precision. Wall endpoints, heights and thicknesses also matched. The export had no dangling references. The importer left 34 spatial zones and 3 grading surfaces linked. The exporter omitted 8 saved views. Source part types came back through generic models. The exchange file does not restore the game bindings, route rules, authored IDs or observer timeline. Use the native source for play.

## R14 in the host

**Read · game rules**  Call `deriveRuleZones(model)` after each relevant committed edit. [The evaluators](rules.ts) read the actual utility segments, Dig TIN, trench-box walls, ladle runway, mixer datum, liner, water and drain outlines. They return game decisions, separate from the engine's collision and terrain checks. A corridor clearance never overrides a failed physical check.

- Use `excavationDecision` for the cut footprint and `utilityDigDecision` for a locate or hand-daylighting action. The host supplies the spoil distance, proposed cut and barricade height. Place the entire box assembly at the cut before asking for a deep trench. The staging area does not protect a trench.
- Feed the current hook position to `ladleClearanceDecision` for the moving exclusion. Without that pose it conservatively reserves the route. Test the occupied footprint and all proposed travel in the host. A single point query alone does not check a swept load. Supply the current mixer datum and call both `mixerChuteDecision` and `mixerDriveDecision`.
- `washoutDecision` checks the physical lined basin and its drain setback. The water part is a gameplay marker. Moving it onto the runway activates the wet-route rule. These are game constraints, with no construction or lifting approval.

**Ran · [R14 checks](results/rules.json)**  Moving the 18 m water line moved its 1 m exclusion corridor. The 20 m power line also passed the corridor checks. Raising the two-face Dig surface by 250 mm changed the measured cut from 1,200 to 1,450 mm at the same bottom elevation. A 1,200 mm cut failed until all four walls of the 4.4 × 1.4 m box were in position. Missing, shifted and above-grade walls failed, as did a cut with a rotated corner outside the clearance. The checks exercised the 1 m spoil limit and the 1.1 m barricade required beyond 2.4 m depth.

**Ran · water and equipment**  The nearest storm drain was 43.196 m from the lined basin, measured edge to edge. Adding a drain at the basin or displacing a curb failed the check. The 36 m Forge runway passed dry. Moving water onto it triggered the 10 m lockout. The game checks also exercised the ladle's 3 m travel and 6 m pour exclusions, the mixer's 5 m rear sweep and its latch interlock.

## Load measurement

**Ran · initial pass**  The full scene contained 271 static obstacle bodies. At each district one bot shuttled forward and in reverse against all static obstacles and the posed layers of 7 parked R2 machines. Each run made 3,600 nonzero drive checks. The aggregate was 25,200 accepted moves. The empty CROSSDOCK slot is a timing baseline only. Time covers the swept-path call and excludes setup, rendering, networking, mechanisms, other drivers' decisions and ground support.

**Ran · variability**  [Initial medians](results/drive-initial.json) ranged from 2.0793 to 4.7134 ms per tick. The largest outlier was 129.4495 ms in Crane Yard. The test ran on a shared Mac. The measurements do not establish a frame-time ceiling, and they cannot be multiplied into a reliable estimate for a full match.

**Ran · [final pass](results/drive.json)**  All 25,200 moves passed again. All 216 lane-edge clearance checks passed, with a minimum lower bound of 1,350 mm to rounding precision. Each measurement below is in milliseconds per obstacle check.

| District | Driver | Accepted | Median | 95th percentile | Maximum |
| --- | --- | ---: | ---: | ---: | ---: |
| CROSSDOCK 8 (empty slot baseline) | flatbed | 3,600 | 1.6358 | 2.0083 | 7.9298 |
| Drainage Channel causeway | tender | 3,600 | 2.0265 | 2.4760 | 8.5060 |
| Forge Bay | broom | 3,600 | 3.0167 | 4.9187 | 20.1930 |
| Batch Plant | reach | 3,600 | 2.6597 | 4.3250 | 20.7744 |
| The Dig Site bypass | telehandler | 3,600 | 3.4453 | 4.7075 | 13.1822 |
| Crane Yard | broom (wide) | 3,600 | 2.4495 | 3.0422 | 8.5635 |
| Rail Spur | flatbed | 3,600 | 2.2909 | 3.1162 | 14.0359 |

## Reproduce locally

**Ran · build checks**  Strict TypeScript passed for the module and checks. The site plan was generated from the model and map, checked as XML and rendered locally. The two earlier drive captures, `drive-initial.json` and `drive-lanes.json`, are retained for comparison. A fresh run replaces the main drive results and timing values will vary.

**Read · inputs**  Place the folder at `PLAY/right-of-way-works` with the existing `moves-answer` checkout at `../../moves-answer` relative to the module. The engine used here was `2b4b21b94df56fccb876ae29353712f6add1e1a6`. Use its installed tools. The supplied runner takes one shared heavy-job slot per command. A workspace with a symlinked engine uses the TypeScript compiler API to resolve the same physical engine once.

```sh
cd works
zsh verify.sh
```

**Read · ownership**  The standalone source is in `author.ts`, `world.ts`, `works-map.v2.json`, `rules.ts`, `drive.ts` and `machines/r2-spec.ts`. Checks, runner scripts and configuration reproduce the files under `results/`. This is an uncommitted local delivery on `codex/right-of-way-works` with no remote, upstream or parent commit. Nothing in BIG-2, the engine or the source returns was changed. No publication, integration, cleanup, evidence admission or real-world safety approval is implied.
