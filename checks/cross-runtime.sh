#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export NODE_PATH="$PWD/../../moves-answer/node_modules"
mkdir -p checks/out
"$NODE_PATH/.bin/esbuild" checks/runtime-source.ts --bundle --platform=browser --target=es2022 --format=iife --global-name=RowSource --minify --outfile=checks/out/runtime-source.js --log-level=error
zsh checks/run.sh cross-runtime
