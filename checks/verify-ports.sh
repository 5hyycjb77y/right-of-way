#!/bin/zsh
# Offline additions to verify.sh. Run from a source tree with its pinned siblings.
# Each command below acquires one of the two shared slots independently.
set -euo pipefail
cd "${0:A:h}/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
for name in access-controls access-chair surface worker-save replay-import crew-match garage-shed garage-walk; do
 print "Checking $name"
 zsh heavy.sh zsh checks/run.sh "$name"
done
zsh heavy.sh zsh checks/run.sh rt6-conformance results/legacy-chrome-18000.json.gz
zsh heavy.sh zsh checks/run.sh night-site
zsh heavy.sh python3 -I checks/night_light.py
zsh heavy.sh python3 -I checks/night_noise.py
zsh heavy.sh zsh checks/run.sh avatar
zsh checks/xengine/run.sh
zsh heavy.sh node checks/access-dom.mjs
for physics in classic surface; do
 opts=()
 if [[ "$physics" == surface ]]; then opts+=(--surface); fi
 print "Checking worker round trip and worker unavailable on $physics"
 zsh heavy.sh zsh checks/run.sh rt1b-worker-save "${opts[@]}"
 zsh heavy.sh zsh checks/run.sh rt1b-worker-save "${opts[@]}" --unavailable
done
print 'Opening the offline game in headless Chrome with isolated profiles'
zsh heavy.sh node checks/access-browser.mjs Right-of-Way.html
zsh heavy.sh bash checks/rt1b-browser-build.sh
zsh heavy.sh node checks/rt1b-browser.mjs
zsh heavy.sh node checks/crew-browser.mjs --four-by-fifteen
print 'Access controls, chair audit, Surface preview and worker cases complete.'
