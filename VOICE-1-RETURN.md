# VOICE-1 · HUD handoff

**Ready for the maintainer’s listening pass.** Local branch `line/voice-1` starts at `origin/main` `f51ac7b83cc905bfa64410c35dad3605ad4a47f8`. Implementation `3d1eb519db91ac297b0f399617d5ef2d2bf5df25` and this note are the intended handoff. No push, integration, deploy, or cleanup.

## Listen first

Open the hosted garage, then **More → Sound**. Defaults are Voices on, Engineer and Clean filter on. CHUMP with the filter off allows explicit lines. The voice pack is independent of the radio station. **Settings → Controls & rules** opens the narrator’s 15 user-paced tips. The local `dist/web` contains the recordings and the twelve real songs. To serve it again from the game root, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist/web`.

Two moments deserve a listen. In the Works trial the spotter and caster can speak together on the first certified move. The busiest recorded Crossdock Yard Tag run put spotter speech at **26.2%**, just over the 25% design target. The director’s safety priority and budget are unchanged.

## Chrome log

Chrome 159.0.8154.108, local hosted build, time in seconds on each AudioContext. The check followed decoded file URLs to source starts, compared the caption and clip IDs, traced connected nodes and sampled gain. No same-voice overlap appeared in the samples.

| Session | Time | Clip | Caption |
|---|---:|---|---|
| GP, Engineer | 0.12 | `caster.match.start.engineer.01` | Crews are live. Clock's running. |
| GP, Engineer | 5.22 | `spotter.path-verified.both.01` | Path verified. Proceed. |
| Works trial, filtered CHUMP | 2.92 | `caster.travel.clear.chump.01.amber` | Amber threads it. Clear. Disgusting. |
| Works trial, filtered CHUMP | 2.92 | `spotter.travel.clear.chump.01` | Clear. Go, go, go. |
| Isolated trial clock at tick 9000 | 0.00 | `caster.match.final-30.chump.01.clean` | Thirty seconds! Move it! |

- Dialogue ran through a dedicated gain. The spotter also passed through 300 Hz high-pass, 3400 Hz low-pass and light drive. The music gain reached −8 dB. A safety cue took dialogue to 0.25119 (−12 dB), then both gains recovered.
- Voices off started no lines and requested no clips. Filtered CHUMP uses original recordings for non-explicit lines and clean recordings for explicit ones. The final-30 case used the real player with an injected clock edge.
- With Ogg blocked, AAC played the garage entry, CHUMP FM ID, welcome and look tips. Reload preserved all three settings. The DJ ducked the actual radio path. A spectator probe with an unrecorded name showed the caster caption alone.
- These are instrumented checks. The maintainer’s subjective listening pass and a live multi-device room listen are still open.

## Recorded pacing

Each cell runs from modeled to measured. Share is the maximum percent of live ticks occupied by that voice in any listener view. Silence is the longest caster gap in seconds, including both edges, following Dot’s definition. Maxima can come from different views. DJ and narrator were **0%** on every match recording. The recordings contain no radio or tutorial input.

| Mode | Runs | Caster % | Spotter % | Caster silence (s) |
|---|---:|---:|---:|---:|
| Crossdock Beacon | 2 | 6.6 → 6.9 | 13.9 → 15.6 | 136.6 → 136.4 |
| Crossdock trial | 2 | 1.2 → 1.5 | 15.0 → 15.9 | 178.2 → 177.5 |
| Crossdock commissioning | 2 | 0.7 → 0.9 | 15.2 → 15.7 | 298.2 → 297.5 |
| Crossdock Pour | 2 | 0.5 → 0.7 | 14.8 → 16.0 | 418.2 → 417.5 |
| Crossdock Yard Tag | 2 | 8.2 → 10.1 | 24.6 → 26.2 | 25.2 → 24.5 |
| Crossdock infection | 2 | 1.5 → 1.8 | 13.2 → 14.6 | 238.2 → 237.5 |
| Grand Prix | 30 | 7.8 → 7.7 | 6.3 → 8.2 | 300.7 → 300.7 |
| Works Beacon | 3 | 1.7 → 2.0 | 10.0 → 10.1 | 194.4 → 194.3 |
| Works trial | 3 | 7.9 → 12.6 | 10.8 → 13.7 | 39.6 → 36.8 |
| Works Pour | 3 | 5.8 → 5.9 | 4.7 → 5.0 | 143.2 → 143.1 |
| Works Yard Tag | 3 | 4.0 → 5.0 | 12.0 → 13.6 | 150.6 → 149.9 |
| Works infection | 3 | 1.1 → 1.3 | 11.1 → 11.8 | 238.2 → 237.5 |
| Rolling, four seats | 1 | 1.1 → 1.5 | 0 → 0 | 298.2 → 297.5 |

Dot’s modeled results matched all 540 original views across 57 Duet event recordings. Streaming and whole-tape schedules matched for every measured view using the longest recording per line and variant. The 26.2% case is seed 5308, amber-2, filtered CHUMP, 1,621 ticks. The 60-second caster silence target remains unmet. Older recordings omit some names and clock events. The comparison preserves those omissions and measures scheduled speech, so live mixes can differ. Rolling is a separate clock-only comparison using the verified 19,800-tick four-seat tape and both filtered packs. End calls at the exclusive match boundary are outside the totals.

## Scope and checks

This HUD change covers the shared event map, streaming director, local player, hosted assets, sound menu, listener hooks, mix and checks. The sole change in `prix/screen.ts` is a call after the race step. Other reserved files stayed untouched. Room playback reads local frames in `net/client.ts`, skips catch-up history, and sends no new messages. No simulation, tape, or protocol changes.

- `zsh checks/all.sh` — passed on the implementation above with 26 pinned hashes, every expected line, 16 hosted mode launches and a GP replay matching 18,158 ticks and 203 events. Only the page pin changed for the shared audio hooks. The offline bundle has no voice player, voice asset URLs, or voice controls. Rebuilding with and without the recordings produced identical offline pages.
- `zsh heavy.sh zsh checks/run.sh voice-assets` — 188 approved lines, 200 line/variant keys, 379 recordings, 758 audio files. Fixture and real manifests passed. Deliberately missing, orphaned, mislabeled and zero-tick rows failed. All served audio files matched the original bytes and web hashes.
- `zsh heavy.sh zsh checks/run.sh voice-pace <Duet-ledgers> checks/out/voice-pace-ledger.json checks/out/rolling/four.json` — results above. Use the four compressed input ledgers from Duet’s voice-cover return and the Rolling tape from the full gate.
- `zsh heavy.sh zsh build.sh --web` and `zsh heavy.sh node checks/voice-web.mjs` — real clips and songs, Chrome checks above. The real catalog came from the local sound build. No voice or radio audio was added to Git. Keep `voice-clips/` and `chump-fm/` available for a real rebuild. The full gate deliberately uses silent fixtures.
- The lane’s standard worktree location lacks the expected sibling `../../moves-answer`. Checks used isolated copies linked to the existing engine. All 927 tracked implementation files matched Git in both test copies. No dependency or engine changes. Private logs, the local Git receipt and the pacing ledger are in the ignored `checks/out/voice-1/` directory.
