#!/usr/bin/env python3
"""Reduce paired BAL-6 races; refuse incomplete or mismatched ledgers."""
from collections import Counter
import gzip
import json
import math
import random
from statistics import NormalDist, mean, median, quantiles
import sys

LABELS = ("bal4","bal5")
MODES = ((course,items) for course in ("works","bell") for items in (False,True))
SEEDS = list(range(5000,5400))
REPS = 10000
ALPHA = 0.05
HISTORICAL = {("works",False):("telehandler",25/80),("bell",False):("broom",26/80)}

def read(path):
    with (gzip.open if path.endswith(".gz") else open)(path,"rt") as f:
        for line in f:
            yield json.loads(line)

def interval(values):
    return tuple(round(v,6) for v in quantiles(values,n=40,method="inclusive")[::38])

def bootstrap_share(a):
    return {"interval":interval(a),"median":median(a),"above_30":sum(v>.30 for v in a)/len(a),"below_18":sum(v<.18 for v in a)/len(a)}

def wilson(k,n,z):
    p=k/n
    denom=1+z*z/n
    midpoint=(p+z*z/(2*n))/denom
    radius=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/denom
    return [round(max(0,midpoint-radius),6),round(min(1,midpoint+radius),6)]

rows={}
for path in sys.argv[1:]:
    for r in read(path):
        key=(r["label"],r["course"],r["items"],r["seed"])
        if key in rows: raise ValueError(f"duplicate {key}")
        if r["finished"]!=8 or not r["winner"]: raise ValueError(f"incomplete {key}")
        rows[key]=r
expected={(v,c,i,s) for c in ("works","bell") for i in (False,True) for s in SEEDS for v in LABELS}
if set(rows)!=expected:
    raise ValueError(f"need exactly {len(expected)} results; missing {len(expected-set(rows))}, extra {len(set(rows)-expected)}")
rigs=sorted({r["winner"] for r in rows.values()}|{"flatbed","broom","reach","tender","telehandler"})
rng=random.Random(5062026)
# Resample seeds with replacement, with the same draws for both candidates and all arms.
small=[rng.choices(range(len(SEEDS)),k=80) for _ in range(REPS)]
z=NormalDist().inv_cdf(1-ALPHA/(2*4*len(rigs)))
out={
    "method":{"bootstrap_replicates":REPS,"n_per_replicate":80,"interval":"percentile central 95%, marginal",
              "seed_sample":"replacement; identical draw indexes in all arms/candidates",
              "simultaneous_test":"Wilson with Bonferroni over all four arms × five rigs, two-sided 95% family",
              "inference":"Prespecified seed conditions only; not live-player balance or proof of no effect"},
    "recommendation":{
        "design_single_arm_margin_half_width_3pp_worst_case": math.ceil(1.96**2*0.25/0.03**2),
        "design_all_arms_margin_half_width_3pp_worst_case": math.ceil(z*z*0.25/0.03**2),
        "gate":"pass only if every prespecified required interval is inside its band; fail only if an interval is wholly outside; otherwise inconclusive. With a 30% upper limit, an exact boundary estimate never yields a confident pass.",
    },
    "arms":{}
}
for course,items in MODES:
    a,b=[[rows[v,course,items,s] for s in SEEDS] for v in LABELS]
    indexed=[[r["winner"] for r in v] for v in (a,b)]
    raw=[Counter(v) for v in indexed]
    boot={v:{rig:[] for rig in rigs} for v in (*LABELS,"delta")}
    for picked in small:
        counts=[Counter(seq[i] for i in picked) for seq in indexed]
        for rig in rigs:
            for label,cnt in zip(LABELS,counts): boot[label][rig].append(cnt[rig]/80)
            boot["delta"][rig].append((counts[1][rig]-counts[0][rig])/80)
    pct={}
    for rig in rigs:
        flips=Counter((r["winner"] == rig,s["winner"] == rig) for r,s in zip(a,b))
        pct[rig]={
            "bal4":{"wins":raw[0][rig],"share":raw[0][rig]/400,"n80_interval":interval(boot["bal4"][rig]),"n80_distribution":bootstrap_share(boot["bal4"][rig])},
            "bal5":{"wins":raw[1][rig],"share":raw[1][rig]/400,"n80_interval":interval(boot["bal5"][rig]),"n80_distribution":bootstrap_share(boot["bal5"][rig]),"family_interval":wilson(raw[1][rig],400,z)},
            "bal5_minus_bal4":{"share":(raw[1][rig]-raw[0][rig])/400,"n80_interval":interval(boot["delta"][rig]),
                              "wins_gained":flips[False,True],"wins_lost":flips[True,False]},
        }
    reach=[]
    clean=[]
    bypass=[]
    route_switches=0
    for r,s in zip(a,b):
        left={x["crew"]:x for x in r["reach"]}
        right={x["crew"]:x for x in s["reach"]}
        if set(left)!=set(right): raise ValueError(("unpaired reach crews",r["seed"]))
        for k,x in left.items():
            y=right[k]
            if x["slot"]!=y["slot"]: raise ValueError(("unpaired reach slot",r["seed"],k))
            reach.append(x["finish"]-y["finish"])
            if x["forkStart"] and y["forkStart"] and x["forkFinish"] is not None and y["forkFinish"] is not None:
                route_switches+=x["forkStart"][0]!=y["forkStart"][0]
                if x["forkStart"][:1]+x["forkStart"][2:]==y["forkStart"][:1]+y["forkStart"][2:]:
                    savings=(x["forkFinish"]-x["forkStart"][1])-(y["forkFinish"]-y["forkStart"][1])
                    clean.append(savings)
                    if x["forkStart"][0]==1: bypass.append(savings)
    rec={"machines":pct,"paired_reach":{
        "crew_pairs":len(reach),"whole_race_saved_ticks_median":median(reach) if reach else None,
        "whole_race_pairs_faster_equal_slower": [sum(v>0 for v in reach),sum(v==0 for v in reach),sum(v<0 for v in reach)],
        "fork_route_switches":route_switches,
        "same_bypass_and_entry_speed_pairs":len(bypass),"bypass_saved_ticks_median":median(bypass) if bypass else None,
        "same_fork_lane_and_entry_speed_pairs":len(clean),"fork_saved_ticks_median":median(clean) if clean else None,
        "note":"whole-race effects include downstream game interactions; equal lane and entry speed is not equality of every race condition"}}
    if (course,items) in HISTORICAL:
        rig,old=HISTORICAL[course,items]
        lo,hi=pct[rig]["bal5"]["n80_interval"]
        rec["historical_miss"]={"rig":rig,"historical_share":old,"inside_new_n80_range":lo<=old<=hi,
                                "current_interval_exceeds_30_percent":pct[rig]["bal5"]["family_interval"][0]>0.30}
    out["arms"][f'{course}-{"on" if items else "off"}']=rec
print(json.dumps(out,indent=2))
