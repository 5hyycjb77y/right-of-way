#!/bin/zsh
# checks/across.sh [node|page|faults]: every check of the trip across the water, in an order that works in a clean checkout.
# Some checks read a file another one writes: inlet, dig-save, trip, trip-work and resume come first for that reason.
# node    the game without a page, about 25 minutes one after another. Run it before page: some page checks read its files
# page    the built page in Chrome, about 15 minutes. First: ROW_OPEN="?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west" zsh build.sh
# faults  puts four old bugs back, one at a time, in a throwaway copy. Every line must say red.
# Logs are in checks/out/across. ground-truth is red with 29 known places; everything else must be ok.
cd "${0:A:h}/.." || exit 2
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH" NODE_PATH="${NODE_PATH:-$PWD/../../moves-answer/node_modules}"
log=$PWD/checks/out/across; mkdir -p $log checks/out; bad=0
bundle(){ $NODE_PATH/.bin/esbuild checks/$1.ts --bundle --platform=node --external:@napi-rs/canvas --loader:.glb=binary --loader:.jpg=dataurl --loader:.html=text --define:globalThis.ROW_TOOTH=true --define:globalThis.ROW_SW1=true --define:globalThis.ROW_ROAM=true --log-level=error --outfile=checks/out/$1.cjs }
line(){ local r=$1 n=$2 s=$3; (( r )) && { print "FAIL  $n  $(( $(date +%s)-s ))s"; bad=1 } || print "ok    $n  $(( $(date +%s)-s ))s" }
ts(){ local s=$(date +%s) n="$*"; bundle $1 && node checks/out/$1.cjs "${@:2}" > "$log/${n// /_}.log" 2>&1; line $? "$n" $s }
page(){ local s=$(date +%s) n=$1; shift; node checks/$1 "${@:2}" > $log/page-$n.log 2>&1; line $? "$n" $s }
red(){ local n=$1; shift; "$@" > $log/fault-$n.log 2>&1 && { print "NOT RED  $n"; bad=1 } || print "red   $n  | $(grep -vE '^ok' $log/fault-$n.log | grep -E 'AssertionError|FAIL|^RED|save|parted' | head -1 | cut -c1-150)" }
P=dist/Across-the-Water.html
case ${1:-node} in
node)
 ts inlet; ts dig-save; ts dig-save --only=long; ts trip; ts trip-work; ts resume
 for c in ground-pin ground-truth sight inlet-look chester-hill chester-path klitsa klitsa-seams klitsa-landing klitsa-crossing klitsa-hold truck-hold klitsa-view klitsa-water klitsa-steel klitsa-afoot far-shore far-shore-look far-shore-bay far-shore-careless lot lot-walk hour cast one-voice trip-hints words-map trip-feel trip-old-save sharp c44-small no-survey; do ts $c; done
 ts bay-door; for c in flatbed pumper ambulance hazmat tender telehandler; do ts bay-doors-drive drive $c; done; for c in angle hold foot mess save trip view; do ts bay-doors-drive $c; done
 ts klitsa-early --landing; ts hold-sweep --grid=50; ts words; ts words gate; ts words side ;;
page)
 [[ -f $P ]] || { print "Build the page first, see the top of this file."; exit 2 }
 for k in keys cabs touch saves; do page $k across-start.mjs $P $k; done
 for k in whole ashore phone,big kill tabs,room; do page resume-${k%,*} resume.mjs $P $k; done
 for k in trip missed whole; do page trip-$k trip.mjs $P $log/trip $k; done; page trip-work trip-work.mjs $P $log/trip-work
 page far-shore far-shore.mjs $P $log/far-shore; page far-shore-walk far-shore.mjs $P $log/far-shore-walk --walk; page lot lot.mjs $P $log/lot; page afoot klitsa-afoot.mjs $P $log/afoot; page hour hour-page.mjs --page=$P
 page crossing klitsa-crossing.mjs $P $log/crossing; page words-page words-page.mjs $P $log/words-page; page words-touch words-touch.mjs $P $log/words-touch; page tow tow.mjs $P $log/tow; page memory long-session.mjs --only=memory $P ;;
faults)
 # The copy sits beside this folder, so its checks find the same tools. It is made here and removed here.
 C=$PWD/../across-faults-$$; mkdir $C || exit 2; trap 'rm -rf "$C"' EXIT
 for f in *(N); do [[ $f == dist || $f == proof* ]] || cp -Rc $f $C/ 2>/dev/null || cp -R $f $C/; done; export NODE_PATH; cd $C
 run(){ bundle $1 && node checks/out/$1.cjs "${@:2}" }
 # 1. The hill road lifted 40 mm.
 cp station9/inlet.ts keep; python3 -I - <<'P' || exit 2
import re
s=open('station9/inlet.ts').read();m=re.search(r'export function hillHeight\(([^)]*)\)[^{]*\{',s);assert m
a=[x.split(':')[0].strip() for x in m.group(1).split(',')][0]
i=m.end();open('station9/inlet.ts','w').write(s[:m.start()]+s[m.start():i].replace('hillHeight','hillHeight0').replace('export ','')+s[i:]+'\nexport function hillHeight(...a:Parameters<typeof hillHeight0>){return hillHeight0(...a)+(a[0]>300&&a[0]<310?.04:0)}\n')
P
 red "road 40 mm up" run ground-pin; mv keep station9/inlet.ts
 # 2. An old storm beside a newer drive.
 red "stale weather save" run resume --only=storm --fault=storm
 # 3. She sails on a clock and not on green.
 cp station9/klitsa/berth.ts keep; perl -0pi -e 's/if\(g\.mode==="away"&&!this\.onRamps\(\)\.length\)this\.trip=homeward;/if(g.mode==="away"&&!this.onRamps().length||g.tick>200)this.trip=homeward;/' station9/klitsa/berth.ts
 cmp -s keep station9/klitsa/berth.ts && { print "NOT PLANTED  early departure"; bad=1 }; run inlet > /dev/null 2>&1
 red "early departure" run klitsa-early --landing; mv keep station9/klitsa/berth.ts
 # 4. One key let go a tick late.
 red "lost input" run trip missed fault ;;
*) print "node, page or faults"; exit 2 ;;
esac
exit $bad
