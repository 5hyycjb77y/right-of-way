# TOYS-ON · Right of Way

**Astra · local branch `line/toys-on` · base `5557ee83a28c156eec943dca35ff804ed8d88a96`**

## What players get

PLAY starts Grand Prix with all six GP toys. Last Crew Rolling gets four road toys in Driven and Dispatch, including after crew selection. Crossdock 8 gets the dock leveller and container shuffle. The old Works signal desk stays separate.

More → Toys remembers On or Off in `row.menu.v1`. Existing saves default to On. A URL choice wins for that visit. On selects the pack for the destination even after a mode switch. Off writes `?toys=off` and omits the rule on the wire. Legacy benchmark and recorded plans keep their own rules.

The host chooses for the room. GP, Sprint and Dash use `row-gp/4` with `toybox-1`. Rolling uses `row-rolling/3` with `toybox-2`. The Worker rejects unknown and mismatched packs. Guests follow the host plan. No protocol bump or default change in the simulation constructors.

## What to check

The final `zsh checks/all.sh` run passed 47/47 result lines, including all 26 pinned file hashes and 11 required log lines, with no skips. It ran in an isolated copy laid out beside the existing Moves engine. The 15 source, test and pin files were compared byte for byte to this lane. Earlier long browser sessions closed before the drive finished. The final run skips the intro in the menu regression and uses the existing full cinema gate for intro coverage.

Offline HTML SHA-256 `d8ddd0965544b9833790d5f9e41d2d772acf27cc9171051ab3ca4a190d9748ad`.

- `zsh checks/all.sh` includes the new Chrome menu check and the two-peer cases in `net`. The HUD matched 15,404 input ticks across 35 action contexts. The web check launched 16 mode/map combinations and matched all 18,158 GP replay ticks and 203 events. The only changed pin is the offline HTML, rebuilt for the menu and controls.
- `zsh heavy.sh zsh checks/run.sh toybox-1` passed 200 Works races and 20 First Bell races. `toybox-2` passed 200 Rolling matches, 25 Driven matches and five Crossdock seeds. Both include snapshot recovery.
- After the web build, `zsh heavy.sh node checks/toys-on.mjs --drive` exercised a 375×812 Chrome touch viewport. Pick the telehandler and Steady bots. Use A for orders and signals early to take the bypass, then A for SWING, SIGNAL, JOG, HOLD, RIDE and ENGAGE. The check accelerates travel between prompts, captures each prompt in `checks/out/` and waits for the corresponding effect message. No swipes, keyboard, position changes or forced toy states. Fast bots can beat you to a toy.
- The room check compares two plans, all 120 tick hashes and toy state for each of the four starts. It compares Off against the previous serialized start and plan bytes. A separate browser check captured all eight On/Off lobby button messages. A local workerd run with two real WebSockets per match confirmed GP Sprint and Rolling agreement through tick 120, including toy state.

## Integration boundaries

The movement covers menu, mode launchers, action controls, room start and tests. Keep the test updates with the UI and Worker changes. Rebuild the page pin if another lane changes the bundled inputs. The prior RADIO-1 checkout is untouched. No integration, push, deployment or cleanup was performed. Native iPhone checks and hosted room verification remain open. Room startup profiling is separate from this change.
