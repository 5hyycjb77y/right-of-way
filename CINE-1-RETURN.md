# CINE-1 · Shift change

Local review on `line/cine-1` from `607f12c` with Neon's design `0b4b8b8`. The flight is playable. **Frame pacing remains open.**

Play runs the 26-second Works cut. More → Watch intro returns to the garage. Space, tap and controller input skip. Intro off persists. Reduced motion and Crossdock use six-second cuts. Rooms bypass playback. The private renderer lets the real GP grid warm behind the sheet without advancing the race.

## Local Chrome results

| Measure | Before | With the intro |
| --- | --- | --- |
| Raw menu | ~123 KiB at MENU-1 | 128.1 KiB |
| Play to first lit frame, native cold | No flight | 583 ms Low, 605 ms Constrained |
| Play to grid, Low | 1.60 s direct URL with intro off | 26.40 s full, 3.76 s skipping at 3 s |
| End of flight to grid | 350 ms budget | 16–48 ms across six runs |
| Shader compiles after full handoff | 2 on Constrained with late rig upgrades | 0 in every full run |

`zsh heavy.sh node checks/perf.mjs --web --cine` measured the following on local Chrome. Warm primes only the previous cold run's immutable assets. First shot cost 2.03 MiB beyond the menu. Another 10.13 MiB streamed on Low or 11.27 MiB on Constrained. Transfer estimates use gzip for JS, CSS and JSON and the served size for binary files. The shader probe covers the first 2.2 s after grid entry. Early skip still compiles during loading and reached the grid 298 ms after dismissal.

| Preset | CPU / cache | Lit ms | p50 / p95 / p99 ms | Max ms | Frames over 50 ms |
| --- | --- | ---: | --- | ---: | ---: |
| Low | Native cold | 583 | 16.7 / 18.3 / 18.6 | 1110 | 4 |
| Low | Native warm | 587 | 16.7 / 16.8 / 17.2 | 1035 | 4 |
| Low | 4× cold | 1981 | 16.7 / 17.3 / 23.0 | 4363 | 7 |
| Constrained | Native cold | 605 | 16.7 / 18.3 / 18.7 | 1036 | 4 |
| Constrained | Native warm | 578 | 16.7 / 16.8 / 17.3 | 1012 | 4 |
| Constrained | 4× cold | 1781 | 16.6 / 18.6 / 26.3 | 4442 | 8 |

Both native cold runs missed the 18 ms p95 and zero-long-frame targets. Low at 4× exceeded the one-frame allowance. The synchronous survey and paddock run on the stationary sheet at 1.55 s. They can delay input, especially at 4×. Grid construction at 16 s still stalled for 334–374 ms on native cold. The protected referee and engine files are unchanged. No physical phone or live service test.

## Proof and integration

The private Works solver accounts for the ground slab. Four leaves reached 88° in 44 certified steps. The three circuit captions use the checked-in game-rule means of 31.9, 7.0 and 11.4 lx from `results/night/light.json`. The first two differ from the design examples.

`zsh checks/all.sh` passed all 38 checks in an isolated copy with identical build inputs. All 23 pinned hashes matched. Chrome launched 16 mode and map combinations and matched all 18,158 GP ticks and 203 events. The cinema gate separately exercised full-speed playback on both presets, skip, reduced motion, Crossdock, muted preview, return to garage, stored opt-out and room bypass. Frame timings above are a separate benchmark.

The gate regenerates [sheet](checks/out/cine/01-sheet.png), [fold](checks/out/cine/05-bay.png) and [title](checks/out/cine/07-title.png) stills locally. Performance data lives in `checks/out/cine/performance.json`. These outputs are ignored.

Opus owns integration. Preserve both branches' additions to `checks/all.sh` and rebuild the combined `Right-of-Way.html` pin. All 22 other hashes are unchanged. No push, PR, merge to main or deployment.
