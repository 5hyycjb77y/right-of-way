#!/usr/bin/env python3
"""Audit bounded sweep evidence; never claim an incomplete seed ledger is complete."""
import argparse
import collections
import gzip
import json
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument("evidence", type=Path)
p.add_argument("--allow-partial", action="store_true")
a = p.parse_args()

def rows(path):
    if not path.is_file():
        return []
    with (gzip.open(path, "rt") if path.suffix == ".gz" else path.open()) as source:
        return [json.loads(line) for line in source if line.strip()]

full = rows(a.evidence / "initial.jsonl")
host = rows(a.evidence / "host.jsonl")
sweep = []
for chunk in sorted((a.evidence / "sweep").glob("*.jsonl.gz")):
    chunkrows = rows(chunk)
    start = int(chunk.name.split(".")[0])
    assert sorted(row["seed"] for row in chunkrows) == list(range(start, start + 25)), chunk.name
    sweep += chunkrows
seen = {r["seed"] for r in sweep}
assert len(seen) == len(sweep), "duplicate sweep seed"
assert seen <= set(range(8000, 10000)), "out-of-scope sweep seed"
room_modes = ("gp-v1", "gp-v2", "gp-v3", "gp-toys", "rolling-v1", "rolling-v2", "rolling-toys")
full_modes = room_modes + ("classic", "driven", "xl-heat", "xl-royale")
assert all(r["kind"] == room_modes[(r["seed"] - 8000) % len(room_modes)] for r in sweep), "wrong assigned room case"
assert all(r.get("finish") == "bounded sample" and r.get("replayTicks") == 240
           for r in sweep if "failure" not in r), "invalid passing bounded row"
full_keys = {(r["seed"], r["kind"]) for r in full}
host_keys = {(r["seed"],r["map"],r["mode"],r.get("variant"),r["toys"]) for r in host}
assert len(full_keys) == len(full) and len(host_keys) == len(host), "duplicate case receipt"
if not a.allow_partial:
    assert len(seen) == 2000, "incomplete sweep"
    assert full_keys == {(seed, kind) for seed in range(8000, 8004) for kind in full_modes}, "incomplete full matrix"
    assert len(host) == 14, "incomplete host matrix"
out = {"samples": len(sweep), "full": len(full), "host": len(host), "sweepVersions": {}, "failures": [],
       "scope": "functional state receipts, not a claim about hash strength"}
for group, rr in (("full", full), ("sweep", sweep), ("host", host)):
    out[group+"Ticks"] = sum(r.get("ticks",0) for r in rr if "failure" not in r)
    out[group+"ReplayTicks"] = sum(r.get("replayTicks",0) for r in rr)
    out[group+"SuffixTicks"] = sum(r.get("suffixTicks",0) for r in rr)
    out["failures"] += [dict(group=group,**r) for r in rr if "failure" in r]
out["sweepVersions"] = dict(collections.Counter(r.get("version",r["kind"]) for r in sweep))
out["fullFinishes"] = dict(collections.Counter(r.get("finish","failed") for r in full))
out["fullTransfers"] = sum(r.get("transfers") or 0 for r in full)
out["sweepTransfers"] = sum(r.get("transfers") or 0 for r in sweep)
# Compare terminal receipt labels only inside the same version/lane and run scope.
# A repeated label alone is not evidence of a different state producing it.
out["equalTerminalReceiptsAcrossSeeds"] = []
for label, rr in (("full", full), ("sweep", sweep), ("host", host)):
    receipts = collections.defaultdict(set)
    for r in rr:
        if "receipt" in r:
            name = r.get("version",r.get("kind",(r.get("map"),r.get("mode"),r.get("variant"))))
            receipts[(str(name),r["receipt"])].add(r["seed"])
    out["equalTerminalReceiptsAcrossSeeds"] += [
        {"group": label, "kind": name, "seeds": sorted(seeds), "receipt": receipt}
        for (name,receipt), seeds in receipts.items() if len(seeds) > 1
    ]
print(json.dumps(out, indent=2))
