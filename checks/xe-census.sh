#!/usr/bin/env bash
# NODE=official Node 22; run from game root. One runtime per invocation.
set -euo pipefail
D=checks/out/xe
case "${1:-}" in
 build)
   export PATH="$(dirname "${NODE:?Set NODE to Node 22}"):$PATH"
   zsh checks/xe-build.sh
   zsh checks/run.sh net-away
   cp checks/out/net2/away.json "$D/data/away.json"
   E=../../moves-answer/node_modules
   for probe in probes net2; do
    NODE_PATH="$E" "$E/.bin/esbuild" "checks/xe-census-$probe.ts" --bundle --platform=browser --format=iife --target=es2022 --define:DATA='"checks/out/xe/data"' --outfile="$D/xe-census-$probe.js"
   done
   exit;;
 run) shift;;
 *) echo 'usage: NODE=... checks/xe-census.sh build | checks/xe-census.sh run KIND EXEC LOGDIR' >&2; exit 2;;
esac
kind=${1:?node,bun,deno,sm,d8}; exe=${2:?Executable}; logs=${3:?Existing or new evidence directory}
mkdir -p "$logs"
"$exe" --version >"$logs/version.txt" 2>&1 || true
probe(){
 case "$kind" in
  node|bun) "$exe" "$1";;
  deno) DENO_NO_UPDATE_CHECK=1 DENO_DIR="${DENO_DIR:-$PWD/checks/out/xe/deno-cache}" "$exe" run --no-prompt --no-config --cached-only --no-remote --no-npm "$1";;
  sm) "$exe" -f "$1";;
  d8) "$exe" "$1";;
 esac
}
native(){
 case "$kind" in
  node|bun) "$exe" -r ./checks/xe-node.js "$1";;
  deno) DENO_NO_UPDATE_CHECK=1 DENO_DIR="${DENO_DIR:-$PWD/checks/out/xe/deno-cache}" "$exe" run --no-prompt --no-config --cached-only --no-remote --no-npm --allow-read=checks/out/xe --import ./checks/xe-census-deno.ts "$1";;
  sm) "$exe" -f checks/xe-prelude.js -f "$1";;
  d8) "$exe" checks/xe-prelude.js "$1";;
 esac
}
# Record exit separately so a missing compatibility API is distinguishable from
# a completed replay whose trace, events or output differs from the fixture.
for t in probes math-probe gp items xl royale net2; do
 rc=0
 if [ "$t" = math-probe ]; then probe checks/math-probe.js >"$logs/$t.log" 2>&1 || rc=$?
 elif [ "$t" = probes ] || [ "$t" = net2 ]; then native "$D/xe-census-$t.js" >"$logs/$t.log" 2>&1 || rc=$?
 else native "$D/xe-$t.js" >"$logs/$t.log" 2>&1 || rc=$?
 fi
 printf '%s %d\n' "$t" "$rc" >>"$logs/exit.txt"
done
