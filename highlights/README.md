# Play of the match

`pickRoomHighlights(tape,{recent})` validates the native room frame history, then selects from the reconstituted gameplay events and positional samples. Pass the last six selected cue kinds from previous room matches; a bounded penalty suppresses repeated kinds when there is more than one eligible option. Each result has one 10–12 second window, the seat, cue, one caption and a plain-text share line, and exactly linked source rows with a typed fact. The routine spawn cluster is excluded. No overlap and never two picks of the same kind.

- A numerical certificate requires a real numeric witness. The logged first-contact coordinate describes the proposed sweep, not distance actually traveled. A bare Clear state has no exported clearance and cannot become a squeeze caption.
- Photo finish uses recorded penalty-adjusted times, two decimal places, and a half-second threshold. Late passes, comeback and group proximity are finite replay samples; visibility and continuous clearance are not established. Rolling knockout is a game-rule result, not a collision.
- The stock native GP/Last Crew Rolling tapes do not provide spine's optional boxed-tagout, foam, or measured-clearance event rows. The pure picker can use verified matching spine rows supplied by a future separate adapter; the room adapter never fabricates them.

## Viewing a play

**Watch the play of the match** appears on results only when there is a supported moment. The read-only replay ends automatically. Escape and **Back to results** return early. In a room, **Run it back** starts the next race even during playback.

The host samples completed frames and keeps the relevant GP evidence in its private recovery checkpoint. After a clean finish the host sends one window, subject, cue, and caption in the end message. Each viewer checks the numbered race tape against every hash and requires the same pick with empty history. The frozen GP tail through the final report boundary is checked once per tick and excluded from sampling. A new start cancels the download, verification, seek or playback. The match tape and simulation hashes have no new fields.

Solo GP and Driven reconstruct local controls. Driven records ordered commands between pedal samples and uses the Dispatch map. Yard reads its saved inputs, checkpoint hashes and worker receipts on a separate match. Demo Day keeps collapse observations across HUD history rollover and ranks by points, taking the earlier drop on ties.

## Checks

After `zsh build.sh --room-grid`, run `zsh checks/run.sh reel` for the 7600 photo finish and forced-inside 7601 block. This covers recovery at tick 9,000, the final report boundary, host and local picks, playback fingerprints and rejection of mismatched evidence. Run `highlight-rolling`, `highlight-yard` and `demo-day` through the same runner for the other modes.

Run `zsh checks/run.sh highlights` with Node 22.23.5 and the pinned sibling Moves engine. Full cohort: GP seeds 7600–7700; Rolling seeds 7699–7799. The two occupied seats use normal Gas and recorded native bot handoff controls (seat 1); six remaining seats are native. All use fast bots and stock mode-specific Toybox. One seeded input family, not human multiplayer coverage. The checks accept arguments such as `highlights gp 7600 7650`, `highlights rolling 7699 7749`, and the separate test-only `highlights gp-contact 7601 7601` for a forced inside route. A flow can use the CLI one cohort at a time; diversity history is scoped per invocation.

Optional: set `CLIP_TAPE_OUT` to a new filename ending in .json.gz for one single-seed invocation. This creates a verified demo envelope with its original inputs and native observations; it is not a drop-in web renderer or an admission token.
