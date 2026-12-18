#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/../.."
NODE_BIN="$HOME/tools/node-v22.23.5-darwin-arm64/bin/node"
zsh heavy.sh "$NODE_BIN" checks/xengine/lint-math.mjs "$PWD" ../../moves-answer bot-only
zsh heavy.sh "$NODE_BIN" checks/xengine/matrix.mjs
