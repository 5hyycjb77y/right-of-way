#!/bin/zsh
# checks/hunt/run.sh <driver> [args...]: bundle and run one EXPLOIT-HUNT driver from checks/hunt/.
# Uses the pinned Node first on PATH and the engine's esbuild, like checks/run.sh.
set -euo pipefail
cd "${0:A:h}/../.."
export NODE_PATH="$PWD/../../moves-answer/node_modules"
name=$1; shift
if [[ "$name" == *"/"* || "$name" == *".."* || ! -f "checks/hunt/$name.ts" ]]; then print -u2 "unknown hunt driver: $name"; exit 2; fi
mkdir -p checks/out/hunt
"$NODE_PATH/.bin/esbuild" "checks/hunt/$name.ts" --bundle --platform=node --format=cjs --log-level=error --outfile="checks/out/hunt/$name.cjs"
node --max-old-space-size=4096 "checks/out/hunt/$name.cjs" "$@"
