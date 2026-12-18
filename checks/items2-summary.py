#!/usr/bin/env python3
"""Recount two disjoint exact matches per held seed, no external packages."""
import collections
import json
import statistics
import sys

def divide(a,b):
    return a/b if b else None

def describe(rows, mode):
    def count(f):
        return sum(f(r[mode]) for r in rows)
    n=len(rows)
    rigs=['flatbed','tender','broom','reach','telehandler']
    wins=collections.Counter(row[mode]['winner'] for row in rows)
    if n:
        assert set(wins)<=set(rigs)
    leaders=count(lambda x:x['first'])
    return {
        'races':n, 'wins':{m:wins[m] for m in rigs}, 'winShares':{m:divide(wins[m],n) for m in rigs},
        'failsRigShare':([m for m in rigs if not .08<=wins[m]/n<=.30] if n else None),
        'gateOneLeaderWins':leaders, 'gateOneLeaderShare':divide(leaders,n),
        'gateOneLastPodiums':count(lambda x:x['last']),
        'meanItems':{m:divide(count(lambda x:x['counts'][m]),n) for m in ['tag','wall','reload','sweep','refusal']},
        'medianWinnerS':statistics.median(r[mode]['flag']/60 for r in rows) if n else None }

def summarize(rows):
    n=len(rows)
    attempted=sum(len(x['late']) for x in rows)
    altered=sum(any(r[1] for r in x['late']) for x in rows)
    named=sum(x['on']['crew']!=x['off']['crew'] for x in rows)
    rig=sum(x['on']['winner']!=x['off']['winner'] for x in rows)
    return {'on':describe(rows,'on'),'off':describe(rows,'off'),
        'pairedNamedWinnerChanges':named,'pairedRigWinnerChanges':rig,'pairedNamedWinnerChangeRate':divide(named,n),
        'lateSingleOmissionAttempts':attempted,
        'lateSingleOmissionsChanged':sum(r[1] for x in rows for r in x['late']),
        'racesWithAnyChangedLateOmission':altered,'lateRaceSensitivityRate':divide(altered,n),
        'lateSeeds':[x['seed'] for x in rows if any(r[1] for r in x['late'])]}

if __name__=='__main__':
    rows=[]
    for f in sys.argv[1:]:
        with open(f) as source: rows.extend(json.loads(x) for x in source if x.endswith('\n'))
    rows.sort(key=lambda x:x['seed'])
    seeds=[x['seed'] for x in rows]
    if len(seeds)!=len(set(seeds)) or set(seeds)-set(range(1000,1160)):
        raise ValueError('not exact disjoint held keys')
    for r in rows:
        if r['policy']!='last-gate' or r['bell']!=bool(r['seed']%2) or any(x not in r or r[x] is None for x in ('on','off','late')):
            raise ValueError('mixed policy/keys/omissions')
    result={'completed':len(rows),'expected':160,'complete':seeds==list(range(1000,1160)),'pooled':summarize(rows),
        'works':summarize([r for r in rows if not r['bell']]),'firstBell':summarize([r for r in rows if r['bell']])}
    print(json.dumps(result,indent=2,sort_keys=True))
