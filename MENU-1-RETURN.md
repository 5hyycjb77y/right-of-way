# MENU-1 Return — Open the link, press A, drive

**Branch:** `line/menu-1` (branched from `origin/main` `7a83734`)
**Date:** 18 December 2026
**Gate status (`ran`):** `zsh checks/all.sh` → **`ALL CHECKS: PASS`** (all 24 steps, all 23 pinned hashes, all 10 expected lines; only `Right-of-Way.html` re-pinned — all 22 simulation, replay, and proof pins remain byte-identical).

---

## 1. Before & After — Cold Time-to-Driving (`ran`)

Measured locally against `dist/web/` over gzip-enabled Node HTTP in headless **Chrome/159.0.8154.108** using Chrome DevTools Mobile emulation (**375×812, DPR 2, touch enabled**) with **Fast 4G** throttling (9 Mbps down / 1.5 Mbps up / 60 ms RTT) and cleared browser cache before each run.

| Metric | Before (`7a83734`, `--idle=0`) | After (`line/menu-1`, `--idle=0`, zero prefetch) | After (`line/menu-1`, `--idle=2500`, 2.5 s idle dwell) | Delta (worst-case `--idle=0`) |
|---|---:|---:|---:|---:|
| Cold `/` menu ready | `271.2 ms` (`123.4 KiB` raw / `41.8 KiB` wire) | `268.3 ms` (`151.7 KiB` raw / `49.6 KiB` wire) | `283.8 ms` (`151.7 KiB` raw / `49.6 KiB` wire) | Stays `< 256 KiB` gate |
| Hit pre-race wall | Yes (`6,273.8 ms` to wall) | **No (`0 ms`)** | **No (`0 ms`)** | Wall eliminated |
| **Tap PLAY → first drivable frame** | **`6,550.8 ms`** (`6.55 s`) | **`2,585.6 ms`** (`2.59 s`) | **`1,424.9 ms`** (`1.42 s`) | **`-60.5%` (2.53× faster)** *(4.60× w/ idle prefetch)* |
| **Wire bytes (gzip) to driving** | **`6.28 MB`** | **`1.24 MB`** | `2.22 MB` *(incl. 3D card + lightmaps warmed during dwell)* | **`-80.3%`** |
| **Raw bytes to driving** | **`15.33 MB`** | **`3.85 MB`** | `5.38 MB` | **`-74.9%`** |
| **HTTP requests to driving** | **`57`** | **`28`** | `41` | **`-50.9%`** |
| Console / runtime errors | `0` | `0` | `0` | Clean |

### What came out of the pre-driving critical path (`ran`)

| Former blocker (before, wire / raw) | What changed | Pre-driving cost after (`--idle=0`) |
|---|---|---:|
| `chunk-chunk-*.js` authoring/BIM barrel (`946.3 KiB` wire / `3.04 MB` raw) + `bim-pack-civil` (`287.4 KiB` wire / `839 KiB` raw) + duplicate `newMatch()`/`buildWorks()` CPU | Standalone lean web Grand Prix runtime (`web/prix-entry.ts` built by `web/build-web.mjs`) + build-time pre-baked real `worksSite()` (`works-site.bin`, `94.1 KiB` deflated). Keeps 100% of real Moves swept-path, spatial occlusion, and civil surface code while leaving authoring commands, Crossdock 8, and `zod` out of Grand Prix (`18,158` GP ticks & `203` events verified byte-identical in `checks/web.mjs`). | `325.3 KiB` + `138.7 KiB` JS + `94.1 KiB` site (`-647 KiB` wire vs old JS alone, single preload wave) |
| All 5 `avatar/*.glb` incl. `crew-lod0.glb` (`1.39 MB` wire / `3.08 MB` raw) + `GLTFLoader` + `avatar/runtime.ts` | Removed from `prix/screen.ts` startup and `view.ts` static graph; `loadMatchKit()` runs asynchronously post-start and hot-attaches via `view.attachCrewKit(kit)`. | **`0 KiB`** |
| All 12 `yard/*.glb` (`2.01 MB` wire / `5.59 MB` raw, incl. unused `mixer` + all LOD0s) | `render/yard-rig.ts` & `web/yard-assets.web.ts` mount Grand Prix's 5 rigs at **LOD1 first** (`426.1 KiB` wire total), lazy-defer `worksMixer`, and upgrade `LOD1 → LOD0` in-place after start with zero untextured flash. | **`426.1 KiB` wire** (`-1.59 MB` wire) |
| `audio/cue.boot.ogg` (`475.2 KiB`) + `audio/cue.countdown.ogg` (`167.7 KiB`) | Pre-race briefing removed (`cue.boot` gone); `cue.countdown` starts after the first drivable grid frames paint. | **`0 KiB`** |
| 6 `lightmap-1k-*.bin` + `layout.bin` (`795 KiB` wire) | `web/lightmap-src.web.ts` yields past the first drivable frames and fetches at `priority: "low"` (or warms during menu idle dwell). | **`0 KiB`** |
| Full page reload on PLAY (`location.replace`) | Stay in-page (`history.replaceState` + `startRace()`); `web/assets.ts` shares `byteCache` across modules so menu-loaded `*-lod1.glb` and idle-prefetched assets are instant cache hits. | **`0` reloads** |

---

## 2. Before & After Screenshots (`ran`)

### Phone portrait (`375×812`)

| Before — form lobby & pre-race wall | After — one-screen garage & direct grid |
|---|---|
| ![Before menu 375x812](evidence/menu-1/before-menu-375x812.png) | ![After menu 375x812](evidence/menu-1/after-menu-375x812.png) |
| ![Before pre-race wall 375x812](evidence/menu-1/before-prerace-375x812.png) | ![After direct grid 375x812](evidence/menu-1/after-grid-375x812.png) |

### Phone landscape (`812×375`), More drawer, and Gear settings

| After — landscape `812×375` | After — More (`Bots: Fast/Steady`, GP events, clearances) | After — Gear settings |
|---|---|---|
| ![After menu 812x375](evidence/menu-1/after-menu-812x375.png) | ![After more drawer 375x812](evidence/menu-1/after-more-375x812.png) | ![After gear settings 375x812](evidence/menu-1/after-gear-375x812.png) |

### Desktop (`1280×800`)

| Before — desktop `1280×800` | After — desktop `1280×800` |
|---|---|
| ![Before menu 1280x800](evidence/menu-1/before-menu-1280x800.png) | ![After menu 1280x800](evidence/menu-1/after-menu-1280x800.png) |

---

## 3. Deliverables & Integration Hooks

1. **One-screen garage (`48ba0fc`):**
   - Full-viewport (`100dvh`, zero scroll overflow verified in both `375×812` portrait and `812×375` landscape) garage with safe-area insets (`viewport-fit=cover`, `env(safe-area-inset-*)`).
   - Live turning 3D machine turntable (`web/menu-stage.ts`) deferred `360 ms` after first paint so the cold menu shell stays `151.7 KiB` (`< 256 KiB`). Supports touch swipe, drag-to-orbit, chevrons, pagination dots, keyboard arrows/`A`/`D`, and gamepad D-pad/stick/bumpers. Remembers last picked machine in `localStorage["row.menu.v1"]`.
   - Exactly **4 mode tiles**: `Grand Prix`, `Last Crew Rolling`, `Free drive`, `Online rooms` (`#net-create`), plus one primary **`PLAY`** button (`#solo`, triggered by tap, `Enter`/`Space`, or Gamepad `A`), one **`More`** drawer, and one **Gear** settings sheet (`Quality`, `Rain`, `Accessibility`, `Controls & rules`, `Open replay`, `Night readiness`, `Crew room`).
   - Verified every visible button in portrait and landscape meets **`>= 44×44 px`** (`minW: 44, minH: 44, overflowX: 0, overflowY: 0`, `ran`).
2. **No pre-race wall (`3f0a560`):**
   - `PLAY` starts Grand Prix straight on the grid with casual items on (`skipBriefing: true` by default; `?wall=1` remains available if needed).
   - `Yard Cup`, `First Bell`, `Driver + chief`, and `Works XL` live under **More** and on the post-race **Next** panel in `prix/screen.ts` `result()` (keeping `Share · WebM + JSON` primary when a finish clip exists).
   - The `5×3` starting clearance table moved to **More → How the yard is measured** via lazy `web/yard-clearance.ts` (zero extra menu bytes).
3. **In-page transitions & `CINE-1` hook (`c4a80ff`):**
   - `PLAY` calls exported `startRace()` in `ui.ts`, updating the URL via `history.replaceState()` with zero page reload, and returning from Pause/Result → **Garage** or **Next** stays in-page (`window.__spaToken` preserved across PLAY → grid → Pause → Garage, `ran`).
   - **Hook for `CINE-1`:** `startRace()` checks `window.__rowCineSlot ?? window.row?.cine` (`{ show(ctx), progress?(label, fraction), hide() }`) and `#cineSlot`; if absent, falls back to `#webProgress`. Verified with a mock slot (`show:prix:flatbed → progress… → hide`, `ran`).
   - Deep links (`?room=…`, `?mode=…`, `?map=works-xl`, `?fleet=1`, `?test=1&bench=…`) preserved.
4. **Cold time-to-driving optimizations (`634a4a6`):**
   - Summarized in Section 1 above. Low-priority idle prefetch runs `750 ms` after menu ready (skipped when `navigator.connection?.saveData` is set).
5. **Fast bots toggle (`9415f04`):**
   - Added segmented **Bots: Fast / Steady** toggle at the top of **More**, defaulting to **`Fast`**, persisted in `localStorage["row.menu.v1"]`, synced to `?bots=fast|steady`, and passed unused through `PrixLaunchOptions.bots` ready for Opus to wire Dot's `BOTS-FAST` rule at merge.

---

## 4. Intentional Check Updates & File-Split Audit

- **`checks/web.mjs` (updated intentionally):** Grand Prix Low+touch smoke test (`?map=works&shift=prix&mode=solo&tier=low&touch=1&pick=flatbed`) previously waited for `#actions .go` on the pre-race briefing modal and clicked it. Updated to assert direct-to-grid start (`#gp` active, `#stage.hidden === true`, and `#touchPad` visible immediately without clicking `#actions .go`).
- **`checks/perf.mjs` (updated intentionally):** Updated Grand Prix load/live wait expressions to accept direct-to-grid start (`#gp && #stage?.hidden`) as well as legacy `#actions .go`.
- **`checks/expected.sha256` (updated intentionally):** Re-pinned only `Right-of-Way.html` (`6db972e0...`). All 22 simulation, replay, and proof hashes remain untouched and passed `checks/all.sh`.
- **Seat boundary compliance:** Zero edits to `HUD-1` files (`works-hud.ts`, `match-screen.ts`, `royale/screen.ts`, `web/touch.ts`, `sound.ts`, `prix/score.ts`, `access/settings.ts`, `#hud`, `#sheet`, `#dialog`, `#accessPanel`, or `prix/screen.ts` `draw()`/`pause()`), `Astra` files (`net/*`, `server/*`), simulation/engine files (`spine/*`, `mech/*`, `physics/*`, `prix/race.ts`, `prix/course.ts`, `prix/pit.ts`, `works/*`, `../../moves-answer/*`).

---

## 5. What Was Not Tested on a Real Phone

All measurements and visual checks were run on macOS in headless Chrome (`Chrome/159.0.8154.108`) with DevTools Mobile emulation (`375×812` & `812×375`, DPR 2, touch emulation, Fast 4G throttle). The following could not be tested without a physical iPhone / Android handset:

1. **Real iOS Safari / WebKit WebGL2 behavior:** Shader compilation hitching, GPU texture upload cost, and Safari tab memory limits during the `menuStage → scene` handoff and background `LOD1 → LOD0` + avatar streaming.
2. **Physical safe-area insets & Safari browser chrome:** Dynamic Island / notch clearance, bottom home-indicator gesture interference near the `PLAY` / `More` row, and `100dvh` resize transitions when iOS Safari's URL bar collapses or expands.
3. **Real touchscreen ergonomics & gesture feel:** One-handed thumb comfort, swipe sensitivity/inertia on `#menuStage` vs. accidental page swipe-back near screen edges, and `>= 44 px` target feel on physical glass.
4. **iOS Web Audio unlock timing:** Because `cue.countdown` is now triggered via `setTimeout(..., 300)` after `radio.wake()` inside the PLAY click gesture, Safari's strict user-gesture audio policy needs a quick check on real iOS hardware to confirm `AudioContext` stays unlocked across the async module load.
5. **Physical Bluetooth gamepad & cellular variance:** Real DualSense/Xbox/MFi button mapping over `navigator.getGamepads()` on iOS Safari and real-world cellular packet loss/jitter vs. DevTools' constant-throughput Fast 4G profile.
