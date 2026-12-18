# HERO-1 · The first-aid run

Open **Watch.html** in Chrome to see the ambulance reverse to the first-aid post, swing both doors through their checks and load the cot. The camera cuts to the pumper as its compartments open, its rack lowers and its cab tips forward. The crews finish on full steering lock. The sequence loops every 20 seconds.

Open **Free-drive.html** to take the wheel. Leave the whole folder together with `audio/` alongside `Right-of-Way.html`. In the regular garage, choose **The Works → Free drive · Response crews** for solo, split screen or Watch bots. The hazmat walk-in is the third choice. The ranked Grand Prix roster is unchanged.

| Action | Solo or player 1 | Player 2 |
| --- | --- | --- |
| Drive and reverse | W / S | ↑ / ↓ |
| Steer | A / D | ← / → |
| Choose a mechanism | [ or ] | , or . |
| Operate the selection | E | / |

Release the pedal to brake. Stop and point at a door, or pick a mechanism from the menu. Each rear door stops at 90° on the first press, folds against the body on the second and closes on the third. Open both before using the cot. Stow the cot before closing the doors. A held tool reports what stopped it.

**V** swaps crews in solo or follows a crew in Watch. Drag to orbit, scroll to zoom, and use Esc to pause. **Pit stop** shows every tool, current height and width, and the result of a straight pass through the practice gates. The mast, tower, tilted cab, cot and open pedestrian doors hold the parking brake. Wait for a moving tool to stop before driving.

Use **Save run** and **Open run** with the same two types selected in the same order. The included `Free-drive.json` uses the ambulance first and the pumper second. The silent movie is `HERO-1.mp4`. The three 1920 × 1080 images in `Discord/` omit the crew stencil.

## What the referee sees

The GLBs are render assets. The referee uses millimetre boxes from `machines/spec.ts` and the measured part data in `machines/art/*.json`. Both detail levels use the same pivots. Each moving part has a local box rounded outwards. The eight transformed corners enclose that box under any affine joint pose, including combinations. Wheel envelopes cover arbitrary spin and steering. The narrower mirror boxes remain separate. The checker also reads back both sets of GLB vertices, checks the livery, and tests sampled poses independently.

| Type | Full GLB | LOD1 | Both in bytes | Controls including steering | Mirror box span |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ambulance | 787,820 | 262,716 | 1,050,536 | 6 | 2,610 mm |
| Pumper | 1,120,640 | 471,600 | 1,592,240 | 18 | 2,896 mm |
| Hazmat walk-in | 785,528 | 231,984 | 1,017,512 | 7 | 2,952 mm |

Across 14,097,068 posed vertex checks, the largest overshoot was **0.000154 mm** at a hazmat rear tyre. The limit was 10 mm. `results/fit.json` gives the breakdown. `results/joints.json.gz` contains all 31 control receipts, the component chains, checked witness segments and endpoint states. The simulation checks conservative swept boxes against fixtures and the other crew as each mechanism moves. A bollard and a second crew stopped opposite rear doors, and a wall stopped the rack.

The ambulance uses the outside tyre edge for its 54.5 ft curb diameter. The finite tyre width gives 36.80° inside and 29.53° outside. Driving 403.42° at lock produced less than 0.001 mm diameter error. The wall envelope is 58.06 ft. The pumper uses the sourced typical 45° inside the 42–52° range, giving 35.16° outside.

- **Ambulance.** The 270° hold-open is a game choice. The exact angle remains unknown. The 90° curb door has a strut. A carriage and parallel cranks move the 2,060 × 580 mm cot at the 756 mm floor.
- **Pumper.** All seven roll-ups use the Moves FLEX COIL radius rule. The largest wound diameter is 208.32 mm within a 210 mm housing limit. The hydraulic rack drops 1,092 mm. The cab tilts 45°. The gun slews 360° in quarter-turns and aims from −45° to +90°. The raised axis is 610 mm above the assumed deck flange, including 122 mm of lift. Stowed and raised heights are 3.049 and 3.737 m.
- **Hazmat walk-in.** The 30 ft custom body exceeds the 26 ft catalogue maximum. The camera reaches 15.90 m. The tower rises 4.13 m and the three rooms travel 830 mm each. Room travel is a game rule. The raised mast requires parking.
- **Practice gates.** The ranked Low Bay and Needle would reject this truck even stowed. On the Northwest pad the practice Low Bay is 4.20 m high and the Needle is 3.50 m wide. Raising the mast or deploying a room changes the respective verdict from clear to blocked. The pumper uses a 3.30 m Gun Bay. These dimensions apply only to practice.

The 191 supplied figures remain in source order in `machines/muse/spec.ts` with 154 sourced, 17 derived, 13 not found and seven suggested game rules. The fleet dimensions keep their original provenance. The speed, acceleration and braking settings are provisional game rules. The ambulance uses 12 / 1.6 / 4, the pumper 11 / 1 / 3.5 and the walk-in 8 / 0.7 / 3 in m/s and m/s².

## Playback and performance

Chrome 159 on Apple M5 Metal at 1280 × 720 measured **60.00 fps** in solo and split, both machines on screen. Each measured 360 animation-frame intervals after 60 warm-up frames. Both 95th percentiles were 16.7 ms. No interval exceeded 20 ms. The raw timings are in `results/fps.json`. This is a local headless Chrome measurement.

Node and Chrome matched all 40 checkpoints of the new 1,200-tick run. Chrome also loaded the saved file through the player. Legacy checks matched all 18,158 Grand Prix hashes, 203 events in Node, the 900-tick Works event tape, and the 18,000-tick Works and Crossdock tapes. HTML grew from 21,830,773 to **26,804,200 bytes** (+4,973,427 or 22.78%). The H.264 movie contains 600 frames at 30 fps and no audio stream.

## Source and checks

The local `hero1` branch starts at B4-5 plus Addendum 2, `32992fc`. The repository tracks the game overlay in `Right-of-Way-B4/PLAY/grand-prix`. The ZIP's `source.json` records the exact commit and base HTML hash. In a separate copy of the complete `b45a` game with the usual sibling Works map and Moves checkout, apply `source.patch` with `patch -p1`, then copy the six supplied `machines/art/*.glb` files into the corresponding folder. No package or engine change is required. The shared edits are in `ui.ts`, `spine/referee.ts` and `machines/spec.ts`. Nothing under `prix/` changed.

```sh
zsh heavy.sh zsh build.sh
mkdir -p proof
zsh heavy.sh zsh checks/run.sh hero-fit
zsh heavy.sh zsh checks/run.sh hero-drive
zsh heavy.sh zsh checks/run.sh queue replay
for tape in works-events works-18000 crossdock-18000; do
  zsh heavy.sh zsh checks/run.sh replay "../b41/results/$tape.json.gz"
done
python3 checks/typecheck-config.py checks/out/types.json
zsh heavy.sh ../../moves-answer/node_modules/.bin/tsc -p checks/out/types.json
zsh heavy.sh zsh -c 'export NODE_PATH="$PWD/../../moves-answer/node_modules"; "$NODE_PATH/.bin/esbuild" checks/hero-legacy.ts --bundle --platform=browser --target=es2022 --format=iife --global-name=Legacy --minify --outfile=checks/out/hero-legacy.js'
for job in --legacy --crossdock --smoke --bench --stills --film; do
  zsh heavy.sh "$HOME/tools/node-v22.23.5-darwin-arm64/bin/node" checks/hero-chrome.mjs "$job"
done
zsh heavy.sh ffmpeg -framerate 30 -i checks/out/film/%04d.jpg -an -c:v libx264 -threads 4 -preset medium -crf 16 -pix_fmt yuv420p -movflags +faststart HERO-1.mp4
```

The legacy commands use the original B4-1 tapes and Addendum 2's `proof/prix*.json.gz`. The Mac harness uses a disposable Chrome profile. The game contains the GLBs and runs offline. The press renderer disables the numeric play stencil.

## Art and yard

Blender evaluated the procedural meshes in background mode. The shipped 1K textures use short-range CPU rays against those meshes, with separate panel, lettering, stripe and seam passes. LOD1 uses 512 px atlases and lighter geometry. For a later Cycles bake use `--gpu --size 2048 --samples 64 --out trial` after the Blender separator. The Cycles branch was exercised locally on the CPU at 512 px. Recheck fit and size before replacing the shipped assets.

```sh
zsh heavy.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 4 --factory-startup --python-exit-code 1 --python machines/art/bake.py -- --size 1024 --samples 12
zsh heavy.sh zsh checks/run.sh yard-export
zsh heavy.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 4 --factory-startup --python-exit-code 1 --python render/bake-yard.py -- --input checks/out/yard/Works.glb --out checks/out/yard/preview --resolution 256 --samples 4
```

The separate **Works-4K-Colab.zip** has the static GLB, secondary UVs, five CPU preview tiles, a Blender bake script and a Drive brief. The 4K GPU job has not been run. The game does not depend on that future bake.

**For later** — a fire hall with the Big Door four-fold bay doors and the crews rolling out together.
