#!/usr/bin/env python3
"""Summarize immutable replay-link evidence from plain or gzip JSON Lines."""
import argparse
import gzip
import json
import statistics
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument("archive", type=Path)
p.add_argument("cohorts", type=Path, nargs="*")
opts = p.parse_args()

def scan(path):
    op = gzip.open if path.suffix == ".gz" else open
    with op(path, "rt", encoding="utf-8") as f:
        return [json.loads(row) for row in f if row.strip()]

def band(rows, key):
    seq = [r[key] for r in rows]
    return [min(seq), statistics.median(seq), max(seq)]

def summary(rows):
    assert rows
    return {
        "n": len(rows), "fits_n": sum(r["fits"] for r in rows),
        "raw_min_median_max": band(rows, "raw"),
        "wire_min_median_max": band(rows, "wire"),
        "fragment_min_median_max": band(rows, "fragment"),
        "observed_ticks_or_steps": sum(r["ticks"] for r in rows),
    }

grouped = {}
for r in scan(opts.archive):
    k = "Room GP" if r["name"].startswith("Room") else "Desk" if "Desk" in r["name"] else r["name"]
    grouped.setdefault(k, []).append(r)
out = {"archives": {k: summary(v) for k, v in grouped.items()}, "cohorts": {}}
for path in opts.cohorts:
    rows = scan(path)
    if not rows:
        continue
    kind = rows[0]["cohort"]
    assert kind not in out["cohorts"]
    seeds = [r["seed"] for r in rows]
    assert seeds == list(range(seeds[0], seeds[0] + len(seeds)))
    assert all(r["cohort"] == kind for r in rows)
    out["cohorts"][kind] = {
        **summary(rows), "first_seed": seeds[0], "last_seed": seeds[-1],
        "sum_case_seconds": round(sum(r["seconds"] for r in rows), 3),
        "median_case_seconds": statistics.median(r["seconds"] for r in rows),
        "play": rows[0]["play"],
    }
print(json.dumps(out, indent=2, sort_keys=True))
