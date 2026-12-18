"""Check and summarize recorded sessions without re-running Chrome."""
from pathlib import Path
from statistics import median
from hashlib import sha256
import gzip
import json

root=Path(__file__).resolve().parents[1]
results=root/"results"
bundle=root/"Right-of-Way.html"
measured=json.loads((results/"frames.json").read_text())
assert not measured['failures'],measured['failures']
data={**json.loads((results/"v3-frames.json").read_text())["all"],**measured["all"]}
game_hash=sha256(bundle.read_bytes()).hexdigest()
assert measured['build']==game_hash
assert (results/'build.txt').read_text().count(game_hash)==2
print(measured['product'],'· offline game SHA-256',game_hash)
print("Viewport 1280 × 800, one device pixel per CSS pixel. Frame times in ms, heap after GC in MiB.")
for version in ('v2','v3','works'):
    for tier in ('standard','constrained'):
        name=version+'-'+tier
        runs=data[name]
        assert len(runs)>=3 and all(s['dpr']==1 and s['frames']>5 for s in runs)
        def column(k,scale=1):
            values=[s[k]/scale for s in runs]
            return f"{median(values):.2f} [{min(values):.2f}–{max(values):.2f}]"
        print(name,len(runs),'windows · median',column("medianFrameMs"),'p95',column("p95FrameMs"),
            'worst',round(max(s["maxFrameMs"] for s in runs),2),'heap',column("heapAfterGc",1024**2))
assert data['rt3-director']['duplicateLeaves']==0 and data['rt3-director']['projectedLeaves']==16
assert data['works-events']['stages']==["cut","boxed","open"]
assert data['laser']['post'] and data['laser']['shots'] and data['laser']['foam']
assert data['bridge']['bridge']==90 and data['lift']['lift']==5200 and data['dig']['cut']>0
assert data['playtest']['verified']==data['works-play']['verified']=="Matches this runtime · origin not authenticated"
assert 'walker' in data['solo']['name'] and 'Climbed' in data['solo']['call'] and data['solo']['crews']==8
assert data['clip']['shots']>=180 and len(data['clip']['keys'])==7
assert 30000<=data['clip']['durationMs']<=60000
assert (results/'Works-watch.mp4').stat().st_size<10000000
for key in ('works-chair','works-lobby','the-pour','yard-tag','infection','certified-time-trial'):
    assert data[key]['crews']==8 and data[key]['map']=='works'
for scene in ('rt3-director','works-events','dusk','blackout','laser','reversal','guardrail','dig','annex','bridge','lift','lobby','split','plan','works-lobby','works-split','works-plan','works-standard','works-constrained','works-chair','the-pour','yard-tag','infection','certified-time-trial'):
    shot=(results/(scene+'.png')).read_bytes()
    assert shot[:8]==b'\x89PNG\r\n\x1a\n' and len(shot)>10000
    assert int.from_bytes(shot[16:20],'big')==1280 and int.from_bytes(shot[20:24],'big')==800
print("Split play, ping, pause, resume, saved-game playback, solo walker",data['playtest'],data['solo'])
for arena in ('works','crossdock'):
    end=data['endurance' if arena=='works' else 'crossdock-endurance']
    record=json.loads(gzip.decompress((results/(arena+"-18000.json.gz")).read_bytes()))
    assert end['ticks']==len(record['inputs'])==18000 and end['checkpoints']==len(record['hashes'])==60
    assert end['final']==record['final'] and end['events']==len(record['events'])
    assert all(end['final'][key] in (results/(arena+'-node.txt')).read_text() for key in ('sha','continuation','mapSha'))
    assert all(h["map"]==arena and h["mapSha"]==record["mapSha"] for h in record["hashes"])
    print(arena,"Chrome save matched by Node",end['ticks'],"ticks",end['checkpoints'],"checkpoints",end['events'],"events")
    print("Browser game step times · median",round(end['median'],3),"p95",round(end['p95'],3),"max",round(end['max'],3))
print("Bridge and lift reached both end targets. Dig cut",data['dig']['cut'],"m³.")
