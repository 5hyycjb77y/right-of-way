"""Apply the supplied Muse errata to the three enclosed source tables."""
from pathlib import Path
from copy import deepcopy
import json,re
base=Path(__file__).resolve().parents[1]
dest=base/'sources'
dest.mkdir(exist_ok=True)
for name in ("true-stats","works-rules","safety-zones"):
    rows=json.loads((base.parents[1]/"astra-big3-add2"/(name+".json")).read_text())
    n=0
    for row in rows:
        if re.search(r'hsehub|weathergauges|legalclarity|hazview|drivewithcare',str(row['source']),re.I):
            row['basis']='sourced (secondary)'
            n+=1
    if name=='works-rules':
        row=rows[17]
        assert row['value']=='5 ft / 2 ft'
        extra=deepcopy(row)
        row.update(rule='Protective system threshold',value=5)
        extra.update(rule='Spoil set-back',value=2)
        extra['source'].update(title='OSHA 29 CFR 1926.651(j)(2)',
            url='https://www.osha.gov/laws-regs/regulations/standardnumber/1926/1926.651')
        rows.insert(18,extra)
    (dest/(name+".json")).write_text(json.dumps(rows,ensure_ascii=False,indent=2)+"\n")
    print(name,len(rows),'entries,',n,'labelled sourced (secondary)')
