"""Deduplicate checkpoint ledgers and report only paired seed/profile/lead rows."""
import gzip,json,statistics,sys
from collections import Counter,defaultdict
from pathlib import Path

def load(paths):
    rows={}
    for p in paths:
        op=gzip.open if p.endswith(".gz") else open
        with op(p,"rt") as f:
            for line in f:
                if not line.strip(): continue
                row=json.loads(line)
                k=(row["seed"],row["profile"],row["lead"],row["rule"],row["control"],row["blackout"])
                if k in rows:
                    a=rows[k];skip=("verified","transportDiagnostic")
                    assert {k:v for k,v in a.items() if k not in skip}=={k:v for k,v in row.items() if k not in skip},k
                    if (not a["verified"],a["transportDiagnostic"]) < (not row["verified"],row["transportDiagnostic"]): continue
                rows[k]=row
    return rows

def percentile(a,p):
    return sorted(a)[max(0,(len(a)*p+99)//100-1)] if a else None

def race_pairs(rows):
    controls={(x["seed"],x["lead"]):x for x in rows.values() if x["control"]}
    groups=defaultdict(list)
    for x in rows.values():
        if not x["control"]:
            groups[x["profile"],x["lead"],x["rule"],x["blackout"]].append((x,controls[x["seed"],x["lead"]]))
    return groups

def finished(a):
    return a["reason"]=="finish" and all(x["gate"]==11 for x in a["finish"])

def render(rows):
    print("| Profile | Lead | Rule | Full / attempted | Idle opportunities | Crew affected | Longest | Send→authority ms (p50 / p95) | Order changed | Winner changed | Max input gap ms | Gaps ≥2.5s | Median incoming |")
    print("|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for (p,l,r,b),pairs in sorted(race_pairs(rows).items()):
        full=[(a,c) for a,c in pairs if finished(a)]
        fair=[(a,c) for a,c in full if finished(c)]
        frames=sum(a["frames"] for a,_ in pairs)
        crew=[z for a,_ in pairs for z in a["seats"]]
        idles=sum(z["idles"] for z in crew)
        delays=[a["latency"] for a,_ in pairs if len(a["latency"])==2]
        latency=f"{statistics.median(a[0] for a in delays):.1f} / {statistics.median(a[1] for a in delays):.1f}" if delays else "n/a"
        changes=sum(a["order"]!=c["order"] for a,c in fair)
        winners=sum(a["order"][0]!=c["order"][0] for a,c in fair)
        print(f"| {p}{' (outage)' if b else ''} | {l} | {r} | {len(full)}/{len(pairs)} | {100*idles/(frames*8):.3f}% | {sum(z['idles']>0 for z in crew)}/{len(crew)} | {max(z['longest'] for z in crew)} | {latency} | {changes}/{len(fair)} | {winners}/{len(fair)} | {max(z['maxGap'] for z in crew):.0f} | {sum(z['maxGap']>=2500 for z in crew)} | {statistics.median(a['messages'] for a,_ in pairs):,.0f} |")
    print("\nSeat / machine harm: each value is worse/tied/better by rank against its paired zero-delay, zero-loss control (capped rows excluded).")
    for (p,l,r,b),pairs in sorted(race_pairs(rows).items()):
        if b: continue
        seat=defaultdict(Counter);machine=defaultdict(Counter);time=[]
        for arm,ctrl in pairs:
            if not (finished(arm) and finished(ctrl)):continue
            for i,x in enumerate(arm["finish"]):
                old=ctrl["order"].index(x["seat"])
                state="w" if old<i else "b" if old>i else "t"
                seat[x["seat"]][state]+=1;machine[x["type"]][state]+=1
                time.append((x["tick"]-ctrl["finish"][old]["tick"])/60)
        fmt=lambda m:", ".join(str(k)+":"+("/".join(str(c[x]) for x in "wtb")) for k,c in sorted(m.items()))
        if time:print(f"- {p}/{l}/{r}: seats {fmt(seat)}; machines {fmt(machine)}; finish delay median {statistics.median(time):+.2f}s, p95 {percentile(time,95):+.2f}s")
if __name__=="__main__": render(load(sys.argv[1:]))
