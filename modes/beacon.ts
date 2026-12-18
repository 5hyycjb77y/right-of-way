import { advance,clock,highest,HZ,nextRng,open,roster,seed32,teamIds,validEvent,zeros,type BeaconCrewFrame,type Clock,type CrewInfo,type Mode,type Point } from "./contract";
export interface Pad extends Point { readonly half: number }
export interface BeaconBoard { readonly pickup: Point & { readonly r: number }; readonly pads: Readonly<Record<string,Pad>> }
export interface BeaconToken extends Point {
 readonly carrier: string | null;
 readonly dwell: Readonly<Record<string,number>>;
 readonly lock: Readonly<Record<string,number>>;
}
export interface BeaconState extends Clock {
 readonly crews: readonly CrewInfo[]; readonly points: Record<string,number>;
 readonly rng:number; readonly token:BeaconToken; readonly board:BeaconBoard; readonly lastFrame:number;
}
const finitePoint = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y);
const token = (p: Point): BeaconToken => ({x:p.x,y:p.y,carrier:null,dwell:{},lock:{}});
function bedPoint(c: BeaconCrewFrame, walker: boolean) {
 const h=c.h*Math.PI/180,d=walker?0:1500;
 // Match the v0.2 host's accepted-pose quantisation (1e-6 mm).
 return {x:Math.round((c.x+Math.cos(h)*d)*1e6)/1e6,y:Math.round((c.y+Math.sin(h)*d)*1e6)/1e6};
}
export function createBeacon(board:BeaconBoard, opts:{overtimeTicks?:number}={}): Mode<BeaconState> {
 const endAt=300*HZ,ot=opts.overtimeTicks ?? 0;
 if (!Number.isSafeInteger(ot)||ot<0) throw new Error("Invalid overtime");
 const dropped=(s:BeaconState,crew:string,p:Point):BeaconState =>
  ({...s,token:{...s.token,...p,carrier:null,dwell:{},lock:{...s.token.lock,[crew]:s.tick+120}}});
 function finish(s:BeaconState):BeaconState {
  if(s.end || s.tick < endAt) return s;
  const end=highest(s.points,"five-minute buzzer");
  return end.draw && ot>0 && s.tick < endAt+ot ? s :
   {...s,end:s.tick>=endAt+ot && ot>0 ? {...end,reason:"overtime buzzer"} : end};
 }
 return {
  id:"capture-the-beacon",
  init(seed,crews) {
   const cc=roster(crews),teams=teamIds(cc);
   if(teams.length!==2 || !finitePoint(board.pickup) || !Number.isFinite(board.pickup.r) || board.pickup.r<=0)
    throw new Error("Beacon requires two teams and an authored pickup");
   for (const id of teams) {
    const pad=Object.hasOwn(board.pads,id) ? board.pads[id] : undefined;
    if(!pad||!finitePoint(pad)||!Number.isFinite(pad.half)||pad.half<=0) throw new Error("Missing authored home pad: "+id);
   }
   const snap={pickup:{...board.pickup},pads:Object.fromEntries(teams.map(t=>[t,{...board.pads[t]!}]))};
   return {...clock(),lastFrame:-1,crews:cc,points:zeros(teams),rng:seed32(seed),token:token(snap.pickup),board:snap};
  },
  onEvent(s,e) {
   if(!validEvent(s,e)) return s;
   let n=finish({...s,tick:e.tick,seq:e.seq});
   if(n.end || e.basis!=="game rule") return n;
   if(e.kind==="beacon-drop") {
    return n.token.carrier===e.crew && finitePoint(e.point) ? dropped(n,e.crew,e.point) : n;
   }
   if(e.kind!=="beacon-frame"||e.tick===n.lastFrame) return n;
   const byId=new Map(e.crews.map(c=>[c.id,c]));
   if(e.crews.length!==n.crews.length||byId.size!==n.crews.length||n.crews.some(c=>{
    const f=byId.get(c.id);
    return !f || !finitePoint(f)||!Number.isFinite(f.h)||!Number.isFinite(f.v)||!Number.isSafeInteger(f.holdUntil);
   })) return {...n,token:{...n.token,dwell:{}}};
   const b=n.token;
   const contiguous = n.lastFrame === e.tick-1;
   n={...n,lastFrame:e.tick,rng:e.rng===undefined ? n.rng : seed32(e.rng)};
   if(b.carrier!==null) {
    const own=n.crews.find(c=>c.id===b.carrier)!;
    const frame=byId.get(own.id)!,p=bedPoint(frame,frame.onFoot??(own.machine==="walker"));
    if(frame.holdUntil>e.tick) return dropped(n,own.id,p);
    const pad=n.board.pads[own.team]!;
    if(Math.abs(p.x-pad.x)<=pad.half&&Math.abs(p.y-pad.y)<=pad.half) {
     const points={...n.points,[own.team]:n.points[own.team]!+1};
     return {...n,points,token:token(n.board.pickup),
      end:points[own.team]!>=3 || (ot>0 && e.tick>=endAt) ?
       {over:true,winner:own.team,reason:e.tick>=endAt?"sudden-death delivery":"three Beacon deliveries"}:null};
    }
    return {...n,token:{...b,...p}};
   }
   const dwell=contiguous ? {...b.dwell} : {};
   const ready:{id:string; p:Point; d:number}[]=[];
   for(const c of n.crews) {
    const f=byId.get(c.id)!, p=bedPoint(f,f.onFoot??(c.machine==="walker")), d=Math.hypot(b.x-p.x,b.y-p.y);
    if((f.onFoot===undefined&&c.machine==="walker")||f.holdUntil>e.tick||Math.abs(f.v)>=1500||d>=n.board.pickup.r||e.tick<(b.lock[c.id]??0)){
     delete dwell[c.id]; continue;
    }
    if(e.tick-(dwell[c.id]??=e.tick)>=42) ready.push({id:c.id,p,d});
   }
   if(!ready.length) return {...n,token:{...b,dwell}};
   ready.sort((a,b)=>a.d-b.d);
   const tied=ready.filter(x=>Math.abs(x.d-ready[0]!.d)<1e-6);
   const rng=tied.length>1 ? nextRng(n.rng):n.rng, c=tied[rng%tied.length]!;
   return {...n,rng,token:{...b,...c.p,carrier:c.id,dwell:{}}};
  },
  onTick(s,tick) {return advance(s,tick)?finish({...s,tick}):s;},
  score:s=>({...s.points}), result:s=>open(s,s.tick>=endAt?"sudden-death":"carry the Beacon to your pad"),
  rules:()=>[
   {rule:"Crew shifts allow foot pickup. Strict ring and speed < 1,500 mm/s for 42 completed ticks; three deliveries or 5:00 buzzer.",basis:"game rule"},
   {rule:"Survey hold drops the carried Beacon and bars re-pickup by that crew for 120 ticks.",basis:"game rule"},
   ...(ot>0?[{rule:"Tied at the buzzer: first overtime delivery wins, otherwise draw at the configured deadline.",basis:"game rule" as const}]:[]),
   {rule:"Motion, sight and confinement certification stay in the referee.",basis:"certified"},
   {rule:"Breaker-driven blackout, glare and exterior panic-door behavior do not score.",basis:"pending"}],
 };
}
