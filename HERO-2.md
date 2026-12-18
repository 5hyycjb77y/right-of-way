# Right of Way · The yard fleet

Open **Yard-fleet.html** in Chrome after extracting the ZIP. Pick a machine, drag to orbit and scroll to zoom. Pause the cycle to hold a pose. Moving a slider also pauses the cycle, so you can try the joints together. Pick **Full line-up** for all six. **Right-of-Way.html** opens the game. **Watch.html** and **Free-drive.html** still open the Station 9 runs.

**HERO-2.mp4** gives each machine four seconds, with a close-up as the mechanism returns. The reel has 576 frames at 24 fps and no audio track. The seven 1920 × 1080 JPEGs in **Stills/** use the game meshes without the crew number. The reel is 1280 × 720.

## What moves

| Machine | In the yard and in the inspector |
| --- | --- |
| Yard flatbed | The existing flat deck stays fixed. Ten stakes rise from the pockets, and four short rams raise a two-crate pallet. Carrying a beacon raises the load. |
| Crash tender | Two sliding crew doors, separate roof and bumper monitors, each with its own slew and elevation. Pit service cycles the doors. Foam and steering cue the monitors. |
| Runway broom | The head raises, yaws and changes width. The brush turns and the twin blower fans counter-rotate. Ground speed lowers the head. The pit settings retain the 4.2 and 5.8 m clearances. |
| Reach stacker | The mast control raises the nested sleeves and the boom. The nose telescopes, the spreader skews, the wings change from 20 to 40 ft and the four twistlocks turn. The original 11.08 m lift remains intact. |
| Telehandler | The existing lift moves the boom and carrier through 1.55 m. The inner member telescopes, the forks tip and the frame levels. The two tool widths use the existing bucket settings. |
| Transit mixer | The tilted drum rolls on its own axis. T02's Use action drives the original chute carrier. The truck reads its heading and delivery stage to swing and fold the smaller discharge section. |

The tender uses fluorescent yellow-green, checker bands and rear chevrons. The broom has orange and white panels, checker bands and amber beacons. All names on the equipment are generic. The paint schemes are artistic interpretations. The inspector's independent controls do not introduce new driving inputs.

## Art and size

Blender builds each link from procedural geometry, applies chamfers and bakes ambient occlusion by casting rays against the assembled mesh. Panel finishes, lettering, safety stripes and seam highlights have separate passes. Each plain glTF 2.0 binary embeds its own PNG and uses one material across the links. The renderer caches both geometry and material by machine and detail level. The lower level uses simpler geometry and a 512 px atlas. The full version uses 1,024 px. No external textures or Draco decoder are required.

| Machine | Full GLB in bytes | LOD1 in bytes | Combined bytes |
| --- | ---: | ---: | ---: |
| Flatbed | 780,820 | 347,204 | 1,128,024 |
| Crash tender | 876,896 | 339,160 | 1,216,056 |
| Runway broom | 710,464 | 291,032 | 1,001,496 |
| Reach stacker | 612,488 | 233,988 | 846,476 |
| Telehandler | 458,992 | 181,900 | 640,892 |
| Transit mixer | 728,940 | 299,412 | 1,028,352 |
| **Total** | **4,168,600** | **1,692,696** | **5,861,296** |

The merged game was 28,774,470 bytes. The new offline HTML is 36,603,643 bytes. Its 7,829,173-byte increase leaves 170,827 bytes under the 8,000,000-byte cap. Every pair is below 1,600,000 bytes.

## Fit and limits

The worst bound was **6 mm** against the **10 mm** allowance, including the live crew stencil. The largest sampled excursion of a GLB vertex was 1.378 mm. The check read 131,724 vertices across both detail levels and sampled 9,062,060 posed vertices. It also tested the crew plate and optional accessories across all 96 combinations of ranked equipment.

The continuous check bounds each vertex under the ordered rotations and translations, including stationary points of each trigonometric component. The narrow configuration is checked on its own. The entire width stroke is checked inside the wider configuration. For a lifting assembly the checker requires the same band to contain the endpoint bounds at both heights. Those bounds and the matching layer move linearly. A tyre crossing contiguous layers can use only their common footprint. The checker keeps vertical gaps open.

The 38 Moves receipts cover the 26 mechanism controls plus steering and roll for each machine. Each receipt checks a scalar prismatic or revolute stroke. The independent vertex check covers their combinations. These are checks of the original clearance envelope. They do not certify real equipment, internal link collisions or a lifting capacity. The travel of additional visual joints is an art choice. Steering travel in the renderer is capped to the existing straight-ahead clearance. The reach stacker has a 40 mm break between its two lowest bands, so its tyre casing steers while the hub bolts show wheel rotation. The in-game steering laws and vehicle dimensions are unchanged.

The physical mixer uses the original Works MIXER layers. Driven keeps its existing board representation for the mixer. The renderer reads game state and never feeds a visual pose back into the referee. The ranked roster, balance, box definitions, Grand Prix, items, royale and toy logic are unchanged.

## Checks on the Mac

- Chrome and Node produced the same digest for the joint transforms at 61 positions on each link of both detail levels. See `results/yard/fit.json`, `joints.json.gz` in that directory and the Chrome capture reports.
- Chrome 159 drew four full-detail machines in each pane at 1280 × 720 overall. After 60 warm-up frames, 360 frames measured **60.00 fps solo** and **60.00 fps split**, with 95th-percentile frame times of 18.2 and 18.3 ms. This is the inspection apron render test. Match simulation, HUD and a full Works map add separate costs. See `results/yard/chrome-bench.json` and the two reference images.
- The Grand Prix replay matched 18,158 hashes and 203 events. The Works tapes covered 900 and 18,000 ticks. Crossdock covered 18,000 ticks. The browser and Node agreed on the saved continuations.
- Royale and Driven each matched 21,184 snapshots in Chrome across seeds 384 through 447. Both trace archives, both cohorts and the saved driver run reproduced the TOYS-B1 bytes.
- The toy run used the recorded TOYS-B1 availability to reproduce the motion archive. The browser also ran a fresh two-crew and eight-crew trial and completed T02 through discharge. The supplied proof separates the archived availability from the fresh session.
- HERO-1's fit report, joint archive and 1,200-tick Free Drive tape reproduced byte for byte. The browser loaded the saved run and matched the final checkpoint. Strict type checking, machine specifications and the two renderer checks passed.

## Source and reproduction

The local `hero2` branch starts this change at merge `a2b28feb95574df1695031335cc1dde03bd3ce5b`, with TOYS-B1 and HERO-1 as parents. The overlay lives at `Right-of-Way-B4/PLAY/grand-prix`. The game tree for the patch is the complete merged build with the usual sibling Works and Moves sources. Its HTML SHA-256 is `f210e9fbead49204c07e3b3c76ebe67760bba4da535ed5c4dfa7af06af5aadba`.

In a fresh copy of that game tree, apply `source.patch` from the ZIP root with `patch -p1`, then copy the twelve supplied `machines/yard/*.glb` files into the same relative directory. The patch carries all text files, including the Blender generator. The three shared files are the game entry point and two view hooks. `source.json` records the exact source hashes and local commits. `MANIFEST.sha256` covers every other file in the ZIP. No dependency changes are needed.

Run from the game directory on the Mac with the existing Node 22 toolchain on PATH.

```sh
zsh heavy.sh zsh build.sh
zsh heavy.sh zsh checks/run.sh yard-fit
zsh heavy.sh zsh checks/run.sh hero-fit
zsh heavy.sh zsh checks/run.sh hero-drive
zsh heavy.sh zsh checks/run.sh queue replay
zsh heavy.sh zsh checks/run.sh royale
zsh heavy.sh zsh checks/run.sh driven
zsh heavy.sh zsh checks/run.sh toys ../toys-b1/proof/toys-chrome.json
zsh heavy.sh node checks/yard-chrome.mjs --controls
zsh heavy.sh node checks/yard-chrome.mjs --stills
zsh heavy.sh node checks/yard-chrome.mjs --bench
zsh heavy.sh node checks/yard-chrome.mjs --royale
zsh heavy.sh node checks/yard-chrome.mjs --driven
zsh heavy.sh node checks/yard-chrome.mjs --film
zsh heavy.sh ffmpeg -framerate 24 -i checks/out/yard-film/%04d.jpg -an -c:v libx264 -threads 4 -preset medium -crf 17 -pix_fmt yuv420p -movflags +faststart HERO-2.mp4
```

To regenerate the art separately, use Blender 5.3.0 and a scratch output directory.

```sh
zsh heavy.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 4 --factory-startup --python-exit-code 1 --python machines/yard/build.py -- --out checks/out/rebake
```
