#!/bin/zsh
# Each pair gets a separate shared slot. These are Classic games only.
set -euo pipefail
cd "${0:A:h}/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export NODE_PATH="$PWD/../../moves-answer/node_modules"
mkdir -p checks/out/classic-bots2
zsh heavy.sh "$NODE_PATH/.bin/esbuild" checks/tournament.ts --bundle --platform=node --format=cjs --minify --log-level=error --outfile=checks/out/classic-bots2/tournament.cjs
arenas=(works crossdock)
if (( $# )); then arenas=("$@"); fi
for arena in $arenas; do
 [[ "$arena" == works || "$arena" == crossdock ]] || exit 2
 for n in {0..9}; do
  file=$(printf 'tournament-pair-%s-%02d.json' "$arena" "$n")
  print "$(date '+%H:%M:%S')  $file"
  zsh heavy.sh node checks/out/classic-bots2/tournament.cjs --map="$arena" --pair="$n" > "checks/out/classic-bots2/$file"
 done
 cp checks/out/classic-bots2/tournament-pair-"$arena"-*.json results/
 python3 -I checks/merge-tournament.py "$arena"
done
print "Classic tournament complete."
