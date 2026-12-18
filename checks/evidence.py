"""Validate the local v0.4 evidence set and summarize the measured gates."""
import gzip,hashlib,json,re
from pathlib import Path
from statistics import median
root=Path(__file__).resolve().parents[1]
def read(file): return (root/file).read_text()
def report(file):return json.loads(read("results/"+file))
def actual(file):return hashlib.sha256((root/file).read_bytes()).hexdigest()
def linkcheck(file):
    for link in re.findall(r'\]\(([^)]+)\)',read(file)):
        if "://" in link or link.startswith("#"):continue
        path=(root/file).parent/link.split("#")[0]
        assert path.is_file() and path.stat().st_size>0,link
html="Right-of-Way.html"
integrity=report("source-integrity.json")
for key,value in integrity["unchanged"].items():assert actual(key)==value,key
assert (integrity["v3"]["count"],integrity["works"]["count"])==(240,125)
assert "All gameplay, model and save regressions passed." in read("results/verify.txt")
assert "The Works checks completed" in read("results/w2a-w2b-regressions.txt")
print("Engine",integrity["engine"],"· D11, director and three original scripts unchanged.")
print("Offline HTML",actual(html),(root/html).stat().st_size,"bytes")
frames=report("frames.json")
assert not frames["failures"] and frames["build"]==actual(html)
assert len(frames["all"])==25
assert frames["all"]["works-lobby"]["skinnedCrews"]==8
assert report("integrated-first-crew.json")["over4ms"]==1
assert json.loads(read("results/garage-shed.txt"))["crewDoorRoll"]==dict(state="clear",travelled=1)
assert "garage-walk passed" in read("results/garage-walk.txt")
assert "All 26 A3 route records match" in read("results/add7-a3-compare.log")
assert "chair fit: PASS" in read("results/verify-avatar.txt")
assert "byteIdenticalResave" in read("results/verify-rt1b-worker-save.txt")
for mapid,key in [("crossdock","crossdock-endurance"),("works","endurance")]:
    saved=json.loads(gzip.decompress((root/"results"/(mapid+"-18000.json.gz")).read_bytes()))
    verified=read("results/"+mapid+"-node.txt")
    assert saved["format"]=="right-of-way/4" and saved["map"]==mapid and len(saved["roster"])==8
    assert saved["options"]["botRules"]=="bots/2" and "physics" not in saved["options"]
    if saved.get("worker"):
        assert saved.get("workerSchema")=="trap-recheck/1"
        assert 0<len(saved["worker"])<=256 and all(len(r["geometryDigest"])==64 for r in saved["worker"])
    else:
        assert "workerSchema" not in saved
    assert len(saved["inputs"])==18000 and len(saved["hashes"])==60
    assert [h["tick"] for h in saved["hashes"]]==list(range(300,18001,300))
    assert all(h["map"]==mapid and h["mapSha"]==saved["mapSha"] for h in saved["hashes"])
    assert saved["hashes"][-1]==saved["final"]==frames["all"][key]["final"]
    assert all(saved["final"][k] in verified for k in ["sha","mapSha","continuation"])
    print(mapid,len(saved["events"]),"ordered entries ·",saved["final"]["continuation"])
assert frames["all"]["endurance"]["final"]["mapSha"]!=frames["all"]["crossdock-endurance"]["final"]["mapSha"]
assert integrity["tag"]["after"]==actual("modes/tag.ts") and integrity["tag"]["before"]!=integrity["tag"]["after"]
assert sorted(p.name for p in (root/"changes").glob("*.diff"))==["RT1-bounds.diff","RT2.diff","RT3.diff","RT4.01.diff","RT5.diff"]
rt=frames["all"]["rt3-director"]
assert rt["duplicateLeaves"]==0 and rt["projectedLeaves"]==16 and "Auto" in rt["director"]
assert "7bf34db5" in read("results/rt4-legacy.txt") and "2818 events" in read("results/rt4-legacy.txt")
ev=frames["all"]["works-events"]
assert (ev["stages"],ev["transfer"],ev["pick"],ev["forge"])==(["cut","boxed","open"],"delivered","landed",1)
assert ev["final"]["continuation"] in read("results/events-node.txt")
assert (root/"results/verify-worker-save.txt").stat().st_size>0
assert set(report("verify-route-fit.txt")["clearByRig"].values())=={84}
rows=report("haul-civil.json")["rows"]
assert len(rows)==12 and all(r["terrainStatus"]=="PASS" and abs(r["peakGradePct"]-10)<1e-6 for r in rows[:10])
assert [r["terrainStatus"] for r in rows[10:]]==["CONFLICT","NOT_EVALUATED"]
times=report("event-times.json")["measured"]
assert times["ticks"]==len(times["allTickMs"])==900 and times["workerCalls"]==0
assert [p["stage"] for p in times["preparations"]]==["cut","boxed","open"]
for w in times["windows"]:
    observed=times["allTickMs"][w["start"]:w["endExclusive"]]
    assert max(observed)==w["maxMs"] and sum(t>4 for t in observed)==w["over4ms"]
    print("Live events",w["event"],"worst ms",round(w["maxMs"],3),"over 4 ms",w["over4ms"])
for tier in ["standard","constrained"]:
    for version,name in [("v3-frames.json","v3-"),("frames.json","works-")]:
        values=report(version)["all"][name+tier]
        assert len(values)==3
        print(name+tier,"median / p95 / worst ms",*[round(x,3) for x in
            (median(v["medianFrameMs"] for v in values),median(v["p95FrameMs"] for v in values),max(v["maxFrameMs"] for v in values))])
d=report("integrated.json")
assert d["run"]=="measurement" and d["crews"]==8 and d["moved"]==[3600]*8
assert sorted(s["accepted"] for s in d["stats"]["perRig"].values())==[0,0]+[600]*6
assert len(d["allTickMs"])==3600 and d["maxMs"]==max(d["allTickMs"])<=4 and not d["slow"]
assert d["checkpoints"]==12 and d["metrics"]["received"]==67200
print("Integrated game median / p95 / worst ms",*[round(d[k],4) for k in ("medianMs","p95Ms","maxMs")])
chair=report("works-chair.json")
assert chair["status"]=="passed" and chair["gateRoutes"]["directedTrips"]==84
assert chair["chair"]["speedMmPerSecond"]==chair["chair"]["walkerSpeedMmPerSecond"]==1800
assert not chair["gateRoutes"]["chairRoutesNotEquivalent"] and not chair["failures"]
print("Chair routes",chair["gateRoutes"]["directedTrips"],"· no walker-only gate pair.")
clip=report("clip.json")
assert [s["codec_type"] for s in clip["streams"]]==["video"]
assert 30<=float(clip["format"]["duration"])<=60
assert int(clip["format"]["size"])==(root/"results/Works-watch.mp4").stat().st_size<10_000_000
print("Silent clip",clip["format"]["duration"],"s",clip["format"]["size"],"bytes")
# Recount from actual game outcomes. Draws do not count as outright wins.
for arena in ("works","crossdock"):
    game=report("tournament-"+arena+".json")
    result=next(x for x in game["results"] if x["map"]==arena)
    pairs=result["pairResults"]
    assert len(pairs)==len({p['pair'] for p in pairs})==10
    assert result["races"]==40 and result["tickLimit"]==18000
    wins={rig:0 for rig in result["perRig"]}
    assert len(wins)==5
    for pair in pairs:
        rows=pair["rows"]
        assert len(rows)==4 and len({r["seed"] for r in rows})==2
        assert len({(r["seed"],r["swap"]) for r in rows})==4
        for race in rows:
            assert 0<race["ticks"]<=18000 and race["map"]==arena
            a,b=race["deliveries"]
            assert race["winner"]==(1 if a>b else 2 if b>a else 0)
            if a!=b:wins[race["amberRig" if a>b else "tealRig"]]+=1
    n=sum(wins.values())
    assert n==result["decisions"] and n+result["ties"]==40
    for rig,v in wins.items():
        tally=result["perRig"][rig]
        assert tally["wins"]==v and tally["games"]==16
        if n:assert abs(tally["winSharePct"]-100*v/n)<1e-7
        else:assert tally["winSharePct"] is None
    print(arena,"outright wins",wins,"draws",40-n,"30% target",result["winShareTargetMet"])
assert report("access-dom.json")["passed"]==28 and not report("access-dom.json")["errors"]
access=json.loads(read("evidence/access-browser.json"))
assert access["sha256"]==actual(html) and len(access["checks"])==23 and not access["errors"] and not access["externalRequests"]
assert access["surf"]["physics"]=="surface/1" and access["verdict"]["word"]=="CLEAR"
for name in access["screenshots"]:
    assert (root/"evidence"/name).stat().st_size>10000
matches=[]
for name in sorted((root/"evidence").glob("crew-browser-*/summary.json")):
    run=json.loads(name.read_text())
    if run.get("ok") and run.get("build",{}).get("sha256")==actual(html) and len(run["benchmarks"])==2:
        matches.append(run)
assert matches
crew=matches[-1]
assert not crew["externalRequests"] and not any(crew["errors"].values())
assert "Chair" in crew["garageWalk"]["chairEntry"]["body"]
assert crew["lobbyPaint"]["stats"]["skinnedCrews"]==8 and crew["lobbyPaint"]["firstPaintMs"]>0
for label,samples in crew["benchmarks"].items():
    assert sum(row["elapsedMs"] for row in samples["windows"])>=59000
    assert all(row["skinnedCrews"]==8 and row["tickEnd"]>row["tickStart"] for row in samples["windows"])
    print(label,samples["overall"])
workerBrowser=json.loads(read("evidence/rt1b-browser.json"))
assert workerBrowser["workerSchema"]=="trap-recheck/1" and workerBrowser["workerTargets"]
assert len(workerBrowser["receipts"])>0 and not workerBrowser["errors"] and not workerBrowser["externalRequests"]
assert report("access-chair.json")["status"]=="diagnostic_complete"
assert all(report("xengine-matrix.json")["checks"].values())
for p in ["classic","surface"]:
    worker=report("rt1b-"+p+"-save.json")
    assert worker["byteIdenticalResave"] and worker["final"]["tick"]==360 and worker["submitted"]==1
    no_worker=report("rt1b-"+p+"-unavailable.json")
    assert no_worker["tick"]==150 and not no_worker["tagOut"] and no_worker["label"]=="imported, not rechecked"
light,noise=report("night/light.json"),report("night/noise.json")
assert light["map"]==noise["map"]=="BIG-3-v4"
assert [sum(z["gameGate"]==state for z in light["zones"]) for state in ("pass","fail","not-assessed")]==[1,5,12]
assert len(noise["routes"])==10 and sum(r["gameGate"]=="above-screen" for r in noise["routes"])==3
assert light["event"]["headingOnly"]["gameGate"]=="fail" and light["event"]["after"]["gameGate"]=="pass"
assert noise["event"]["before"]["gameGate"]=="fail" and noise["event"]["after"]["gameGate"]=="pass"
assert noise["event"]["alternateReferenceSensitivity"]["after"]["deltaDbADerived"]<5
looks=report("crew-match.json")
assert {(r["map"],r["bodyMode"]) for r in looks}=={(a,m) for a in ("crossdock","works") for m in ("ranked","casual")}
assert all(r["identicalResave"] and r["checkedTicks"]==310 and r["confirmedPeerCopies"]==56 for r in looks)
fit=json.loads(read("avatar/checks/chair-fit.json"))
assert fit["pass"] and fit["sampled"]["bodies"]==16740 and not fit["sampled"]["crossTyre"] and not fit["sampled"]["inClearance"]
assert not (root/"avatar/vendor").exists() and (root/html).stat().st_size<30_000_000
assert {f.name for f in (root/"avatar/assets").glob("*.glb")}=={"crew-lod0.glb","crew-lod1.glb","crew-lod2.glb","props.glb","clips-m2m-game.glb"}
assert not re.search(r'^(?:[A-Z]+_)+(?:FRAME|PROOF|TABLE|BROWSER)$',read("RETURN-BIG-3.md"),re.M)
print("Crew fit, body rules, Night controls, bounded saves and cross-engine checks passed.")
for name in ["RETURN-BIG-3.md","PLAY.md","BALANCE.md"]:linkcheck(name)
print("All local return links resolve.")
