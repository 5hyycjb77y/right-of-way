#!/bin/zsh
# Rung A5: walk binding for the six sample crews + the game's walk helpers down seven test lanes. A few seconds, one process.
# Writes avatar/checks/a5-walk.json and avatar/checks/a5-walk.md.
set -e
cd "${0:A:h}"
export PATH=$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH
M=../../../moves-answer
mkdir -p out
NODE_PATH=$M/node_modules $M/node_modules/.bin/esbuild a5-walk.ts --bundle --platform=node --format=cjs --outfile=out/a5-walk.cjs --log-level=error
node out/a5-walk.cjs ../avatar/checks ../avatar/assets/crew-lod0.glb
# chair fit: every allowed chair body's seated hips clear the drive tyres (fails the run if not)
NODE_PATH=$M/node_modules $M/node_modules/.bin/esbuild chair-fit.ts --bundle --platform=node --format=cjs --outfile=out/chair-fit.cjs --log-level=error
node out/chair-fit.cjs ../avatar/assets/crew-measures.json ../avatar/checks
