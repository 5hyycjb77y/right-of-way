#!/bin/zsh
# checks/all.sh: build the game, run every line's gate, compare with the pinned results.
# Usage: zsh checks/all.sh   (about 2 min on the Air; every heavy step waits for a heavy.sh slot)
# Exit 0 only if every step passes and every pinned hash and line matches.
# A seat that changes behaviour on purpose updates checks/expected.sha256 or
# checks/expected-lines.txt in the same commit and says why in the message.
set -u
cd "${0:A:h}/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
log=checks/out/all
rm -rf proof proof2 $log; mkdir -p $log proof proof2
fail=0
step() { local name=$1; shift
  if "$@" > $log/$name.log 2>&1; then print "ok    $name"; else print "FAIL  $name  ($log/$name.log)"; fail=1; fi }
# Chrome-recorded inputs: the Grand Prix tapes, the ITEMS-1 trace, the TOYS-B1 worker availability,
# the FIX-1 live desk shift, the TOYS-B2 two- and eight-crew sessions.
cp checks/fixtures/prix.json.gz checks/fixtures/prix-ticks.json.gz checks/fixtures/items-ticks.json.gz checks/fixtures/shift-save.json checks/fixtures/second-2.json checks/fixtures/second-8.json checks/fixtures/xl-chrome.gz proof/
cp checks/fixtures/toys-chrome.json proof2/
step truth        zsh checks/run.sh truth
step demo-purity zsh heavy.sh node checks/xengine/lint-math.mjs . ../../moves-answer demo-day
step matrix zsh heavy.sh node checks/xengine/matrix.mjs
step sound-1      zsh checks/run.sh sound-1
step voice        zsh checks/run.sh voice
export ROW_VOICE_FIXTURE=1
step voice-assets zsh checks/run.sh voice-assets
step voice-pace   zsh checks/run.sh voice-pace
step hud          zsh heavy.sh zsh checks/run.sh hud
step build        zsh heavy.sh zsh build.sh
step build-web    env ROW_RADIO_FIXTURE=1 zsh heavy.sh zsh build.sh --web
step room-grid    zsh heavy.sh zsh checks/run.sh room-grid
step props-purity zsh heavy.sh node checks/xengine/lint-math.mjs . ../../moves-answer props
step props        zsh heavy.sh zsh checks/run.sh props
step props-matrix zsh heavy.sh node checks/props-matrix.mjs
step demo-day zsh heavy.sh zsh checks/run.sh demo-day
step room-rules   zsh heavy.sh zsh checks/run.sh room-rules
step room-fallback zsh heavy.sh node checks/room-fallback.mjs
step radio        zsh heavy.sh zsh checks/run.sh radio
step radio-web    zsh heavy.sh node checks/radio-web.mjs
step typecheck    zsh -c 'python3 -I checks/typecheck-config.py checks/out/types.json && zsh heavy.sh ../../moves-answer/node_modules/.bin/tsc -p checks/out/types.json'
step web          zsh heavy.sh node checks/web.mjs
step xl-bay       zsh heavy.sh zsh checks/run.sh xl-bay
step xl-access    zsh heavy.sh node checks/xl-access.mjs
step xl-film      zsh heavy.sh node checks/xl-film.mjs
step toys-on      zsh heavy.sh node checks/toys-on.mjs
step cine-model   zsh heavy.sh zsh checks/run.sh cine-model
step cine         zsh heavy.sh node checks/cine.mjs
step gp-replay    zsh heavy.sh zsh checks/run.sh queue replay
step solo-end     zsh heavy.sh zsh checks/run.sh solo-end
step soak-idle-gp zsh heavy.sh zsh checks/run.sh soak-3-idle prix
step net          zsh heavy.sh zsh checks/run.sh net
step net-guards   zsh heavy.sh zsh checks/run.sh net-guards
step net-away     zsh heavy.sh zsh checks/run.sh net-away
step net-rolling  zsh heavy.sh zsh checks/run.sh net-rolling
step hype         zsh heavy.sh zsh checks/run.sh hype
step crew-night   zsh heavy.sh zsh checks/run.sh crew-night --only=quick
step highlights   zsh heavy.sh zsh checks/run.sh highlights
step reel         zsh heavy.sh zsh checks/run.sh reel
step hl-yard      zsh heavy.sh zsh checks/run.sh highlight-yard
step hl-rolling   zsh heavy.sh zsh checks/run.sh highlight-rolling
step items-policy zsh heavy.sh zsh checks/run.sh soak-2-items-policy
step discord      zsh heavy.sh zsh checks/run.sh discord
step soak-doctor  zsh heavy.sh zsh checks/run.sh soak-3-rolling-doctor
step soak-rematch zsh heavy.sh zsh checks/run.sh soak-3-rematch
step soak-demo    zsh heavy.sh zsh checks/run.sh soak-3-demo
step soak-network zsh heavy.sh zsh checks/run.sh soak-3-network
step soak-idle-d  zsh heavy.sh zsh checks/run.sh soak-3-idle demo
step soak-idle-r  zsh heavy.sh zsh checks/run.sh soak-3-idle rooms
step playlist     zsh heavy.sh zsh checks/run.sh playlist
step night-full   zsh heavy.sh zsh checks/run.sh playlist --full
step night-rules  zsh heavy.sh zsh checks/run.sh night-rules
step night-tapes  zsh heavy.sh zsh checks/run.sh night-tapes
step tapes        zsh heavy.sh zsh checks/run.sh tapes
step items        zsh heavy.sh zsh checks/run.sh items 160 640
step items-verify zsh heavy.sh zsh checks/run.sh items-verify replay
step hero-fit     zsh heavy.sh zsh checks/run.sh hero-fit
step free-fleet   zsh heavy.sh zsh checks/run.sh free-fleet
step hero-drive   zsh heavy.sh zsh checks/run.sh hero-drive
step yard-fit     zsh heavy.sh zsh checks/run.sh yard-fit
step royale       zsh heavy.sh zsh checks/run.sh royale
step driven       zsh heavy.sh zsh checks/run.sh driven
step toys         zsh heavy.sh zsh checks/run.sh toys proof2/toys-chrome.json
step fix          zsh heavy.sh zsh checks/run.sh fix
step fix-desk     zsh heavy.sh zsh checks/run.sh fix-desk
step second       zsh heavy.sh zsh checks/run.sh second replay
step second-gates zsh heavy.sh zsh checks/run.sh second-gates
step xl           zsh heavy.sh zsh checks/run.sh xl replay
step xl-foot      zsh heavy.sh zsh checks/run.sh xl-foot
step xl-ring      zsh heavy.sh zsh checks/run.sh xl-ring
step scenery      zsh heavy.sh zsh checks/run.sh scenery
step woods        zsh heavy.sh zsh checks/run.sh woods
step gait         zsh heavy.sh zsh checks/run.sh gait
step crew         zsh heavy.sh zsh checks/run.sh crew
step astra-climb  zsh heavy.sh zsh checks/run.sh astra-climb 100 85751
step xl-climb     zsh heavy.sh zsh checks/run.sh xl-climb
step astra-weather zsh heavy.sh zsh checks/run.sh astra-weather
step astra-build-day zsh heavy.sh zsh checks/run.sh astra-build-day
step astra-road-toys zsh heavy.sh zsh checks/run.sh astra-road-toys
step astra-tiles  zsh heavy.sh zsh checks/run.sh astra-tiles
step xl-presses   zsh heavy.sh zsh checks/run.sh xl-presses
step xl-fleet     zsh heavy.sh zsh checks/run.sh xl-fleet
step xl-rides     zsh heavy.sh zsh checks/run.sh xl-rides
step xl-quick-jump zsh checks/run.sh xl-quick-jump
step xl-solid     zsh heavy.sh zsh checks/run.sh xl-solid
step xl-sound     zsh heavy.sh zsh checks/run.sh xl-sound
step hold-water   zsh heavy.sh zsh checks/run.sh hold-water
step creek-off    zsh heavy.sh zsh checks/run.sh creek-off
step creek-grade  zsh heavy.sh zsh checks/run.sh creek-grade
step creek        zsh heavy.sh zsh checks/run.sh creek
step creek-play   zsh heavy.sh zsh checks/run.sh creek-play
step creek-repair zsh heavy.sh zsh checks/run.sh creek-repair
step hero         zsh heavy.sh zsh checks/run.sh hero
step neon         zsh heavy.sh zsh checks/run.sh neon
step neon-knock   zsh heavy.sh zsh checks/run.sh neon-knock
step woods        zsh heavy.sh zsh checks/run.sh woods
step woods-plant  zsh heavy.sh zsh checks/run.sh woods-plant
step xl-ride-audio zsh heavy.sh zsh checks/run.sh xl-ride-audio
step xl-fill      zsh heavy.sh zsh checks/run.sh xl-fill
step xl-room      zsh heavy.sh zsh checks/run.sh xl-room
step xl-online    zsh heavy.sh zsh checks/run.sh xl-online
step findings     zsh heavy.sh zsh checks/run.sh findings
# Pinned hashes (the toy run's own timing file varies by wall clock; its match flag is checked instead).
pins=checks/expected.sha256
if [[ "${ROW_OFFLINE_FIXTURE:-0}" == 1 ]]; then
  # A public clone does not contain the recorded voice bank. Only the offline
  # HTML differs. Preserve every other expected hash and the recorded pin.
  [[ ! -e "${ROW_VOICE_DIR:-voice-clips}/voice.json" ]] || { print -u2 'Unexpected voice bank in fixture mode'; exit 1; }
  python3 -I - "$pins" "$log/fixture.sha256" <<'PY' || exit 1
from pathlib import Path
import re, sys
lines = Path(sys.argv[1]).read_text().splitlines()
fixture = Path("checks/expected-voice-free.sha256").read_text().splitlines()
pattern = re.compile(r"[a-f0-9]{64}  Right-of-Way\.html")
target = [i for i, line in enumerate(lines) if pattern.fullmatch(line)]
if len(target) != 1 or len(fixture) != 1 or not pattern.fullmatch(fixture[0]):
    raise SystemExit("Expected exactly one recorded and one voice-free HTML pin")
lines[target[0]] = fixture[0]
Path(sys.argv[2]).write_text("\n".join(lines) + "\n")
PY
  pins=$log/fixture.sha256
fi
if shasum -a 256 -c "$pins" > $log/hashes.log 2>&1; then print "ok    pinned hashes ($(grep -c ': OK' $log/hashes.log))"
else print "FAIL  pinned hashes:"; grep -v ': OK' $log/hashes.log; fail=1; fi
python3 -I -c 'import json,sys;sys.exit(0 if json.load(open("proof/toys-node.json")).get("matched") is True else 1)' \
  && print "ok    toys matched the recorded availability" || { print "FAIL  toys did not match"; fail=1; }
grep -v '^#' checks/expected-lines.txt | while IFS='|' read -r s needle; do
  grep -qF -- "$needle" $log/$s.log && print "ok    $s line" || { print "FAIL  $s line: $needle"; fail=1; }
done
(( fail )) && { print "ALL CHECKS: FAIL"; exit 1; }
print "ALL CHECKS: PASS"
