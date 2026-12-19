# RADIO-1 · CHUMP FM and Site Radio

The hosted game has a radio under **Settings → Yard radio**. Tap **Listen** for Site Radio or **CHUMP FM** for the explicit pack. Station selection stays on the device when storage is available. Listening requires a gesture. Both stations share one streaming media element. Skip and Pause stay out of the action controls.

## Build and preview

The local branch is `line/radio-1` on `9bcadc830d861cfd88a0a1ce84f0c926aef486b1`. No commit, push or deploy.

The local preview is in ignored `dist/radio-1/`. From the game checkout, serve it with `python3 -m http.server 8731 --bind 127.0.0.1 --directory dist/radio-1`. The static preview has no room worker.

For a new web build, put `tracks.json` and its named Ogg and M4A files in ignored `chump-fm/` at the root of the game checkout. The originals live in the sibling `right-of-way/sound/build/chump-fm/` directory. Run `zsh heavy.sh zsh build.sh --web`. Check for **Radio: 12 mastered songs** in the output. The build hashes both encodings and rewrites the external catalog. It rejects a partial drop or a mismatch between station membership and explicit flags.

When the folder is absent the build uses the six-second silent test signal in both encodings. The full gate explicitly forces that fixture even with masters present. **Rebuild with masters after running the gate** before using `dist/web/` for a release. No songs go into source control, the offline page, the replay mix or the boot cache.

## Playback and rooms

- Cab mode uses a 155 Hz high-pass and 5.2 kHz low-pass. Walking and chair mode crossfade to plain stereo. The game sound toggle pauses the stream. Media Session supports play, pause, stop, next and previous. The first actual Ogg play tries the codec. A playback error falls back to AAC. Duration and late-join offsets use the catalog.
- `YardRadio.safety()` is the shared cue entry. It calls the existing score hook and ducks the monitor bus by 16 dB over 30 ms, holds through the cue plus 400 ms, then releases over 800 ms. Overlapping cues extend the hold. Safety notes stay on the original master. The score implementation and masters are untouched.
- In a room, open **Radio settings** to listen. The host announces the track, the worker stamps the current game tick and sends the last announcement to spectators and reconnects. Clients resolve IDs locally and enforce their own explicit opt-in. A disallowed song leaves the listener on their local program. A worker restart forgets the announcement until the next host update. Radio never enters input, plans, snapshots, SQLite checkpoints, hashes or tapes.
- This pass covers the local cab/headphone mix and shared now-playing messages. DJ voices, door acoustics and nearby positional playback are outside this pass.

## Checks

`zsh checks/all.sh` passed in an isolated copy of the branch with the silent stand-in. All 23 pinned hashes and all required replay lines matched. The 18 code, test and fixture files were compared byte-for-byte with the working tree. No simulation or tape pins changed.

- Real web build verified all 24 encoded files byte-for-byte against the 12 originals, 1,868.158 s in total. Site Radio offers nine clean tracks. CHUMP FM offers all twelve. The clean station skips from “Offshore Account of My Heart” to “Forklift Certified”.
- A Chrome check of the real stream found nonzero samples in Web Audio. A separate check of the player measured dry/cab gains of 0/1 while driving and 1/0 while walking. A reverse alarm dropped the radio to 0.158489 while the cue master stayed at 0.26. The radio returned to 1 and game mute paused the media element.
- Chrome 159 at 390 × 844 CSS pixels, DPR 2, after garbage collection. Ogg used 1.05 → 2.99 → 3.10 MiB JS heap before play, while playing and after switching. Forced Ogg failure used 1.05 → 2.99 → 3.01 MiB with AAC. Both reported 0.13 → 1.60 → 1.60 MiB backing storage. These are page metrics on desktop Chrome. Native decoder memory, Safari and physical phones were not measured.
- Local `net-workerd --away --slow-start --probe --radio --no-compression` passed 1,800 ticks with zero idle frames, takeover 301, handback 538 and matching replay. Both drivers, the late spectator and the returning driver received the host announcement. The non-host request was ignored and the tape contained no test track.
- HUD passed 35 contexts, 15,404 equal input ticks and 11 gates. Web passed 16 launches and the 18,158-tick, 203-event GP replay. The only changed pin is the generated offline HTML, which includes the shared UI and player code.

## Separate room timing finding

On the local cold run the start request took about 17.6 s, with a 16.6 s pong delay before any radio announcement. The spectator received start about 5 ms after connect and the returning driver about 6 ms after connect. The cold delay remains open. This run did not reproduce a mid-match stall.

The start path constructs Lockstep and a Grid, including the first survey and paddock inventory. Normal joins reuse the last snapshot and send the remaining frame slice. Full replay of the suffix on the worker belongs to recovery. Per-frame recovery writes already existed and this feature adds none. These observations do not isolate the live cause. No production or deployed-room validation was performed.
