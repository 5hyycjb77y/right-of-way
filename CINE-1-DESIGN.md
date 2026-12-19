# CINE-1 Design · The Works Shift Change

- **Seat:** Neon (designer). **Builder:** Astra (`line/cine-1`, ticket by ticket). **Integrator:** Opus.
- **Target Map:** **The Works** (`the-works-v3`, the default live venue; 800 m × 600 m, 7 districts, 5.520 km of roads), with explicit fallback rules for Crossdock 8 (`?map=crossdock`).
- **Companion Deliverables:**
  - Camera data: [`cine/intro-path.json`](cine/intro-path.json) (strictly validated against `bim-kernel/src/camera-path.ts` `cameraPathSchema`, 60 Hz collision-verified against the real Works model).
  - Build breakdown: [`CINE-1-TICKETS.md`](CINE-1-TICKETS.md) (9 atomic, one-per-commit tickets with exact file lists, acceptance thresholds, and harnesses).
  - Visual plates & concept stills (untracked, under `checks/out/cine/`): real Works ANSI-B sheet (`works-sheet-row01.svg`, `ran`), 60 Hz flight-path & lighting telemetry plate (`flight-path-plan.svg`, `ran`), and 4 concept stills (`mock-*.jpg`, `mock`).
- **Evidence Labels:** Every claim below is tagged **`ran`** (executed against `c8115cb` on this Mac), **`sampled`** (interpolated / profiled), **`design`** (architectural specification for Astra), or **`mock`** (visual concept still / frame description).

---

## 1. Creative Thesis — The Level Is a Drawing Set

`WEB-1` cut the menu to **123 KiB** (`47.5 ms` cold, `0` Long Tasks, `ran`) and locked every mode at **60.0 fps** (`ran`). `CINE-1` spends that headroom on the intro `RELEASE-SHELL.md` always promised: **a live, single-take 26-second cinematic of the actual match map that acts as the show, the asset stream, and the shader warm-up simultaneously.**

The emotional and technical spine is one continuous transformation (`design`):

1. **The ink is real.** Launch opens on a dark engineering terminal printing **real** POST diagnostics as functions complete (`worksSite()`, `buildSheetSceneFor()`, `spatialOcclusionOf()`, `fourLeafBay()`), unveiling the yard's own ANSI-B coordination drawing (`ROW-01`, `1:2450`) generated live from `bim-kernel`'s sheet pipeline (`21.4 ms`, `232,298` chars SVG, `ran`).
2. **The model rises out of its own plan.** The drafting paper dissolves in a radial ink wipe, leaving glowing survey-mint (`#58ecd7`) and safety-amber (`#ff9448`) CAD footprints while slabs, walls, silos, smokestacks, and the 60 m yellow lattice tower crane extrude cleanly upward into PBR geometry (`3.5 s → 7.7 s`, strictly scene-transform animation — zero mutation of `ModelState`).
3. **Shift change across the real course.** One unbroken helicopter spline banks past Batch Plant's triple silos and Forge Bay's twin brick stacks, skims west across the Drainage Channel & Counterweight Lift Bridge as dusk deepens (`18:00 → 21:00`), climbs past the 60 m Tower Crane into blue hour, drops into a telephoto push on **`works-as6-freestanding-bay` (`[-284, 193]` m)** as its four leaves fold **`0° → 88.0°` live through the real `bim-lint` chain checker**, then banks south over Crossdock 8 and the 61 m Rail Spur consist as the **measured `results/night/light.json` portable work-light towers** snap on circuit by circuit, finally sweeping east behind **Gate 1 (Dock Release)** to land directly on the illuminated night starting straight.
4. **Zero dead time, zero mid-race hitches.** While the flight runs at 60 fps, `WEB-1`'s loaders stream all 12 yard GLBs (`5.59 MiB`), 5 avatar GLBs (`3.08 MiB`), and lightmaps (`1.91 MiB` 2K or `0.77 MiB` 1K), and `renderer.compileAsync()` warms every dynamic race/avatar/course material during the quiet beats (`S05`–`S06`). By `t = 26.0 s`, the race hands off with **0 ms wait** and **0 shader compiles after flag drop** (`design`).

---

## 2. Verified Baseline Numbers (`ran` on `c8115cb`)

Before specifying a single timing or coordinate, we executed read-only measurements against the live `c8115cb` tree (`works-site.ts`, `mech/overwatch.ts`, `works/mech/toys/bay.ts`, `dist/web/manifest.json`, `checks/out/web.meta.json`):

| Measurement | Value | Label | Source |
| --- | --- | :---: | --- |
| `worksSite()` full Works model build | **113.0 ms**, **854 elements** (`4` levels, `48` zones, `74` slabs, `330` parts, `52` walls, `3` TINs, `13` views), **460** render solids | `ran` | `works-site.ts` |
| `buildSheetSceneFor` → `sceneToSvg` (`ROW-01`, 1:2450) | **21.4 ms**, **232,298 chars** SVG | `ran` | `mech/overwatch.ts` |
| `fourLeafBay` + `bayDoor` fold (`0° → 88°`, `2.0°/step`) | **44 certified steps**, **112.0 ms total** (**2.55 ms/step** avg) | `ran` | `works/mech/toys/bay.ts`, `mech/door.ts` |
| `cine/intro-path.json` Zod strict validation | **PASS** (`cameraPathSchema.parse`: `15` keyframes, `26.00 s`, `30 fps`, `loop: false`) | `ran` | `bim-kernel/src/camera-path.ts` |
| 60 Hz collision check (`1,561` samples × `439` boxes) | **0 collisions**, **0 near misses (< 2.5 m)**, **min clearance 9.77 m** (`>= 10.5 m` from all structural BIM solids), **min eye altitude 4.30 m**, **max look angular speed 60.8 deg/s** | `ran` | `worksSite()` + `works-view.ts` + `prix/course.ts` |
| Keyframe sightline occlusion (`spatialOcclusionOf`) | **15/15 keyframes `T_sight = 1.00`**, **0** targets inside any solid box | `ran` | `bim-kernel/src/spatial-occlusion.ts` |
| Menu shell (cold, raw / gzip) | **0.12 MiB / 0.04 MiB** (`47.5 ms`) — **unchanged by CINE-1** | `ran` | `WEB-1-RETURN.md` |
| Core intro JS chunks (`bim-kernel` + `civil` + `three` + `viewer` + `chain`) | **5.01 MiB raw / 1.57 MiB gzipped** | `ran` | `checks/out/web.meta.json` |
| Boot score audio (`audio/cue.boot.ogg` / `.m4a`) | **0.46 MiB** Ogg (`30.006 s`, `-20.0 LUFS`, `-4.8 dBTP`) / **0.59 MiB** M4A | `ran` | `audio/audio.json`, `dist/web/manifest.json` |
| Total first-shot wire transfer (core JS + `cue.boot.ogg`) | **2.03 MiB gzipped** (before any GLBs or lightmaps) | `ran` | `dist/web/manifest.json` |
| Deferred race binaries streamed during flight | Yard GLBs **5.59 MiB** (12) + Avatar GLBs **3.08 MiB** (5) + Lightmaps **1.91 MiB** (2K) or **0.77 MiB** (1K) | `ran` | `dist/web/manifest.json` |

---

## 3. Master Shot List (`26.0 s`, Single Continuous Take)

All coordinates are in **The Works kernel millimetres** (`+X` East, `+Y` North, `+Z` Up; mapped to Three.js via `(x/1000, z/1000, -y/1000)` per `render/game-camera.ts`). `localTimeHours` drives `render/lights.ts` `nightMix()` (`smoothstep(18, 21)`).

| Beat | Shot ID | Time (s) | Lens (FOV) | Camera Move & Keyframes (`K0`–`K14`) | Hero Subject & Live Action | Transition |
| :---: | --- | :---: | :---: | --- | --- | --- |
| **1** | `S01-boot-sheet` | `0.0 – 3.5` | `42°` | High near-nadir plan drift (`K0→K1`): `(0,-16,560)m → (18,-34,485)m`, looking at `(0,0,0)m`. Angular speed `1.8 °/s`. | **Live POST telemetry** prints bottom-left as real functions finish. **Real ANSI-B SVG plan (`ROW-01`)** plotter-wipes top-to-bottom (`0.4–1.3 s`), aligned to the 3D scene underneath. | Radial paper-dissolve wipe (`3.5 s`) turning paper `#eff3ee` transparent while CAD ink shifts `#142c3b → #58ecd7/#ff9448`. |
| **2** | `S02-ink-to-yard` | `3.5 – 7.7` | `42° → 47°` | Pitching architectural dive & southeast sweep (`K1→K2→K3`): `(18,-34,485)m → (165,-120,245)m → (276,-92,86)m`, target `(10,0,0)m → (176,4,7)m`. | **The 3D yard rises out of the plan** (`scale.y: 0.02 → 1.0`, staggered: slabs `3.5–4.1 s`, walls/silos `3.9–5.3 s`, crane/stacks `4.5–5.8 s`). CAD ink fades out by `6.2 s`. Baked Cycles sunlight binds at golden hour (`18:12 → 18:47`). | Continuous swoop past the 10% Haul Ramp (`x=300m`) and Batch Plant silos into Forge Bay. |
| **3** | `S03-forge-channel` | `7.7 – 12.0` | `47° → 45°` | Low helicopter dusk sweep (`K3→K4→K5`): `(276,-92,86)m → (212,-44,27)m → (58,-16,16.5)m`, target `(176,4,7)m → (115,8,6)m → (-14,14,3)m`. | Raking sunset across **Forge Bay** (25 m twin brick stacks, 11 m ladle gantry), then straight west over the **Drainage Channel & Counterweight Lift Bridge** (`[-16..4, 4.4..15.6]m`). Title super fades in/out bottom-left (`9.2–11.8 s`): `THE WORKS · 48 HA · 5.520 KM OF ROADS`. | Unbroken bank northwest into the open central corridor as civil dusk deepens (`19:07 → 19:26`). |
| **4** | `S04-tower-crane` | `12.0 – 15.8` | `45° → 42°` | Twilight climb & northwest arc (`K5→K6→K7`): `(58,-16,16.5)m → (-96,106,28)m → (-242,216,12.5)m`, target `(-14,14,3)m → (-250,178,12)m → (-284,193,2.4)m`. | The **60 m yellow lattice Tower Crane** (`[-224,160]m`) rises against cobalt blue-hour sky (`19:26 → 19:58`, `nightMix: 0.43 → 0.72`). Warm `LP-C` Crane Yard apron fixtures begin warming the northern concrete pad. | Decelerates smoothly into an intimate telephoto lock on the freestanding folding bay. |
| **5** | `S05-bay-fold` | `15.8 – 19.2` | `42° → 36° → 40°` | Slow telephoto push-track (`K7→K8→K9`): `(-242,216,12.5)m → (-274,209,5.0)m → (-294,210,6.2)m`, target locked on `(-284,193,2.2)m → (-284,190,2.4)m`. Min eye alt `4.30 m`. | **`works-as6-freestanding-bay` folds `0.0° → 88.0°` LIVE** via `fourLeafBay` + `bayDoor` (`44` certified steps at `2.0°/step`, 1 step every 4 frames = `2.55 ms/step`, `ran`). Lower-third badge ticks angle live and locks mint-green on final proof: `◆ CERTIFIED · BAY FOLD 88.0°`. | Pulls smoothly west-south around `erection-shed` (`minClr 12.1 m`), revealing the dark western corridor. |
| **6** | `S06-towers-ignite` | `19.2 – 23.4` | `40° → 46°` | Nightfall west-bank corridor run (`K9→K10→K11→K12`): `(-294,210,6.2)m → (-318,138,19)m → (-298,22,20)m → (-282,-102,18.5)m`, looking SE across Crossdock 8 & Rail Spur. | **Full night arrives (`20:21 → 20:53`, `nightMix: 0.88 → 0.99`)**. Measured `results/night/light.json` towers switch on sequentially via `openBreakers`: `t=21.6s` **`sp-tower-cd-w/e`** (`42.6 lx` mean), `t=22.8s` **`sp-tower-rail-1`** (`34.7 lx` mean over the **61 m freight consist** & coupling pocket), `t=23.4s` **`sp-tower-dig-1`** on horizon. | Sweeping east-northeast turn around the south-west apron. |
| **7** | `S07-grid-landing` | `23.4 – 26.0` | `46° → 48°` | East-facing hero pull-up & settle (`K12→K13→K14`): `(-282,-102,18.5)m → (-260,-68,19.5)m → (-228,-18,17.5)m`, looking straight down `lane-north-bridge` toward `(-16,10,3.5)m`. | **Night Shift Reveal**: Crossdock 8's twin towers glow bottom-left; **Gate 1 (Dock Release, `[-186,10]m`)** and the illuminated **Lift Bridge** lead the eye straight to Forge Bay. Left-third **RIGHT OF WAY** title lockup (`24.2–25.8 s`). | `400 ms` cross-dissolve into ready Race Briefing / Grid (or Garage / Menu if launched via *Watch intro*). Holds slow `0.4°/s` hover only if network still streaming. |

---

## 4. `cine/intro-path.json` Architecture & Verification

- **Strict engine compatibility (`ran`):** `cine/intro-path.json` conforms strictly (`.strict()`) to `cameraPathSchema` in `../../moves-answer/packages/bim-kernel/src/camera-path.ts`. No non-schema fields exist anywhere in the JSON; per-shot identifiers are encoded canonically in each keyframe's `label` field as `"<shotId>:<phase>"` (e.g., `"S05-bay-fold:mid-fold"`).
- **Direct playback (`design`):** Astra loads the JSON statically inside the lazy `cine/` chunk, validates it once in tests via `cameraPathSchema.parse`, and samples it every frame with `sampleCameraPath(introPath, elapsedSec)` — identical to the engine's `"Shift change"` hook at `render/index.ts:29`.
- **Coordinate convention (`ran`):** Every `eyeMm` and `targetMm` is in kernel Z-up millimetres (`east, north, up`). Convert to Three.js metres with `(p.x / 1000, p.z / 1000, -p.y / 1000)` (`render/game-camera.ts:6`).
- **60 Hz Collision & Smoothness Audit (`ran`):** Evaluated across all `1,561` frames (`0.000 s` to `26.000 s` at `60 Hz`) against `439` combined bounding boxes (all `modelSolids(worksSite().model)` above datum + `works-view.ts` 62 m Tower Crane mast/jib, Forge stacks, Batch silos, Dig spoil pile, all 7 district sign posts & 42 m billboards + both Grand Prix `survey(false/true)` gate arches & portals):
  - **Eye collisions (`<= 0 m`):** `0`
  - **Near misses (`< 2.5 m`):** `0`
  - **Closest approach anywhere on path:** `9.77 m` at `t = 10.92 s` (`prix-arch:Batch bend`), and `>= 10.5 m` from every native BIM wall/structure (`12.1 m` from `erection-shed-1` at `t = 19.6 s`, `17.0 m` from `works-as6-freestanding-bay` leaves during the telephoto bay shot).
  - **Every keyframe sightline (`spatialOcclusionOf`):** `15/15` keyframes return `rayTransmittance === 1.00`, and `0/15` targets lie inside a solid.
  - **Camera comfort:** Max angular look velocity is `60.8 °/s` (`t = 15.58 s` entering Crane Yard); 13 of 14 segments stay between `1.8` and `43.5 °/s`.
- **Scene polish rule for district billboards (`design`):** Hide `works-district-sign:*` sprite labels during the flight (`worksView.group` visibility toggle, restored on handoff) so floating 42 m UI sprites never photobomb the architectural cinema.

---

## 5. Look Bible — Grade, Fog, Lighting, Ink-to-Geometry & Type

### 5.1 Color Grade & Dusk-to-Night Curve (`design`, grounded in `render/lights.ts`)

`YardLights` (`render/lights.ts:27`) computes `nightMix(a) = smoothstep(localTimeHours, 18, 21)`, crossfading:
- **Sky dome** (`PhysicalSkyController` blend alpha `1 - t`), **background** (`0xeef1f5` day → `0x101929` night), **hemisphere sky/ground**, **sun direction/color** (`0xfff6ea` → `0x9ebae8` moonlight), and **baked Cycles lightmap weight** (`worksLight = 1 - t` in `render/index.ts:141`).
- **ACES Filmic tone mapping (`renderer.toneMapping = ACESFilmicToneMapping`):** `exposureOffset` subtly tracks human dark adaptation: `+0.04` during bright sheet-rise (`S01–S02`), dipping to `-0.08` through cobalt blue-hour (`S04–S05`) to deepen shadows and keep steel highlights crisp, then returning to `0.00` as night towers ignite (`S06–S07`).
- **CRITICAL ZERO-HITCH CATCH — PMREM Pre-Warm (`ran` from reading `render/lights.ts:79`):** `YardLights.update()` calls `this.sky.sync(...)` (which runs `PMREMGenerator.fromScene`) only when `cfg.preset` flips from `day` to `night` at `t === 1` (`localTimeHours >= 21.0`). Calling that live at `t = 26.0 s` or mid-flight can spike constrained GPUs by `15–35 ms`.
  - **Design rule for Astra:** Pre-warm **both** `noon` (`day`) and `night` PMREM environments inside `S01` (`t = 0.4–1.0 s`) while the opaque 2D ANSI-B plan sheet covers `#scene` (identical to `render/index.ts:195`), and cache the two PMREM textures inside `cine` (or keep `localTimeHours <= 20.98` until pre-warmed) so crossing dusk → night triggers **zero** mid-flight PMREM regeneration (`0 ms` spike)!

### 5.2 Atmospheric Fog (`design`)

`YardLights` initializes Works fog at `THREE.Fog(background, 620, 2200)` (`render/lights.ts:53`). During CINE-1, smoothly modulate only `fog.near` / `fog.far` by altitude (zero shader recompiles — plain uniform updates):
- **High aerial (`z > 120 m`, `S01–S02`):** `near = 620 m, far = 2200 m` (full 800 × 600 m site crisp; horizon ridge melts into sky).
- **Low dusk sweep (`z <= 40 m`, `S03–S05`):** `near = 280 m, far = 1150 m` (separates Forge stacks, Lift Bridge, and Tower Crane into layered twilight depth planes).
- **Night shift (`S06–S07`):** `near = 340 m, far = 1400 m`, tinted to `#101929` night background so distant Forge & Dig glows float cleanly in deep navy night air.

### 5.3 Lights — Colour, Photometry & Ignition Sequence (`ran` inputs + `design` choreography)

Every portable tower position, aim, mast height, and lumen figure comes straight from **`results/night/light.json`** (`sourced.representativeTower`: `192,000 lm`, `7.0 m` mast; `derived.singleTowerUsableLm = 96,000 lm`):

| Circuit ID | Fixtures (`results/night/light.json`) | Kernel Pos (m) | Aim & Mast | Color & Temp | Ignition Time | Telemetry Tag (Honest Basis) |
| --- | --- | :---: | :---: | --- | :---: | --- |
| `cine-hw-amber` | Visual accent for `hw-crane-yard` (`LP-C`), `hw-bridge-deck` (`LP-F`), `hw-forge-highbay` (`LP-F`), `hw-batch-poles` (`LP-B`) | Authored in `works/world.ts` (`z = 9–13 m`) | Emissive heads + warm ambient ramp | Warm sodium-amber `0xffad54` (`2700 K`) | Continuous dusk ramp (`12.5 s → 20.0 s`) | `HARD-WIRED CIRCUITS · UNASSESSED (GAME RULE)` |
| `tower-dock` | `sp-tower-cd-w` & `sp-tower-cd-e` | `[-231, -9]`, `[-217, -9]` | `70°`, `110°`, `7.0 m` | Industrial LED cool white `0xdcecff` (`5200 K`), IES cookie (`buildIesSpotTexture`) | **`t = 21.6 s`** (breaker clunk) | `SP-TOWER-CD-W/E · 42.6 LX MEAN · DOCK FOOT MET (GAME RULE)` |
| `tower-rail` | `sp-tower-rail-1` | `[-228, -138]` | `-90°` (south across coupling pocket & 61 m consist), `7.0 m` | Industrial LED cool white `0xdcecff` (`5200 K`), IES cookie | **`t = 22.8 s`** (breaker clunk) | `SP-TOWER-RAIL-1 · 34.7 LX MEAN · COUPLING REVIEW (GAME RULE)` |
| `tower-dig` | `sp-tower-dig-1` | `[192, 170]` | `30°`, `7.0 m` | Industrial LED cool white `0xdcecff` (`5200 K`), IES cookie | **`t = 23.4 s`** (distant horizon glow) | `SP-TOWER-DIG-1 · 11.4 LX MEAN · GAME RULE` |

- **Zero-recompile switch law (`design`):** Construct all 4 tower `Fixture` descriptors from `results/night/light.json` and pass them into `setup(renderer, scene, model, worksFixtures, tier, "works")` at scene creation, with `["tower-dock", "tower-rail", "tower-dig"]` initially added to `gfx.openBreakers`. Switching a tower on is literally `gfx.openBreakers.delete("tower-dock")` — `SpotLight` count stays constant, so WebGL compiles **0** new shaders (`render/lights.ts:103`). Add a `7.0 m` dark-steel mast + glowing emissive quad-LED head mesh at each tower's exact `xy` (reusing `model:sp-tower-*` where authored, adding read-only scene-only masts for `sp-tower-cd-w/e` since `works/world.ts` skips the Crossdock reservation) so the towers are physically legible silhouettes even on `Low` (`spots: 0`)!

### 5.4 How the Sheet's Ink Becomes 3D Geometry (`S01 → S02`, `design`)

This is the signature **`import mutiny`** visual transition — engineered to run at 60 fps on constrained hardware with **zero** extra WebGL render passes:

1. **Layer stack (`0.0 – 6.2 s`):**
   - Bottom: `#scene` (live Three.js canvas, rendering K0/K1 nadir camera).
   - Middle: `#cineSheet` (a full-viewport SVG container holding the **real** `sceneToSvg(buildSheetSceneFor(sheetModel, ow.state.sheetId))` + `drawWorksSheet` legibility framing, centered and scaled to match K0's exact orthographic/42°-FOV projection of the 800 × 600 m Works!).
   - Top: `#cineHud` (pointer-events-none overlay for POST terminal lines, title lockups, proof badges, skip chip).
2. **Plotter unveil (`0.4 – 1.3 s`):** `#cineSheet` reveals top-to-bottom via CSS `clip-path: inset(0 0 calc((1 - p) * 100%) 0)` with a crisp `2px` `#ff9448` amber plotter-head scanline riding the leading edge.
3. **Ink-to-wireframe phase (`3.5 – 4.4 s`):** The SVG's `#eff3ee` paper background fades cleanly (`opacity: 1 → 0`) via a CSS radial mask expanding from the center of the Works (`mask-image: radial-gradient(...)`), while the SVG stroke layer transitions `stroke: #142c3b → #58ecd7` (with road centerlines `#ff9448`) and switches to `mix-blend-mode: screen` at `opacity: 0.72` — turning the CAD blueprint into glowing architectural sightlines locked over the 3D canvas!
4. **3D Extrusion rise (`3.5 – 5.8 s`):** As the camera pitches from `K1` to `K2`, the 3D scene performs a staged vertical extrusion strictly on Three.js `Object3D.scale.y` (never mutating `ModelState`, restored cleanly to `1.0` at `t = 5.8 s` or on skip):
   - Stage A (`3.5 – 4.1 s`): Slabs, road ribbons, drainage channel (`scale.y: 0.05 → 1.0`, cubic ease-out).
   - Stage B (`3.9 – 5.2 s`): Walls, erection shed, freight office, aggregate bins, Batch silos (`scale.y: 0.02 → 1.0`, cubic ease-out).
   - Stage C (`4.4 – 5.8 s`): 60 m Tower Crane, Forge twin stacks, ladle gantry, bay door leaves (`scale.y: 0.02 → 1.0`, cubic ease-out).
5. **Ink release (`5.0 – 6.2 s`):** As K2 sweeps obliquely off nadir, `#cineSheet` scales smoothly (`1.0 → 1.08`) and fades `opacity: 0.72 → 0`, then sets `display: none` and releases its DOM node (`0` ongoing paint cost!).

### 5.5 Typography & HUD Language (`design`, reusing `template.html` tokens)

Zero external web fonts (instant load, zero FOIT). Every token reuses `template.html`'s design system:
- **Palette:** `--ink: #0d151d` (backdrop), `--amber: #ff9448` (industrial accents, title highlight, scanline), `--teal: #58ecd7` (certified proofs, survey mint), `--white: #fbf5e9` (primary text), `--paper: #eff3ee` / `--cad-ink: #142c3b` (plan sheet).
- **Boot POST Terminal (`S01`, bottom-left `28px` inset, max-width `520px`):** `700 11px/1.6 ui-monospace, SFMono-Regular, Menlo, monospace`, uppercase tracking `0.09em`, `font-variant-numeric: tabular-nums`. Status prefix uses accessible shape+color badges matching `template.html` `.verdict` (`●` clear/ok in `#58ecd7`, `◆` certified in `#58ecd7`, `△` game-rule/review in `#ff9448`).
- **Beat Super & Final Title Lockup (`S03` & `S07`, left third):**
  - Eyebrow: `11px` mono uppercase + 40 px angled `.stripes` hazard bar (`#ff9448`).
  - Headline: `1000 italic clamp(44px, 6.5vw, 96px)/0.84 "Helvetica Neue", Arial, sans-serif`, `letter-spacing: -0.07em`, uppercase (`RIGHT OF WAY`, `"OF WAY"` in `--amber`).
- **Skip & Readiness Pill (bottom-right `24px` inset):** Subtle dark glass pill (`#0b1721d9`, `1px solid #e4f1ff38`), `11px` mono:
  - While loading: `ANY KEY / TAP TO SKIP  ·  STREAMING 64%`
  - Once race ready: `◆ RACE READY  ·  ANY KEY / TAP TO START` (pulses once softly in `--teal`).
  - Plus a small separate `Sound` button (`Mute/Unmute`) and (for returning players) `Intro off` link (`stopPropagation` so clicking them doesn't trigger skip!).

### 5.6 Two Still-Frame Mock Descriptions Per Beat (`mock`)

*(Real generated concept stills saved untracked under `checks/out/cine/`: [`mock-s02-ink-to-yard.jpg`](checks/out/cine/mock-s02-ink-to-yard.jpg), [`mock-s03-forge-bridge-dusk.jpg`](checks/out/cine/mock-s03-forge-bridge-dusk.jpg), [`mock-s05-bay-fold-certified.jpg`](checks/out/cine/mock-s05-bay-fold-certified.jpg) [visual lookdev mock; note the real `fourLeafBay` BIM door has strictly 4 leaves, 2 per side], [`mock-s06-towers-ignite-night.jpg`](checks/out/cine/mock-s06-towers-ignite-night.jpg) — all strictly labeled **`mock`**; real engineering plates: [`works-sheet-row01.svg`](checks/out/cine/works-sheet-row01.svg) and [`flight-path-plan.svg`](checks/out/cine/flight-path-plan.svg), **`ran`**.)*

- **Beat 1 (`S01-boot-sheet`) — `mock`:**
  - *Frame 1A (`t = 0.8 s`):* Deep `#071018` drafting table; the real ANSI-B CAD sheet (`ROW-01`) is halfway revealed top-to-bottom behind a crisp 2 px `#ff9448` amber scanline, exposing the 50 m survey grid, the hatched rail spur, and Crane Yard's shed walls in sharp `#142c3b` ink on `#eff3ee` vellum. Bottom-left, four monospace POST rows glow with real element counts and millisecond timings.
  - *Frame 1B (`t = 3.2 s`):* The full 800 × 600 m Works plan fills the frame in razor-sharp technical clarity (`THE WORKS / SITE PLAN`, `N ↑`, `50 M GRID`), gently pushing inward by 12% as the final boot line (`● BAY CHAIN ARMED · 44 STEPS READY`) stamps in survey-mint `#58ecd7`.
- **Beat 2 (`S02-ink-to-yard`) — `mock` (see `checks/out/cine/mock-s02-ink-to-yard.jpg`):**
  - *Frame 2A (`t = 4.6 s`):* Radial dissolve halfway across the site: the outer laydown margins remain off-white drafting vellum with dark CAD linework, while the glowing mint/amber wireframe border sweeps outward as concrete aprons, the turquoise drainage channel, three steel Batch silos, twin brick Forge stacks, and the yellow Tower Crane extrude vertically into warm 18:30 sunlight.
  - *Frame 2B (`t = 7.2 s`):* High southeast 3/4 establishing vista (`z = 110 m`); drafting ink has completely evaporated into pure PBR architecture, revealing the full 5.520 km asphalt ring, the 10% Haul Ramp cutting north-south on the right, and long golden shadows stretching across the 48-hectare yard.
- **Beat 3 (`S03-forge-channel`) — `mock` (see `checks/out/cine/mock-s03-forge-bridge-dusk.jpg`):**
  - *Frame 3A (`t = 9.8 s`):* Low sweeping pass beside Forge Bay (`z = 27 m`); the twin 25 m terracotta-brick smokestacks and 11 m ladle gantry frame the right third in warm 19:07 amber sunset while the road ring stretches west toward the central channel.
  - *Frame 3B (`t = 11.8 s`):* Helicopter skim (`z = 16.5 m`) straight toward the Counterweight Lift Bridge spanning dark turquoise channel water; yellow dashed centerlines and glowing amber road-edge reflectors guide the eye across the steel deck as the bottom-left title `THE WORKS · 48 HA · 5.520 KM OF ROADS` sits cleanly in the lower shadow band.
- **Beat 4 (`S04-tower-crane`) — `mock`:**
  - *Frame 4A (`t = 13.8 s`):* Sweeping northwest across the open central plain (`z = 28 m`) as the sky turns rich cobalt-indigo (`19:44`); the 60 m yellow lattice Tower Crane (`[-224, 160]m`) dominates left-of-center against the last amber band on the western horizon.
  - *Frame 4B (`t = 15.5 s`):* Gliding cleanly north of the crane mast (`z = 13 m`) down into Crane Yard; the warm sodium glow of `LP-C` fixtures catches the concrete north apron and frames the closed 4.27 m four-leaf steel bay door dead ahead.
- **Beat 5 (`S05-bay-fold`) — `mock` (see `checks/out/cine/mock-s05-bay-fold-certified.jpg`):**
  - *Frame 5A (`t = 17.5 s`):* Tight `36°` telephoto framing (`z = 5.0 m`) on `works-as6-freestanding-bay` mid-fold at `45°`; the four slate-steel concertina leaves with horizontal safety-gold bands catch warm blue-hour rim light as the live lower-third readout ticks `BAY FOLD · 45.0° · CHECKING`.
  - *Frame 5B (`t = 19.1 s`):* Tracking gently west across the fully folded `88.0°` aperture (`z = 6.0 m`), looking past the stacked leaves onto the illuminated Crane Yard apron and Erection Shed; the proof badge locks solid mint: `◆ CERTIFIED · BAY FOLD 88.0° · bim-lint/src/move-chain.ts:325`.
- **Beat 6 (`S06-towers-ignite`) — `mock` (see `checks/out/cine/mock-s06-towers-ignite-night.jpg`):**
  - *Frame 6A (`t = 21.8 s`):* High west-bank sweep (`z = 20 m`) in deep nautical night (`20:44`); `sp-tower-cd-w` and `sp-tower-cd-e` have just clunked live, pouring twin crisp `5200 K` cool-white IES light pools over Crossdock 8's concrete pad while a compact telemetry tag notes `SP-TOWER-CD-W/E · 42.6 LX MEAN · GAME RULE`.
  - *Frame 6B (`t = 23.2 s`):* Sweeping past the Rail Spur (`z = 18.5 m`) milliseconds after `sp-tower-rail-1` ignites; its cool-white beam rakes dramatically across the dark 61 m diesel shunter & freight consist and the rail coupling pocket, contrasting against distant warm-amber Forge high-bays across the dark yard.
- **Beat 7 (`S07-grid-landing`) — `mock`:**
  - *Frame 7A (`t = 24.8 s`):* Banking smoothly east above the southwest apron (`z = 19.5 m`), bringing the entire lit east-west spine of The Works — Crossdock 8, Lift Bridge, and Forge Bay — into deep one-point perspective under `#101929` night skies.
  - *Frame 7B (`t = 26.0 s`):* Settled night-shift hero vista behind Gate 1 (`[-228, -18, 17.5]m`, looking due east toward `[-16, 10, 3.5]m`); the italic `RIGHT OF WAY` lockup anchors the darkened left third (matching `#menu`'s exact silhouette), while the right two-thirds frame the lit starting straight ready to cross-dissolve seamlessly into the Race Plan or Garage.

---

## 6. Sound Choreography (`SOUND.md` Compliant)

**Inviolable rule (`SOUND.md`):** *Sound never says more than the referee.* No referee sting (`sting.blocked`, `sting.lock`, `sting.knockout`) plays during a clean fly-in, and no audio cue or voice line ever speaks or signals `"clear"` unless an actual certified checker just returned `state === "clear"`.

| Time (s) | Event / Beat | Audio Asset / Synth (`audio/audio.json`, `sound.ts`) | Loudness / Ducking | Basis & Caption Rule |
| :---: | --- | --- | --- | --- |
| `0.0` | Intro starts on Play click (user gesture unlocks `AudioContext`) | `Score.play("cue.boot")` → `audio/cue.boot.ogg` (`30.006 s`, `.m4a` fallback for Safari <18.4; `475 KiB` Ogg, already in `dist/web/manifest.json`) | `-20.0 LUFS`, `-4.8 dBTP` (`ran`) | Instrumental score bed; claims nothing. |
| `0.1 – 1.2` | Each real boot POST line arrives | Soft synthesized relay tick (`YardRadio` oscillator `1180 Hz → 920 Hz`, `22 ms`, low gain) | `-28 LUFS` subtle UI click | UI telemetry feedback only (never a verdict chime). |
| `15.8 – 18.8` | Real bay door folding (`0° → 88°`) | Subtle low mechanical hum (`YardRadio` triangle `58 Hz`, `gain 0.05`) active ONLY on ticks where `bayDoor` accepts a non-zero delta | `-26 LUFS` ambience | Stops immediately if door is stationary. |
| **`18.9`** | **`bayDoor` final step certifies `88.0°` (`state === "clear"`)** | **`YardRadio.signal({ kind: "verdict", verdict: "clear" })`** (`659 → 784 → 988 Hz`, `sound.ts:76`) — gated strictly on `rigs.every(r => !r.problem && !r.stoppedBy && r.angle >= 87.99)` | `-18 LUFS` short chime | **Certified Clear only.** Captioned: `◆ CERTIFIED · BAY FOLD 88.0°`. If unproven, chime is silenced. |
| `21.6`, `22.8`, `23.4` | Work light towers switch on (`tower-dock`, `tower-rail`, `tower-dig`) | Low synthesized breaker clunk (`140 → 58 Hz`, `90 ms`) + subtle `60 Hz` transformer bloom (`180 ms`) | `-20 LUFS` mechanical | Game-rule scenario estimate; captioned with honest `GAME RULE` suffix. |
| `22.9` | Optional Rail Spur crossing signal pulse (visual bell flash) | If enabled: `Score.safety()` ducks `cue.boot` by **`-16 dB`** (`30 ms` attack, `1.5 s` restore, `prix/score.ts:57`) + two short crossing bell tones (`780 → 650 Hz`, `sound.ts:79`) | Safety cue `-15 LUFS`, never ducked | Always captioned (`← SOUTH · RAIL CROSSING SIGNAL · GAME RULE`). |
| `25.8 – 26.0` | Handoff to Race Briefing / Garage | `cue.boot` naturally rides its final 4 s tail (`26.0 → 30.0 s`) into the Race Plan (or fades over `150 ms` on early skip) before `cue.countdown` fires on race start (`prix/screen.ts:144`). | Smooth crossfade, zero pop | Respects `access.options.soundEnabled` and mute toggle at all times. |

- **Direct URL autoplay policy (`design`):** Clicking Play on `/` already provides a browser user gesture so `cue.boot` starts immediately. If someone opens a direct play URL (`/?map=works&shift=prix&mode=solo`) without a prior tap, `Score.play()` gracefully catches `NotAllowedError` (`prix/score.ts:53`), displays a small `Unmute` chip on the HUD, and resumes audio if tapped (without skipping the intro).

---

## 7. Loading & Shader Warm-Up Choreography (`dist/web/` Manifest)

**Invariants (`RELEASE-SHELL.md` + `astra-cine1/BRIEF.md`):**
1. **Menu stays ~123 KiB** (`checks/web.mjs` enforces `< 256 KiB`). `ui.ts` never statically imports `cine/` or `three` or `bim-kernel`.
2. **First shot draws from ~2 MiB wire payload** (`1.57 MiB gz` engine+sheet+3D JS + `0.46 MiB` `cue.boot.ogg` = **`2.03 MiB`**, `ran`).
3. **Zero GLBs and zero lightmaps block Shot 1.**
4. **The race never waits on the intro, and the intro never waits on the race.**
5. **Zero hitch > 50 ms after intro starts; zero shader compiles after race starts.**

### 7.1 Beat-by-Beat Streaming & Compilation Timeline (`design`, exact `ran` manifest keys & sizes)

| Window | Visual Beat | Manifest Keys / Chunks Streamed | Wire / Raw Size (`ran`) | Main-Thread / GPU Work (Budgeted `<= 12 ms`/frame) |
| --- | --- | --- | ---: | --- |
| **Menu (`/`)** | Menu idle | `index.html`, `assets/ui-*.js` + 9 tiny entry chunks | **0.12 MiB raw / 0.04 MiB gz** | Zero intro bytes loaded. `window.row.ready = true`. |
| **Click Play (`t = 0.0 s`)** | `S01` dark terminal mounts immediately (`0 ms`) | Dynamic `import("./cine/intro")` pulls `bim-kernel` (`0.92 MiB gz`), `bim-pack-civil` + `native-geometry` (`0.28 MiB gz`), `three` (`0.15 MiB gz`), `viewer/post` (`0.19 MiB gz`), `chain` (`0.03 MiB gz`) + `audio/cue.boot.ogg` (`0.46 MiB`) | **2.03 MiB gz** (`5.47 MiB raw`) | Prints live connection & GPU tier line immediately; starts `cue.boot` on arrival. |
| **`0.4 – 3.5 s`** | `S01` real ANSI-B plan sheet + POST lines | In background: `lightmap/layout.bin` (`0.13 MiB`) + `lightmap/2k/0..4.bin` (`1.78 MiB`, or `lightmap/1k/0..4.bin` **`0.64 MiB`** on `Low`) | **1.91 MiB** (`2K`) / **0.77 MiB** (`1K`) | `worksSite()` (`113 ms`) + `buildSheetSceneFor`→`sceneToSvg` (`21 ms`) + 10-ray `spatialOcclusionOf()` sight check (`< 3 ms`) run BEFORE 3D starts (so POST lines are 100% real and complete before Beat 2's 60 fps flight clock begins!). **Pre-warm `noon` + `night` PMREM while 2D SVG covers canvas.** |
| **`3.5 – 7.7 s`** | `S02` Ink dissolves; 3D yard rises | Yard fleet Batch 1 via `ensureYardRigs(["flatbed","broom","telehandler"])`: `yard/flatbed.glb`, `yard/flatbed-lod1.glb`, `yard/broom.glb`, `yard/broom-lod1.glb`, `yard/telehandler.glb`, `yard/telehandler-lod1.glb` | **2.64 MiB** (6 GLBs) | `yardLight.sync()` binds inflated RG8 lightmap atlas once (staggered 1 tile inflate per frame before `t = 3.5 s` so bind hits `<= 12 ms`). Yard Z-rise runs at 60 fps. |
| **`7.7 – 12.0 s`** | `S03` Forge Bay & Lift Bridge dusk sweep | Yard fleet Batch 2 via `ensureYardRigs(["tender","reach","mixer"])`: `yard/tender*.glb`, `yard/reach*.glb`, `yard/mixer*.glb` + target mode JS chunk (`prix/screen`, `royale/cockpit`, or `match-screen`) | **2.95 MiB** (6 GLBs) + **0.06 MiB** JS | Decode yard GLBs staggered **at most 1 GLB per `requestAnimationFrame`** (prevents decode burst hitches!). |
| **`12.0 – 15.8 s`** | `S04` 60 m Tower Crane twilight climb | Avatar kit via `loadMatchKit()`: `avatar/crew-lod0.glb`, `avatar/crew-lod1.glb`, `avatar/crew-lod2.glb`, `avatar/props.glb`, `avatar/clips-m2m-game.glb` | **3.08 MiB** (5 GLBs) | Staggered decode (`<= 1` GLB per animation frame); `survey()` (Grand Prix fit table) runs cleanly in a single idle slice or already cached. |
| **`15.8 – 19.2 s`** | `S05` Telephoto bay door fold (`0° → 88°`) | `audio/cue.countdown.ogg` (`0.17 MiB`), `audio/cue.drive-out.ogg` (`0.30 MiB`), `audio/sting.*.take1.ogg` (`0.19 MiB`) | **0.66 MiB** | `bayDoor` steps `2.0°` once every **4 frames** (`2.55 ms/step`, `ran` — leaves `14 ms` free per frame!). **Shader Warm-Up Phase A:** `compileAsync()` compiles off-scene dummy meshes for foam wall, emissive pad, additive laser, and yard rig PBR materials (mirrors `render/index.ts:175`). |
| **`19.2 – 23.4 s`** | `S06` Nightfall & measured work towers ignite | All required race assets are now resident (`0` remaining on broadband!). | **0 B** | **Shader Warm-Up Phase B:** `compileAsync()` compiles skinned `CrewAvatar` (`row-crew-palette-v2` + CSM variant) and `prix/track.ts` instanced arch/signal materials off-scene. Keep compiled materials resident until handoff! |
| **`23.4 – 26.0 s`** | `S07` East landing on Gate 1 (Dock Release) | Optional (desktop standard match only, never `Low`/Grand Prix): enqueue `worker/model-worker.js` (`5.18 MiB`) after race assets finish | `0 B` (GP/Low) / `5.18 MiB` (desktop standard match) | Reuses live `WebGLRenderer`, decoded RG8 lightmap atlas (`10 s` retention in `render/yard-light.ts:192`), decoded GLB registry, and compiled WebGL programs directly into the race! |

### 7.2 Decoupling Rules — Slow Network vs. Fast Network (`design`)

- **Shared `PreloadController` handle:** Clicking Play starts TWO concurrent, independent lifecycles: `cinePlayer.start()` and `racePreload.start(targetMode, quality)`.
  - **Race ready before `26.0 s` (typical broadband, ~4–7 s):** `racePreload` settles and flips the bottom-right pill to `◆ RACE READY · ANY KEY / TAP TO START`. **The intro does NOT auto-cut** — the player enjoys the flight or taps any key to enter immediately with `0 ms` wait.
  - **Intro reaches `26.0 s` before race is ready (slow 3G / 4× CPU throttle):** The camera does NOT freeze or pop back to a dark screen. It enters a subtle **night holding hover** around `K14` (`±1.2°` slow sinusoidal yaw breath at `0.15 rad/s`, `60 fps`), displaying a quiet bottom-left monospace line `STREAMING FLEET 9/12 · 78% · RACE STARTS AUTOMATICALLY`, and cross-dissolves the instant `racePreload.ready` resolves.
  - **Player skips before race is ready (e.g., taps Space at `t = 2.5 s`):** `cinePlayer.dispose()` halts the flight and fades `cue.boot` (`150 ms`), **WITHOUT aborting `racePreload`**, and displays WEB-1's `#webProgress.fullscreen` showing the live progress of the already-in-flight promises, launching the race the moment they resolve.
- **No-reload SPA handoff from `/` (`design`):** Today `ui.ts:183` calls `navigate(id)` (`location.replace(url.href)`), which forces a full page reload and would throw away the menu's gesture unlock and double-fetch. Ticket `T8` upgrades menu Play buttons on `--web` to use `history.replaceState` + in-page handoff (`launchWithIntro(...)`) while keeping direct URL loads (`/?map=works&shift=prix&mode=solo`) working identically!

---

## 8. Variants & Edge Cases (`design`)

| Variant | Trigger | Visual / Audio / Motion Behavior | Budget / Gate Rule |
| --- | --- | --- | --- |
| **Low / Phone** | `quality === "low"` or `detectDefaultPreset()` resolves `"low"` (`render/index.ts:36`) | Uses **1K half-res lightmaps** (`0.64 MiB`), `shadow: 0`, `cascades: 0`, `spots: 0`, `post: false`, `dpr: 0.85`. Tower ignition (`S06`) drives **emissive quad-LED heads (`emissiveIntensity: 0 → 2.4`) + additive ground light-pool decals** (3 lightweight static meshes placed at each tower's measured footprint from `results/night/light.json`!) so night towers still ignite dramatically with **0 dynamic shadow maps and 0 extra fragment lights**. Sheet dissolve uses plain opacity fade (no SVG blur filters). Never fetches `model-worker.js`. | `p95 <= 18 ms`, `0` hitches `> 50 ms` even at 4× CPU throttle. |
| **Reduced Motion** | `matchMedia("(prefers-reduced-motion: reduce)").matches` OR `access.options.reduceMotion === true` | **6.0-second "Contact Sheet" cut (zero camera motion):** `0.0–2.0 s` live POST lines + static real ANSI-B plan sheet (no scanline/zoom); `2.0–4.0 s` `250 ms` crossfade to static evening establishing still (`K3` pose); `4.0–6.0 s` `250 ms` crossfade to static night Dock Release still (`K14` pose) with bay door already stepped to certified `88.0°` and measured work towers lit; crossfade to Race/Garage. All streaming & `compileAsync` still run cleanly underneath. | `<= 6.0 s`, zero spline motion, zero auto-cuts beyond two gentle dissolves. |
| **Skip** | Any `keydown` (excluding pure modifiers `Shift/Control/Alt/Meta`) or `pointerdown` outside `#cineAudioBtn` / `#cineDisableBtn` | Cancels spline immediately (`<= 1` frame), fades `cue.boot` (`150 ms`), restores `scale.y = 1.0` & billboard visibility, hands off to ready race (or live `#webProgress` if still streaming). | Verified in `checks/cine.mjs` by skipping at `t = 3.0 s`. |
| **Intro Off** | `localStorage["row.cine.v1"]` `{ disabled: true }` OR `?intro=0` OR `?test=1` | Bypasses CINE-1 completely; never imports `cine/intro`; uses WEB-1's direct launch path. Accessible toggle (`Intro` checkbox + `Watch intro` button) lives in `#menu .setup` (`template.html`). | Zero bytes added to intro-off launches; `checks/perf.mjs` measures both on & off. |
| **Returning Player** | `localStorage["row.cine.v1"]` `{ seen: true, disabled: false }` | Intro remains enabled until toggled off, **and** immediately displays a compact `Skip · Don't show again` control from `t = 0.2 s` so returning players can dismiss permanently in one tap without visiting settings. | Persists silently (`try/catch` around `localStorage` for private browsing). |
| **Multiplayer Room (`?room=`)** | `query.has("room")` on `http:`/`https:` | **Strict bypass BEFORE menu and BEFORE intro (`ui.ts:276`).** Goes straight to `net/lobby`. Zero `cine/` imports. | Verified in both `checks/web.mjs` and `checks/cine.mjs`. |
| **Crossdock 8 (`?map=crossdock`)** | Player selects Crossdock 8 venue | `cine/intro-path.json` targets The Works (default venue). When `arena === "crossdock"`, CINE-1 runs a compact **6.0-second Crossdock Sheet-to-Showroom cut** (real Crossdock ANSI-B sheet `4.0 ms` `ran` → dissolve directly into Crossdock's dusk showroom angle `[-33.5, 7.4, 16.7]` while stepping `bay-w-south` via `mech/safety.ts`) instead of flying Works coordinates over Crossdock! | Clean zero-clip fallback; full Crossdock flythrough queued in §9. |
| **Offline `Right-of-Way.html`** | `!isWebBuild()` (`file://`) | Everything is already in-memory (`0 ms` stream); intro plays on first launch (skip/off identical) and serves purely as real boot verification + shader warm-up! | Offline single-file build remains self-contained and deterministic. |

---

## 9. The Wild Version — Ranked Follow-On Roadmap (`design`, Keep, Do Not Cut)

Ideas deliberately kept out of `CINE-1`'s first build lane so Astra lands a tight, 60 fps v1 — ranked by player joy × platform leverage:

| Rank | Concept | What It Does | Why It Waits Past CINE-1 |
| :---: | --- | --- | --- |
| **1** | **Live Certified Drive-Out (`CINE-2`)** | After picking your machine & attachments in the Garage, `S07` drops into the Erection Shed / Annex bay; the folding bay door clears `88.0°` and **your actual configured rig drives out onto the yard under a live `shedExit()` / `checkSweptPath()` certified proof** while the match initializes. A rig that fails clearance stops at the jamb and names the exact contact! | Needs the interactive Garage fit-table shell (`RELEASE-SHELL.md`) + Drive-Out state transition wired across modes. |
| **2** | **Interactive Blueprint Level Select** | Keep Beat 1's live `bim-sheets` ANSI-B drawing (`ROW-01`) alive as an interactive map table: hovering or tapping any of the 7 Works districts (Forge, Batch, Rail Spur, Crane Yard, Channel, Dig, Crossdock 8) tilts the camera down off the paper straight into that district's live night preview and filters the event picker! | Needs menu UX restructure + hover-target camera path blending. |
| **3** | **Spectator Live-Room Fly-In** | Players joining a live online match as spectators (`/?room=<code>&spectate=1`, post-`ROYALE-NET` / `HOST-READY`) get a **4.5-second dynamic fly-in** from the ANSI-B Works sheet directly onto the live leader's real-time pose streamed over the Durable Object WebSocket, seamlessly matching chase-cam velocity on touchdown. | Depends on `HOST-READY` spectator room protocol & dynamic runtime endpoint splicing onto `CameraPath`. |
| **4** | **4K Path-Traced Trailer From One Source of Truth** | Run the exact committed `cine/intro-path.json` through `recordCameraFlythrough` (`bim-viewer-3d/src/camera-path.ts:276`) and a Colab GPU `viewer.pathtracer` render (64–128 spp, full wet-apron planar reflections, volumetric IES dust cones, mastered `cue.boot` WAV) to cut a broadcast-grade 4K60 trailer that is **100% geometrically identical** to the live browser intro. | Requires Colab GPU path-tracer run + maintainer approval for trailer export lane. |
| **5** | **Live Weather & Breaker-Trip Intro Variants** | Checking **Rain** on the menu runs CINE-1 on wet reflective asphalt (`mirror.setEnabled(true)`, `roughness: 0.51`) with soft dusk mist; an optional "Night Readiness" intro variant briefly trips breaker `LP-Y` (`night_blackout`) right before `sp-tower-rail-1` fires up on generator power — dramatizing `results/night/light.json`'s `Borrow a Pool of Light` rehearsal live in 3D! | Needs wet-apron planar reflections tuned on The Works + breaker rehearsal coupling. |
| **6** | **Certified "How the Call Was Made" Replay Intros** | Reuse CINE-1's sheet-to-3D swoop + certified proof-badge HUD inside Grand Prix and match replay films (`prix/film.ts`): before showing a race-deciding blocked contact or box-in, drop from the redlined plan sheet straight onto the exact `60 mm` contact witness in 3 seconds! | Builds directly on CINE-1's `cine/` runtime once `T1`–`T9` land. |
