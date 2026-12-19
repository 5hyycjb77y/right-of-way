#!/usr/bin/env python3
"""Summarize the finite-search and matched Fast/Steady PAR-1 evidence."""
import argparse
import json
import statistics
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument("directory", type=Path)
a = p.parse_args()
D = a.directory
modes = ("works", "first-bell")
paces = ("steady", "fast")
types = ("flatbed", "tender", "broom", "reach", "telehandler")
median = statistics.median
sec = lambda t: f"{t / 60:.2f}"
pct = lambda n: f"{100 * n:.1f}%"
par = {}
fold = {}
for course in modes:
    rows = json.loads((D / f"{course}-par-table.json").read_text())
    data = json.loads((D / f"{course}-bots.json").read_text())
    assert len(rows) == 5 and len(data) == 1600
    keys = {(r["pace"], r["seed"], r["i"]) for r in data}
    assert keys == {(pace, seed, i) for pace in paces for seed in range(7000, 7100) for i in range(8)}
    for typ in types:
        row, = (x for x in rows if x["type"] == typ)
        assert row["winner"]["p"]["verified"] == 11
        assert len(row["controls"]) == 3
        par[course, typ] = row
        for pace in paces:
            rr = [x for x in data if x["type"] == typ and x["pace"] == pace]
            assert len(rr) == 160 and len({x["seed"] for x in rr}) == 100
            # Slot-adjust by offset for every entry, but First Bell's grid
            # path length still differs by slot. Report slot-0 independently.
            folks = [x for x in rr if x["slot"] == 0]
            assert folks
            rat = [x["ticks"] / row["winner"]["p"]["ticks"] for x in rr]
            slot0 = [x["ticks"] / row["winner"]["p"]["ticks"] for x in folks]
            legs = [[x["splits"][j] / row["winner"]["p"]["splits"][j] for x in rr] for j in range(3)]
            fold[course, typ, pace] = {
                "count": len(rr), "bestTicks": min(x["ticks"] for x in rr), "medianTicks": median(x["ticks"] for x in rr),
                "bestRatio": min(rat), "medianRatio": median(rat),
                "legBest": [min(v) for v in legs], "legMedian": [median(v) for v in legs],
                "slot0N": len(folks), "slot0Best": min(slot0), "slot0Median": median(slot0),
                "samplesFasterThanPar": sum(v < 1 for v in rat),
                "misses": sum(x["misses"] for x in rr),
            }

print("# PAR-1 · solo ghosts and native skill gap\n")
print("**Ran:** ten legal solo par ghosts, plus ten unchanged-format, full-field stock replays for their ghosts.")
print("**Sampled:** finite input search; Steady and Fast bot results across 100 matched seeds per course.")
print("**Design:** use the ghosts as beatable targets, not a physical speed limit or ranked-balance sign-off.\n")

print("## Par table (ran: simulation; sampled: search)")
print("| Course | Machine | Par s | L1 / L2 / L3 s | Stock best s | Tool toggles | Schedules tried | Tape digest |")
print("|---|---|---:|---|---:|---:|---:|---|")
for (course, typ), row in par.items():
    win = row["winner"]
    p = win["p"]
    print(f"| {course} | {typ} | {sec(p['ticks'])} | {' / '.join(map(sec, p['splits']))} | {sec(row['stockBestTicks'])} | {len(win['c']['pit'])} | {row['tries']} | `{row['tapeDigest']}` |")
print()
print("## Native bot skill (sampled)")
print("100 matched seeds 7000–7099 per course and pace, eight native runners per race: 400 races and 3,200 runner results. Each machine gives 160 entries per course/pace across all 100 seeds. Staggered starts and no items **or orders**. Time starts at the runner's own release tick; phase times include native contact penalties where applicable. Misses can still cost time. Leg 1 includes the start route, which differs by grid slot at First Bell. Slot-0 ratios are therefore shown separately (same grid line as the ghost).")
print()
print("| Course | Machine | Native | Best / median s | Best / median to par | L1 / L2 / L3 best | L1 / L2 / L3 median | Slot-0 median (n) | Faster than par |")
print("|---|---|---|---|---|---|---|---|---:|")
for (course, typ, pace), v in fold.items():
    print(f"| {course} | {typ} | {pace} | {sec(v['bestTicks'])} / {sec(v['medianTicks'])} | {pct(v['bestRatio'])} / {pct(v['medianRatio'])} | {' / '.join(map(pct,v['legBest']))} | {' / '.join(map(pct,v['legMedian']))} | {pct(v['slot0Median'])} ({v['slot0N']}) | {v['samplesFasterThanPar']} |")
print()
print("## What it says about balance")
for course in modes:
    times = {typ:par[course,typ]["winner"]["p"]["ticks"] for typ in types}
    lo=min(times,key=times.get);hi=max(times,key=times.get)
    print(f"- **{course}:** sampled machine ceiling spread {sec(times[hi]-times[lo])} s ({pct(times[hi]/times[lo]-1)} of the fastest), from {lo} to {hi}.")
    for pace in paces:
        rs={typ:fold[course,typ,pace] for typ in types}
        typ,j=max(((typ,j) for typ in types for j in range(3)),key=lambda k:rs[k[0]]["legMedian"][k[1]])
        gaps=[r["medianRatio"] for r in rs.values()]
        print(f"  - {pace.title()}: machine median-gap spread {100*(max(gaps)-min(gaps)):.1f} percentage points; slowest relative median leg is {typ} L{j+1} at {pct(rs[typ]['legMedian'][j])} of par.")
print("\nMachine ceiling and decision quality are not interchangeable. A useful descriptive baseline is the slower-machine par spread versus the larger/smaller pace gap above; this does not identify how much of the previous BAL win-share spread came from mechanics. That needs matched course, seat, rules and policy counterfactuals. Some native Fast runs may beat the sampled **human-control** par: Fast can draw a multiplier above 1.0, and travel/pit decisions are not identical. Par is not an impossibility bound.")
print()
print("## Method and rerun")
print("- **Ran:** exact public game pin `87b39cfd66757dbb9395ed23f8a67a5705bb502e` / tree `37e4acb1f9adb229f301cceba55c338646fb42d1`, read-only Moves `2b4b21b9`, Node `22.23.5`. The script uses the repository's native Race, input bits, pit inspection, course proofs and archived GP tape schema; no changes to simulator, rules, engine, hash or prior proofs.")
print("- **Sampled:** full pedal on admitted gate lines; all legal stock line chains and up to four candidate chains per allowed fixed attachment setup. The cheap geometry/speed estimate proposes candidates only. Each counted result goes through the real sim, rejects incomplete gates, penalties, swaps and unknown/non-Clear proofs; no order activations. Not a global optimizer over time-varying mechanics or other grid positions.")
print("- **Ran:** non-pilot runners parked beyond the cap in the search harness (normal native start gate, no race logic replacement). The final replay gate also removes the seven seats from the roster entirely and matches the pilot timeline and finish. Each winning pilot's whole event stream and finish exactly match a separate unmodified stock eight-seat race on four seeds; the released ghost itself is ordinary GP JSON with input history through native full-field completion. Staggered starts, items off, no signals are important to this match. On replay, check full event-array equality under the base and identical final fingerprint; the par is the pilot's finish, not the full tape length.")
print("- **Ran:** the First Bell pit schedule waits for the native 105-tick hold to clear before requesting one-shot toggles; each requested toggle is required to yield both adjust and inspected events. An earlier harness sent these too soon, and its outputs are not counted.")
print("- **Design/boundary:** this lane proves Node replay, not UI animation or phone import. Check out the exact tree, keep the existing sibling Moves layout, apply source.patch. Run from game root:")
print("\n```sh\nexport NODE_PATH=\"$PWD/../../moves-answer/node_modules\"\nmkdir -p checks/out\n\"$NODE_PATH/.bin/esbuild\" checks/par/run.ts --bundle --platform=node --format=cjs --outfile=checks/out/par.cjs\nnode checks/out/par.cjs replay both par\nnode checks/out/par.cjs search both checks/out/par-recomputed\nnode checks/out/par.cjs bots both checks/out/par-recomputed\npython3 checks/par/report.py checks/out/par-recomputed\n```")
print("\nThe archive includes the exact ghost copies and compressed candidate/native ledgers; compare tape digests and simulation outputs, not wall time.")
json_payload=[{"course":c,"type":t,"pace":v,**x} for (c,t,v),x in fold.items()]
(D/"par-native-summary.json").write_text(json.dumps(json_payload,indent=2)+"\n")
