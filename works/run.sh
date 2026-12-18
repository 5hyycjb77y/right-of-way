#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export NODE_PATH="$PWD/../../../moves-answer/node_modules"
if [[ "$1" != --in-slot ]]; then
  exec zsh heavy.sh zsh run.sh --in-slot "$@"
fi
shift
if [[ "$1" == atlas ]]; then exec node checks/atlas.cjs; fi
if [[ "$1" == types ]]; then
  if [[ -L ../../../moves-answer ]]; then exec node checks/types.cjs; fi
  exec "$NODE_PATH/.bin/tsc" --noEmit -p tsconfig.json
fi
name="$1"
shift
[[ -f "checks/$name.ts" ]] || exit 2
mkdir -p results
# Per-process temporary bundles avoid concurrent writers and stay out of the handoff.
bundle=$(mktemp "${TMPDIR:-/tmp}/works.XXXXXXXX")
trap 'unlink "$bundle"' EXIT
"$NODE_PATH/.bin/esbuild" "checks/$name.ts" --bundle --platform=node --format=cjs --log-level=error --outfile="$bundle"
if [[ "$name" == combined || "$name" == toys || "$name" == traffic ]]; then
  node --expose-gc --max-semi-space-size=32 "$bundle" "$@"
else
  node "$bundle" "$@"
fi
