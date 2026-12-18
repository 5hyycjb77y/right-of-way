#!/usr/bin/env python3
"""NIGHT overlay for Works v4; pure analysis, not loaded by the game or checker."""
from dataclasses import dataclass, replace
from html import escape
from math import atan2, cos, hypot, pi, radians, sqrt
from pathlib import Path
import csv
import json
import sys

HERE = Path(__file__).resolve().parent
MANUFACTURER = "https://www.wackerneuson.com/us/products/lighting/ltt"
MAST_SOURCE = MANUFACTURER + "/technical-data/tab"
OSHA = "https://www.osha.gov/laws-regs/regulations/standardnumber/1926/1926.56"
HSE = "https://www.hse.gov.uk/workplacetransport/lighting.htm"
EN_SECONDARY = ("https://infrastructure.planninginspectorate.gov.uk/wp-content/ipc/uploads/projects/EN010097/"
                "EN010097-000222-5.6%20-%20VPI%20OCGT%20-%20Lighting%20Strategy.pdf")
FLUX_LM = 192_000   # sourced portable-tower exemplar; not an installation specification
MAST_M = 7.0        # sourced exemplar; Works v4's rendered tower body is 6 m, not a photometric mast
UF = 0.5            # judgement: placeholder utilization; for this model it scales output before geometry
GLARE_DEG = 15      # judgement: screen alignment of horizontal heading, not a glare rating
FC_TO_LX = 10.7639104167  # derived, 1 / (0.3048 m)^2

@dataclass(frozen=True)
class Tower:
    id: str
    xy: tuple
    heading_deg: float  # judgement, not stored in Works v4; zero = +x
    basis: str = "sourced: Works v4 map position; judgement: aim"
    mast_m: float = MAST_M
    enabled: bool = True

@dataclass(frozen=True)
class Zone:
    id: str
    label: str
    rect: tuple
    task: str
    target: float
    driver_deg: float | None = None   # judgement: test this travel line in both directions
    source_ids: tuple = ()           # declared tower heads covering task; one-to-many allowed, never sum zone budgets
    geometry_basis: str = "sourced: Works v4 authored rectangle"

def tower_point(t, x, y):
    if not t.enabled:
        return 0.0
    h = t.mast_m
    if h <= 0:
        raise ValueError("mast must be above task plane")
    r = hypot(h, hypot(x-t.xy[0], y-t.xy[1]))
    return FLUX_LM*UF/(2*pi) * h/(r*r*r)  # ground cosine h/r; hemisphere uniform by assumption

def zone_omega(t, r):
    """Exact analytic solid angle of the rectangle by signed corner sum."""
    if not t.enabled:
        return 0.0
    h = t.mast_m
    if h <= 0:
        raise ValueError("mast must be above task plane")
    x0,y0,x1,y1 = r
    def term(x,y):
        u,v = x-t.xy[0], y-t.xy[1]
        return atan2(u*v, h*sqrt(u*u+v*v+h*h))
    return term(x1,y1)-term(x1,y0)-term(x0,y1)+term(x0,y0)

def zone_eval(z, towers):
    x0,y0,x1,y1 = z.rect
    if not (x0<x1 and y0<y1):
        raise ValueError(f"empty task polygon {z.id}")
    area = (x1-x0)*(y1-y0)
    mean, lower, upper = 0.,0.,0.
    glare = []
    picked = [towers[i] for i in z.source_ids if towers[i].enabled]
    for t in picked:
        x,y=t.xy
        closest=(min(max(x,x0),x1),min(max(y,y0),y1))
        furthest=(x0 if abs(x-x0) >= abs(x-x1) else x1, y0 if abs(y-y0) >= abs(y-y1) else y1)
        lower+=tower_point(t,*furthest)
        upper+=tower_point(t,*closest)
        mean+=FLUX_LM*UF*zone_omega(t,z.rect)/(2*pi*area)
        if z.driver_deg is not None and abs(cos(radians(t.heading_deg-z.driver_deg))) >= cos(radians(GLARE_DEG)):
            glare.append(t.id)
    reason = []
    if not picked:
        reason.append("no-allocated-tower; hardwired coverage unknown")
    if picked and lower < z.target:
        reason.append("ideal-model lower bound below target")
    if glare:
        reason.append("declared head aligned with driver/reverser")
    return dict(id=z.id, label=z.label, rectM=z.rect, geometryBasis=z.geometry_basis,
                task=z.task, targetLuxGameRule=z.target, areaM2Derived=area,
                idealTowerMeanLuxDerived=mean if picked else None,
                idealTowerLowerLuxDerived=lower if picked else None,
                idealTowerUpperLuxDerived=upper if picked else None,
                allocatedFluxCeilingMeanLuxDerived=sum(FLUX_LM*UF for t in picked)/area if picked else None,
                glareHeadsJudgement=glare, declaredHeadIds=[t.id for t in picked],
                driverHeadingDegJudgement=z.driver_deg,
                gameGate="pass" if not reason else ("not-assessed" if not picked else "fail"),
                reasons=reason, fieldPointMinimum="unknown: no luminaire photometry, obstructions or measurements")

def scenario(site):
    mapped = {v["zoneId"]:v for v in site["districts"]}
    declared = {
        "zone-crossdock8":("loading",50,0,("sp-tower-cd-w","sp-tower-cd-e")),
        "zone-channel":("traffic / rail",20,0,()),
        "zone-forge":("detail work",100,None,()),
        "zone-batch":("loading",50,0,()),
        "zone-dig":("traffic / rail",20,0,("sp-tower-dig-1",)),
        "zone-crane-yard":("loading",50,0,()),
        "zone-rail-spur":("traffic / rail",20,0,("sp-tower-rail-1",)),
    }
    if set(mapped)!=set(declared):
        raise ValueError("district inventory drifted; re-author task classes")
    towers = {v["id"]:Tower(v["id"],tuple(v["posM"][:2]),
                            {"sp-tower-cd-w":70,"sp-tower-cd-e":110,"sp-tower-dig-1":30,"sp-tower-rail-1":-90}[v["id"]])
              for v in site["lightSources"]["selfPowered"]}
    if len(towers)!=len(site["lightSources"]["selfPowered"]):
        raise ValueError("duplicate tower identity")
    zones = []
    for id,d in mapped.items():
        x0,x1=d["boundsM"]["x"];y0,y1=d["boundsM"]["y"]
        zones.append(Zone(id,d["name"],(x0,y0,x1,y1),*declared[id]))
    for d in site["laydowns"]:
        zones.append(Zone(d["id"],d["name"],tuple(d["rectM"]),"loading",50,0))
    cx=site["slots"]["crossdock"]["originM"][0]
    rx,ry,_=site["slots"]["rail"]["trackM"][0]
    lx,ly=towers["sp-tower-rail-1"].xy
    bridge=tuple(site["slots"]["bridge"]["leafM"])
    zones += [
        Zone("dock-ped","Crossdock foot transfer",(cx-12,3,cx+12,6),"pedestrian",10,None,
             ("sp-tower-cd-w","sp-tower-cd-e"),"judgement: bounded subzone around Works v4 foot spawns"),
        Zone("dock-load","Crossdock loading rehearsal",(cx-14,-9,cx+14,-3),"loading",50,0,
             ("sp-tower-cd-w","sp-tower-cd-e"),"judgement: rehearsal rectangle; not a built loading layout"),
        Zone("bridge-deck","Lift bridge main deck",bridge,"traffic / rail",20,0,(),
             "sourced: Works v4 bridge leaf bounds; actual deck illumination unknown"),
        Zone("rail-coupling","Night coupling pocket",(lx-5,ry+9,lx+5,ry+17),"coupling",30,0,
             ("sp-tower-rail-1",),"judgement: small apron pocket north of Works v4 track; game only"),
        Zone("forge-detail","Forge ladle detail",tuple(site["slots"]["rigWorkspacesM"]["carrier"]),
             "detail work",200,None,(),"sourced: Works v4 carrier work envelope as plan rectangle"),
    ]
    return towers,zones

def write_light_svg(path, site, towers, rows, event):
    e=escape
    width,height=1180,790
    x0,y0,x1,y1=36,104,834,702
    s=(x1-x0)/800
    def x(a):return x0+(a+400)*s
    def y(b):return y0+(300-b)*s
    def rect(r,fill,stroke="none",opacity=1):
        a,b,c,d=r
        return f'<rect x="{x(a):.2f}" y="{y(d):.2f}" width="{(c-a)*s:.2f}" height="{(d-b)*s:.2f}" fill="{fill}" stroke="{stroke}" opacity="{opacity}"/>'
    def line(a,b,stroke,sw=1,dash=""):
        return f'<line x1="{x(a[0]):.2f}" y1="{y(a[1]):.2f}" x2="{x(b[0]):.2f}" y2="{y(b[1]):.2f}" stroke="{stroke}" stroke-width="{sw}" stroke-dasharray="{dash}"/>'
    def label(a,b,t,size=13,color="#d8e1dc",anchor="start"):
        return f'<text x="{a:.2f}" y="{b:.2f}" fill="{color}" font-size="{size}" text-anchor="{anchor}">{e(str(t))}</text>'
    palette=["#112129","#20464a","#376464","#65a18a","#b8c574","#ffcf7b"]
    thresholds=[0,5,10,20,50,100]
    body=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img" aria-label="The Works synthetic night light map" font-family="system-ui,sans-serif">',
        '<title>The Works: night lighting game overlay</title><desc>North-up ideal tower model. Hatched production light coverage is unknown. Not a measurement.</desc>',
        f'<rect width="{width}" height="{height}" fill="#10191d"/>',
        '<defs><pattern id="unknown" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(35)"><path d="M 0 0 v7" stroke="#78919a" stroke-width="2"/></pattern></defs>',
        label(36,36,"RIGHT OF WAY  /  NIGHT WORKS  /  ILLUMINATION",12,"#92c3ae"),
        label(36,70,"Pool of light",31,"#f8f1d2"),
        rect((-400,-300,400,300),palette[0],"#54808b")]
    step=5    # judgement: plotting sample, not evidence of a site minimum
    for i in range(-400,400,step):
        for j in range(-300,300,step):
            E=sum(tower_point(t,i+step/2,j+step/2) for t in towers.values())
            k=max(k for k,v in enumerate(thresholds) if E>=v)
            if k: body.append(rect((i,j,i+step,j+step),palette[k]))
    for lane in site["lanes"]:
        for a,b in zip(lane["polylineM"],lane["polylineM"][1:]):
            body.append(line(a,b,"#7c9899",1,"4 4"))
    for r in rows:
        if r["id"].startswith("zone-") or r["id"].startswith("laydown-"):
            body.append(rect(r["rectM"],"url(#unknown)" if r["gameGate"]=="not-assessed" else "none","#91a5a6",.48 if r["gameGate"]=="not-assessed" else .9))
            if r["id"].startswith("zone-"):
                a,b,c,d=r["rectM"]
                body.append(label(x(a)+4,y(d)+14,r["label"],9,"#f8f1d2"))
        else:
            body.append(rect(r["rectM"],"none","#f8f1d2"))
    for index,t in enumerate(towers.values(),1):
        a,b=t.xy
        body.append(f'<circle cx="{x(a):.2f}" cy="{y(b):.2f}" r="4.5" fill="#ffd77e" stroke="#10191d"/>')
        body.append(label(x(a)+7,y(b)-5,index,10,"#fff7d2"))
    body += [label(784,126,"N ↑",14),line((-385,-280),(-285,-280),"#d8e1dc",2),
             label(x(-385),y(-280)-5,"100 m  /  Works v4 world",11)]
    body += [label(864,120,"DERIVED · SAMPLE LEGEND",13,"#92c3ae")]
    for n,v in enumerate(thresholds):
        Y=144+27*n
        body.append(f'<rect x="864" y="{Y-11}" width="28" height="14" fill="{palette[n]}" stroke="#69878a"/>')
        body.append(label(900,Y,str(v)+"+ lx"))
    body += [label(864,326,"SOURCED · TOWER LOCATIONS",13,"#92c3ae")]
    for i,t in enumerate(towers.values(),1):
        body.append(label(864,328+24*i,f"{i}   {t.id}"))
    body += [label(864,454,"Hatched / not assessed",13,"#f8f1d2"),
             label(864,474,"Hardwired or unallocated coverage"),
             label(864,494,"is unknown, not zero."),
             label(864,548,"GAME RULE · COUPLING POCKET",13,"#92c3ae"),
             label(864,572,f'Before: {event["before"]["gameGate"].upper()}  /  {event["before"]["idealTowerLowerLuxDerived"]:.1f} lx'),
             label(864,592,f'Move tower: {event["after"]["gameGate"].upper()}  /  {event["after"]["idealTowerLowerLuxDerived"]:.1f} lx'),
             label(864,613,"30 lx target; model lower only."),
             label(36,738,"Synthetic game overlay only. Uniform downward hemisphere · 7 m example mast · UF = 0.5 (judgement) · ground cosine · no shadows."),
             label(36,762,"No luminaire photometry, hardwired contribution, site measurements, uniformity proof, glare rating or compliance conclusion.")]
    path.write_text("\n".join(body+["</svg>",""]))

def main(out):
    site=json.loads((HERE.parent/"works-patches/night-site.json").read_text())
    if site["revision"]!="BIG-3-v4": raise ValueError("wrong map revision")
    towers,zones=scenario(site)
    rows=[zone_eval(z,towers) for z in zones]
    rail=next(z for z in zones if z.id=="rail-coupling")
    moved=dict(towers)
    moved["sp-tower-rail-1"]=replace(towers["sp-tower-rail-1"],xy=(-235,-151),heading_deg=35,
                                    basis="judgement: proposed move for coupling rehearsal only")
    event=dict(id="borrow-light",title="Borrow a Pool of Light",type="optional-lobby-rehearsal",
               changedGeometry="move and re-aim only the rail tower in the scenario, not Works v4",
               proposedTowerXYM=moved["sp-tower-rail-1"].xy,
               proposedHeadingDegJudgement=35, before=zone_eval(rail,towers),after=zone_eval(rail,moved))
    aim_only=dict(towers)
    aim_only["sp-tower-rail-1"]=replace(towers["sp-tower-rail-1"],heading_deg=35)
    event["headingOnly"]=zone_eval(rail,aim_only)
    assert event["headingOnly"]["gameGate"]=="fail"
    bad_aim=dict(moved)
    bad_aim["sp-tower-rail-1"]=replace(moved["sp-tower-rail-1"],heading_deg=180)
    bad_glare=zone_eval(rail,bad_aim)
    # Benign regression checks: native map layout; dimensions; flux/area vs complement;
    # closed-form under mast; analytic mean bracketed by conditional point bounds;
    # and an independent midpoint integration on the event's small task footprint.
    assert len(towers)==4 and len(rows)==18 and len({r["id"] for r in rows})==18
    assert towers["sp-tower-rail-1"].xy==(-228,-138)
    t=Tower("control",(0,0),0)
    assert abs(tower_point(t,0,0)-FLUX_LM*UF/(2*pi*MAST_M**2))<1e-12
    a=(-10,-5,10,5)
    assert abs(zone_omega(t,a)-2*zone_omega(t,(-10,-5,0,5)))<1e-12
    assert abs(zone_omega(t,(-1e6,-1e6,1e6,1e6))-2*pi)<1e-4
    for r in rows+[event["after"]]:
        assert r["fieldPointMinimum"].startswith("unknown")
        if r["idealTowerMeanLuxDerived"] is not None:
            lo,avg,hi=(r["idealTower"+k+"LuxDerived"] for k in ("Lower","Mean","Upper"))
            assert 0<=lo<=avg<=hi and avg<=r["allocatedFluxCeilingMeanLuxDerived"]
    a,b,c,d=rail.rect; N=100; t=moved["sp-tower-rail-1"]
    avg=sum(tower_point(t,a+(i+.5)*(c-a)/N,b+(j+.5)*(d-b)/N)
            for i in range(N) for j in range(N))/(N*N)
    assert abs(avg-event["after"]["idealTowerMeanLuxDerived"])<.01
    assert event["before"]["gameGate"]=="fail" and event["after"]["gameGate"]=="pass"
    assert bad_glare["gameGate"]=="fail" and bad_glare["glareHeadsJudgement"]==["sp-tower-rail-1"]
    assert bad_glare["idealTowerMeanLuxDerived"]==event["after"]["idealTowerMeanLuxDerived"]
    off=dict(moved);off[t.id]=replace(t,enabled=False)
    assert zone_eval(rail,off)["gameGate"]=="not-assessed"
    assert round(3*FC_TO_LX,1)==32.3 and round(5*FC_TO_LX,1)==53.8
    out.mkdir(parents=True,exist_ok=True)
    evidence={
        "schema":"night-light-game/1", "map":site["revision"],
        "scope":"Game scenario only. Not an installation layout, measurement, real glare rating or compliance check.",
        "sourced":{"representativeTower":{"lm":FLUX_LM,"heightM":MAST_M,"fluxSource":MANUFACTURER,"mastSource":MAST_SOURCE},
                   "hardWiredNotCalculated":site["lightSources"]["hardWired"],
                   "osha":{"primary":OSHA,"footCandles":{"listed access/loading or excavation row":3,"general construction area lighting":5,"general construction plant and shops":10}}},
        "derived":{"luxPerFootCandle":FC_TO_LX,"oshaExampleLux":[3*FC_TO_LX,5*FC_TO_LX,10*FC_TO_LX],
                   "idealModel":"E = (flux * UF / 2pi)*h / (dx^2+dy^2+h^2)^(3/2); mean via rectangular solid-angle integral. Per-tower closest/farthest point sums bound this model only.",
                   "singleTowerUsableLm":FLUX_LM*UF},
        "judgement":{"UF":UF,"parallelHeadingScreenDeg":GLARE_DEG,"glareInspirationPrimary":HSE,
                     "sectionPlaneM":0,"unmodeled":"dark adapted eye, CIE GR, mirrors, shadows, multiple floors, actual beam, maintained illuminance, circuit bands",
                     "overlayUsesAllTowersForHeatGrid":"zone rows use only declared tower allocation; overlapping zones are never summed",
                     "legacyWorks v4CdNumbers":"game values; not a manufacturer intensity distribution and not used"},
        "gameRule":{"source":"Muse Part G task bands; EN 12464-2:2014 secondary context only; independent full standard not accessed",
                    "secondaryContextLink":EN_SECONDARY,
                    "passGate":"allocated heads and conditional lower >= target and no aligned heading"},
        "towers":[t.__dict__ for t in towers.values()],"zones":rows,"event":event,"glareControl":bad_glare}
    (out/"light.json").write_text(json.dumps(evidence,indent=2,allow_nan=False)+"\n")
    with (out/"light.csv").open("w",newline="") as f:
        cols=["id","label","task","targetLuxGameRule","areaM2Derived","idealTowerLowerLuxDerived","idealTowerMeanLuxDerived","idealTowerUpperLuxDerived","allocatedFluxCeilingMeanLuxDerived","gameGate","fieldPointMinimum"]
        writer=csv.DictWriter(f,fieldnames=cols,extrasaction="ignore");writer.writeheader();writer.writerows(rows)
    write_light_svg(out/"light-map.svg",site,towers,rows,event)
    print("light: 18 tasks, 4 towers; analytic integral/midpoint, conditional bounds, glare/alignment, inactive control, and fc checks passed")
    print(f'coupling: {event["before"]["idealTowerLowerLuxDerived"]:.3f} -> {event["after"]["idealTowerLowerLuxDerived"]:.3f} lx ideal lower; FAIL -> PASS at 30 lx')

if __name__=="__main__":
    main(Path(sys.argv[1]) if len(sys.argv)>1 else HERE.parent/"results"/"night")
