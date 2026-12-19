#!/usr/bin/env python3
"""Reduce native NET-2 check ledgers; do not convert a capped room to a finish."""
from collections import defaultdict
from pathlib import Path
import argparse,gzip,json,statistics as st

def lines(f):
    op=gzip.open if str(f).endswith(".gz") else open
    with op(f,"rt") as h:
        yield from (json.loads(l) for l in h if l.endswith("\n"))

parser=argparse.ArgumentParser()
parser.add_argument("run",type=Path)
parser.add_argument("--prior",type=Path)
parser.add_argument("--complete",action="store_true")
a=parser.parse_args()
names=("wifi","home","lte","poor","cross","mixed")
cases=("phone","switch","drop")
rows={k:[r for f in sorted(a.run.glob(k+"-*.ndjson*")) if str(f).endswith((".ndjson",".ndjson.gz")) for r in lines(f)] for k in ("wan","phone","threshold","strict")}
wan,phone,threshold,strict=(rows[k] for k in ("wan","phone","threshold","strict"))
if a.complete:
    assert len(wan)==1050, len(wan)
    assert len(phone)==324, len(phone)
    assert len(threshold)==204, len(threshold)
    assert len({(r["seed"],r["p"],r["lead"],r["incident"],r["clean"]) for r in phone})==324
    assert len({(r["seed"],r["p"],r["threshold"],r["incident"],r["clean"]) for r in threshold})==204
    assert len(strict)==7
    assert all(r["reason"] in {"finish","missing hash report"} for r in wan+phone+threshold+strict)
clean={(r["seed"],r["lead"]):r for r in wan if r["clean"]}
assert len(clean)==sum(r["clean"] for r in wan)
baseline={(r["seed"],r["lead"],r["p"]):r for r in wan if not r["clean"]}
assert len(baseline)+len(clean)==len(wan)
if a.complete:
    assert set(baseline)=={(s,l,p) for s in range(5308,5358) for l in (2,3,4) for p in names}
old={}
if a.prior:
    for f in sorted(a.prior.glob("matrix*.jsonl")):
        for r in lines(f):
            if r["control"] or r["rule"]!="idle":continue
            key=(r["seed"],r["lead"],r["profile"])
            assert key not in old
            old[key]=r

def med(a): return str(round(st.median(a),3)) if a else "n/a"
def wins(rs,against):
    paired=[(r,against(r)) for r in rs]
    paired=[(r,b) for r,b in paired if r["finished"]==8 and b is not None and b["finished"]==8]
    return (
        str(sum(r["order"][0]!=b["order"][0] for r,b in paired))+"/"+str(len(paired)),
        str(sum(r["order"]!=b["order"] for r,b in paired))+"/"+str(len(paired)))
def leadrow(l,p,rs):
    w2,o2=wins(rs,lambda r:clean.get((r["seed"],l)))
    oldpairs=[(r,old.get((r["seed"],l,p))) for r in rs]
    ob=[b for _,b in oldpairs if b]
    oldfull=sum(sum(g["gate"]==b["gates"] and g["tick"]>0 for g in b["finish"])==8 for b in ob)
    pct=[100*sum(r["away"])/(r["frames"]*24) for r in rs if r["frames"]]
    lat=[r["latency"] for r in rs if r["latency"]]
    aw=[sum(r["away"])/60 for r in rs]
    b50=med([r["appIn"]/20+8+r["resumes"] for r in rs])
    return " | ".join(map(str,[l,p,f'{sum(r["finished"]==8 for r in rs)}/{len(rs)}',
        f'{oldfull}/{len(ob)}' if ob else "n/a",sum(r["assisted"] for r in rs),
        med(aw),med(pct),med([v[0] for v in lat])+" / "+med([v[1] for v in lat]),w2,o2,
        med([r["appIn"] for r in rs]),b50]))

def table_header(fields):
    print("| "+" | ".join(fields)+" |")
    print("| "+" | ".join("---" for _ in fields)+" |")

print("## Main matrix · matched baseline")
print()
print(f"**Ran (synthetic):** {len(baseline)} treatment races and {len(clean)} clean controls on NET-2; control and prior NET-1 comparisons use the same seed and lead.")
print()
table_header(["Lead", "Profile", "V2 finished/ran", "V1 finished/ran", "Assisted (count)", "Median total bot s", "Median bot seat-time %", "Accepted p50/p95 ms¹", "Winner Δ²", "Order Δ²", "Median inbound app", "Estimated billed request eq.³"])
for l in (2,3,4):
    for p in names:
        rs=[r for r in baseline.values() if r["lead"]==l and r["p"]==p]
        if rs:print("| "+leadrow(l,p,rs)+" |")
print()
print("¹ Medians of per-race p50/p95 among accepted, post-countdown bundles; excludes idles and rejected/late messages. ² Both treatment and paired no-impairment control had all eight finish; complete order compared, not just winner. ³ Inbound application events / 20, plus 8 initial and 1 per modeled resume upgrade; excludes retries outside model, Worker→DO setup, SQLite storage, and duration charges.")
print()
print("### Per-seat native takeover time")
print()
table_header(["Lead","Profile","Mean bot seconds/seat (0 through 7)","Max bot s for any one seat"])
for l in (2,3,4):
    for p in names:
        rs=[r for r in baseline.values() if r["lead"]==l and r["p"]==p]
        if rs:print(f'| {l} | {p} | '+", ".join(str(round(st.mean(r["away"][i]/60 for r in rs),2)) for i in range(8))+f' | {max(max(r["away"])/60 for r in rs):.2f} |')
print()
print("### App ingress and handback traffic (medians)")
print()
table_header(["Lead","Profile","Timely admitted","Late input","Input frames in","Hash reports in","Native transfer events","Resume attempts/successes","Catch-up frames/KiB"])
for l in (2,3,4):
    for p in names:
        rs=[r for r in baseline.values() if r["lead"]==l and r["p"]==p]
        if not rs:continue
        h=[l,p]+[med([r[k] for r in rs]) for k in ("accepted","late","inputs","reports","transfers")]
        h+=[" / ".join(med([r[k] for r in rs]) for k in ("resumes","returns")),
            med([r["catchFrames"] for r in rs])+" / "+med([r["catchBytes"]/1024 for r in rs])]
        print("| "+" | ".join(map(str,h))+" |")
print()
print("## Phone lifecycle · seeded incidents")
print()
if phone:
    table_header(["Lead","Profile","Incident","Finished/ran","Assisted","Authenticated returns","Refused","Median target bot s","Winner Δ vs no incident²","Full order Δ vs no incident²","Median catchups/frames/KiB","Median inputs/reports/resumes"])
    control={(r["seed"],r["lead"],r["p"]):r for r in phone if not r["clean"] and r["incident"]=="none"}
    for l in (2,3,4):
        for p in ("poor","mixed"):
            for e in cases:
                rs=[r for r in phone if r["lead"]==l and r["p"]==p and r["incident"]==e]
                if not rs:continue
                w,o=wins(rs,lambda r:control.get((r["seed"],l,p)))
                fields=[l,p,e,f'{sum(r["finished"]==8 for r in rs)}/{len(rs)}',sum(r["assisted"] for r in rs),
                        sum(r["returns"] for r in rs),sum(r["refused"] for r in rs),med([r["away"][r["seat"]]/60 for r in rs]),
                        w,o," / ".join([med([r["returns"] for r in rs]),med([r["catchFrames"] for r in rs]),med([r["catchBytes"]/1024 for r in rs])]),
                        " / ".join(med([r[k] for r in rs]) for k in ("inputs","reports","resumes"))]
                print("| "+" | ".join(map(str,fields))+" |")
else:
    print("Not sealed yet.")
print()
print("## Nominal silence timeout · lead 3")
print()
table_header(["Timeout ms","Profile","Incident","Finished/ran","Assisted","Finished unassisted","Missing-report stops","Median total bot s","Refused resumes"])
for t in (1000,1500,2500,4000):
    for p in ("poor","mixed"):
        for e in ("none","switch"):
            rs=[r for r in threshold if r["threshold"]==t and r["p"]==p and r["incident"]==e and not r["clean"]]
            if not rs:continue
            fields=[t,p,e,f'{sum(r["finished"]==8 for r in rs)}/{len(rs)}',sum(r["assisted"] for r in rs),
                    sum(r["finished"]==8 and not r["assisted"] for r in rs),sum(r["reason"]=="missing hash report" for r in rs),
                    med([sum(r["away"])/60 for r in rs]),sum(r["refused"] for r in rs)]
            print("| "+" | ".join(map(str,fields))+" |")
print()
print("## Strict eight-client cross-check")
print()
table_header(["Lead","Profile","Incident","Clean","Finished","Transfers","Native replay","Same bulk tape and end state"])
for r in strict:
    k=(r["seed"],r["lead"],r["p"])
    if r["incident"]=="none":
        b=clean.get(k[:2]) if r["clean"] else baseline.get(k)
    else:
        b=next((a for a in phone if (a["seed"],a["lead"],a["p"])==k and a["incident"]==r["incident"] and not a["clean"]),None)
    assert r["strict"]
    same="not yet sealed" if b is None else str(r["tape"]==b["tape"] and r["final"]==b["final"])
    fields=[r["lead"],r["p"],r["incident"],r["clean"],r["finished"],r["transfers"],"yes",same]
    print("| "+" | ".join(map(str,fields))+" |")
