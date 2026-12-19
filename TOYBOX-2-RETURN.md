# TOYBOX-2-RETURN · Six Last Crew Rolling & Crossdock 8 toys/traps (`line/toybox-2`)

**Verdict (3 lines):**
1. Branched from `line/toybox-1` (`7653823`) and reused `toybox/rules.ts` (`rules.toys: "toybox-2"`, `row-rolling/3`) to ship six new toys: four on Last Crew Rolling roads (Driven & Dispatch) and two in Crossdock 8.
2. Every toy has one uppercase A-button action (`FLAG`, `OPEN`, `SPIN`, `ANCHOR`, `DROP`, `SHIFT`), a <2 s decision window, 3D + 2D primitive visuals, and collision-safe non-violent interlocks; omitted `toys` keeps every legacy pin, `Match.hash()`, and `checkpoint()` byte-identical.
3. Across 200 Rolling seeds (`11200–11399`), every match finished cleanly and every seat's survival rate stayed within ±0.5 percentage points of control (`checks/all.sh` green; only `Right-of-Way.html` re-pinned; hands-off `net/` wiring in `proposed.patch`).

## Placement map

### Last Crew Rolling roads (`y = -68 m` South Culvert & West Ring)

```
       (-145,+10) ────────── North Bridge ────────── (+145,+10)
            │                                            │
            │                                            │
  (3) TURNTABLE (-145,-68) [SPIN]                        │
            ├─── (1) ROAD TRAIN (-86.5,-68) [FLAG]       │
            │          │                                 │
            │     CENTER (-28,-68)                       │
            │          ├── West / East / Boundary Posts  │
            │          ├── (4) REFUGE PAD (+29.7,-68) [ANCHOR]
            │          └── (2) FLOODGATE (+58.5,-68) [OPEN] ─── (+145,-68)
            │                                            │
       (-145,-150) ─────────── South Ring ─────────── (+145,-150)
```

### Crossdock 8 close quarters (`76 m × 64 m`)

```
        ┌───────────────────────────────────────────────┐  y = +32 m
        │  [stack-nw]   [Central Dock +2..+14 m] [ne]   │
        │                  ┌────────────────┐           │
        │  [Tunnel -16m]   │ (5) DOCK LEVELLER [DROP]   │  y = +2 m
        │                  │    x=0, y=+1.1 m           │
        │                  └────────────────┘           │
        │                                               │
        │  [stack-sw] ◄══ (6) STACK SHUFFLE [SHIFT] ══► [stack-se]
        │                   x = ±6.5 m, y = -25.5 m     │
        └───────────────────────────────────────────────┘  y = -32 m
```

| # | Toy | Arena | `actionId` | A Label | Decision | Placement & why |
|---:|---|---|---|---|---:|---|
| 1 | **Scheduled Road Train Crossing** | Rolling | `toy-road-train` | `FLAG` | 1.8 s | West Culvert `(-86.5, -68)`, `r = 59 m` (Waves 1–4): 24 s crossing cycle; `FLAG` holds consist 4 s (clears before Final Wave `t >= 270`). |
| 2 | **East Culvert Floodgate** | Rolling | `toy-floodgate` | `OPEN` | 1.6 s | East Culvert `(+58.5, -68)`, `r = 87 m` (Waves 1–3): starts closed (+55% wade delay) until one crew taps `OPEN` for everyone (re-latches once at Wave 3 notice). |
| 3 | **Turntable Junction** | Rolling | `toy-turntable` | `SPIN` | 1.5 s | West Ring T-Junction `(-145, -68)`, `r = 117 m`: rotates EW/NS every 12 s; `SPIN` aligns to your turn for a 0.82× slingshot exit while swinging it sideways behind you. |
| 4 | **Channel Refuge Pad** | Rolling | `toy-refuge-pad` | `ANCHOR` | 1.5 s | East Channel Apron `(+29.7, -68)`, `r = 58 m`: holds a crew safe through one close (+6 s shelter, once per crew) at the cost of a 5 s outrigger lock. |
| 5 | **Dock Leveller Shortcut** | Crossdock 8 | `toy-dock-leveller` | `DROP` | 1.6 s | Central south dock apron `(0, +1.1 m)`: stowed barrier lip drops flat for 8 s on `DROP`, opening a direct central cut (safety-interlocked against occupied crews). |
| 6 | **Container Stack Shuffle** | Crossdock 8 | `toy-stack-shuffle` | `SHIFT` | 1.5 s | Southern corridor `(±6.5 m, -25.5 m)` between `stack-sw`/`stack-se`: 6 m container shuttles west/east every 7 s (prism-interlocked); `SHIFT` toggles the open gap on demand. |

## Survival table by seat (`ran`, 200 Rolling seeds `11200–11399`, Fast bots)

| Seat | Control Survival % | TOYBOX-2 Survival % | Delta (pp) | Control Wins | TOYBOX-2 Wins |
|---:|---:|---:|---:|---:|---:|
| Seat 0 | 94.5% | 94.5% | `0.0` | 27 | 27 |
| Seat 1 | 94.0% | 94.5% | `+0.5` | 27 | 27 |
| Seat 2 | 96.0% | 95.5% | `-0.5` | 21 | 18 |
| Seat 3 | 91.0% | 90.5% | `-0.5` | 24 | 25 |
| Seat 4 | 96.5% | 96.5% | `0.0` | 27 | 26 |
| Seat 5 | 88.5% | 89.0% | `+0.5` | 25 | 26 |
| Seat 6 | 89.0% | 89.0% | `0.0` | 18 | 16 |
| Seat 7 | 95.0% | 95.0% | `0.0` | 22 | 23 |

Rolling closes and survival fairness hold tightly: max per-seat survival delta is `±0.5 pp` across 200 paired seeds, with `0` stalls across all 200 Dispatch matches + 25 Driven 60 Hz matches.

## Bot & driver engagement (`ran`)

- **Rolling (200 seeds `11200–11399`):**
  - Road Train (`FLAG`): `1,614` uses / `699` edge yields
  - Floodgate (`OPEN`): `398` opens / `9` closed-gate wades
  - Turntable Junction (`SPIN`): `1,678` alignments / `565` unaligned swings
  - Refuge Pad (`ANCHOR`): `1,023` anchors / `1,023` 5 s lock commitments
- **Crossdock 8 (5 seeds `11200–11204`, 600 ticks each + manual action & determinism check):**
  - Dock Leveller (`DROP`): `1` manual + bot checks, `0` clips; checkpoint parity exact between independent runs.
  - Container Stack Shuffle (`SHIFT`): `6` shifts / `8` prism-interlock holds or waits; checkpoint parity exact.

## Check ledger

| Check | Status | Scope / Result |
|---|---|---|
| `zsh heavy.sh zsh checks/run.sh toybox-2` | **PASS** (`ran`) | 200/200 Rolling seeds (`11200–11399`), 25/25 Driven 60 Hz seeds, 5 Crossdock 8 seeds; all 6 A-button contexts verified (`KeyE`/`Input.Cab` room-valid `0..63`, `KeyF`/`Button.Use`); `row-rolling/3` room agreement (2 peers + mid-match snapshot/restore) & Crossdock checkpoint parity verified; omitted rule matches legacy byte-for-byte. |
| `zsh heavy.sh zsh checks/run.sh hud` | **PASS** (`ran`) | `35 action contexts; 15404 equal input ticks; 11 gates, event log and final fingerprint matched`. |
| `git apply --check proposed.patch` | **PASS** (`ran`) | Cleanly applies both `row-gp/4` (TOYBOX-1) and `row-rolling/3` (TOYBOX-2) to hands-off `net/protocol.ts`, `net/race.ts`, and `net/rolling.ts`. |
| `zsh checks/all.sh` | **PASS** (`ran`) | `ALL CHECKS: PASS` (all 24 steps including `web` 16 mode × map launches and `typecheck`, all 23 pinned hashes with `Right-of-Way.html` `45616c16…6060343`, all 10 expected lines, toys availability matched; 3m25s). |

## What's left

- Apply `proposed.patch` when integrating `row-gp/4` and `row-rolling/3` into Astra's hands-off `net/` modules.
- Optional UI/lobby toggle to turn on `toys=toybox-1` / `toys=toybox-2` from the Garage screen (currently opt-in via `?toys=toybox-1` / `?toys=toybox-2` or plan config so legacy pins stay exact).
- Art/sound polish pass for the 6 primitive toy rigs (`toybox/rolling-visual.ts` & `toybox/crossdock-visual.ts`).
- `NEXT-TEN.md` has been extended with ten ranked follow-up ideas for Rolling & Crossdock 8.
