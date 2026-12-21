/** Read-only audit of a 60 Hz observed XL tape. No host, solver, clock, or mutation. */
export type ObservedPose = Readonly<{
  tick: number; east: number; north: number; up: number;
  /** CCW from east. West = pi; positive relative yaw from west points south. */
  heading: number; pitch: number;
  /** Null or omitted means unknown, not empty/clear. Bits west to east. */
  roofMask?: number | null; occupied?: boolean | null;
}>;
export type AuditDatum = Readonly<{ toe: number; lip: number; north: number; rampHalfWidth: number;
  roofWest: number; bayWidth: number; roofHalfWidth: number; roofUp: number }>;
export type AuditRig = Readonly<{ wheelbase: number; rearTrack: number; frontTrack: number;
  back: number; front: number; halfWidth: number; bodyBottom: number; bodyTop: number }>;
export type AuditOptions = Readonly<{
  source: "measured-host" | "generated-fixture" | "solver-export"; datum?: AuditDatum; rig?: AuditRig;
  lateralTolM?: number; roofBandM?: number; maxStepM?: number;
}>;
export const XL_DATUM: AuditDatum = Object.freeze({
  toe:268,lip:236,north:96,rampHalfWidth:2.5,roofWest:213.5,bayWidth:5,roofHalfWidth:3,roofUp:6.475
});
export const XL_FLATBED: AuditRig = Object.freeze({
  wheelbase:4.99,rearTrack:1.66,frontTrack:1.80,back:-2.20,front:6.34,halfWidth:1.2,bodyBottom:.05,bodyTop:2.475
});
type V = readonly [number,number,number];
type Roof = "outside"|"not-evaluated"|"above"|"underflight"|"body-plane-strike"|"roof-edge-strike"|"partial-contact"|"geometric-bearing"|"occupied-landing";
type Kind = "toe"|"lip"|"backwards"|"skip"|"missing-tick"|"stale-tick"|"non-finite"|"missing-toe"|"missing-lip"|
  "side-observed"|"side-envelope"|Exclude<Roof,"outside"|"above"|"geometric-bearing">|"geometric-bearing";
export type ApproachWitness = Readonly<{
  kind:Kind; feature:string; tick:number|null; fromTick:number|null; fraction:number|null; tickTime:number|null;
  east:number|null; north:number|null; up:number|null; stationM:number|null; offsetM:number|null; yawRad:number|null;
  speedMps:number|null; marginM:number|null; bays?:readonly (number|null)[];
  detail:string; source:AuditOptions["source"];
}>;
const DT=1/60, E=1e-10;
const wrap=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
const angle=(a:number,b:number,t:number)=>a+wrap(b-a)*t;
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
function between(a:ObservedPose,b:ObservedPose,t:number):ObservedPose {
  return {tick:b.tick,east:lerp(a.east,b.east,t),north:lerp(a.north,b.north,t),up:lerp(a.up,b.up,t),
    heading:angle(a.heading,b.heading,t),pitch:angle(a.pitch,b.pitch,t),
    roofMask:t===1?b.roofMask:a.roofMask===b.roofMask?a.roofMask:null,
    occupied:t===1?b.occupied:a.occupied===b.occupied?a.occupied:null };
}
const FLAT: readonly [number,number][]= [[0,-1],[0,1],[1,-1],[1,1]];
function basis(p:ObservedPose){
  const ch=Math.cos(p.heading),sh=Math.sin(p.heading),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch);
  return (f:number,l:number,u:number):V=>[p.east+(f*cp-u*sp)*ch-l*sh,p.north+(f*cp-u*sp)*sh+l*ch,p.up+f*sp+u*cp];
}
function probes(p:ObservedPose,g:AuditRig){
  const map=basis(p);
  const wheels=FLAT.map(([front,side])=>map(front*g.wheelbase,side*(front?g.frontTrack:g.rearTrack)/2,0));
  const body=[g.back,g.front].flatMap(f=>[-g.halfWidth,g.halfWidth].flatMap(l=>[g.bodyBottom,g.bodyTop].map(u=>map(f,l,u))));
  return {wheels,body};
}
function extents(points:readonly V[],lo:number,hi:number):[number,number]|null {
  const ys:number[]=[];
  for(const a of points)if(a[0]>=lo&&a[0]<=hi)ys.push(a[1]);
  // The minimum/maximum of a convex hull clipped by two vertical planes is
  // at an original vertex or a chord/plane intersection. Using all chords
  // avoids needing to sort coincident corners and remains conservative.
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
    const a=points[i]!,b=points[j]!;
    for(const x of [lo,hi])if((a[0]-x)*(b[0]-x)<0)ys.push(lerp(a[1],b[1],(x-a[0])/(b[0]-a[0])));
  }
  return ys.length?[Math.min(...ys),Math.max(...ys)]:null;
}
function exactMargin(points:readonly V[],d:AuditDatum){return sideMargin(extents(points,d.lip,d.toe),d,0);}
function sideMargin(ys:[number,number]|null,d:AuditDatum,pad:number){return ys?d.rampHalfWidth-Math.max(d.north-ys[0],ys[1]-d.north)-pad:null;}
function sweep(a:ObservedPose,b:ObservedPose,d:AuditDatum,g:AuditRig){
  const ap=probes(a,g),bp=probes(b,g);
  const delta=Math.abs(wrap(b.heading-a.heading))+Math.abs(wrap(b.pitch-a.pitch));
  // Each rotated point has acceleration norm bounded by radius*delta² on
  // the declared linear-angle interpolation. Chord error <= max accel/8.
  const bodyPad=Math.hypot(Math.max(-g.back,g.front),g.halfWidth,g.bodyTop)*delta*delta/8;
  const wheelPad=Math.hypot(g.wheelbase,Math.max(g.frontTrack,g.rearTrack)/2)*delta*delta/8;
  const body=sideMargin(extents([...ap.body,...bp.body],d.lip-bodyPad,d.toe+bodyPad),d,bodyPad);
  const wm=ap.wheels.map((w,i)=>sideMargin(extents([w,bp.wheels[i]!],d.lip-wheelPad,d.toe+wheelPad),d,wheelPad));
  const observed=exactMargin(bp.body,d);
  return {body,wheels:wm,observed,bodyPad,wheelPad};
}
function slots(x:number,y:number,d:AuditDatum):number[]{
  if(Math.abs(y-d.north)>d.roofHalfWidth+E)return [];
  return [0,1,2,3].filter(i=>x>=d.roofWest+i*d.bayWidth-E&&x<=d.roofWest+(i+1)*d.bayWidth+E);
}
type P2=readonly [number,number];
function hull(points:readonly P2[]):P2[]{
  const pts=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]), cross=(a:P2,b:P2,c:P2)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  if(pts.length<2)return pts;
  function chain(list:P2[]){const res:P2[]=[];for(const p of list){while(res.length>=2&&cross(res[res.length-2]!,res[res.length-1]!,p)<=0)res.pop();res.push(p);}return res;}
  const l=chain(pts),r=chain([...pts].reverse()); return [...l.slice(0,-1),...r.slice(0,-1)];
}
function clip(polygon:readonly P2[],axis:0|1,value:number,side:-1|1):P2[]{
  const out:P2[]=[];
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i]!,b=polygon[(i+1)%polygon.length]!, av=(a[axis]-value)*side,bv=(b[axis]-value)*side;
    if(av>=-E)out.push(a);
    if(av*bv<0){const u=av/(av-bv);out.push([lerp(a[0],b[0],u),lerp(a[1],b[1],u)]);}
  }
  return out;
}
function roofClip(poly:readonly P2[],d:AuditDatum,i:number){
  const left=d.roofWest+i*d.bayWidth;
  return clip(clip(clip(clip(poly,0,left,1),0,left+d.bayWidth,-1),1,d.north-d.roofHalfWidth,1),1,d.north+d.roofHalfWidth,-1);
}
function planeSection(verts:readonly V[],z:number):P2[]{
  const pts:P2[]=[];
  for(let i=0;i<verts.length;i++){
    const a=verts[i]!;
    if(Math.abs(a[2]-z)<=E)pts.push([a[0],a[1]]);
    for(const bit of [1,2,4]){
      const j=i^bit;if(j<=i)continue;
      const b=verts[j]!,s=a[2]-z,t=b[2]-z;
      if(s*t<0){const u=s/(s-t);pts.push([lerp(a[0],b[0],u),lerp(a[1],b[1],u)]);}
    }
  }
  return hull(pts);
}
function roofAt(p:ObservedPose,d:AuditDatum,g:AuditRig,band:number){
  const e=probes(p,g);
  const plan=hull(e.body.map(([x,y])=>[x,y] as P2));
  const planHits=[0,1,2,3].filter(i=>roofClip(plan,d,i).length);
  const nominal=e.wheels.map(w=>slots(w[0],w[1],d));
  const empty={status:"outside" as Roof,bays:[null,null,null,null] as (number|null)[],margin:null as number|null,strikeBay:undefined as number|undefined};
  if(!planHits.length&&!nominal.some(n=>n.length))return empty;
  if(p.roofMask==null)return {...empty,status:"not-evaluated" as Roof};
  const mask=p.roofMask;
  const activePlan=planHits.filter(i=>mask & (1<<i));
  if(!activePlan.length)return {...empty,status:"not-evaluated" as Roof};
  const gaps=e.wheels.map(w=>w[2]-d.roofUp);
  const bays=nominal.map((list,i)=>Math.abs(gaps[i]!)<=band?(list.find(k=>mask&(1<<k))??null):null);
  const margin=-Math.max(...gaps.map(Math.abs));
  const section=planeSection(e.body,d.roofUp);
  for(let i=0;i<4;i++){
    if(!(mask&(1<<i)))continue;
    const cut=roofClip(section,d,i);
    if(!cut.length)continue;
    // Adjacent standing slabs are one nominal plane. Only exterior or
    // dropped-neighbor boundaries count as exposed east/west edges.
    const edge=cut.some(([x,y])=>((i===0||!(mask&(1<<(i-1))))&&Math.abs(x-(d.roofWest+i*d.bayWidth))<=E)||
      ((i===3||!(mask&(1<<(i+1))))&&Math.abs(x-(d.roofWest+(i+1)*d.bayWidth))<=E)||
      Math.abs(Math.abs(y-d.north)-d.roofHalfWidth)<=E);
    return {status:(edge?"roof-edge-strike":"body-plane-strike") as Roof,bays,margin,strikeBay:i};
  }
  if(bays.some(x=>x!==null)){
    if(p.occupied===true)return {status:"occupied-landing" as Roof,bays,margin,strikeBay:undefined};
    if(!bays.every(x=>x!==null))return {status:"partial-contact" as Roof,bays,margin,strikeBay:undefined};
    if(p.occupied==null)return {status:"not-evaluated" as Roof,bays,margin,strikeBay:undefined};
    return {status:"geometric-bearing" as Roof,bays,margin,strikeBay:undefined};
  }
  if(e.body.every(w=>w[2]<d.roofUp-band))return {status:"underflight" as Roof,bays,margin,strikeBay:undefined};
  return {status:gaps.every(x=>x>band)?"above" as Roof:"not-evaluated" as Roof,bays,margin,strikeBay:undefined};
}

export function auditApproach(tape:readonly ObservedPose[],opts:AuditOptions){
  const d={...(opts.datum??XL_DATUM)},g={...(opts.rig??XL_FLATBED)};
  const lat=opts.lateralTolM??.002, band=opts.roofBandM??.025, maxStep=opts.maxStepM??.25;
  if(!["measured-host","generated-fixture","solver-export"].includes(opts.source)||
    ![...Object.values(d),...Object.values(g),lat,band,maxStep].every(Number.isFinite)||
    !(d.toe>d.lip&&d.lip>d.roofWest+4*d.bayWidth&&d.bayWidth>0&&d.roofHalfWidth>0&&d.rampHalfWidth>0&&
      g.wheelbase>0&&g.rearTrack>0&&g.frontTrack>0&&g.back<0&&g.front>g.wheelbase&&g.halfWidth>0&&g.bodyBottom>=0&&g.bodyTop>g.bodyBottom&&lat>=0&&band>=0&&maxStep>0))
    throw new Error("Invalid explicit datum, dimensions, tolerance or source");
  let prev:ObservedPose|undefined, toe:ApproachWitness|null=null,lip:ApproachWitness|null=null;
  let invalid=false, lastRoof:Roof="outside";
  const events:ApproachWitness[]=[];
  const segments:{from:number;to:number;bodyMarginM:number|null;wheelMarginsM:readonly (number|null)[];observedBodyMarginM:number|null;bodyPadM:number;wheelPadM:number;}[]=[];
  let firstFailure:ApproachWitness|null=null;
  function record(kind:Kind,feature:string,raw:ObservedPose|undefined,a:ObservedPose|undefined,fraction:number|null,
    detail:string,marginM:number|null=null,bays?:readonly (number|null)[],failed=false){
    const valid=raw&&[raw.east,raw.north,raw.up,raw.heading,raw.pitch].every(Number.isFinite)?raw:undefined;
    const tick=raw&&Number.isSafeInteger(raw.tick)&&raw.tick>=0?raw.tick:null;
    const fromTick=a?.tick??null;
    const elapsed=a&&tick!==null&&tick>a.tick?(fraction??tick-a.tick)*DT:0;
    const speed=valid&&a&&elapsed>0?Math.hypot(valid.east-a.east,valid.north-a.north)/elapsed:null;
    const e:ApproachWitness={kind,feature,tick,fromTick,fraction,tickTime:tick===null?null:a&&fraction!==null?a.tick+fraction:tick,
      east:valid?.east??null,north:valid?.north??null,up:valid?.up??null,
      stationM:valid?d.toe-valid.east:null,offsetM:valid?valid.north-d.north:null,yawRad:valid?wrap(valid.heading-Math.PI):null,
      speedMps:speed,marginM,detail,source:opts.source,...(bays?{bays}:{} )};
    if(failed&&(firstFailure===null||(e.tickTime!==null&&firstFailure.tickTime!==null&&e.tickTime<firstFailure.tickTime)))firstFailure=e;
    events.push(e);return e;
  }
  function inspectRoof(raw:ObservedPose,a:ObservedPose|undefined,f:number|null){
    const roof=roofAt(raw,d,g,band);
    if(roof.status===lastRoof)return;lastRoof=roof.status;
    if(roof.status==="above"||roof.status==="outside")return;
    const detail=roof.status==="geometric-bearing"?"Four nominal tyre probes on standing bays; vacancy explicitly observed; not a load or motion clearance check":
      roof.status==="not-evaluated"?"No supported roof conclusion from the observed pose, standing mask and vacancy metadata":"Geometry sampled against standing nominal top planes";
    const feature=roof.strikeBay===undefined?"xl:roof":"xl:roof-bay-"+roof.strikeBay;
    record(roof.status,feature,raw,a,f,detail,roof.margin,roof.bays,roof.status!=="geometric-bearing"&&roof.status!=="not-evaluated");
  }
  for(const b of tape){
    if(!b||!Number.isSafeInteger(b.tick)||b.tick<0||![b.east,b.north,b.up,b.heading,b.pitch].every(Number.isFinite)||
      (b.roofMask!=null&&(!Number.isInteger(b.roofMask)||b.roofMask<0||b.roofMask>15))||(b.occupied!=null&&typeof b.occupied!=="boolean")){
      record("non-finite","xl:tape",b,prev,null,"Invalid pose or metadata; no interpolation",null,undefined,true);invalid=true;break;
    }
    const a=prev;prev=b;
    if(!a){inspectRoof(b,undefined,null);continue;}
    if(b.tick!==a.tick+1){
      record(b.tick<=a.tick?"stale-tick":"missing-tick","xl:tape",b,a,null,"Expected the next 60 Hz tick; break, do not bridge missing input",null,undefined,true);
      invalid=true;break;
    }
    const span=Math.hypot(b.east-a.east,b.north-a.north,b.up-a.up);
    if(span>maxStep+E||Math.abs(wrap(b.heading-a.heading))>Math.PI/4||Math.abs(wrap(b.pitch-a.pitch))>Math.PI/4){
      record("skip","xl:tape",b,a,null,"Pose delta beyond audit interpolation envelope; no crossing assigned",maxStep-span,undefined,true);
      invalid=true;break;
    }
    for(const [kind,x] of [["toe",d.toe],["lip",d.lip]] as const){
      if(a.east>x&&b.east<=x){
        const f=(x-a.east)/(b.east-a.east),p=between(a,b,f);
        const e=record(kind,"ramp:"+kind,p,a,f,"Westbound rear-axle crossing on the contiguous observed segment");
        const measured={...e,speedMps:Math.hypot(b.east-a.east,b.north-a.north)/DT};
        events[events.length-1]=measured;
        if(kind==="toe")toe??=measured;else lip??=measured;
      }else if(a.east<x&&b.east>=x){
        const f=(x-a.east)/(b.east-a.east);
        record("backwards","ramp:"+kind,between(a,b,f),a,f,"Eastbound boundary crossing; not a westbound approach",null,undefined,true);
      }
    }
    if(Math.min(a.east,b.east)<=d.toe&&Math.max(a.east,b.east)>=d.lip){
      const k=sweep(a,b,d,g);
      segments.push({from:a.tick,to:b.tick,bodyMarginM:k.body,wheelMarginsM:k.wheels,observedBodyMarginM:k.observed,bodyPadM:k.bodyPad,wheelPadM:k.wheelPad});
      const wheels=k.wheels.filter((x):x is number=>x!==null);
      const minimum=Math.min(k.body??Infinity,...wheels);
      if(minimum< -lat){
        const observed=k.observed!==null&&k.observed< -lat;
        record(observed?"side-observed":"side-envelope",observed?"ramp:body":"ramp:swept-envelope",b,a,observed?1:null,
          observed?"Observed box extends past the usable side":"Conservative swept bound extends past the usable side; possible, not proved contact",
          minimum,undefined,true);
      }
    }
    if(a.roofMask!=null&&a.roofMask===b.roofMask&&a.occupied!=null&&a.occupied===b.occupied){
      const grid=[.25,.5,.75];
      const aw=probes(a,g).wheels,bw=probes(b,g).wheels;
      for(let i=0;i<4;i++){
        const az=aw[i]![2]-d.roofUp,bz=bw[i]![2]-d.roofUp;
        if(az>0&&bz<=0){
          let lo=0,hi=1;
          for(let j=0;j<22;j++){const m=(lo+hi)*.5;if(probes(between(a,b,m),g).wheels[i]![2]>d.roofUp)lo=m;else hi=m;}
          grid.push(hi);
        }
      }
      for(const f of [...new Set(grid)].sort((x,y)=>x-y))if(f<1)inspectRoof(between(a,b,f),a,f);
    }
    inspectRoof(b,a,1);
  }
  if(!invalid&&!toe)record("missing-toe","ramp:toe",prev,undefined,null,"No observed westbound toe crossing",null,undefined,true);
  else if(!invalid&&!lip)record("missing-lip","ramp:lip",prev,undefined,null,"No observed westbound lip crossing",null,undefined,true);
  if(!invalid&&toe&&lip&&lip.tickTime!<=toe.tickTime!){
    record("skip","ramp:ordering",prev,undefined,null,"Lip occurred before toe; run evidence is incomplete",null,undefined,true); invalid=true;
  }
  events.sort((a,b)=>(a.tickTime??Infinity)-(b.tickTime??Infinity));
  return {source:opts.source,clockHz:60,datum:d,dimensions:g,tolerance:{lateralM:lat,roofBandM:band,maxStepM:maxStep},
    coverage:invalid?"rejected":toe&&lip?"observed-crossings":"incomplete",toe,lip,firstFailure:firstFailure as ApproachWitness|null,segments,events,
    finalRoof:lastRoof};
}
