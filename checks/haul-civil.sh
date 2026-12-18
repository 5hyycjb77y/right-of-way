#!/bin/zsh
# Run under one shared slot after checks/run.sh haul.
set -euo pipefail
cd "${0:A:h}/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export NODE_PATH="$PWD/../../moves-answer/node_modules"
civil="${CIVIL_TERRAIN_CHECKOUT:-../../civil-swept-terrain-1b}"
pin=e0d51e32fb4fa2e0f8279967f410e2e1fd849b35
[[ "$(git -C "$civil" rev-parse HEAD)" == "$pin" ]]
git -C "$civil" diff --quiet HEAD --
node checks/haul-civil-bundle.cjs "$civil" "$NODE_PATH" checks/haul-civil.ts checks/out/haul-civil.cjs
node checks/out/haul-civil.cjs "$pin" > results/haul-civil.json
