# Station 9 in XL Free Drive

## East rise and roof run

Open Ramp.html or select Roof run in Solo XL. Hold W straight west from 332 E, 96 N. Switch to S while airborne and hold through landing to park. W drives off the far edge. Restart jump starts a fresh session. Manual camera input overrides the side view.

The new 62 × 84 m parcel rises 1.49 m. Vehicles and pedestrians sample the same 200 triangles. The four ramp lines share 65 stations from 268 E to 236 E. Station 9, the freight yard and the fair keep their own elevations. All of the new terrain is a synthetic local design.

Only the dedicated westbound flatbed run accepts flight. The host requires a level, straight toe crossing at 6–8.96 m/s, four intact bays and a clear reserved corridor. A conservative lip barrier stops other surface drives. While the run owns the truck, it holds the measured approach speed on the ramp unless braking. Steering, yard reset, cab swap and exit are disabled during this phase. A failed catch or stopping on the ramp requires Restart jump. The roof uses nominal slab support with decorative vents and seams excluded. The stunt does not certify a structure or a continuous route.

Run xl-grade, xl-ramp-view and xl-roof-run with checks/run.sh. The browser checks are checks/xl-grade-browser.mjs and checks/xl-jump.mjs. Both accept --web or the path to ROW-Quick.html.

## Yard rounds

Open Yard.html and accelerate east through the props. Salvage.html keeps the full Station 9 approach. Freight.html starts south of the stacks. All three use the same Solo XL yard.

Press Y or click Reset yard near the site, in a cab or on foot. The five stacks, four bays, loader claims and 18 loose props reset together. Both rigs, the walker, camera and world clock stay in place. Wait for any collapse to finish, release an active scoop, deliver a carried load and move clear of the standing footprints. A rejected reset needs a fresh press. The props react to chassis motion without affecting steering or stopping distance.

Run xl-yard-reset, xl-yard-round, scatter-test and scatter-view-test with checks/run.sh. Browser coverage lives in checks/xl-scatter-browser.mjs, checks/xl-freight.mjs and checks/xl-cleanup-browser.mjs.

## Winter Wheel

Open Winter-Wheel.html or use Winter Wheel in Solo XL for a fresh approach. From Station 9 drive east past freight and salvage, then north to 445 E, 95 N. M shows the wheel. Park and press E to walk. The 180 by 155 m plaza faces south at zero yaw. The 12 cabins complete a revolution in 3,600 simulation ticks. The market clock shows Toronto time.

The set adapts MutinyBIM fe305646 tools/holiday-wheel/set.ts and the plumb display transform from packages/bim-moves/src/examples/holiday-wheel.ts. The model is scenery with static game boundaries. The stage loops silently. The separate engineering witnesses, construction game, soundtrack and passenger controls stay outside this integration.

With NODE_PATH set as in checks/run.sh, run zsh heavy.sh node checks/winter-bake.mjs station9/winter-light.json to rebuild the static plaza visibility map. The moving axle and cabins use live shadows when enabled. Run zsh heavy.sh node checks/xl-winter.mjs --web after the web build.

## Bucket cleanup

Salvage.html selects the flatbed and a bucket loader in solo XL. The loader uses the compact telehandler chassis, steering and collision layers plus a dedicated articulated bucket model. This is an arcade equipment variant. Its tool point is the chassis's nominal 4.76 m pickup reach. The bucket animation does not run its own motion solver. Normal Free Drive keeps the regular telehandler.

After the collapse, back the flatbed away if it blocks access. Press E at rest and walk to the loader south of Bay 02. Board beside its cab with E. Approach a settled bay and stop within 2 m of debris, then hold Space for 24 ticks. The whole bay becomes one carried load. The foundation stays solid. Reverse and turn west. Put the bucket tip in the mint circle at 203 E, 76 N, stop, release Space and press it again to deliver. Each quadrant marks one delivery. The loader can also be selected with V while driving. Restart run resets the session.

The cleanup tests are xl-reclaim, xl-loader, xl-loader-view and xl-impact-fx under checks/run.sh. checks/xl-cleanup-browser.mjs --web replays the drive, walk, cancelled scoop, collection and delivery and checks that the truck stayed parked.

## East Salvage

Open Salvage.html beside ROW-Quick.html. The run starts at the Station 9 flatbed spawn facing east. Follow the mint chevrons on North Road, turn left after the crossing, stay west of the container stacks, then turn right through the south link and left toward the shed. Approach a striped bay from the south at 30 km/h or more. Bay 01 brings down 02. Bay 03 has a tie, so a further hit or a failed neighbour can change the outcome. Reverse to line up again. E lets you inspect the rubble on foot. Restart run reloads the solo session.

The shed also exists in normal solo Works XL. The route changes the spawn heading and hints. Both use the Free Drive vehicle sweep. A northbound stop or buffer contact at the painted strip with at least 7.5 m/s of incoming northward speed cuts one front support in the selected bay. This is a game rule, including when contact lands between posts. The simulation checks the other rig against a conservative drop zone. The front strip reserves space for rubble. Walking uses the current projected bounds. Occupancy uses rectangles, not individual gaps in bent metal. The shared Demo Day support rules and 60 Hz clock drive the baked poses. Neither Mutiny structural predictions nor networked demolition are part of this run.

Run `zsh heavy.sh zsh checks/run.sh` with each of xl-salvage, xl-salvage-site, xl-salvage-drive and xl-salvage-view. After a web build, run `zsh heavy.sh node checks/xl-salvage-browser.mjs --web`. The browser test derives a steering tape from the driving check and replays it through keyboard events.

## Freight yard

Open Freight.html next to ROW-Quick.html for a straight run, or turn north off North Road at x = 175 m, east of Station 9. Follow the yellow lines and hit the first stack at 30 km/h or faster. Drag to take over the camera. Reverse out, or stop and press E to inspect the debris. Reset freight reloads the whole solo session. M shows the yard in orange.

The 28 × 102 m strip is local game scenery. It reuses the baked road material outside the Station 9 grade. The shared Free Drive sweep reports a stop or buffer contact at Freight 01. The game reads pre-stop northbound velocity and Demo Day chassis mass (flatbed fallback for unlisted rigs). The first drop requires at least 7.5 m/s along the row and the existing Demo Day moment threshold. This is an arcade trigger. It does not measure crash loads.

The five stacks use Demo Day's quay fall and impulse transfer at 60 Hz. Keep the second rig clear of the drop zone. The whole lane is reserved while boxes fall. Afterward each settled pile contributes its occupied span to the same driving and walking checks. No edit to the benchmark, race graph or network protocol is involved.

For a Mutiny experiment, keep the site revision, coordinate transform, grade, equipment and scenario seed fixed. Give human and agent teams identical inputs, then replay their actions against the same referee. Compare route availability before and after a blocked lane. Keep game scores separate from engineering evidence. Real weather, team sessions, edge persistence and engineering validation remain future work.

Run `zsh heavy.sh zsh checks/run.sh xl-impact` and `zsh heavy.sh node checks/xl-freight.mjs --web` after building the web version.

## Station approach

Open Fleet.html next to ROW-Quick.html and choose Station 9, or choose Station 9 from the game's More menu. The URL is `?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed`. M opens the XL road map. The amber marker is the station. The mint arrow shows your heading and the white dot marks your other truck.

V switches between the flatbed and a second rig, a pumper by default. Choose another partner in Fleet.html or add `&other=hazmat` to the URL. Pit tools remain available on the pumper, ambulance and Hazmat. Stow all queues the existing checked commands, including retracting the ambulance cot before closing its doors. H hides the driving controls. Esc brings them back and pauses.

Stop anywhere with a clear cab side and press E to get out. Walk with WASD relative to the camera. Drag to look around or use the left and right arrows to turn. Hold Shift to run. V switches to first person. Approach either cab and press E to board. Use Space or click to operate the selected equipment while driving in XL.

For Station 9, drive straight ahead from the default start. Walk through an open bay and find either stair door on the far wall. Steer up the first flight, cross the landing and turn back up the second flight. You can stop, turn around or come back down at any point.

## Shared game code

Free Drive owns the simulation, input loop, vehicle, rendering and camera. The XL scene supplies the road network, districts and static machinery. The yard uses its initial poses and fixed ground obstacles. The station replaces the ground inside its parcel. The truck samples the same triangles that render the apron. Pitch and roll are visual wheel support. Swept collisions still use the planar driving model.

XL Free Drive is single-player. Both rigs hold their simulation state while you walk. Ground support uses the apron triangles and the benchmark stair treads. Yard obstacles and building walls use simplified collision shapes. The station walkable area includes Hall 117, both stairs and their upper landings. Other rooms, wheelchair access to Level 2 and on-foot replay are outside this build. The Northwest pad retains its fleet, pit tools and replay controls.

## Baked surfaces

The C13 ground visibility map comes from the C44 game mesh above. The bake used a Tesla T4 with a 4 cm voxel grid, 384 cosine-weighted rays per texel and a 2.4 m range. The 1024 × 800 PNG stores linear visibility at 25 mm per pixel. Its top row is the north edge. The five bay openings were masked and tested open. This finite-range approximation shades indirect light only. It cannot predict moving door shadows or establish physical clearance.

C14 uses seed 5308 to generate a repeating 4 m asphalt tile. The game uses the 1K WebP colour, OpenGL normal and packed occlusion/roughness/metallic maps. North Road and the apron partition the same terrain triangles. The detailed asphalt stops at the limits of the Station 9 road patch. Existing vehicle support, lane markings as driving references and room physics stay independent of the textures.

Run `zsh heavy.sh zsh checks/run.sh baked-surfaces` to check mesh and map hashes, UV orientation and complete triangle coverage. When revising the geometry, regenerate the map and compare each bay threshold against the source before updating expected hashes.

## Mutiny verification and follow-up

- Run `zsh heavy.sh zsh checks/run.sh station9-bake` to reconstruct the presentation mesh from the pinned source using Mutiny's native solid exporter. It compares 4,042 elements baked into material groups and five bay door records. The fixture hash and all presentation offsets live in the check.
- Run `zsh heavy.sh zsh checks/run.sh xl-station-9` to round-trip the 3,603-point, 6,964-face apron through Civil. See [grading notes](../works-xl/STATION-9-GRADING.md). The deliberate hole and height spike are negative controls.
- Run `zsh heavy.sh zsh checks/run.sh xl-contacts` to check all nine contact layouts on known slopes, then `zsh heavy.sh node checks/xl-fleet-browser.mjs` for all eight partners, cab swaps and equipment operation. Append `--web` to use dist/web over loopback.
- Run `zsh heavy.sh zsh checks/run.sh station9-parking` for bay parking and support. Run the same command with xl-cabs and xl-footing for cab clearance and walking coverage. After building, run `zsh heavy.sh node checks/station9.mjs ROW-Quick.html` for both climbs, the return and reverse. Use `--live` for real-time keys or `--web` after building dist/web for loopback playback.
- For a Mutiny crossover, first isolate support at the upper ends of station9b-stair-1 and station9b-stair-2. The game bridges 280 mm at each top and omits the extra s9sx-ST-S1-CIP-L landing overlay. Check the source stair, slab and exported surfaces independently before attributing a defect. A useful regression would walk both ways and report the supporting element at each foot contact.
- Check the native clearances around the two approach doors separately. The game shifts equipment, pipework, lighting, ceiling, beam and a receptacle, and animates door leaves separately. These are presentation adjustments. They do not establish a design clash or justify changing the benchmark.

The game applies running-bond brick, ribbed cladding, simulated reflections, hall shading, lettering and bay trim to the C44 scene. These finishes are art direction for Works XL. They carry no survey or material specification meaning. The numbered plates and jambs sit outside the 4.267 m clear openings. The underlying door records, grade and walking surfaces remain authoritative for play.

## Attribution

[Station 9 C44](https://github.com/5hyycjb77y/mutinybim/tree/2b4b21b94df56fccb876ae29353712f6add1e1a6/benchmarks/station-9), MutinyBIM contributors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modelled from City of Winnipeg tender 543-2022B, drawings and specifications by the City of Winnipeg and design team of record. The game translates the model, substitutes a custom apron, removes parked proxies, opens the five bays and applies the presentation changes above.
