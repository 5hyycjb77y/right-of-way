#!/bin/zsh
# Run with zsh verify.sh. Each job acquires a single shared heavy slot.
set -euo pipefail
cd "${0:A:h}"
mkdir -p results
zsh heavy.sh zsh checks/verify.sh --separate-grade
zsh heavy.sh zsh checks/grade-all.sh
for check in avatar rt1b-worker-save map-source balance render-works works-drive works-modes works-yard works-dig works-chair works-lift works-pour works-trial arenas works-play works-watch rt3 rt4 rt2 worker-scope worker-save d15 d16 d17 d18 haul route-fit; do
 print "Checking $check"
 zsh heavy.sh zsh checks/run.sh "$check" > "results/verify-$check.txt"
done
print 'Legacy Beacon tape through the historical v3 dispatcher'
zsh heavy.sh zsh checks/run.sh replay results/legacy-chrome-18000.json.gz 18000 > results/rt4-legacy.txt
print 'Replaying the combined Works events'
zsh heavy.sh zsh checks/run.sh replay results/works-events.json.gz 900 > results/events-node.txt
for arena in works crossdock; do
 print "Replaying $arena"
 zsh heavy.sh zsh checks/run.sh replay "results/$arena-18000.json.gz" 18000 > "results/$arena-node.txt"
done
print 'All gameplay, model and save regressions passed.'
