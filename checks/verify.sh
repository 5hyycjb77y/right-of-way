#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export NODE_PATH="$PWD/../../moves-answer/node_modules"
mkdir -p results
typecheck_config="${TMPDIR:-/tmp}/row-right-of-way-tsconfig-$$.json"
python3 checks/typecheck-config.py "$typecheck_config"
"$NODE_PATH/.bin/tsc" -p "$typecheck_config"
echo 'Project typecheck passed' > results/contract-tsc.txt
for name in audit sync world-crossdock coverage mech-glass mech-door-safety mech-bridge mech-slice mech-trap mech-worker mech-boxedin mech-audit threshold modes modes-host director toy-scheduler spatial-equivalence spatial-works shift; do
 echo "$name"
 zsh checks/run.sh "$name" > "results/$name.txt"
done
echo 'machine-spec'
zsh checks/run.sh machine-spec > results/machine-spec.txt
echo 'machine-geometry'
zsh checks/run.sh machine-geometry | python3 -c 'import sys,json; rows=[json.loads(s) for s in sys.stdin];assert len(rows)==2; print(json.dumps(rows,indent=2))' > results/machine-geometry.json
echo 'machine-fit-sweep'
zsh checks/run.sh machine-fit-sweep > results/machine-fit-sweep.json
echo 'world-annex'
zsh checks/run.sh world-annex > results/world-annex.json
echo 'world-rail'
zsh checks/run.sh world-rail > results/world-rail.json
echo 'annex-local'
zsh checks/run.sh annex-local > results/annex-local.txt
echo 'cross-runtime'
zsh checks/cross-runtime.sh > results/cross-runtime.txt
echo 'power'
zsh checks/run.sh power > results/power.txt
echo 'garage-grid'
zsh checks/run.sh garage-grid > results/garage-grid.txt
echo 'world-p3'
zsh checks/run.sh world-p3 > results/world.json
echo 'dig-rig'
zsh checks/run.sh dig-rig > results/dig-rig.txt
echo 'dig-grade'
zsh checks/run.sh dig-grade > results/dig-grade.txt
echo 'dig-turn'
zsh checks/run.sh dig-turn > results/dig-turn.txt
echo 'dig-world'
zsh checks/run.sh dig-world > results/dig-world.txt
echo 'yard-dig'
zsh checks/run.sh yard-dig > results/yard-dig.json
echo 'zones'
zsh checks/run.sh zones > results/zones.txt
echo 'bypass'
zsh checks/run.sh bypass > results/bypass.json
echo 'match 3600'
zsh checks/run.sh match 3600 > results/replay.txt
echo 'scripted'
zsh checks/run.sh scripted > results/scripted.json
echo 'Works route lengths'
zsh checks/run.sh works > results/works.json
# The root runner assigns the full six-script grade a separate heavy slot.
if [[ "${1:-}" != --separate-grade ]]; then zsh checks/grade-all.sh; fi
echo 'tournament smoke only'
zsh checks/run.sh tournament --smoke > results/tournament-smoke.json
echo 'render'
zsh checks/run.sh render > results/render.txt
"$NODE_PATH/.bin/esbuild" checks/tournament.ts --bundle --platform=node --format=cjs --minify --log-level=error --outfile=checks/tournament.cjs
echo 'boot-worker'
zsh checks/run.sh boot-worker > results/boot-worker.txt
echo 'Complete'
