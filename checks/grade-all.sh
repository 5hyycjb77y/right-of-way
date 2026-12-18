#!/bin/zsh
set -euo pipefail
cd "${0:A:h}/.."
print 'Original and adapted match grades'
zsh checks/run.sh script-grade scripts/match1-row-fallback.json scripts/match2-works-adaptation.json scripts/match3-blackout-adaptation.json match1.json match2.json match3.json | python3 -c 'import sys,json; rows=[json.loads(s) for s in sys.stdin];assert len(rows)==7;print(json.dumps(rows,indent=2))' > results/script-grade.json
python3 -I checks/grade-table.py > results/grades.md
