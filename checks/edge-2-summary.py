#!/usr/bin/env python3
import json, math, pathlib, sys
from collections import defaultdict

p = pathlib.Path(sys.argv[1])
def read(path):
    if not path.exists():
        return []
    # Keep only complete newline-terminated records in an in-flight checkpoint.
    return [json.loads(s) for s in path.read_bytes().splitlines(keepends=True) if s.endswith(b'\n')]
def stats(xs):
    if not xs:
        return None
    a=sorted(xs)
    q=lambda percentile: round(a[max(0, math.ceil(len(a)*percentile)-1)],3)
    return dict(n=len(a), min=q(0), p50=q(.50), p95=q(.95), p99=q(.99), max=q(1))
def summary():
    cold=defaultdict(list)
    coldrows=read(p/'cold.jsonl')+read(p/'cold-isolated.jsonl')
    same={r['seed']:r['first'] for r in coldrows if r['mode']=='driven'}
    for r in coldrows:
        if r['mode']=='driven-isolated':
            assert same[r['seed']]==r['first'], 'cold entrypoint changed native state'
        r['startupToReportMs']=r['importsReadyMs']+r['readyToReportMs']
        cold[r['mode']].append(r)
    cold={k:{field:stats([r[field] for r in rows if field in r]) for field in (
        'importsReadyMs','createMs','tickMs','snapshotMs','reportMs','reportWindowFillMs','readyToReportMs','startupToReportMs')} for k,rows in cold.items()}
    pulses=[]
    for phase,filename in [('early','pulse.jsonl'),('later','pulse-late.jsonl')]:
      for r in read(p/filename):
        pulses.append(dict(phase=phase,prewarm=r.get('prewarm',40),cpu=stats(r.get('cpu',[])),mode=r['mode'],rooms=r['rooms'],work=stats(r['work']),lateness=stats(r['late']),over50=r['over50'],
                           scheduleMisses=r['scheduleMisses'],deadlineMisses=r['deadlineMisses'],
                           gc=stats([v['ms'] for v in r['gc']]),gcCount=len(r['gc']),
                           gcMs=round(sum(v['ms'] for v in r['gc']),3),period=r['period']))
    capacity={}
    for phase,mode in sorted({(q['phase'],q['mode']) for q in pulses}):
        s=[q for q in pulses if q['phase']==phase and q['mode']==mode and q['work']['p99']<50]
        realtime=[q for q in s if q['work']['p99']<q['period']]
        capacity[phase+'/'+mode]=dict(at50ms=max((q['rooms'] for q in s),default=None),atNativePeriod=max((q['rooms'] for q in realtime),default=None))
    repeatable={}
    for mode in sorted({q['mode'] for q in pulses}):
        repeatable[mode]={}
        for key in ['at50ms','atNativePeriod']:
            cap=None
            for rooms in [1,4,8,16]:
                points=[r for r in pulses if r['mode']==mode and r['rooms']==rooms]
                if {r['phase'] for r in points}!={'early','later'}:
                    break
                if not all(r['work']['p99']<(50 if key=='at50ms' else r['period']) for r in points):
                    break
                cap=rooms
            repeatable[mode][key]=cap
    seeds={}
    for role,glob in [('dense','dense-*.ndjson'),('boundaryControl','control-*.ndjson')]:
        rows=[r for f in p.glob(glob) for r in read(f)]
        rr={r['seed']:r for r in rows}
        assert len(rr)==len(rows)
        assert all(14000<=k<14500 for k in rr)
        for r in rows:
            assert r['ticks']==19800 and r['boundaryHashCount']==331 and r['receiptCount']==331
            assert r['denseHashCount']==(19801 if role=='dense' else 331)
        seeds[role]={'n':len(rows),'ticks':sum(r['ticks'] for r in rows),
                     'baselineHashes':sum(r['denseHashCount'] for r in rows),
                     'candidateHashes':sum(r['boundaryHashCount'] for r in rows)}
        if rows:
            seeds[role]['runtimeMs']=stats([r['ms'] for r in rows])
        if role=='dense':
            dense=rr
        else:
            jointly=dense.keys()&rr.keys()
            for seed in jointly:
                assert all(dense[seed][field]==rr[seed][field] for field in ['digest','winner','receiptBytesSha','resultBytesSha'])
            seeds['crossCheck']={'denseToControlOverlap':len(jointly)}
    return dict(cold=cold,pulses=pulses,capacity=capacity,repeatable=repeatable,parity=seeds)
print(json.dumps(summary(),indent=2))
