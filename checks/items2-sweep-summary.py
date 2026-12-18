#!/usr/bin/env python3
"""Reduce disjoint, native deterministic dip and tournament shards."""
import json, sys
from collections import Counter, defaultdict
from pathlib import Path

seeds=defaultdict(set)
groups=defaultdict(list)
for name in sys.argv[1:]:
    if name.endswith('.ndjson'):
        data=Path(name).read_bytes().splitlines(keepends=True)
        meta=json.loads(data[0])
        if 'policies' not in meta: data=[b'\n',*data]
        candidates=((row['policy'],row) for row in map(json.loads,(b for b in data[1:] if b.endswith(b'\n'))))
    else:
        meta=json.load(open(name))
        candidates=((meta['policy'],r) for r in meta['rows'])
    for policy,replay in candidates:
        key=policy,replay['bell']
        assert replay['seed'] not in seeds[key],(key,replay['seed'])
        seeds[key].add(replay['seed'])
        groups[key].append(replay)

out={}
examples={}
for key,rows in sorted(groups.items()):
    policy,bell=key
    tag=policy+('/bell' if bell else '/works')
    q=Counter(rows=len(rows))
    for mode in ['on','off']:
        scored=[r[mode] for r in rows if r[mode] is not None]
        if scored:
            wins=Counter(s['winner'] for s in scored)
            q[mode+'_n']=len(scored)
            q[mode+'_gate_leader']=sum(s['first'] for s in scored)
            q[mode+'_gate_last_podium']=sum(s['last'] for s in scored)
            for rig,wins_n in sorted(wins.items()):
                q[f'{mode}_{rig}_wins']=wins_n
    q['late_single_omissions']=sum(len(r['late']) for r in rows)
    q['late_any_changed']=sum(any(a['changed'] for a in r['late']) for r in rows)
    for row in rows:
        d=row['dip']
        if not d: continue
        q['trigger']+=1
        h,b,a=d['honest'],d['before'],d['after']
        if not h['done'] or not b['done'] or (a and not a['done']):
            q['incomplete_controls']+=1; continue
        q['completed_before']+=1
        if a:q['completed_after']+=1
        if any(x['beforePad'] and x['rank']>=5 for x in b['ranks']):q['dropped_before_pad']+=1
        if b.get('award'):q['dip_pickup']+=1
        if b.get('taken') and b['taken']['crew']!=d['probe']['i']:q['rival_took_pad_first']+=1
        if b.get('pickup') and b['pickup']['liveRank']>=5:q['picked_from_back_half']+=1
        hb=h.get('pickup'); bb=b.get('pickup')
        payout_flip=False
        if hb and bb:
            if hb['liveRank']<=4 and bb['liveRank']>=5:
                q['paired_rank_flip_at_pickup']+=1
                old,new=hb['after']-hb['before'],bb['after']-bb['before']
                if new>old:
                    q['extra_refill_at_rank_flip']+=1
                    payout_flip=True
        gain=b['place']<h['place']
        if gain:q['improves_vs_honest']+=1
        if b['place']>h['place']:q['worse_vs_honest']+=1
        if a and a['applied']==b['applied']:
            q['same_dose_after']+=1
            if gain and b['place']<a['place']:
                q['improves_vs_both']+=1
                if payout_flip:q['payout_flip_and_improves_vs_both']+=1
                for label in ('first_improves_both','podium_crossing'):
                    if label=='podium_crossing' and not b['place']<=3<h['place']:continue
                    mode='rank_flip_stock' if hb and bb and hb['liveRank']<=4<=bb['liveRank']-1 and bb['after']-bb['before']>hb['after']-hb['before'] else 'other'
                    examples.setdefault(tag+'/'+label+'/'+mode,{k:(v if k!='dip' else {k0:({k1:v1 for k1,v1 in v0.items() if k1!='ranks'} if isinstance(v0,dict) else v0) for k0,v0 in v.items()}) for k,v in row.items() if k in ('seed','bell','dip')})
    out[tag]=dict(sorted(q.items()))
print(json.dumps({'summary':out,'selectedWitnesses':examples},indent=2,sort_keys=True))
