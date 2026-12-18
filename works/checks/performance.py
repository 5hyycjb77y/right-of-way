"""Regenerate the local timing plate from run captures. No external packages."""
from pathlib import Path
from html import escape
import json, math

out = Path(__file__).resolve().parents[1] / "results"
def read(name):
    return json.loads((out / (name + ".json")).read_text())

original, revised = read("drive-v2-control"), read("drive")
solo, active = read("traffic"), read("combined")
for scene in (original, revised):
    assert len(scene["load"]) == 7
    assert sum(r["parity"]["compared"] for r in scene["load"]) == 25200
    assert not any(r["parity"]["disagreements"] for r in scene["load"])
assert solo["ticks"] == active["ticks"] == 3600
assert solo["crewCount"] == active["crewCount"] == 8
assert len(active["movingColliders"]) >= 6

ink, paper, grey, rule = "#172c34", "#f6f4ec", "#52646a", "#c3ccca"
teal, rust = "#006c68", "#af481a"
v = ['<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1080" viewBox="0 0 1440 1080" role="img" aria-labelledby="title desc">',
     '<title id="title">The Works · obstacle check and equipment timing</title>',
     '<desc id="desc">Control and filtered median milliseconds per district on a logarithmic scale. A separate table shows eight-driver tick costs, with and without operating equipment.</desc>',
     f'<rect width="1440" height="1080" fill="{paper}"/>',
     '<style>text{font-family:Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}</style>']
def label(x,y,t,size=18,c=ink,weight=400,anchor="start",space=0):
    v.append(f'<text x="{x}" y="{y}" font-weight="{weight}" font-size="{size}" fill="{c}" text-anchor="{anchor}" letter-spacing="{space}">{escape(str(t))}</text>')
def line(x,y,u,w,c=rule,thick=1,dashed=False):
    dash=' stroke-dasharray="6 7"' if dashed else ''
    v.append(f'<path d="M{x} {y}L{u} {w}" stroke="{c}" stroke-width="{thick}"{dash}/>')
def dot(x,y,c):
    v.append(f'<circle cx="{x}" cy="{y}" r="7.5" fill="{c}" stroke="{paper}" stroke-width="2"/>')
line(0,4,1440,4,teal,8)
label(66,56,"RIGHT OF WAY     /     THE WORKS     /     BIG-W2-B     •     800 × 600 m",16,teal,700,space=1.75)
label(66,122,"What one driving tick costs",52,ink,700)
label(66,166,"The filter checks nearby solids first. Both routes through the checker use the same vehicle poses.",22,grey)
line(66,197,1374,197,ink,2)
label(66,236,"ONE MOVING CREW",16,ink,700,space=1.4)
label(331,236,"Median milliseconds per check   /   logarithmic scale",17,grey)
label(1195,236,"Filtered",18,teal,700,"end")
label(1368,236,"Full scene",18,rust,700,"end")
rows = revised["load"]
lo=min(-3,math.floor(math.log10(min(r["filteredMs"]["median"] for r in rows))))
hi=max(1,math.ceil(math.log10(max(r["tickCheckMs"]["median"] for r in rows))))
def X(t):
    return round(335+705*(math.log10(t)-lo)/(hi-lo),2)
for p in range(lo,hi+1):
    x=X(10**p)
    line(x,290,x,619)
    label(x,278,f"{10**p:g}",15,grey,400,"middle")
line(X(.5),290,X(.5),619,teal,1.5,True)
label(X(.5),278,"0.5 target",15,teal,700,"middle")
names=["Empty dock slot","Channel causeway","Forge Bay","Batch Plant","Dig bypass","Crane Yard","Rail Spur"]
for i,r in enumerate(rows):
    y=314+47*i
    a,b=r["filteredMs"]["median"],r["tickCheckMs"]["median"]
    label(66,y+6,names[i],20)
    line(X(a),y,X(b),y,"#a3b3b0",3)
    dot(X(a),y,teal)
    dot(X(b),y,rust)
    label(1195,y+6,f"{a:.5f}",20,teal,700,"end")
    label(1368,y+6,f"{b:.4f}",20,rust,700,"end")
label(66,660,f"All 25,200 decisions matched with {revised['staticObstacleCount']} obstacles in the expanded yard. All 25,200 also matched on the original site.",18,grey)
line(66,692,1374,692,ink,2)
label(66,735,"EIGHT MOVING CREWS",16,ink,700,space=1.4)
label(66,774,"3,600 ticks per run   /   milliseconds",18,grey)
for x,t in [(790,"Median"),(960,"95th percentile"),(1130,"Maximum"),(1368,"Ticks over 4 ms")]:
    label(x,774,t,17,grey,700,"end")
for i,(name,row) in enumerate([("Driving only",solo),("Driving with six busy rigs",active)]):
    y=823+57*i
    line(66,y-32,1374,y-32)
    label(66,y,name,23,ink,700)
    t=row["totalTickMs"]
    for x,key in [(790,"median"),(960,"p95"),(1130,"max"),(1368,"over4ms")]:
        a=t[key]
        target=0 if key=="over4ms" else 4
        label(x,y,f"{a:.3f}" if key!="over4ms" else f"{a:,}",22,teal if a<=target else rust,700,"end")
line(66,908,1374,908,ink,2)
label(66,954,"The 4 ms target applies to the full tick. A median below target still leaves slower ticks visible in the last column.",19,ink)
label(66,987,"Each rig receives one turn in six. The costs include live obstacle updates and exclude rendering, networking and setup.",18,grey)
label(66,1043,"RAN    /    LOCAL NODE BENCHMARK",15,teal,700,space=1.65)
label(1374,1043,"Read the return report for routes, contacts and benchmark limits.",16,grey,400,"end")
v.append("</svg>")
(out/"Works-timings.svg").write_text("\n".join(v)+"\n")
# Keep the tail and timing plate available even on a budget failure.
assert active["totalTickMs"]["max"] <= 4 and active["totalTickMs"]["over4ms"] == 0, active["slowTicks"]
assert all(r["elapsedHz"] >= 10 for r in active["rigs"]["perRig"].values() if r["busyTicks"])
