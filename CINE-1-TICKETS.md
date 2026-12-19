# CINE-1 Tickets · Build Plan for Astra (`line/cine-1`)

- **Designer:** Neon (`line/cine-1-design`). **Builder:** Astra (`line/cine-1`, one ticket per commit). **Reviewer / Integrator:** Opus.
- **Design reference:** [`CINE-1-DESIGN.md`](CINE-1-DESIGN.md), [`cine/intro-path.json`](cine/intro-path.json), `RELEASE-SHELL.md` §"The bar".
- **Hands-off files (never edit in `line/cine-1`):** `net/*`, `server/*`, `spine/*`, `mech/*`, `physics/*`, `prix/race.ts`, `prix/course.ts`, `prix/pit.ts`, `royale/driven.ts`, `royale/match.ts`, `royale/roads.ts`, `royale/rules.ts`, `works/*`, `../../moves-answer/*`.
- **Read-only model invariant:** Every module under `cine/` reads `ModelState`, `results/night/light.json`, `mech/overwatch.ts`, `works/mech/toys/bay.ts`, and `mech/door.ts` strictly on private scratch state — never writing referee/match state or changing any replay pin.
- **Pin invariant:** Every hash in `checks/expected.sha256` except `Right-of-Way.html` stays byte-identical.

---

## Dependency Graph

```
T1 (Data, Prefs & Path Sampler)
 ├──▶ T2 (Real Boot POST Checks & Live ANSI-B Plan Sheet)
 ├──▶ T3 (Read-Only Live Bay Door Chain Stepper & Measured Tower Fixtures)
 │      └──▶ T4 (3D Scene Host, Ink-to-Yard Rise, PMREM Pre-Warm & Low Mode)
 │             ├──▶ T5 (Sound Choreography & Captions — SOUND.md Law)
 │             └──▶ T6 (Decoupled Preload Orchestrator & Shader compileAsync Warm-Up)
 │                    └──▶ T7 (Variants: Reduced Motion, Skip, Hold, Returning, Crossdock)
 │                           └──▶ T8 (Menu Integration, SPA Play Handoff & ?room= Bypass)
 │                                  └──▶ T9 (Perf Instrumentation, checks/cine.mjs Gate & all.sh)
```

---

## Ticket T1 · Camera Path Data Loader, Preferences & Pure Contract

- **Depends on:** None (first commit on `line/cine-1`, after merging `line/cine-1-design`'s `cine/intro-path.json`).
- **Files:**
  - Create `cine/prefs.ts`
  - Create `cine/path.ts`
  - Read `cine/intro-path.json` (already committed by `line/cine-1-design`)
- **What's built:**
  1. `cine/prefs.ts`: pure `localStorage["row.cine.v1"]` helper (`readCinePrefs`, `markCineSeen`, `setCineDisabled`, `shouldPlayIntro(query, accessOptions)`).
     - Strict bypass rules: returns `{ play: false, reason }` when `query.has("room")`, `query.get("intro") === "0"`, `query.has("test") && !query.has("cine")`, or `prefs.disabled === true` (unless `query.get("cine") === "1"` explicitly forces playback for testing / "Watch intro").
     - Detects `reducedMotion = Boolean(accessOptions.reduceMotion || matchMedia?.("(prefers-reduced-motion: reduce)").matches)`.
     - Must have **zero** Three.js or `bim-kernel` imports so `ui.ts` can import `cine/prefs.ts` without growing the 123 KiB menu shell.
  2. `cine/path.ts`: imports `cine/intro-path.json`, validates via `cameraPathSchema.parse` in dev/check helper `validateIntroPath()`, exports `sampleIntroPose(timeSec)` wrapping `sampleCameraPath`, `shotAtTime(timeSec)` returning canonical shot ID (`S01`–`S07`), `INTRO_DURATION_SEC` (`26.0`), and `NIGHT_HOVER_POSE` (`K14` slow breath for slow-network hold).
- **Acceptance:**
  - `validateIntroPath()` passes strict Zod validation (`15` keyframes, `26.0 s`, `fps: 30`, `loop: false`).
  - Unit check confirms `shouldPlayIntro(new URLSearchParams("room=TEST42"), ...)` is `false` even if `cine=1` is absent, and `dist/web` menu transfer stays **`< 135 KiB`** (`checks/web.mjs` passes).
  - Typecheck (`checks/typecheck-config.py` + `tsc`) green.

---

## Ticket T2 · Real Boot POST Checks & Live ANSI-B Plan Sheet (`S01`)

- **Depends on:** `T1`.
- **Files:**
  - Create `cine/boot-checks.ts`
  - Create `cine/sheet-overlay.ts`
- **What's built:**
  1. `cine/boot-checks.ts`: runs **real** synchronous checks against the newly constructed `worksSite().model` (or `buildWorld()` on Crossdock) — zero canned strings:
     - `MODEL`: actual `worksSite()` duration (`ms`), `Object.keys(model.elements).length`, wall count, slab count, TIN count.
     - `SHEET`: executes `createOverwatch(model)` → applies sheet commands on a local copy → `rebuildOverwatch(ow.state, sheetModel, 0, true)` (`buildSheetSceneFor` → `sceneToSvg`), recording actual sheet ID (`ROW-01`), scale (`1:2450`), SVG byte length, and `ms`.
     - `SIGHT`: runs the 10 real Works yard-level rays (`worksShots` from `boot/model-worker.ts`) via `spatialOcclusionOf(model).rayTransmittance(...)`, reporting `N/10 sight probes resolved` and `ms` (0 extra bundle bytes; no 5.18 MiB `model-worker.js` download on Grand Prix / Low).
     - `BAY`: runs `fourLeafBay` + `bayDoor` initial scene projection on `works-as6-freestanding-bay`, confirming `!rig.problem` and initial closed `0.0°` pose.
     - `LIGHTS`: reads `results/night/light.json` directly, reporting actual `light.towers.length` (`4`) and `light.derived.singleTowerUsableLm` (`96,000 lm`) explicitly tagged `game-rule`.
     - Exposes `window.__cineBootLog` (or `window.row.cine.bootLines`) with `{ id, fnName, ms, ok, basis, value }` for `checks/cine.mjs` verification!
  2. `cine/sheet-overlay.ts`: mounts `#cineSheet` (housing the real SVG from `buildSheetSceneFor` + crisp `drawWorksSheet` styling layer on the exact ANSI-B paper frame) and `#cineHud` (bottom-left monospace POST terminal printing each line as its callback fires, plotter-head amber scanline `clip-path` unveil `0.4–1.3 s`, radial paper dissolve + `#142c3b → #58ecd7/#ff9448` wireframe transition `3.5–6.2 s`, then clean DOM detach).
- **Acceptance:**
  - Running `boot-checks` against `worksSite().model` produces 5 real lines, every `ms > 0`, `ok === true`, SVG length `> 100,000` chars (`ran` baseline `232,298` chars in `~21 ms`), and zero network fetches of `worker-model.js`.
  - Visual check: sheet unveils cleanly, POST lines use real counts matching `worksSite().model`, and `#cineSheet` detaches at `t = 6.2 s`.

---

## Ticket T3 · Live Certified Bay Door Stepper & Measured Work-Light Adapter (`S05` & `S06`)

- **Depends on:** `T1`.
- **Files:**
  - Create `cine/bay-demo.ts`
  - Create `cine/works-lights.ts`
- **What's built:**
  1. `cine/bay-demo.ts`: instantiates `fourLeafBay({ id: "works-as6-freestanding-bay", levelId: "works-yard", originMm: [-284000, 193000], heightMm: 4267.2 })` and `bayDoor({ rigs, stepDegrees: 2.0 })` on a private scratch `Match` shell wrapping the read-only `worksSite().model` (`withModelPacks`).
     - Exposes `stepFrame(timeSec, frameIndex)` which starts stepping at `t = 15.8 s` at **at most 1 `preStep` every 4 animation frames** (`~15 Hz`, `~2.55 ms/step` `ran`), targeting `88°` by `t = 18.8 s`.
     - Exports `currentLeaves()` from `posedDoorLeaves(rig)` (the exact certified midpoint poses) and `status()` returning `{ angleDeg, certifiedClear: boolean, ref: "bim-lint/src/move-chain.ts:325", problem?: string }`.
     - Also supports `completeInstant()` for Reduced Motion so the static `K14` still displays the real certified `88.0°` pose!
  2. `cine/works-lights.ts`: reads `results/night/light.json` (`towers`, `zones`, `sourced.representativeTower`, `derived.singleTowerUsableLm`) and constructs:
     - `worksTowerFixtures(): Fixture[]` — 4 `SceneLightEmitter & { circuit }` objects (`sp-tower-cd-w`, `sp-tower-cd-e` on `"tower-dock"`; `sp-tower-rail-1` on `"tower-rail"`; `sp-tower-dig-1` on `"tower-dig"`) using exact `xy`, `heading_deg`, `mast_m` (`7.0 m`), `colorHex: 0xdcecff` (`5200 K`), IES curve, and beam angle.
     - `buildTowerVisuals()` — read-only scene-only `7.0 m` mast + emissive quad-LED head meshes (plus lightweight additive ground-pool decals for `Low` preset where `spots: 0`), with `setCircuitLit(circuit, on)` updating emissive intensity & ground-pool opacity with **zero shader recompiles**.
     - `towerTelemetry(circuit)` returning honest `game-rule` strings straight from `light.json` (`42.6 lx mean`, `34.7 lx mean`, `11.4 lx mean`).
- **Acceptance:**
  - Node check verifies `bay-demo` completes `0° → 88.0°` in `44` steps (`max step < 10 ms`), `certifiedClear === true`, `posedDoorLeaves` returns 4 finite leaves matching `works-as6-freestanding-bay-*`.
  - Node check verifies `worksTowerFixtures()` coordinates match `results/night/light.json` exactly and toggling `openBreakers` causes `0` WebGL program compiles.

---

## Ticket T4 · Live 3D Intro Player, Ink-to-Yard Extrusion, PMREM Pre-Warm & Low Preset

- **Depends on:** `T2`, `T3`.
- **Files:**
  - Create `cine/player.ts`
  - Edit `render/index.ts` (minimal additive hook only: expose optional `prewarmNightPmrem(cam)` or cache `day`/`night` PMREM cleanly without changing existing `profile()` / `checks/render.ts` contracts!)
- **What's built:**
  1. `cine/player.ts`: mounts a live `THREE.WebGLRenderer` on `#scene` (`logarithmicDepthBuffer: true`, `ACESFilmicToneMapping`), calls `setup(renderer, scene, model, worksTowerFixtures(), quality, "works")` + `buildModelScene(model)` + `createWorksView()` (hiding `works-district-sign:*` during flight, restoring on dispose).
  2. **PMREM Pre-Warm (zero mid-flight stall):** During `S01` (`t < 1.0 s`, while `#cineSheet` covers `#scene`), triggers one `day` + one `night` sky sync so `PhysicalSkyController` / PMREM is cached before `S02` begins — guaranteeing `0 ms` PMREM hitch when `localTimeHours` reaches `21.0`.
  3. **Staged Z-extrusion (`S02`, `3.5–5.8 s`):** Applies cubic ease-out `scale.y` (`0.02 → 1.0`) to scene groups (`slabs` → `walls/silos` → `crane/stacks`), strictly visual, restored to `1.0` at `t = 5.8 s` and on skip/dispose.
  4. **Per-frame loop (`requestAnimationFrame`):**
     - Samples `sampleIntroPose(elapsed)` → updates camera via `mapMetersToScene` & `fov` → drives `gfx.setAtmosphere(pose.atmosphere)` → smoothly adjusts `scene.fog.near/far` per §5.2 of `CINE-1-DESIGN.md`.
     - Steps `bayDemo.stepFrame(...)` in `S05` and repositions `model:works-as6-freestanding-bay-*` meshes directly from `posedDoorLeaves` (`O(1)` map lookup).
     - Opens/closes tower circuits in `gfx.openBreakers` at `t = 21.6 s`, `22.8 s`, `23.4 s` and flashes honest `game-rule` telemetry tags.
     - Displays `S03` district super (`9.2–11.8 s`), `S05` live angle + `◆ CERTIFIED · BAY FOLD 88.0°` badge, and `S07` left-third `RIGHT OF WAY` title lockup (`24.2–25.8 s`).
     - Supports `quality === "low"` cleanly (1K lightmaps, `shadow: 0`, `spots: 0`, emissive tower heads + ground pool decals, `dpr: 0.85`).
  5. **Renderer handoff / clean disposal:** Disposes intro-only overlays (`#cineSheet`, `#cineHud`, tower visual extras) cleanly on finish or skip with zero WebGL leaks (`renderer.info.memory` audited).
- **Acceptance:**
  - Headless Chrome playback (`checks/perf.mjs` with `--cine`) on `constrained` and `low` (native & 4× CPU): `p95 <= 18 ms`, **`0` frames `> 50 ms`** after intro starts, `0` console/WebGL errors.
  - Visual screenshot inspection at `t = 2.0 s` (plan sheet), `t = 5.0 s` (3D rise), `t = 17.5 s` (bay fold), `t = 22.8 s` (night towers) saved to `checks/out/cine/`.

---

## Ticket T5 · Sound Choreography & `SOUND.md` Compliance

- **Depends on:** `T4`.
- **Files:**
  - Create `cine/audio.ts`
  - Wire into `cine/player.ts`
- **What's built:**
  1. `cine/audio.ts`: coordinates `YardRadio` and `Score` strictly following `CINE-1-DESIGN.md` §6 and `SOUND.md`:
     - Starts `radio.score.play("cue.boot")` at `t = 0.0 s` (handling `NotAllowedError` gracefully with `#cineAudioBtn` unmute pill).
     - Subtle synthesized POST tick per real boot line (`1180 → 920 Hz`, `22 ms`).
     - Subtle mechanical hum during active bay-door fold ticks (`58 Hz`), halting when stationary.
     - Fires `radio.signal({ kind: "verdict", verdict: "clear" })` **ONLY** when `bayDemo.status().certifiedClear === true` at `88.0°`; never fires `sting.blocked`, `sting.lock`, or `sting.knockout`.
     - Low breaker clunk (`140 → 58 Hz`) on each tower circuit close (`21.6 s`, `22.8 s`, `23.4 s`).
     - Optional rail crossing signal pulse at `22.9 s` using `radio.score.safety()` (`-16 dB` duck) + mandatory accessible caption (`← SOUTH · RAIL CROSSING SIGNAL · GAME RULE`).
     - Clean `150 ms` fade-out on skip; seamless tail-carry (`26.0 → 30.0 s`) on natural handoff into Race Plan.
- **Acceptance:**
  - Automated assertion in `checks/cine.mjs`: when `certifiedClear` is mocked false in unit test, Clear chime never fires; in live run, `cue.boot` plays (or cleanly records mute/unlock state headless) and zero forbidden referee stings appear in `score.played`.
  - Respects `access.options.soundEnabled === false` (zero audio requests or playback when muted).

---

## Ticket T6 · Decoupled Asset Preload & `compileAsync` Shader Warm-Up

- **Depends on:** `T4`.
- **Files:**
  - Create `cine/preload.ts`
  - Edit `render/index.ts` (optional helper to export `compileRaceMaterialsAsync(renderer, scene, cam)` reusing the existing `warm()` variant list + `CrewAvatar` / `prix/track` shaders so `view.ts` and `cine/preload.ts` share one exact material set!)
  - Wire into `cine/player.ts`
- **What's built:**
  1. `cine/preload.ts`: independent `startRacePreload({ arena, shift, quality, targetMode })` controller that runs **concurrently** with `cine/player.ts` without blocking Shot 1:
     - **Staged schedule** matching `CINE-1-DESIGN.md` §7.1:
       - Stage 1 (`t >= 0.4 s`): `loadLightmapData(quality === "low")` (`1K` `0.77 MiB` or `2K` `1.91 MiB`) — decoded 1 tile per animation frame.
       - Stage 2 (`t >= 3.5 s`): `ensureYardRigs(["flatbed", "broom", "telehandler"])` (`2.64 MiB`).
       - Stage 3 (`t >= 7.7 s`): `ensureYardRigs(["tender", "reach", "mixer"])` (`2.95 MiB`) + dynamic `import()` of target mode module (`prix/screen`, `royale/cockpit`, `match-screen`, `toys/desk`, `render/free-screen`).
       - Stage 4 (`t >= 12.0 s`): `loadMatchKit()` (`3.08 MiB`, avatar GLBs staggered `<= 1` GLB decode per frame).
       - Stage 5 (`t >= 16.0 s`, `S05`–`S06`): `compileAsync` Phase A (foam wall, emissive pad, additive laser, yard rig PBR) + Phase B (skinned `CrewAvatar` `row-crew-palette-v2` + CSM variant, `prix/track` instanced materials).
     - Exposes live progress `{ fraction, label, ready, bytesStreamed }` and `whenReady: Promise<PreloadedRace>` that **survives intro skip** (never aborted when the user skips!).
     - Updates bottom-right `#cineHud` pill from `STREAMING XX%` → `◆ RACE READY · ANY KEY / TAP TO START`.
     - **Never** fetches `worker/model-worker.js` (`5.18 MiB`) during Grand Prix or `Low` preset.
- **Acceptance:**
  - Cold first-shot transfer before Beat 1 sheet paints: **`<= 2.2 MiB` gzipped** beyond the menu (`0` GLBs fetched before `t = 3.5 s`).
  - Race start after full intro (cold): **`<= 350 ms`** from `t = 26.0 s` handoff to interactive Race Plan / first race frame, with **`0` WebGL shader compiles (`gl.compileShader` / `gl.linkProgram` delta === `0`)** after race start!
  - Skipping at `t = 3.0 s` cleanly continues the in-flight fetches into `#webProgress` without duplicate HTTP requests (verified via server request log in `checks/perf.mjs`).

---

## Ticket T7 · Variants — Reduced Motion, Skip, Slow-Net Hold, Returning Player & Crossdock Fallback

- **Depends on:** `T5`, `T6`.
- **Files:**
  - Create `cine/variants.ts`
  - Edit `cine/player.ts`
- **What's built:**
  1. **Reduced Motion (`prefers-reduced-motion: reduce` or `access.options.reduceMotion`):** 6.0-second Contact Sheet cut (`0–2 s` static POST + ANSI-B sheet → `2–4 s` static `K3` evening still → `4–6 s` static `K14` night still with `bayDemo.completeInstant()` certified `88.0°` + lit towers → handoff). Zero spline motion!
  2. **Skip:** Any non-modifier `keydown` or `pointerdown` outside `#cineAudioBtn` / `#cineDisableBtn` cancels the flight immediately (`<= 1` frame), marks `seen: true`, and hands off to `racePreload`.
  3. **Slow-network hold:** If `elapsed >= 26.0 s` and `!racePreload.ready`, smoothly enters `NIGHT_HOVER_POSE` (`±1.2°` slow yaw breath, `0` cuts) with quiet monospace `STREAMING ... XX%`, auto-handing off the millisecond `racePreload.whenReady` settles.
  4. **Returning player:** When `readCinePrefs().seen === true`, immediately exposes `#cineDisableBtn` (`Intro off`) inside the skip pill from `t = 0.2 s`; clicking persists `{ disabled: true }` and skips immediately.
  5. **Crossdock 8 fallback (`arena === "crossdock"`):** 6.0-second Crossdock ANSI-B sheet → Crossdock dusk showroom cut (`[-33.5, 7.4, 16.7]`) with zero Works coordinate bleed.
- **Acceptance:**
  - Headless Chrome checks confirm: Reduced Motion finishes in `<= 6.5 s` with constant camera matrices per still; Skip at `3.0 s` disposes `#cineSheet` & `#cineHud` cleanly; `Intro off` persists across reload; `?map=crossdock` runs cleanly with `0` errors.

---

## Ticket T8 · Menu Controls, SPA Play Handoff & `?room=` Bypass Contract

- **Depends on:** `T1`, `T7`.
- **Files:**
  - Edit `template.html` (add `<label class="small"><input id="cineToggle" type="checkbox" checked> Intro</label>` and `<button class="link" id="watchIntro">Watch intro</button>` inside `#menu .setup`, plus compact `#cineSheet`/`#cineHud` base CSS rules `< 2 KiB`)
  - Edit `ui.ts` (import **only** `./cine/prefs` statically; dynamically `import("./cine/intro")` only when `shouldPlayIntro(...)` is true or `#watchIntro` is clicked!)
  - Create `cine/intro.ts` (thin entry facade wiring `player.ts`, `preload.ts`, `audio.ts`, `variants.ts`)
- **What's built:**
  1. **Zero menu bloat:** `ui.ts` statically imports only `cine/prefs.ts` (`~1.2 KiB`). Clicking `#solo`, `#split`, or `#watch` on `--web` updates URL via `history.replaceState` (no full page reload, keeping audio user gesture!) and, when `shouldPlayIntro` is true, launches `cine/intro.ts` concurrently with the selected mode's `racePreload`.
  2. **`#watchIntro` button on menu:** Plays the full 26-second intro on demand and lands smoothly back on the lit menu/garage!
  3. **`?room=` strict bypass:** `ui.ts`'s existing `if (query.has("room") ...)` block stays FIRST before `roomButton()`, menu, and any `cine/` code — `?room=` never imports `cine/` or shows the intro.
  4. **Direct play URLs** (`/?map=works&shift=prix&mode=solo` without `?room=` or `?test=1` or `?intro=0`) also honor `shouldPlayIntro`.
- **Acceptance:**
  - `zsh build.sh --web && zsh heavy.sh node checks/web.mjs` passes: menu shell remains **`<= 135 KiB`** (strictly `< 256 KiB`), `/?room=TEST42` opens `#net` lobby with `0` `cine` chunks fetched, Grand Prix replay matches all `18,158` ticks byte-for-byte.
  - `zsh build.sh` offline single-file build remains green (`Right-of-Way.html` re-pinned with explanation; all other 22+ pins unchanged).

---

## Ticket T9 · Performance Benchmarks, `checks/cine.mjs` Gate & `checks/all.sh` Wiring

- **Depends on:** `T8`.
- **Files:**
  - Edit `checks/perf.mjs` (add `--cine` benchmark suite measuring intro-on vs intro-off + `gl.compileShader`/`gl.linkProgram` post-race-start counter)
  - Create `checks/cine.mjs`
  - Edit `checks/all.sh` (add `step cine zsh heavy.sh node checks/cine.mjs`)
  - Edit `checks/expected-lines.txt` (add `cine|cine gate ok`)
  - Edit `checks/expected.sha256` (re-pin `Right-of-Way.html` ONLY; state reason in commit message)
  - Create `CINE-1-RETURN.md` (Astra's return report with before/after table + 2–3 real stills under `checks/out/cine/`)
- **What's built:**
  1. `checks/cine.mjs` headless Chrome gate (served from `dist/web/` over local Node HTTP):
     - **Session A (Full & Skip):** Opens `/` (verifies menu `< 135 KiB`), clicks `#solo` (or loads `/?map=works&shift=prix&mode=solo&cine=1`), verifies `#cineSheet` renders real SVG (`> 100 KB`), verifies all 5 `window.row.cine.bootLines` returned `ok: true` with `ms > 0` and real `worksSite()` counts (fails on canned strings!), waits `3.0 s`, dispatches `Space` keydown, verifies intro skips cleanly (`#cineHud` removed) and Grand Prix briefing/race launches with `0` browser errors.
     - **Session B (Bay fold + Towers + Zero post-race compiles):** Runs intro through `S05` & `S06` (or accelerated check flag `?cine=1&cineSpeed=4` strictly for CI runtime, keeping full real `bayDoor` steps + real `compileAsync`!), verifies `bayDemo` reached certified `88.0°`, all 3 tower circuits closed, and `gl.compileShader` count after race start === `0`.
     - **Session C (Variants & Bypass):** Verifies `/?room=TEST42` bypasses intro completely (`0` `cine` requests); verifies `prefers-reduced-motion: reduce` runs the `<= 6 s` Contact Sheet cut with zero camera motion; verifies `?intro=0` bypasses intro.
  2. `checks/perf.mjs --web --cine` measures and prints all 6 required metrics from `astra-cine1/BRIEF.md`:
     - Menu bytes (`~125 KiB`)
     - Play → first lit frame (cold & warm)
     - Bytes streamed during flight (before Shot 1 vs during flight)
     - Race start time after intro vs after skip
     - Frame times through intro (`p50/p95/p99/max`, frames `> 50 ms`) on `constrained` and `low`, native & `4×` CPU throttle
     - Shader compiles after race start (`0`)
- **Acceptance:**
  - `zsh checks/all.sh` exits `0` (`ALL CHECKS: PASS`, including new `cine` gate and every existing pin except intentional `Right-of-Way.html` re-pin).
  - `checks/perf.mjs` thresholds met (`ran`):
    - Menu shell: **`<= 135 KiB` raw**
    - First-shot wire transfer: **`<= 2.2 MiB` gzipped**
    - Intro frames `> 50 ms` (after intro starts): **`0`** on `constrained` and `low` (native), **`<= 1`** (target **`0`**) on `low` at `4×` CPU
    - Shader compiles after race start (after full intro): **`0`**
  - Return `CINE-1-RETURN.md` + 2–3 real screenshots under `checks/out/cine/`.
