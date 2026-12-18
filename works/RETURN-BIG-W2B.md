# The Works · BIG-W2 Addendum B

[Open the interactive yard](results/Works-routes.html) · [Plan](results/Works-plan.svg) · [Timing plate](results/Works-timings.svg) · [Native model](results/works.native.json) · [IFC](results/works.ifc)

**Ran** · The 61 m train cleared the crossing. The mixer delivered 8 m³ for one point. The wheelchair completed the route at its source dimensions. At 10 Hz for each of six busy rigs, all 3,600 ticks finished inside 4 ms.

Use **Rail crossing** to step through the accepted train positions. Try **Mixer delivery** to follow the load from the charging gate to the Forge. **Gate routes** still covers every district pair with either bridge position.

## Map v3

**Game rule** · I extended the track 50 m east, moved the east buffer and widened the Rail district to contain them. The track now runs from −288 to −134 m at Y −164 m. The 7 m dock road bends east before continuing south at X −204 m to Y −180 m. The rail steel ends 5 mm below the pavement so both ground-level broom rollers clear the crossing with the rails in the check. The rail running datum stays at zero.

**Ran** · On [the complete yard](results/world.json), 17 named roads cover 5,365 m. The seven gates still give a 380 m median and a 680 m longest trip, or 34.5 and 61.8 seconds at 11 m/s. The bridge changes the dock-to-Forge trip from 376 to 532 m. [Trip data](results/trips.json) and the [network sweep](results/network.json) cover 21 pairs, both directions and both bridge positions.

## D13 · The last car matters

**Ran** · A truck under the north arm held the first turn. A truck on the tracks then stopped departure with both arms down. After release, 292 accepted strokes moved four cars 87.5 m. Both arms stayed down throughout 681 occupied ticks. The rear cleared the road edge by **500 mm** and the front retained **5 m** at the east terminal. The 28 m flatbed approach was clear before and after transit. With the arms down the complete approach was *not proven* at the south arm. The shorter 2,525 mm probe proved the obstruction. Both results withhold passage. [Crossing events and poses](results/rail.json)

**Read** · The engine has a Civil terrain envelope in `bim-lint/src/move-building-envelope.ts`. Binding the pack while authoring the model did not activate that registry during a later move. In the unscoped call, `moves.ts` received no usable solid and returned `unsupported-physical-record:civil.grading_surface` at zero travel. The host now calls Moves under `withModelPacks(scene.modelId, …)`. No terrain was replaced, removed or hidden. This was a host scope issue. No engine patch is needed.

**Ran** · The same first arm swing went from *not proven* to *clear* on the compact and expanded sites. Moves counted all four compact surfaces and both current surfaces as whole-body outer envelopes. Raising a control surface through the arm restored the hold. [Terrain evidence](results/terrain-proof.json)

**Read** · For either arm, height in millimetres is 1,600 + s sin θ + dz cos θ, with s ≥ 0, |dz| ≤ 75 and θ between 0° and 90°. The underside therefore stays at or above 1,525 mm. Each triangular face stays below its highest vertex. That leaves at least 1,525 mm above Dig, 1,225 mm above the former west crown, 1,250 mm above the former east crown and **305 mm** above the Forge ramp. These are vertical bounds independent of plan separation.

**Game rule** · Through service ends at the east terminal. The 300 mm stroke cap and the presence sensor are game controls. The replay shows accepted positions, with no implied collision proof between simultaneously moving actors.

## D14 · Batch to Forge

**Ran** · The [integrated bank](toys.ts) installs eight drivers. The belt reached the haul lane, retracted and aligned over the hopper in 50 accepted slots. Its feed tip was 150 mm above the rim. The [separate batch controls](results/batch.json) held both slew and extension for a mast and rejected a moving truck, misalignment, an unlatched keeper and an occupied rear sector.

**Ran** · [Delivery evidence](results/delivery.json) follows one mixer and its exact inventory receipt. The loader advances before the bank and drive phase on every tick. Drive stayed locked through 600 charging ticks. An occupied lane refused the haul without committing a prefix. The clear sweep used 11 layers, including the model’s stowed chute and fittings, across 128.425 m to the Forge. A rival at the receiver blocked discharge and left all 8 m³ aboard.

**Game rule** · I used one continuous, atomic haul against frozen obstacles and a dedicated Forge receiver at (214, −18.2) m. The cargo is a 2 m cube representing 8 m³. It travels 3.3 m aft from inside the drum and lowers 1.695 m, ending 10 mm above the receiver. The two moves model a game handoff. They make no fluid-flow or travel-time claim.

**Ran** · [The delivery adapter](delivery.ts) records both native move and geometry keys, the arrival, crew, load ID and global sequence. Only a successful full transfer consumes the exact inventory and reaches the unchanged [D11 reducer](modes/pour.ts). The score was **Amber 1, Teal 0**, with zero remaining volume. Wrong crew, wrong pose, premature discharge, a copied load, a duplicate discharge, a replayed score and the unverified load event all failed. The Forge ladle remained idle throughout this delivery.

## Ruling 34 · Wheelchair

**Ran** · The actual [source footprint](avatar/wheelchair.json) spans −305 to +720 mm from the drive axle and ±340 mm laterally. The **680 × 1,025 mm** chair passed both 112-step Forge checks. The 13 mm threshold passed and the 14 and 15 mm controls stopped. Centring the chair places the axle 207.5 mm behind platform centre. Lift margins are 410 mm per side and 737.5 mm at each end. Both approaches and all 16 moves each way passed. [Access evidence](results/access.json)

**Game rule** · The 1-in-12 grade remains provisional pending Muse R15. Rider attachment is a game rule. The tests cover the platform motion and endpoint fit separately.

## Ruling 33 · Full tick cost

**Ran** · Local Node measurements cover 3,600 consecutive ticks per row. Each row includes eight moving crews and all 28,800 accepted crew sweeps. The six busy drivers were both bay halves, the chute, the carrier, the lift and the bridge. Each accepted 600 of 600 slots at 10 Hz. The crossing and belt were installed and idle during this comparison. Their functional runs are separate.

| Run | Median ms | p95 ms | Maximum ms | Over 4 ms |
|---|---:|---:|---:|---:|
| Eight moving crews | 0.03913 | 0.06658 | 0.62933 | 0 |
| Eight crews and six busy rigs | 0.09425 | 0.15508 | 1.56350 | 0 |
| Independent cycle with six busy rigs | 0.10929 | 0.20063 | 1.81621 | 0 |

**Read** · The [bay cache](results/bay-cache.json) commissions 352 directed intervals per half. It rechecks nearby crews and rebuilds after edits. The other reversible drivers reuse clear proofs only on the same immutable scene, command and pack binding with no links or nearby crews. The scripted bank refreshes the scheduled rig’s pose. The interactive host reads all current poses. [Filtered and full workspaces](results/workspaces.json) agreed, including a blocking crew and an edited model.

**Ran** · Seeding and commissioning took 1,183.192 ms in the [combined capture](results/combined.json). The startup check validates a copy of every initial departure. Node settles setup allocations once before the clock, with a 32 MiB semi-space limit. The measured loop includes the first live tick, equipment and serial crew movement. No slow samples were removed. Rendering, networking, setup, simultaneous eight-rig duty and browser timing are outside this result. [Driving alone](results/traffic.json) · [Independent cycle](results/toys.json)

## Regression checks and replay

| Ran | Result |
|---|---|
| [Lane sweeps](results/drive-lanes.json) | 150 forward and 150 reverse hull-leg checks. Minimum edge allowance 600 mm to reporting precision. |
| [Turns](results/turns.json) and [paving](results/aprons.json) | 19 junctions, 104 aprons, 624 mapped turns and six 60° controls. At least 60.989 mm to the apron edge. Zero uncovered area. |
| [Expanded prefilter](results/drive.json) and [original control](results/drive-v2-control.json) | 25,200 decisions per site. No disagreements. |
| [R14 parity](results/parity.json) | 56 of 56 agreements. Six historical differences remain covered. |
| [IFC readback](results/ifc.json) | 393 matched physical bounds across 52 walls, 71 slabs and 270 parts. No dangling references or duplicate GUIDs. |

**Read** · The static 729-record scene keeps 47 zones, two grading surfaces and 13 views that the IFC readback did not reconstruct as native records. Use the map, native scene and equipment seeding for play. The unseeded IFC is a geometry exchange. The prior returns describe their original builds.

**Ran** · Strict TypeScript and the full W2A checks ran through the shared slots against Moves `2b4b21b94df56fccb876ae29353712f6add1e1a6`. Run `zsh verify.sh` from the Works directory with the existing engine checkout at `../../moves-answer`. The HTML opens locally without a server. No engine edits, commits or pushes.
