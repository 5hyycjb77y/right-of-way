# TOYBOX-1-RETURN · Six Grand Prix & Works toys/traps (`line/toybox-1`)

**Verdict (3 lines):**
1. Built six deterministic, non-violent construction-yard toys for Grand Prix and The Works under versioned `rules.toys: "toybox-1"` (`row-gp/4`), one commit per toy, sharing a reusable `toybox/` framework ready for TOYBOX-2.
2. Every toy offers one uppercase A-button action (`actionId` + single-word label via `Space`, room-valid `Key.Order`), a <2 s decision window, animated 3D primitives in `prix/track.ts`, and bots that use and get caught by them without ever stalling.
3. Omitted `toys` leaves every legacy pin, `Race.fingerprint()`, and replay byte-identical (`checks/all.sh` green; only `Right-of-Way.html` re-pinned); hands-off `net/` wiring is provided cleanly in `proposed.patch`.

## Six toys & placement map (The Works circuit)

```
                 [G4 Low bay] ──► [G5 Crane turn] ──► [G6 Needle alley]
                     ▲               (3) GANTRY          (4) DROP ZONE
                     │               CRANE [JOG]         (inside) [HOLD]
                     │                                         │
              [G3 North bank]                                  ▼
             (2) HANGAR DOOR                           [G7 Rail apron]
                 [SIGNAL]                              (5) SCISSOR-LIFT
                     ▲                                  GALLERY [RIDE]
                     │                                         │
[G0 Dock] ──► [G1 Bridge] ──► [G2 Forge]                       ▼
                │  ▲                                   [G8 Rack crossing]
                │  │ (inside: Lift Bridge)                     │
                └──┴── south bypass ──► (1) SWING BRIDGE       ▼
                                            [SWING]    [G9 Batch bend]
                                                      (6) BELT BOOST
                                                          [ENGAGE]
                                                               │
                                                               ▼
                                                       [G10 Forge finish]
```

| # | Toy | `actionId` | A Label | Decision | Works placement (First Bell) | Why there |
|---:|---|---|---|---:|---|---|
| 1 | **Swing Bridge** | `toy-swing-bridge` | `SWING` | 1.8 s | Gate 1 Bridge south bypass, mm 190,000 (G4 Crossdock 8 bypass) | Gives the south causeway a live timing duel instead of a free detour when the Lift Bridge is raised. |
| 2 | **Roll-Up Hangar Door** | `toy-hangar-door` | `SIGNAL` | 1.8 s | Gate 3 North bank, mm 58,000 (G2 Forge, mm 46,000) | Closed shutter at Leg 1→2: tap `SIGNAL` early to open for 15 s, or pause 1.25 s on the auto-loop. |
| 3 | **Rolling Gantry Crane** | `toy-gantry-crane` | `JOG` | 1.5 s | Gate 5 Crane turn, mm 62,000 (G1 East straight, mm 54,000) | Sweeps laterally across the 96 m straight; `JOG` pauses the bogie 1.5 s to slip past or hold rivals. |
| 4 | **Tower-Crane Load Drop Zone** | `toy-drop-zone` | `HOLD` | 1.0 s | Gate 6 Needle alley inside, mm 94,000 (G8 Service hatch, mm 74,000) | 1.0 s expanding asphalt shadow warns ahead of drop: call `HOLD`, brake, or take the outside bypass. |
| 5 | **Scissor-Lift Shortcut** | `toy-scissor-lift` | `RIDE` | 1.6 s | Gate 7 Rail apron, mm 36,000–130,000 (G5 West riser, mm 42,000–132,000) | Press `RIDE` on the apron to climb onto the elevated 3.6 m express gallery (1.38× speed, 5 s lift cycle). |
| 6 | **Conveyor Belt Boost Lane** | `toy-belt-boost` | `ENGAGE` | 1.5 s | Gate 9 Batch bend, mm 26,000–94,000 (G4 Crossdock 8 inside, mm 210,000–280,000) | Alternating 68 m belt before the finish bend: flip 0.78× reverse drag into 1.34× forward overdrive for 4 s. |

## What ran & check ledger

| Check | Status | Scope / Result |
|---|---|---|
| `zsh heavy.sh zsh checks/run.sh toybox-1` | **PASS** (`ran`) | 200/200 Works seeds (`11000–11199`) + 20/20 First Bell seeds (`11000–11019`) finished; all 6 A-button contexts verified (`Space`/`Key.Order`, `validKey` pass); timing & determinism verified; `row-gp/4` room agreement verified (2 peers + mid-race snapshot/restore); omitted rule matches legacy byte-for-byte. |
| `zsh heavy.sh zsh checks/run.sh hud` | **PASS** (`ran`) | `35 action contexts; 15404 equal input ticks; 11 gates, event log and final fingerprint matched`. |
| `git apply --check proposed.patch` | **PASS** (`ran`) | Cleanly applies `row-gp/4` (`rules.toys`) wiring to hands-off `net/protocol.ts` and `net/race.ts`. |
| `zsh checks/all.sh` | **PASS** (`ran`) | `ALL CHECKS: PASS` (all 24 steps including `web` 16 mode × map launches and `typecheck`, all 23 pinned hashes, all 10 expected lines, toys availability matched; 3m54s). |

## Numbers (`ran`, seeds `11000–11199`, Fast bots, Works circuit)

- **Finish rate:** `200 / 200` Works (`maxTicks = 15,088` = `251.5 s`), `20 / 20` First Bell (`11000–11019`), **0 stalls / 0 unverified runners**.
- **Average winner time:** `210.65 s` across all 200 Works seeds (`211.91 s` with toys vs `217.62 s` control on seeds `11000–11019`).
- **Bot & driver engagement across 200 seeds (`uses` / `caught`):**
  - Swing Bridge (`SWING`): `230` uses / `63` caught waiting
  - Roll-Up Hangar Door (`SIGNAL`): `320` uses / `46` caught on auto-loop
  - Rolling Gantry Crane (`JOG`): `493` uses / `293` caught yielding
  - Tower-Crane Load Drop Zone (`HOLD`): `95` uses / `60` caught yielding
  - Scissor-Lift Shortcut (`RIDE`): `509` gallery rides / `1,939` apron arrivals while lift busy
  - Conveyor Belt Boost Lane (`ENGAGE`): `711` overdrives / `1,299` reverse-drag passes
- **HTML pin:** `Right-of-Way.html` (`31,433,847` bytes, SHA-256 `223b88f2420b78118f6beb225d33804ef0cafaf180a7b664e4da5fc4ecee5d3d`); all 22 simulation, replay, and proof pins unchanged.

## What's left

- Apply `proposed.patch` when integrating `row-gp/4` (`rules.toys`) into Astra's hands-off `net/protocol.ts` and `net/race.ts`.
- Art/sound polish pass for the 6 toys (currently rendered from clear Three.js primitives in `toybox/visual.ts`).
- `NEXT-TEN.md` lists ten ranked follow-up toy ideas; `line/toybox-2` branches from this line to reuse `toybox/rules.ts`.
