#!/usr/bin/env bash
set -euo pipefail
# Run from Right-of-Way root with the pinned Node on PATH.
dest=${1:?path for measured outputs}
mkdir -p "$dest"
dest="$(cd "$dest" && pwd)"
export NODE_PATH="$PWD/../../moves-answer/node_modules"
mkdir -p checks/out
"$NODE_PATH/.bin/esbuild" checks/edge-budget.ts --bundle --platform=node --format=cjs --sourcemap=external --log-level=warning --outfile=checks/out/edge-budget.cjs
b=checks/out/edge-budget.cjs
node "$b" suite > "$dest/suite.jsonl"
node "$b" micro > "$dest/micro.jsonl"
node "$b" prototype > "$dest/prototype.jsonl"
zsh checks/run.sh net-away > "$dest/net-away.log"
node "$b" proto-tapes > "$dest/prototype-tapes.jsonl"
zsh checks/run.sh edge-room-local > "$dest/local-room.jsonl"
for mode in gp items driven; do
 node --cpu-prof --cpu-prof-interval=1000 --cpu-prof-dir="$dest" --cpu-prof-name="$mode.cpuprofile" "$b" profile-run "$mode" > "$dest/cpu-prof-$mode.jsonl"
done
python3 checks/edge-profile-summary.py "$b.map" "$dest"/{gp,items,driven}.cpuprofile > "$dest/cpu-profile-summary.json"
python3 checks/edge-budget-summary.py "$dest/suite.jsonl" > "$dest/summary.json"
