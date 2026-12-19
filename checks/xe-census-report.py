"""Summarize measured files; a zero process exit alone does not imply parity."""
import argparse, json, re
from collections import defaultdict
from pathlib import Path
p=argparse.ArgumentParser(); p.add_argument("logdir",type=Path); p.add_argument("--json",action="store_true"); p.add_argument("--require-match",action="store_true"); a=p.parse_args()
def readfile(d,n):
    f=d/n
    return f.read_text(errors="replace") if f.is_file() else ""
def probes(d):
    for l in readfile(d,"probes.log").splitlines():
        if l.startswith("{"):
            return json.loads(l)
    return {}
def sweep(d):
    return dict(re.findall(r'^(\w+) sweep200k digest ([0-9a-f]+)$',readfile(d,"math-probe.log"),re.M))
ref = a.logdir/"node22.23.5"
bp=probes(ref).get("probes",{}); bs=sweep(ref)
if len(bp)!=11 or len(bs)!=10:
    raise SystemExit("Missing official Node 22.23.5 control results")
expected={
 "GP":r'^gp ticks 18158 mismatched 0 first -1 events match final match ms [0-9]+$',
 "ITEMS-1":r'^items ticks 16702 mismatched 0 first -1 events match final match ms [0-9]+$',
 "XL":r'^xl results 15/15 ticks 205840 mismatched 0 +ms [0-9]+$',
 "Royale":r'^royale seeds 64 hashes 21184 traces 37b449af41710888 winners 3d7202a0bf35d995$',
 "Driven":r'^driven seeds 64 hashes 21184 traces 0157136dd3b4dcf3 winners d964f480d4206ede$',
 "NET-2":r'^NET-2 takeover \+ handback matched 720 ticks 2bee5a008a2599cc33f1654ab77e73541aa57e549fd98b0eb944ec64059894eb$'}
files=dict(zip(expected,["gp","items","xl","royale","royale","net2"]))
rows=[]
for d in sorted(a.logdir.iterdir()):
    if not d.is_dir():continue
    k=d.name
    if not any((d/j).exists() for j in ["version.txt","unavailable"]):continue
    data=probes(d); native=sweep(d)
    exits=dict(l.split() for l in readfile(d,"exit.txt").splitlines() if l.strip())
    result={}
    for name,pat in expected.items():
        typ=files[name]
        if typ not in exits: result[name]="Not run"
        elif exits[typ]!="0":result[name]=f"Exit {exits[typ]}"
        elif re.search(pat,readfile(d,typ+".log"),re.M):result[name]="Match"
        else:result[name]="Different"
    rows.append(dict(runtime=k,arch="linux-x86_64",version=readfile(d,"version.txt").strip(),
        signature=data.get("signature"),roomProbeDiffs=[x for x in bp if data.get("probes",{}).get(x)!=bp[x]] if data else None,
        sweepDiffFunctions=[x for x in bs if native.get(x)!=bs[x]] if len(native)==10 else None,
        tapes=result,source=readfile(d,"source.url").strip() or None,
        archiveSHA256=readfile(d,"archive.sha256").strip() or None,
        binarySHA256=readfile(d,"exe.sha256").strip() or None,
        unavailable=readfile(d,"unavailable").strip() or None))
clusters=defaultdict(list)
for r in rows:
    if r["signature"]:clusters[r["signature"]].append(r["runtime"])
if a.require_match and (not rows or any(not r["signature"] or any(v!="Match" for v in r["tapes"].values()) for r in rows)):
    raise SystemExit("Missing tape evidence or nonmatching tape in the measured roster")
if a.json:
    print(json.dumps(dict(rows=rows,observedSignatureClusters=clusters),indent=2)); raise SystemExit
print("| Runtime (Linux x86‑64) | Signature | Room words different vs Node | Sweep functions different | GP | ITEMS‑1 | XL | Royale | Driven | NET‑2 |\n|---|---|---|---|---|---|---|---|---|---|")
def fmt(x):return ", ".join(x) if x else "None" if x is not None else "Not measured"
for r in rows:
    print("| "+" | ".join([r["runtime"],r["signature"] or "—",fmt(r["roomProbeDiffs"]),fmt(r["sweepDiffFunctions"]),*r["tapes"].values()])+" |")
