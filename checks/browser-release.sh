#!/bin/zsh
# Each measurement and replay gets an isolated Chrome profile. A long
# uninterrupted tape always completes in one browser before its file is accepted.
set -euo pipefail
cd "${0:A:h}/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
mkdir -p checks/out
checks=(endurance crossdock-endurance works-events works-lobby,works-chair the-pour,yard-tag,infection,certified-time-trial works-standard works-constrained works-play playtest solo,dusk,blackout laser,reversal,guardrail,dig annex,bridge,lift rt3-director clip-first clip-second)
if (( $# ));then checks=("$@");fi
for name in $checks;do
 print -r -- "Browser session $name"
 extra=()
 case "$name" in
  clip-first) extra=(--clip-part=1);only=clip;;
  clip-second) extra=(--clip-part=2);only=clip;;
  *) only=$name;;
 esac
 log="checks/out/session-$name.log"
 zsh heavy.sh node checks/browser.mjs --only="$only" "${extra[@]}" >"$log" 2>&1 || {
  tail -c 630 "$log"
  if grep -q "Chrome has exited\|Chrome exited.*code\|Chrome exited.*signal" "$log";then
   print -u2 -- "Interrupted browser session $name"
   exit 1
  fi
  # The harness retains prior failures when re-running individual cases.
  # Ignore only those old entries. This session must have produced all its results.
  python3 -I - "$only" <<'PY'
import sys,json
f=json.load(open('results/frames.json'))
for k in sys.argv[1].split(','):
 assert k in f['all'] and not any(s.startswith(k+' ') for s in f['failures']), k
PY
 }
done
python3 -I - <<'PY'
import json
d=json.load(open('results/frames.json'))
print(len(d['all']),"completed scenarios",d['failures'])
assert not d['failures']
PY
