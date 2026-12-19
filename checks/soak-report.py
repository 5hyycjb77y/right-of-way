#!/usr/bin/env python3
"""Reduce sealed JSONL records without rerunning or masking failures."""
import argparse, collections, gzip, json, pathlib
p=argparse.ArgumentParser()
p.add_argument("ledgers",nargs="+")
p.add_argument("--repros",type=pathlib.Path)
a=p.parse_args()
modes=collections.defaultdict(lambda:{
    "runs":0,"normal":0,"finished":0,"capped":0,"failed":0,"nativeTicks":0,
    "snapshotRuns":0,"snapshotTicks":0,"neverDivergedWithinWindow":0,"flipAfterFinish":0,
    "bits":collections.defaultdict(lambda:[0,0]),"seeds":[]})
seen=set()
for path in a.ledgers:
    with (gzip.open if path.endswith(".gz") else open)(path,"rt") as f:
        for l,line in enumerate(f,1):
            if not line.endswith("\n"): raise ValueError(f"Unsealed tail line in {path}:{l}")
            r=json.loads(line);key=(r["mode"],r["seed"])
            if key in seen:raise ValueError(f"Duplicate mode/seed {key}")
            seen.add(key)
            d=modes[r["mode"]];d["runs"]+=1;d["seeds"].append(r["seed"])
            if "failure" in r:
                d["failed"]+=1
                if a.repros:
                    a.repros.mkdir(parents=True,exist_ok=True)
                    f=a.repros/f"{r['mode']}-{r['seed']}.json"
                    f.write_text(json.dumps(r["repro"],sort_keys=True,separators=(",",":"))+"\n")
                    f.with_suffix(".failure.json").write_text(json.dumps({k:r[k] for k in ["mode","seed","failure","tick"]})+"\n")
                continue
            d["normal"]+=1;d["finished" if r["finished"] else "capped"]+=1
            d["nativeTicks"]+=r["ticks"]
            n=r["snapshotTicks"]
            if n:d["snapshotRuns"]+=1;d["snapshotTicks"]+=n
            d["bits"][r["bit"]][0]+=1
            if r["at"]>=r["ticks"]:d["flipAfterFinish"]+=1
            if r["sensitivity"] is None:d["neverDivergedWithinWindow"]+=1
            else:d["bits"][r["bit"]][1]+=1
for m in modes.values():
    m["seeds"].sort()
print(json.dumps(modes,sort_keys=True,indent=2))
