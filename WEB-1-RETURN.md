# WEB-1 Return Report — Hosted Web Build & Frame-Time Optimization

- **Seat**: Neon (`WEB-1`)
- **Branch**: `line/web-1` (base `cc692b0`, `snap-main-public2`)
- **Engine**: `../../moves-answer` (`2b4b21b9`, untouched / read-only)
- **Evidence labels**: every number below is labelled **`ran`** (measured directly by executing the code/harness in headless Chrome 159 or Node), **`sampled`** (profiled via V8 CPU sampling / WebGL call interception over a 5 s window), or **`design`** (projected / proposed only).

---

## 1. Summary

Right of Way now ships two targets from `build.sh`:

1. **`zsh build.sh --web` → `dist/web/`** (gitignored):
   - **150 files** (`151` including `manifest.json`), **45.42 MiB** total across all optional modes, workers, 2K + 1K lightmaps, GLBs, and audio masters (`ran`).
   - **Largest single file**: `assets/worker-model-5b5c502be1.js` at **5.18 MiB** — well under Cloudflare Workers Paid's **25 MiB** static asset cap (`ran`).
   - **Menu shell download**: **0.12 MiB raw (0.04 MiB gzipped)** across 11 small files, interactive in **47.5 ms cold / 45.9 ms warm** on native CPU and **141 ms** even at 4× CPU throttling (`ran`).
   - **Cache headers & manifest**: emits `dist/web/_headers` (`Cache-Control: public, max-age=60, must-revalidate` on `/`, `/index.html`, `/manifest.json`; `public, max-age=31536000, immutable` on `/assets/*`) and `dist/web/manifest.json` (complete file inventory with byte sizes, SHA-256 digests, and logical asset map readable by Astra's NET-1 Worker).
   - **NET-1 contract**: `/?room=<code>` is preserved through `window.row.room`, URL search params, and `navigate()`, and `dist/web/` uses ordinary ES modules so an import from `net/` merges cleanly.
2. **`zsh build.sh` → `Right-of-Way.html`**:
   - Offline single-file build remains intact (`31,337,435` bytes, `ran`).
   - `zsh checks/all.sh` ends **`ALL CHECKS: PASS`** (`ran`), including the new `build-web` and `web` gates. **Only `Right-of-Way.html`** moved in `checks/expected.sha256`; all 21 simulation/replay/proof hashes remain byte-identical (`ran`).

---

## 2. Before / After Measurements

Measured with headless Chrome `159.0.8154.108` (`1280×800`, DPR 1) via `zsh heavy.sh node checks/perf.mjs` against a local Node `http` server honoring `_headers`.

### Loading & Memory (`tier=constrained`, uninstrumented unless noted)

| Metric | Baseline `Right-of-Way.html` (`cc692b0`) | Final `dist/web/` (`constrained`) | Final `dist/web/` (`low`) | Label |
| --- | ---: | ---: | ---: | --- |
| Bytes before menu (cold, raw / gz) | 29.79 MiB / 12.50 MiB (1 req) | **0.12 MiB / 0.04 MiB** (11 req) | **0.12 MiB / 0.04 MiB** (11 req) | `ran` |
| Bytes before menu (warm, raw) | 0.00 MiB (cached) | **0.00 MiB** (11 cached) | **0.00 MiB** (11 cached) | `ran` |
| Time to menu (cold / warm) | 1,911.5 ms / 1,593.5 ms | **47.5 ms / 45.9 ms** | **60.4 ms / 48.2 ms** | `ran` |
| Time to menu at 4× CPU (cold / warm) | 6,628.4 ms / 6,247.9 ms | **171.7 ms / 165.4 ms** | **141.1 ms / 146.0 ms** | `ran` |
| Menu boot Long Tasks (>50 ms) | 3 (max 1,151 ms; 4,514 ms @ 4×) | **0 (max 0 ms)** | **0 (max 0 ms)** | `ran` |
| Menu JS heap used | 184.87 MB | **1.29 MB** | **1.29 MB** | `ran` |
| Bytes to first race frame (cold, raw / gz) | 30.25 MiB / 12.96 MiB | **16.41 MiB / 7.40 MiB** | **15.27 MiB / 6.27 MiB** | `ran` |
| Bytes to first race frame (warm) | 0.00 MiB | **0.00 MiB** (54 cached) | **0.00 MiB** (54 cached) | `ran` |
| Time to first race frame (cold / warm) | 2,448.7 ms / 2,482.8 ms | **2,676.6 ms / 2,655.0 ms** *(vs 3,212.9 ms final single-file)* | **2,791.1 ms / 2,703.2 ms** | `ran` |
| Time to first race frame @ 4× CPU (cold) | 9,975.8 ms | **9,740.6 ms** | **8,664.1 ms** | `ran` |

### Steady-State Frame Pacing & Rendering (5 s live windows)

| Scenario | Baseline `Right-of-Way.html` (`constrained`) | Final `dist/web/` (`constrained`) | Final `dist/web/` (`low`) | Final `dist/web/` (`low`, 4× CPU) | Label |
| --- | --- | --- | --- | --- | --- |
| **Grand Prix solo (8 crews)** p50 / p95 / p99 / max | 16.7 / 16.8 / 16.8 / **50.1 ms** (59.6 fps) | **16.7 / 16.7 / 16.8 / 16.8 ms** (60.0 fps) | **16.7 / 16.7 / 16.8 / 16.8 ms** (60.0 fps) | 16.7 / 16.7 / 16.8 / 200.0 ms (57.9 fps) | `ran` |
| **Grand Prix solo** Long Tasks / JS Heap | 1 (max 58 ms) / 117.19 MB | **0 (0 ms)** / **88.41 MB** | **0 (0 ms)** / **80.31 MB** | 1 (max 208 ms, first shader link) / 88.74 MB | `ran` |
| **Grand Prix solo** WebGL draws/f / texUp | 914.4 draws/f (`3D=2`) | **398.5 draws/f** (`3D=0`) | **312.2 draws/f** (`3D=0`) | **312.2 draws/f** (`3D=0`) | `sampled` |
| **Grand Prix solo** active JS CPU (`100 - idle%`) | 24.7% (`idle 75.3%`) | **15.5%** (`idle 84.5%`, **-37% CPU**) | — | — | `sampled` |
| **Split-screen (2P Works)** p50 / p95 / p99 / max | 16.7 / 16.8 / 16.8 / 16.8 ms (60.0 fps) | **16.7 / 16.8 / 16.8 / 16.8 ms** (60.0 fps) | **16.7 / 16.7 / 16.8 / 16.8 ms** (60.0 fps) | **16.7 / 16.7 / 16.8 / 16.8 ms** (60.0 fps) | `ran` |
| **Split-screen** Long Tasks / JS Heap | 0 / 82.90 MB | **0** / **68.37 MB** | **0** / 80.37 MB | **0** / **71.07 MB** | `ran` |
| **Split-screen** WebGL draws/f / `texSubImage2D` | 580.8 draws/f / 5,706 sub | **433.9 draws/f** / **3,903 sub** | **317.4 draws/f** / **3,903 sub** | **317.4 draws/f** / **3,903 sub** | `sampled` |
| **Split-screen** active JS CPU (`100 - idle%`) | 19.8% (`idle 80.2%`) | **15.9%** (`idle 84.1%`, **-20% CPU**) | — | — | `sampled` |
| **Last Crew Rolling (busy t=232s)** p50 / p95 / p99 / max | 16.7 / 16.8 / 16.8 / **66.6 ms** (59.4 fps; **100 ms @ 4×**) | **16.7 / 16.7 / 16.8 / 16.8 ms** (60.0 fps) | **16.7 / 16.8 / 16.8 / 16.8 ms** (60.0 fps) | **16.7 / 16.7 / 16.8 / 16.8 ms** (60.0 fps) | `ran` |
| **Last Crew Rolling** Long Tasks / JS Heap | 1 (max 71 ms; 101 ms @ 4×) / 99.78 MB | **0 (0 ms)** / **72.86 MB** | **0 (0 ms)** / 92.98 MB | **0 (0 ms)** / **66.61 MB** | `ran` |
| **Last Crew Rolling** WebGL draws/f / `texSubImage2D` | 705.2 draws/f / 1,900 sub | **623.6 draws/f** / **774 sub** | **281.1 draws/f** / **772 sub** | **281.1 draws/f** / **772 sub** | `sampled` |

*(Note: on `WEB tier=standard` with post-processing enabled, all three modes also ran at 60.0 fps with `p50=16.7 / p95=16.7 / p99=16.8 / max=16.8 ms`, `ran`.)*

### `dist/web/` Asset Inventory (`ran`)

| Category | Total Size | Loaded On Menu? | Loaded On Grand Prix? |
| --- | ---: | :---: | :---: |
| Workers (4: `model`, `toys`, `earth`, `trap`) | 12.90 MiB | No | No |
| Audio tracks (`.ogg` / `.m4a`) | 9.60 MiB | No | Only played cues |
| App ESM JS chunks (`ui` + lazy mode screens + engine) | 5.63 MiB | Only 0.11 MiB | Only `prix` + engine |
| Yard fleet GLBs (12) | 5.59 MiB | No | Yes |
| Station 9 response GLBs (6) | 3.49 MiB | No | No (Free Drive only) |
| Avatar GLBs (5) | 3.08 MiB | No | Yes |
| Replay `audio/export.js` | 2.53 MiB | No | Only when exporting WebM |
| Lightmaps 2K (5 deflated `.bin`) | 1.78 MiB | No | On `constrained`/`standard` |
| Lightmaps 1K half-res (5 deflated `.bin`) | 0.64 MiB | No | On `low` preset only |
| Lightmap chart layout (1 deflated `.bin`) | 0.13 MiB | No | Yes |
| `index.html` + `_headers` | 0.05 MiB | Yes (14 KiB) | Yes |

---

## 3. What Each Commit Bought

1. **`fafd430` — Step 1: Performance & Profiling Harness (`checks/perf.mjs`)**
   - Added reproducible headless Chrome benchmark under `heavy.sh` covering single-file & `dist/web`, cold & warm caches, 4× CPU throttling (`--cpu-throttle`), V8 CPU sampling (`--profile`), and WebGL call/upload interception (`--gl-stats`).
   - Proved the exact baseline bottlenecks before editing rendering code: 915 draws/frame in Grand Prix, `getObjectByProperty` + `updateMatrixWorld` topping the V8 profile, 5,706 `texSubImage2D` boneTexture uploads in split-screen, and 50–101 ms mid-race hitches paired with `texSubImage3D`.
2. **`4162354` — Step 2: `build.sh --web`, Lazy Asset/Worker/Mode Splitting, Menu Shell & Progress Bar**
   - Split `ui.ts` into a lightweight menu shell + dynamic `import()` mode dispatch (`match-screen.ts`, `prix/screen.ts`, `royale/cockpit.ts`, `royale/screen.ts`, `toys/desk.ts`, `render/free-screen.ts`, `render/yard-gallery.ts`, `works-xl/screen.ts`, `crew-panel.ts`, `night.ts`).
   - Swapped static GLB & lightmap imports via an esbuild `--web` provider plugin (`web/yard-assets.web.ts`, `web/response-assets.web.ts`, `web/crew-assets-src.web.ts`, `web/lightmap-src.web.ts`), emitting raw hashed binaries, pre-built 1K + 2K lightmap `.bin` tiles, standalone hashed workers, hashed audio + `export.js`, `_headers`, and `manifest.json`.
   - Cut menu download **255×** (`29.79 MiB → 0.12 MiB`), menu cold load **40×** (`1,911 ms → 47.5 ms`), menu heap **143×** (`185 MB → 1.29 MB`), and eliminated all menu boot long tasks while keeping a real progress bar (`#webProgress`) and `/?room=` query preservation.
3. **`1d44125` — Step 3: Honest `Low` Preset, Auto-Detection & Touch Controls**
   - Added `QualityPreset = "low" | DeviceTier` in `render/quality.ts` without changing `tiers` or existing `profile("constrained"|"standard"|"workstation", ...)` contracts (`checks/render.ts` untouched and passing).
   - `Low` preset uses **1024×1024×5 half-res lightmaps** (4× less VRAM, `-1.13 MiB` download on `--web`), **shadows off** (retaining baked Cycles lightmaps + per-machine contact shadows), **capped DPR** (`0.85` solo / `0.75` split), reflections off, and `decal: 16`.
   - Added `detectDefaultPreset()` wired to the engine's `updateDeviceGpuProfile` / `DeviceTier` plus mobile/touch/low-RAM/low-core/low-end-GPU signals, with `#tier` menu selector (`Auto`, `Low`, `Constrained`, `Standard`).
   - Added multi-touch driving overlay (`web/touch.ts`) wired into Grand Prix, Driven, and standard matches via ordinary `KeyboardEvent` dispatch (preserving accessibility remappings and determinism; auto-activates on coarse pointer/touch or `?touch=1`, auto-hides behind overlays).
4. **`30a109f` — Step 4a: Static Geometry Instancing & Batching**
   - Collapsed hundreds of individual `BoxGeometry` meshes in `prix/track.ts` into 5 static `InstancedMesh` batches plus instanced freight/shutter sub-batches.
   - Merged static pad/barrier sub-geometries in `items/visual.ts`, static road/stripe/crane/barricade/silo/forge/edge batches in `works-view.ts` (static dressing meshes `181 → 87`, `unmapped: []`), and curtain/arch/booth geometries + dirty-checked route dashes in `royale/course.ts`.
   - Cut Grand Prix draw calls **56%** (`915 → 400` on `constrained`, `312` on `low`) and Last Crew Rolling draw calls to `281` on `low`.
5. **`52021cb` — Step 4b: Frame-Time, Traversal, Allocation & Mid-Race Hitch Fixes**
   - **Mid-race hitch kill**: traced Grand Prix's recurring 54–60 ms (`245 ms` @ 4× CPU) Long Task to `view.ts` destroying and reconstructing `CrewAvatar` (cloning skeletons, redrawing 1024×1024 decal canvases, and re-uploading `6642×1` + `8×1` morph-target `texSubImage3D` textures) whenever a crew's pit receipt or rig changed. Reusing `CrewAvatar` by `specHash` (`CrewView.detach` + `attach`) plus retaining decoded lightmaps for 10 s across `scene()` rebuilds eliminated **100%** of mid-race `texImage3D`/`texSubImage3D` uploads and dropped Grand Prix native Long Tasks from `1 (58 ms)` → **`0 (0 ms)`**.
   - Eliminated per-frame `scene.traverse()` in `render/lights.ts` (dirty-stamped by scene/lightmap version), per-frame `getObjectByName` in `render/index.ts` and `view.ts` (O(1) `modelByName` map), per-frame IK `Vector3` allocations in `avatar/runtime.ts`, invisible/distant cab-driver bone updates in `crew-view.ts` (`-32%` `texSubImage2D` in split-screen, `-59%` in Rolling), static Grand Prix minimap redraws in `prix/screen.ts`, and per-frame `path()` array allocations in `royale/cockpit.ts`.
   - Cut active JS CPU in Grand Prix by **37%** (`24.7% → 15.5%`) and Split-screen by **20%** (`19.8% → 15.9%`).
6. **`1581cf5` — Step 5: Automated Web Gate (`checks/web.mjs` + `checks/all.sh`)**
   - Added `build-web` and `web` steps to `checks/all.sh`: verifies every file in `dist/web/` is `< 25 MiB`, verifies `manifest.json` SHA-256/size completeness and `_headers`, serves `dist/web/` via local Node `http`, verifies menu `< 256 KiB` + `/?room=TEST42` preservation + `Low` preset & touch overlay, and runs the full **18,158-tick / 203-event** Grand Prix replay verifying byte-identical match against `checks/fixtures/prix*.json.gz`.

---

## 4. What Was Tried and Dropped / Adjusted

- **First menu split leaked 4.02 MiB into the entry chunk**: initial `web.meta.json` showed `ui.ts` still pulling `bim-kernel` (3.0 MiB) via `chair.ts → avatar/wheelchair.ts`, `three` + `bim-lint` (700 KiB) via `machines/rig.ts`, and `bim-viewer-3d` via static `web/yard-assets`. Extracted pure `CHAIR_LAYERS` into `avatar/chair-layers.ts`, computed the menu's Ackermann display number from `machines/spec.ts`, and dynamically imported `web/yard-assets` + `sound.ts` only on mode launch — dropping the menu shell from `4,020 KiB` to **`122.7 KiB`** (`ran`).
- **Did not disable CSM on `constrained` tier**: `moves-answer/packages/bim-viewer-3d/src/csm-shadows.ts` clamps `cascades: 1` up to `MIN_CASCADES = 2`, and `checks/render.ts` pins `profile("constrained", 1).cascades === 1`. Because `moves-answer` is read-only and `constrained` must keep its pinned contract, we left `constrained` untouched and put the shadow-free path cleanly into the new honest `Low` preset (`cascades: 0, shadow: 0`).
- **Did not block first race frame on lightmap decode**: awaiting `yardLight.ready` before first paint adds ~200–600 ms to cold time-to-first-race-frame; instead, caching the decoded atlas across `scene()` rebuilds lets the briefing screen decode lightmaps in parallel while keeping first paint immediate.
- **Chrome 159 headless ~30 s session exit in `checks/perf.mjs`**: running all 5 scenarios in a single long-lived headless Chrome instance caused Chrome 159 to exit cleanly (`code=0`) at ~31 s. Splitting `checks/perf.mjs` into short per-scenario Chrome sessions (sharing one browser profile for each cold/warm pair) eliminated the issue and also isolated JS heap measurements per scenario.
- **Touch controls scope**: implemented and smoke-tested (`?touch=1`) for Grand Prix, Driven, and standard matches; Signal Desk (`toys`), Dispatch (`royale`), and Works XL already have direct pointer/click canvases and were left untouched. Real-finger ergonomic tuning on physical phones remains for human verification.

---

## 5. Determinism Risks Ruled Out

- **Zero simulation files modified**: no changes to `spine/`, `mech/`, `physics/`, `prix/race.ts`, `prix/course.ts`, `prix/pit.ts`, `royale/driven.ts`, `royale/match.ts`, `royale/roads.ts`, `royale/rules.ts`, `items/rules.ts`, `toys/plant.ts`, `toys/seat.ts`, `works/`, or `works-xl/`.
- **Renderer-only culling & throttling**: hiding distant (`> 40 m`) drivers seated inside closed vehicle cabs, throttling distant `LOD2` animation ticks, skipping `yard-rig` link matrix updates on `!g.visible` groups, and reusing `CrewAvatar` instances touch Three.js visual nodes only — never `CrewState`, poses, bounding boxes, or referee sweeps.
- **Touch controls**: dispatch standard `KeyboardEvent`s into the existing `window` listener path — identical to physical key presses and fully recorded in replays.
- **Proof (`ran`)**:
  - `zsh checks/all.sh` → **`ALL CHECKS: PASS`** with all 22 hashes verified (`21` proof/replay hashes completely unchanged; only `Right-of-Way.html` re-pinned).
  - `checks/web.mjs` → Grand Prix loaded from `dist/web/` over local Node `http` matched all **18,158 per-tick hashes** and **203 events** byte-for-byte against `checks/fixtures/prix-ticks.json.gz` and `checks/fixtures/prix.json.gz`.

---

## 6. Human Verification Checklist (Real Browser & Phone)

1. **Desktop real browser (`dist/web/` over local HTTP or Cloudflare preview)**:
   - Open `/` — verify menu renders instantly with crisp styling, no broken layout, and opening Locker Room / Walk Garage / Night Readiness lazy-loads with progress bar.
   - Launch Grand Prix solo, Last Crew Rolling (Driven + Split-screen), Free Drive (verify Station 9 ambulance/pumper/hazmat rigs load on demand), Signal Desk (`toys`), and Works XL.
   - Visually inspect batched course arches, route dashes, reload pads, Works roads/crane/silos, and Rolling curtains/arches for any missing stripes, z-fighting, or lighting artifacts.
   - Compare `Low` vs `Constrained` vs `Standard` visually on The Works (confirm 1K lightmaps + contact shadows look clean and readable on `Low`).
   - Test `/?room=DEMO1` URL preservation across menu interactions.
2. **Real phone (iOS Safari / Android Chrome)**:
   - Verify `Auto` quality resolves to `Low` on a phone and keeps thermals & frame pacing smooth in portrait/landscape.
   - Verify multi-touch controls (`◀`/`▶` left thumb + `▲ GO`/`▼ BRK` right thumb simultaneously, plus `ORDER`/`CAB`/`PIT`/`H`/`X`/`O`), safe-area insets on notched screens, and no accidental page zoom/scroll or stuck pedals when switching apps.
   - Check audio unlock after first tap on iOS Safari (`.m4a` fallback).

---

## 7. Wild Ideas (`design`)

- **Worker-thread lightmap inflation & Draco/meshopt GLB compression (`design`)**: moving `DecompressionStream` + triangle chart lookup (`yard-light.ts` `bind()`) off the main thread and quantizing/meshopt-compressing the 12 yard GLBs and 5 avatar GLBs could cut cold Grand Prix downloads from `15.3 MiB` raw (`6.3 MiB` gz) down to ~`4–6 MiB` on the wire — making even 4G mobile cold race loads feel near-instant.
- **Pre-compile dynamic item shaders during briefing (`design`)**: in 4× CPU-throttled Grand Prix solo, the single remaining 200 ms spike comes from first-frame WebGL shader linking when the first foam barrier/laser enters the frustum; compiling those 3 materials via `KHR_parallel_shader_compile` (`renderer.compileAsync`) while the player reads the Race Plan would make even 4×-throttled phones hold `LT=0` from flag drop to finish.
- **On-demand per-rig streaming for Grand Prix & Driven (`design`)**: instead of fetching all 6 yard rigs (12 GLBs) up front, fetch only the player's rig + `lod1` silhouettes first to paint frame 1 in `<1 s`, then stream `lod0` hero meshes for rival rigs in the background.
- **Dynamic resolution scaling (DRS) on `Low` (`design`)**: pairing `GpuFrameTimer` with a `0.65–0.85` DPR slider on `Low` would keep budget Android GPUs locked at 60 fps in heavy split-screen or late-wave Rolling without ever toggling shadow shaders mid-match.
