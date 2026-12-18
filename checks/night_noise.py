#!/usr/bin/env python3
"""NIGHT Works v4 game-only acoustic screening; never a site exposure or signalling check."""
from dataclasses import dataclass, replace
from html import escape
from math import ceil, dist, floor, isfinite, log10
from pathlib import Path
import csv
import json
import sys

HERE=Path(__file__).resolve().parent
EU_POWER="https://eur-lex.europa.eu/eli/dir/2000/14/2026-05-30"
EU_EXPOSURE="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32003L0010"
ONTARIO="https://www.ontario.ca/laws/regulation/150381"
JCB_SOUND="https://www.jcb.com/globalassets/digizuite/71782-31728-x-series-220x-espec-fr-fr-lr/#page=5"
JCB_POWER="https://www.jcb.com/en-GB/explore/knowledge/faqs/tracked-excavators/what-are-the-specs-on-a-jcb-220x/"
TELEHANDLER="https://www.weidemann.com/world/products/telehandler/t7042/technical-data/tab"
REVERSE="https://brigade-electronics.com/en-us/warning-systems/backup-and-warning-alarms/heavy-duty-white-sound-reversing-alarms/"
NSW="https://www.transport.nsw.gov.au/system/files/media/documents/2024/EMF-NV-GD-0060-Construction-noise-and-vibration-guideline-public-transport-infrastructure.pdf#page=53"
MUSE_CRUSHER="https://apps.planningportal.nsw.gov.au/prweb/PRRestService/DocMgmt/v1/PublicDocuments/DATA-WORKATTACH-FILE%20PEC-DPE-EP-WORK%20PAN-535468!20250522T013056.110%20GMT"
EXPOSURE_GAME_DBA=85
WARNING_MARGIN=5
R_MIN_M=1
FLOOR_DBA=45

@dataclass(frozen=True)
class Source:
    id: str
    title: str
    xyz: tuple
    level: float
    basis: str
    note: str
    source: str|None=None
    type: str="power"        # dB(A) sound power re 1 pW; warning ref is dBA at 1 m re 20 uPa
    position_basis: str="judgement"

def dBsum(levels):
    values=list(levels)
    if not values or not all(isfinite(x) for x in values):
        raise ValueError("finite sound components required")
    peak=max(values)
    return peak + 10*log10(sum(10**((x-peak)/10) for x in values))

def pressure(s,d):
    if not isfinite(d) or d<0:
        raise ValueError("distance must be finite and nonnegative")
    if s.type not in {"power","pressure-at-1m"}:
        raise ValueError("pressure and power must be distinguished")
    correction=8 if s.type=="power" else 0
    return s.level - 20*log10(max(R_MIN_M,d))-correction

def level(sources,p):
    return dBsum([FLOOR_DBA]+[pressure(s,dist(s.xyz,p)) for s in sources])

def interp(p,q,t):return tuple(a+(b-a)*t for a,b in zip(p,q))
def mindist(p,a,b):
    v=[y-x for x,y in zip(a,b)]
    d=sum(x*x for x in v)
    if not d:return dist(p,a)
    t=sum((x-y)*z for x,y,z in zip(p,a,v))/d
    return dist(p,interp(a,b,max(0,min(1,t))))

def eval_route(id,title,points,basis,sources):
    legs=list(zip(points,points[1:]))
    n=[max(1,ceil(dist(a,b)/.5)) for a,b in legs] # judgement: sample <=0.5 m
    samples=[(level(sources,p),p) for (a,b),m in zip(legs,n) for p in (interp(a,b,k/m) for k in range(m))]
    samples.append((level(sources,points[-1]),points[-1]))
    v,p=max(samples,key=lambda x:x[0])
    # Each source reaches a maximum at that source's nearest point on route:
    # those maxima need not co-occur, so summing energy gives a model upper bound.
    maxall=dBsum([FLOOR_DBA]+[pressure(s,min(mindist(s.xyz,a,b) for a,b in legs)) for s in sources])
    gate="above-screen" if v>EXPOSURE_GAME_DBA else "not-above-in-model" if maxall<=EXPOSURE_GAME_DBA else "between-samples-undetermined"
    return dict(id=id,label=title,headRouteM=points,geometryBasis=basis,
                sampledMaxDbADerived=v,witnessXYZM=p,samples=len(samples),
                modelUpperDbADerived=maxall,screenDbAGameRule=EXPOSURE_GAME_DBA,
                gameGate=gate,realExposure="unknown: no durations, dosimetry, or measured sound field")

def warning(row,sources,listener):
    if row.id in {s.id for s in sources}:
        raise ValueError("own signal cannot be counted as background")
    background=level(sources,listener)
    loc=dist(row.xyz,listener)
    signal=pressure(row,loc)
    delta=signal-background
    return dict(id=row.id,listenerXYZM=listener,warningXYZM=row.xyz,distanceMDerived=loc,
                signalDbADerived=signal,backgroundDbADerived=background,deltaDbADerived=delta,
                gameTargetDb=WARNING_MARGIN,gameGate="pass" if delta>=WARNING_MARGIN else "fail",
                withSignalDbADerived=dBsum([signal,background]),
                scope="scenario branches tested one warning at a time; not intelligibility or human audibility proof")

def article12(which,kw):
    if not isfinite(kw) or kw<=0:raise ValueError("positive net/electrical kW required")
    if which=="excavator":value=93 if kw<=15 else 80+11*log10(kw)
    elif which=="tower-crane":value=96+log10(kw)
    elif which=="generator":value=(96 if 2<kw<=10 else 95)+log10(kw)
    else:raise ValueError("equipment classification unsupported")
    return floor(value+.5)

def dec(x):return round(x,1)

def scenario(site):
    districts=site["districts"]
    toy={t["id"]:t for d in districts for t in d["toys"]}
    stock={
       "toy-crossdock-scissor":("Dock scissor lift",98,"judgement","Uses published TfNSW guideline equipment example as a game proxy, not a manufacturer guarantee.",NSW),
       "toy-lift-bridge":("Lift bridge power unit",96,"game-rule","Unpublished actual output; moving-state proxy only.",None),
       "toy-forge-gantry":("Forge gantry and ladle",101,"game-rule","One combined motion proxy; thermal/vent noise not measured.",None),
       "toy-mixer-chute":("Mixer with chute",104,"game-rule","Article 12 not used for truck mixer; nominal play proxy.",None),
       "toy-batch-belt":("Batch belt",99,"game-rule","Unpublished output; nominal play proxy.",None),
       "toy-excavator":("Tracked excavator",102,"sourced","Manufacturer external LWA example, not cab Lp; representative scenario only.",JCB_SOUND),
       "toy-yard-tower-crane":("Yard tower crane",article12("tower-crane",30),"derived","EU Article 12 Stage II 96+lg P; 30 kW is judgement, limit substituted for score not measurement.",EU_POWER),
       "toy-road-train":("Rail shunter and consist",108,"game-rule","Single powered source at native shunter home centre; no brake-squeal or distributed wagon sources.",None)
    }
    if set(toy)!=set(stock):raise ValueError("toy inventory changed; assign explicit source data first")
    sources=[]
    for id,(title,v,basis,note,ref) in stock.items():
        p=tuple(toy[id]["posM"])
        xyz=(p[0],p[1],p[2]+1.5)
        pos_basis="sourced Works v4 toy x/y; judgement source height (toy z + 1.5 m)"
        if id=="toy-road-train":
            # Works v4 mech/toys/rail.ts: consistParts() homes the shunter in front
            # of 3 wagons. Its sound origin uses the centre, not abstract toy posM.
            west,y,z=site["slots"]["rail"]["trackM"][0]
            fit=site["railFit"]
            assert fit["rear"]/1000==west+.5 and fit["consistSpanMm"]==61_000
            xyz=(fit["front"]/1000-13/2,y,z+2.2)
            pos_basis="derived from Works v4 rail fit + 13 m shunter; judgement sound source at its represented centre"
        sources.append(Source(id,title,xyz,v,basis,note,ref,position_basis=pos_basis))
    fleet={
       "flatbed":((-211,-16,1.5),103,"game-rule",None),
       "tender":((-193,13,1.5),108,"game-rule",None),
       "broom":((184,159,1.5),103,"game-rule",None),
       "reach":((-221,-148,1.5),101,"game-rule",None),
       "telehandler":((-223,8,1.5),106,"sourced",TELEHANDLER)
    }
    if set(fleet)!=set(site["fleet"]["types"]):raise ValueError("fleet inventory changed")
    for id,(p,v,basis,ref) in fleet.items():
        sources.append(Source("example-"+id,id.capitalize(),p,v,basis,
                              "Representative guaranteed LWA" if ref else "Unpublished basis; synthetic game proxy.",
                              ref))
    for t in site["lightSources"]["selfPowered"]:
        p=t["posM"]
        sources.append(Source(t["id"],"Tower generator",(p[0],p[1],p[2]+1),article12("generator",6),
                              "derived","EU Article 12 proxy classified as generator (judgement). 6 kW scenario input; specified electrical continuous rating is not proof of EU prime power.",EU_POWER,
                              position_basis="sourced Works v4 x/y; judgement source height"))
    px=next(l["polylineM"][-1][0] for l in site["lanes"] if l["id"]=="lane-crossdock-rail")
    py=site["slots"]["rail"]["trackM"][0][1]
    crusher=Source("scenario-crusher","Mobile crusher",(px+25,py+6,1.5),108,"game-rule",
                   "Muse supplied example LWA=108 from project report not independently retrievable here; retained as explicit scenario calibration, not generic crusher data.",MUSE_CRUSHER)
    sources.append(crusher)
    if len({s.id for s in sources})!=len(sources):raise ValueError("duplicate sources would double count energy")
    return sources,crusher,(px,py+6,1.5)

def routes(site,access):
    def route(id,title,xy,basis,z=1.5):
        return id,title,[(*p,z) for p in xy],basis
    districts={d["zoneId"]:d for d in site["districts"]}
    cx,cy=site["slots"]["crossdock"]["originM"][:2]
    rail=site["slots"]["rail"]
    road=next(l for l in site["lanes"] if l["id"]=="lane-crossdock-rail")
    px=road["polylineM"][-1][0];py=rail["trackM"][0][1]
    rig=access["accessDesign"]["route"]
    rp=lambda p:(p["xMm"]/1e3,p["yMm"]/1e3,1.5+p["elevationMm"]/1e3)
    # Follow Works v4 Forge profile rather than assuming constantly level along the ramp.
    ramp=access["accessDesign"]["ramp"]
    y=ramp["startYmm"]; z=0; xr=ramp["centerlineXmm"]/1000
    forge=[rp(rig["from"]),(xr,y/1000,1.5)]
    for f,l in zip(ramp["flights"],ramp["landings"]):
        y+=f["runMm"]; z+=f["riseMm"]; forge.append((xr,y/1000,1.5+z/1000))
        y+=l["lengthMm"]; forge.append((xr,y/1000,1.5+z/1000))
    forge.append(rp(rig["to"]))
    crx,cry=site["slots"]["shedLift"]["centerM"]
    west,east=(x["posM"] for x in site["lightSources"]["selfPowered"][:2])
    return [
        route("crossdock-foot","Crossdock foot transfer",[p[:2] for p in districts["zone-crossdock8"]["spawns"]["footForward"]],
              "sourced endpoints: Works v4 footForward; connecting line and 1.5 m receiver are judgement"),
        route("crossdock-yard","Crossdock yard walk",[(west[0],west[1]-5),(cx,cy-14),(east[0],east[1]-5)],"judgement game route"),
        route("north-bridge","Lift bridge crossing",[(-28,10),(12,10)],"sourced centerline y from lane-north-bridge; judgement cropped approaches; leaf assumed seated"),
        route("south-culvert","South culvert crossing",[(-28,-68),(12,-68)],"sourced centerline y from lane-south-culvert; judgement cropped approaches"),
        ("forge-ramp","Forge step-free ramp",forge,"sourced Works v4 accessDesign profile; 1.5 m above route is judgement"),
        route("batch-walk","Batch apron walk",[(186,-145),(209,-145),(217,-147)],"judgement game route"),
        route("dig-walk","Dig perimeter walk",[(184,152),(184,192),(202,192)],"judgement game route"),
        route("crane-walk","Crane shed approach",[(crx,138),(crx,cry-1.5)],"sourced shed/lift anchors; judgement transit line"),
        route("rail-walk","Rail apron walk",[(px-30,py+12),(px,py+12),(px,py+6)],"judgement game route"),
        route("d13-crossing","D13 crossing",[(px,py+6),(px,py-6)],"derived rail/road intersection; +/-6 m follows Works v4 crossing arm approach"),
    ]

def draw(path,site,sources,rows,event,checks):
    def sx(x):return 36+(x+400)*.9975
    def sy(y):return 104+(300-y)*.9975
    def rect(points,color,stroke="none"):
        a,b,c,d=points
        return f'<rect x="{sx(a):.2f}" y="{sy(d):.2f}" width="{(c-a)*.9975:.2f}" height="{(d-b)*.9975:.2f}" fill="{color}" stroke="{stroke}"/>'
    def label(x,y,what,size=13,color="#d8e1dc"):
        return f'<text x="{x:.2f}" y="{y:.2f}" fill="{color}" font-size="{size}">{escape(str(what))}</text>'
    palette=["#122228","#214148","#34515a","#5f6171","#ad7357","#e99059","#ffbd7c","#ffe5ab"]
    bands=[45,50,60,70,80,85,90,95]
    body=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1180 790" role="img" aria-label="The Works synthetic source and route noise map" font-family="system-ui,sans-serif">',
          '<title>The Works: Night noise and crossing alerts</title><desc>Continuous-game-model route bounds and sampled grid, not exposure measurements.</desc>',
          '<rect width="1180" height="790" fill="#10191d"/>',label(36,36,"RIGHT OF WAY  /  NIGHT WORKS  /  ACOUSTICS",12,"#92c3ae"),
          label(36,70,"Hear the crossing",31,"#f8f1d2"),rect((-400,-300,400,300),palette[0],"#54808b")]
    step=8
    for i in range(-400,400,step):
        for j in range(-300,300,step):
            v=level(sources,(i+step/2,j+step/2,1.5))
            k=max(k for k,t in enumerate(bands) if v>=t)
            if k:body.append(rect((i,j,i+step,j+step),palette[k]))
    for d in site["districts"]:
        a,c=d["boundsM"]["x"]; b,e=d["boundsM"]["y"]
        body.append(rect((a,b,c,e),"none","#94a6a6"))
        body.append(label(sx(a)+3,sy(e)+12,d["name"],9,"#f8f1d2"))
    for lane in site["lanes"]:
        xy=" ".join(f"{sx(x):.2f},{sy(y):.2f}" for x,y in lane["polylineM"])
        body.append(f'<polyline points="{xy}" stroke="#566b6c" stroke-width="1" stroke-dasharray="4 4" fill="none"/>')
    for i,r in enumerate(rows,1):
        xy=" ".join(f"{sx(x):.2f},{sy(y):.2f}" for x,y,z in r["headRouteM"])
        col="#ffdc84" if r["gameGate"]=="above-screen" else "#aad7dc"
        body.append(f'<polyline points="{xy}" stroke="{col}" stroke-width="2.8" fill="none"/>')
        a,b,_=r["witnessXYZM"]
        body.append(f'<circle cx="{sx(a):.2f}" cy="{sy(b):.2f}" r="3.5" fill="{col}" stroke="#10191d"/>')
        if r["gameGate"]=="above-screen":body.append(label(sx(a)+5,sy(b)+8,"!",13,"#ffdc84"))
    for src in sources:
        x,y,_=src.xyz
        body.append(f'<circle cx="{sx(x):.2f}" cy="{sy(y):.2f}" r="2.4" fill="#e7e7dd"><title>{escape(src.title)} · {src.level:.0f} LWA ({escape(src.basis)})</title></circle>')
    x,y,_=event["before"]["listenerXYZM"]
    body.append(f'<rect x="{sx(x)-4:.2f}" y="{sy(y)-4:.2f}" width="8" height="8" fill="none" stroke="#f8f1d2" transform="rotate(45,{sx(x):.2f},{sy(y):.2f})"/>')
    body += [label(784,126,"N ↑",14),label(48,689,"800 × 600 m  /  Works v4 authored map",11),
             label(864,120,"DERIVED · BACKGROUND GRID",13,"#92c3ae")]
    for n,v in enumerate(bands):
        Y=144+24*n
        body += [f'<rect x="864" y="{Y-11}" width="28" height="14" fill="{palette[n]}" stroke="#69878a"/>',
                 label(900,Y,str(v)+"+ dBA")]
    body += [label(864,351,"!  Route sample > 85 dBA (game screen)",12,"#f8f1d2"),
             label(864,373,"◇  D13 north approach listener",12),
             label(864,401,"Sources in table; alerts not in grid."),
             label(864,449,"GAME RULE · CROSSING ALERTS",13,"#92c3ae")]
    for i,c in enumerate(checks):
        body.append(label(864,475+23*i,f'{c["id"]}: {c["gameGate"].upper()}  /  {c["deltaDbADerived"]:+.1f} dB'))
    body += [label(864,554,"PROPOSAL · MOVE BELL ONLY",13,"#92c3ae"),
             label(864,579,f'{event["before"]["gameGate"].upper()} {event["before"]["deltaDbADerived"]:+.1f} dB to {event["after"]["gameGate"].upper()} {event["after"]["deltaDbADerived"]:+.1f} dB'),
             label(864,601,"Audibility margin is a game rule."),
             label(36,738,"Synthetic game snapshot. Point sources, hemispherical machine spreading, free field, no barriers, reflections or absorption."),
             label(36,762,"No dose, duty cycles, spectral masking, validated alarm audibility, real signing-off or compliance calculation.")]
    path.write_text("\n".join(body+["</svg>",""]))

def main(out):
    site=json.loads((HERE.parent/"works-patches/night-site.json").read_text())
    if site["revision"]!="BIG-3-v4":raise ValueError("wrong map revision")
    access=site
    sources,crusher,listener=scenario(site); x,y,z=listener
    alarm=Source("reversing alarm","Reversing alarm",(x-8,y,z),102,"judgement",
                 "Manufacturer publishes 102 dB product rating; 1 m reference and A weighting for this exercise are declared assumptions.",REVERSE,"pressure-at-1m")
    bell=Source("crossing bell","Crossing bell",(x-20,y,z),102,"game-rule",
                "Unpublished synthetic bell pressure at 1 m; separate from machine power.",None,"pressure-at-1m")
    checks=[warning(s,sources,listener) for s in (alarm,bell)]
    moved=replace(bell,xyz=(x-8,y,z))
    sensitivity=[replace(s,level=118,basis="judgement") if s.id==crusher.id else s for s in sources]
    event=dict(id="hear-the-crossing",title="The Bell You Can't Hear",type="optional-lobby-rehearsal",
               onlyChange="bell source position; constant output and background",
               before=checks[1],after=warning(moved,sources,listener),
               alternateReferenceSensitivity=dict(source=NSW,note="TfNSW equipment screening value 118 is not the same unit of plant; scenario sensitivity only",
                    changedCrusherLwA=118,after=warning(moved,sensitivity,listener)))
    rows=[eval_route(*r,sources) for r in routes(site,access)]
    calibrator=Source("control","Control",(0,0,0),102,"game-rule","synthetic")
    worked=dict(excavator129kWLimitDerived=article12("excavator",129),
        hemispherical102dBLwAAt10_25_50mDerived=[pressure(calibrator,r) for r in (10,25,50)],
        museCrusherPressureAt25mDerived=83-20*log10(25/7),
        sameScenarioFrom108LwAAt25mDerived=pressure(crusher,25))
    assert article12("excavator",129)==103 and article12("generator",6)==97 and article12("tower-crane",30)==97
    assert all(
        abs(a-b)<1e-8 for a,b in zip(worked["hemispherical102dBLwAAt10_25_50mDerived"],[74,66.04119982655925,60.020599913279625]))
    assert dec(worked["museCrusherPressureAt25mDerived"])==71.9
    assert abs(dBsum([80,80])-83.01029995663981)<1e-11
    assert abs(pressure(calibrator,10)-pressure(calibrator,20)-20*log10(2))<1e-11
    assert mindist((2,3,0),(0,0,0),(4,0,0))==3 and mindist((5,0,0),(0,0,0),(4,0,0))==1
    assert all(r["sampledMaxDbADerived"]<=r["modelUpperDbADerived"]+1e-10 for r in rows)
    assert checks[0]["gameGate"]=="pass" and event["before"]["gameGate"]=="fail" and event["after"]["gameGate"]=="pass"
    assert event["alternateReferenceSensitivity"]["after"]["gameGate"]=="fail"
    assert any(r["gameGate"]=="above-screen" for r in rows) and len(rows)==10 and len(sources)==18
    assert warning(replace(bell,xyz=listener,level=level(sources,listener)+5),sources,listener)["gameGate"]=="pass"
    out.mkdir(parents=True,exist_ok=True)
    data={"schema":"night-noise-game/1","map":site["revision"],"snapshot":"one instance of each specified fleet type, all mapped toys and generator sources on plus one proposed crusher; only one checked signal at a time; no in-game state changed",
        "sourced":{"ontario":ONTARIO,"ontario85":"85 dBA L_ex,8 occupational exposure limit; not a point screen",
                   "eu":EU_EXPOSURE,"eu85":"85 dBA L_EX,8h upper action value (not 87 dBA limit); not a point screen",
                   "article12":EU_POWER,"article12DoesNotMeasure":"guaranteed sound-power limits for listed equipment; not bystander or duty-cycle observations",
                   "exampleExcavatorPower":JCB_POWER,"exampleExcavatorLW":JCB_SOUND},
        "derived":{"levelFormula":"power: dBA at listener = LWA - 20 log10(distance) - 8; warning: subtract 20 log10(distance/1m) from pressure reference; sum incoherent energy",
                   "routeUpper":"sum each source's worst continuous proximity along the declared 3D line, not co-located maxima",
                   "checks":worked},
        "judgement":{"pointSources":True,"freeField":True,"noBarriersReflectionsAbsorption":True,"floorDbA":FLOOR_DBA,
                     "minimumDistanceM":R_MIN_M,"groundSpread":"Q=2 equivalent approx -8 dB offset for calculated machine pressure",
                     "scope":"No barriers, reflections, absorption, temporal duty, wind, buildings, exact sources, octave masking, operator dose or jurisdiction applicable.",
                     "routeCoverage":"Declared rehearsal routes only. Two authored road water crossings, D13 crossing, Forge access and ten total declared checks; no exhaustive walking path proof."},
        "gameRule":{"pointScreenDbA":EXPOSURE_GAME_DBA,"alertAboveBgDb":WARNING_MARGIN,"note":"do not interpret either as occupational compliance"},
        "sources":[s.__dict__ for s in sources],"signals":[s.__dict__ for s in (alarm,bell)],"routes":rows,"warningChecks":checks,"event":event}
    (out/"noise.json").write_text(json.dumps(data,indent=2,allow_nan=False)+"\n")
    for name,payload,cols in [
        ("noise-routes.csv",rows,["id","label","sampledMaxDbADerived","witnessXYZM","samples","modelUpperDbADerived","screenDbAGameRule","gameGate","realExposure"]),
        ("noise-warnings.csv",checks,["id","distanceMDerived","signalDbADerived","backgroundDbADerived","deltaDbADerived","gameTargetDb","gameGate","withSignalDbADerived"])]:
        with (out/name).open("w",newline="") as f:
            w=csv.DictWriter(f,fieldnames=cols,extrasaction="ignore");w.writeheader();w.writerows(payload)
    draw(out/"noise-map.svg",site,sources,rows,event,checks)
    print("noise: 18 source contributions, 10 routes, 2 warnings; references, energy, distance, upper bounds, warning threshold and sensitivity checks passed")
    print(f'bell: {event["before"]["deltaDbADerived"]:+.3f} -> {event["after"]["deltaDbADerived"]:+.3f} dB at same listener; FAIL -> PASS at +5 dB')

if __name__=="__main__":
    main(Path(sys.argv[1]) if len(sys.argv)>1 else HERE.parent/"results"/"night")
