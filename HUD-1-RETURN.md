# HUD-1 · Works Grand Prix

Use **Works Grand Prix → Casual race**. The standalone demo opens on that race plan with the flatbed, Low graphics and touch controls enabled, including on desktop. Click or tap **Casual race** once. The flatbed accelerates on its own. Tap **A · ORDER**, then follow the next label. Tap the folded map to open or close it. Pause and Resume work without a keyboard.

The 20-second MP4 backup shows the actual local demo, including the order, bridge call and live plan. Both demo files are local. The hosted site has not been changed.

**Avoid Crossdock 8 for this demo.** Its separate Capture the Beacon launch fails the Low Bridge model check on `jamb--16000--1--6000`. The same error reproduced in a fresh web build of the unchanged base. I left the model and check intact.

## Visible yard while driving

| View | Original | HUD-1 | Change |
| --- | ---: | ---: | ---: |
| 375 × 812 touch | [64.6%](evidence/hud-1/before-375.png) | [93.2%](evidence/hud-1/after-375.png) | +28.6 points |
| 812 × 375 touch | [65.6%](evidence/hud-1/before-812.png) | [93.2%](evidence/hud-1/after-812.png) | +27.6 points |
| 1280 × 800 desktop | [70.4%](evidence/hud-1/before-1280.png) | [70.4%](evidence/hud-1/after-1280.png) | Unchanged |

Chrome mobile emulation and desktop, device scale 1, flatbed on the first straight, about three seconds after launch. For each CSS pixel I counted the union of nontransparent dashboard canvas pixels and visible control, instrument and message rectangles. The remainder is the yard. The calculation counts the corners of round button boxes as covered and omits shadows. The original run held W. The touch run used auto drive. This measures steady driving with the plan closed. Temporary banners, the open map, pause and finish screens have different coverage.

[Portrait plan](evidence/hud-1/plan-375.png) · [Landscape plan](evidence/hud-1/plan-812.png) · [Portrait pause](evidence/hud-1/pause-375.png) · [Landscape pause](evidence/hud-1/pause-812.png)

## Controls

- The top corner shows place, the next gate, relative bearing and speed. A single message area clears after 1.5 seconds. Hold the left half to brake. Swipe left for inside or right for bypass. Auto leaves the route choice to the existing clear-line logic.
- Touch A, standard gamepad button 0, Space and Enter use the current action. The stock dedicated controls remain available. Two-player modes keep Enter for the second player where assigned. A foot start offers BOARD. At the Forge, SWAP followed by BOARD changes machines. Brake and press DRILL to practise a miss. Auto backs up until reset.
- The same pad serves Grand Prix, the Works match screen, driven Last Crew Rolling and the two room formats. A live room continues while the plan is open. Spectators send no driving input. Room actions stay inside the room’s existing key mask.
- The casual setup panel and garage are unchanged. The pre-race panel still contains the original keyboard reference. Touch pause has Resume, Restart, Garage and expandable help. Moving focus off the launch button no longer pauses the game.
- The base has no new TOYBOX action registry. The HUD uses the existing equipment, cab, order and signal actions. No engine, rule, fingerprint, digest, tape format or network protocol changes.

## Checks

- `zsh heavy.sh zsh checks/run.sh hud` passed 35 action contexts. A scripted foot-start race boarded, used an order, drilled a miss, recovered and chose a bypass. The helper and independently keyed runners matched all 15,404 input ticks, verified 11 gates and produced identical events and final fingerprints.
- `zsh checks/all.sh` passed all steps and 23 file hashes in a clean isolated build against engine `2b4b21b9`. The web replay matched 18,158 ticks and 203 events. The 22 proof pins and all expected lines are unchanged. Only the current HTML build hash changed, from `53ac5b57b256faef1a0dafc138f924ae7979e8282972fba122beae6b98df26ac` to `694c0b3c47f03314d7e1357bb556399a5f2fc4205b4862d6831bc0f039984ca8`. The original hash reproduced before editing.
- Chrome 159 touch input passed the flatbed and walker starts, action, brake to zero, release, bypass swipe, plan, pause, resume and restart. Enter, Space and a simulated gamepad A press worked. Holding simulated A triggered once. Works Capture the Beacon and driven Last Crew Rolling passed drive, map and pause smoke checks.
- Two local Chrome phone clients drove a 720-tick room dash and each sent an order through A. Both matched the referee. A second local Rolling room matched through 726 ticks, including one right order, visibility takeover and handback. Neither required resynchronization. These were loopback tests.
- The tested source and checks were compared byte for byte with the files applied in the clean `line/hud-1` checkout based at `c8115cb`. No commit, push or deployment.

## Sound and replay

Hosted music and stings decode into the tap-unlocked AudioContext. Unsupported or failed Ogg decoding falls back to M4A. Superseded cues are discarded and only one decoded music bed is cached at a time. Filtered noise and three quiet speed-dependent harmonics replace the triangle motor. Foot and chair movement have no motor. The ordinary unbundled local page retains its adjacent-file media fallback. The standalone demo includes its masters for offline Web Audio playback.

Chrome mobile emulation and a nonpersistent macOS WKWebView with media gestures required both played a delayed cue and sting, produced nonzero samples, ducked the music and played the forced M4A fallback. The standalone demo also started and accepted an order in WebKit with the audio context running. Safari browser automation was disabled and left unchanged. **No physical iPhone or physical gamepad was tested.**

The Chrome recording test compared muted and audible traces for all 18,158 ticks. Both the JSON tape and WebM exported. The replay used the embedded reel and win sting with zero failed clips. FFmpeg found VP8 video and Opus audio, with mean level −20.3 dB and peak −3.6 dB. The separate demo backup is 1280 × 720 at 60 fps with H.264 video and AAC audio.
