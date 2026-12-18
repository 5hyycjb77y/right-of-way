#!/bin/zsh
# Rung A3: wheelchair routes through the A3 test model, refereed by checkSweptPath.
# Writes avatar/checks/a3-routes.json and avatar/checks/a3-routes.md. About a minute on the Air (one process).
set -e
cd "${0:A:h}"
export PATH=$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH
M=../../../moves-answer
mkdir -p out
NODE_PATH=$M/node_modules $M/node_modules/.bin/esbuild a3-routes.ts --bundle --platform=node --format=cjs --outfile=out/a3-routes.cjs --log-level=error
node out/a3-routes.cjs ../avatar/checks
