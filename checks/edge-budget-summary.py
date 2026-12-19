#!/usr/bin/env python3
"""Reduce a sampled campaign without treating per-round p95s as a global p95."""
import argparse, collections, json, statistics
ap = argparse.ArgumentParser()
ap.add_argument("suite")
a = ap.parse_args()
groups = collections.defaultdict(list)
for line in open(a.suite):
    r = json.loads(line)
    if r["mode"] != "warmup":
        groups[r["mode"]].append(r)

def median(xs):
    return round(statistics.median(xs), 6)

all_results={}
for mode, rows in groups.items():
    is_gp = mode.startswith("gp")
    ticks = [r["authoritativeTicks" if is_gp else "spentTicks"] for r in rows]
    cpu_ms = [r["stageUs"]/1000 for r in rows]
    cpu_ms_h = [r["stageUs"]/n*60*3600/1000 for r, n in zip(rows, ticks)]
    result={"n":len(rows), "ticks":ticks,"stageCpuMs":cpu_ms,"medianCpuMs":median(cpu_ms),
            "medianCpuMsPerSimHour":median(cpu_ms_h),"medianAverageCores":median([r/3600000 for r in cpu_ms_h]),
            "medianLoopCpuMs":median([r["loopUs"]/1000 for r in rows]),"startupCpuMs": [r["startupUs"]/1000 for r in rows]}
    for field in rows[0]["totals"]:
        items = [r["totals"][field] for r in rows]
        result[field]={"medianP50Us":median([r["p50Us"] for r in items]),"medianP95Us":median([r["p95Us"] for r in items]),
                       "maxUs":max(r["maxUs"] for r in items),"medianSumUs":median([r["sumUs"] for r in items])}
    all_results[mode]=result
print(json.dumps(all_results,indent=2))
