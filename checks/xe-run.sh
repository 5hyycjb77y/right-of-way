#!/usr/bin/env bash
# Run from the exact game root after applying the X1b patch.
set -euo pipefail
: "${NODE:?Set NODE to a Node 22 binary}"
: "${BUN:?Set BUN to a Bun binary}"
: "${SPIDERMONKEY:?Set SPIDERMONKEY to a Mozilla js shell}"
log=${1:-checks/out/xe/logs}
mkdir -p "$log"
zsh checks/xe-build.sh >"$log/build.log" 2>&1
for rt in node bun sm; do
  case "$rt" in
    node) exe=("$NODE"); replay=("$NODE" -r ./checks/xe-node.js);;
    bun)  exe=("$BUN"); replay=("$BUN" -r ./checks/xe-node.js);;
    sm)   exe=("$SPIDERMONKEY"); replay=("$SPIDERMONKEY" -f checks/xe-prelude.js -f);;
  esac
  "${exe[@]}" --version >"$log/$rt-version.txt"
  "${exe[@]}" checks/math-probe.js >"$log/$rt-math-probe.log" 2>&1
  for t in gp items xl royale; do
    "${replay[@]}" "checks/out/xe/xe-$t.js" >"$log/$rt-$t.log" 2>&1
  done
  grep -Eq '^gp ticks 18158 mismatched 0 first -1 events match final match ms [0-9]+$' "$log/$rt-gp.log"
  grep -Eq '^items ticks 16702 mismatched 0 first -1 events match final match ms [0-9]+$' "$log/$rt-items.log"
  grep -Eq '^xl results 15/15 ticks 205840 mismatched 0 +ms [0-9]+$' "$log/$rt-xl.log"
  grep -Fxq 'royale seeds 64 hashes 21184 traces 37b449af41710888 winners 3d7202a0bf35d995' "$log/$rt-royale.log"
  grep -Fxq 'driven seeds 64 hashes 21184 traces 0157136dd3b4dcf3 winners d964f480d4206ede' "$log/$rt-royale.log"
done
