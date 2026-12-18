#!/bin/zsh
# Run this script through heavy.sh before invoking the optional historical Chrome diagnostic.
set -euo pipefail
cd "${0:A:h}/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export NODE_PATH="$PWD/../../moves-answer/node_modules"
v2=${ROW_V2:-$PWD/../right-of-way-v2}
mkdir -p checks/out
"$NODE_PATH/.bin/esbuild" checks/old-runtime.ts --alias:big1="$v2" --bundle --platform=browser --target=es2022 --format=iife --global-name=OldBuild --minify --log-level=error --outfile=checks/out/old-runtime.js
node checks/old-runtime.mjs "${ROW_OLD_SAVE:-$v2/checks/out/user-replay-29166/crossdock-replay.json}"
