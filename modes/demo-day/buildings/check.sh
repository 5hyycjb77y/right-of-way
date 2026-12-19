#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/../../.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
src=modes/demo-day/buildings
out=checks/out/big-one
mkdir -p "$out"
zsh heavy.sh zsh checks/run.sh demo-bake --buildings --verify
zsh heavy.sh node checks/xengine/lint-math.mjs . ../../moves-answer demo-day
zsh heavy.sh ../../moves-answer/node_modules/.bin/esbuild "$src/verify.ts" --bundle --platform=node --outfile="$out/verify.cjs"
zsh heavy.sh node "$out/verify.cjs"
jsc=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
if [[ -x $jsc ]]; then
 zsh heavy.sh ../../moves-answer/node_modules/.bin/esbuild "$src/scenarios.ts" --bundle --format=iife --global-name=Study \
  --footer:js='Study.trace(typeof print==="function"?print:console.log)' --outfile="$out/trace.js"
 zsh heavy.sh node "$out/trace.js" > "$out/node.txt"
 zsh heavy.sh "$jsc" "$out/trace.js" > "$out/jsc.txt"
 cmp "$out/node.txt" "$out/jsc.txt"
 print 'PASS Node and JavaScriptCore traces match'
 shasum -a 256 "$out/node.txt"
else
 print 'SKIP JavaScriptCore CLI unavailable'
fi
