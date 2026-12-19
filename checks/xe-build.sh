#!/bin/zsh
# From the game root: bundle the four cross-engine tape replays and unpack their data.
# Then run each bundle in any shell, from the game root:
#   node -r ./checks/xe-node.js checks/out/xe/xe-gp.js
#   jsc checks/xe-prelude.js checks/out/xe/xe-gp.js          (JavaScriptCore)
#   js -f checks/xe-prelude.js -f checks/out/xe/xe-gp.js     (SpiderMonkey shell)
set -eu
E=../../moves-answer/node_modules
D=checks/out/xe
mkdir -p $D/data
gunzip -c checks/fixtures/prix.json.gz > $D/data/prix.json
gunzip -c checks/fixtures/prix-ticks.json.gz > $D/data/prix-ticks.json
gunzip -c checks/fixtures/items-ticks.json.gz > $D/data/items-ticks.json
gunzip -c checks/fixtures/xl-chrome.gz > $D/data/xl-chrome.json
cp Finish.json $D/data/Finish.json
for t in gp items xl royale; do
 NODE_PATH=$E $E/.bin/esbuild checks/xe-$t.ts --bundle --platform=browser --format=iife --target=es2022 \
  --log-level=warning --loader:.json=json --define:DATA="\"$D/data\"" --outfile=$D/xe-$t.js
done
ls -la $D/*.js
