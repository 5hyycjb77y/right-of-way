#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export NODE_PATH="$PWD/../../moves-answer/node_modules"
mkdir -p checks/out
if (( $# < 1 )); then
 print -u2 -- 'usage: zsh checks/run.sh <check-name> [arguments...]'
 exit 2
fi
test=$1
if [[ "$test" == working-site ]]; then python3 -I checks/shift-engine.py ; fi
shift
if [[ "$test" == rt1b-worker-save ]]; then
 mkdir -p checks/out/rt1b-browser
 "$NODE_PATH/.bin/esbuild" mech/trap-entry.ts --bundle --target=es2022 --format=iife --minify --log-level=error --outfile=checks/out/rt1b-browser/trap-entry.js
fi
if [[ "$test" == avatar ]]; then
 print 'A3 wheelchair routes'
 zsh avatar-src/a3.sh
 print 'A5 walk binding and chair fit'
 zsh avatar-src/a5.sh
 exit 0
fi
if [[ "$test" == *"/"* || "$test" == *".."* || ! -f "checks/$test.ts" ]]; then
 print -u2 -- "unknown check: $test"
 exit 2
fi
if [[ "$test" == ref-lint ]]; then
  # Keep TypeScript's compiler API external so it resolves its own standard libs.
  "$NODE_PATH/.bin/esbuild" "checks/$test.ts" --bundle --platform=node --format=cjs --external:typescript --log-level=error --outfile="checks/out/$test.cjs"
else
  "$NODE_PATH/.bin/esbuild" "checks/$test.ts" --bundle --platform=node --format=cjs --loader:.glb=binary --loader:.bin=binary --loader:.png=binary --log-level=error --outfile="checks/out/$test.cjs"
fi
if [[ "$test" == integrated || "$test" == event-times ]]; then
 node --expose-gc --max-semi-space-size=32 "checks/out/$test.cjs" "$@"
else
 node "checks/out/$test.cjs" "$@"
fi
