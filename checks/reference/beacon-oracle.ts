// Supplied v0.2 oracle with imports adapted for standalone checks. Bed-point rounding mirrors the live host.
import {PADS,PICKUP} from "./oracle-game";
import type {CrewState,Match} from "./oracle-game";
export function bedPoint(c:CrewState){
 const h=c.pose.h*Math.PI/180,d=c.def.type==="walker"?0:1500;
 return {x:Math.round((c.pose.x+Math.cos(h)*d)*1e6)/1e6,y:Math.round((c.pose.y+Math.sin(h)*d)*1e6)/1e6};
}
export function initialBeacon(){return {x:PICKUP.x,y:PICKUP.y,carrier:null as string|null,dwell:{} as Record<string,number>,lock:{} as Record<string,number>}}
function event(m:Match,c:CrewState,text:string,detail?:unknown){
 m.log.push({tick:m.tick,crew:c.id,call:{basis:"game-rule",text:c.id+" "+text,detail}});
}
export function drop(m:Match,c:CrewState,why:string){
 if(!c.carrying)return;
 const b=m.state.beacon;c.carrying=false;Object.assign(b,bedPoint(c),{carrier:null,dwell:{}});
 b.lock[c.id]=m.tick+120;event(m,c,"dropped the Beacon · "+why);
}
export function capture(m:Match){
 const b:ReturnType<typeof initialBeacon>=m.state.beacon;
 const owner=m.crews.find(c=>c.id===b.carrier);
 if(owner){
  if(owner.holdUntil>m.tick){drop(m,owner,"survey hold");return}
  Object.assign(b,bedPoint(owner));const p=PADS[owner.team]!;
  if(Math.abs(b.x-p.x)<=p.half && Math.abs(b.y-p.y)<=p.half){
   owner.carrying=false;m.scores[owner.team]=m.scores[owner.team]!+1;
   event(m,owner,"delivered the Beacon",{team:owner.team,score:m.scores[owner.team]});m.state.beacon=initialBeacon();
  }
  return;
 }
 const ready:{c:CrewState,d:number}[]=[];
 for(const c of m.crews){
  const p=bedPoint(c),d=Math.hypot(b.x-p.x,b.y-p.y);
  if(c.def.type==="walker"||c.holdUntil>m.tick||Math.abs(c.v)>=1500||d>=PICKUP.r||m.tick<(b.lock[c.id]??0)){delete b.dwell[c.id];continue}
  if(m.tick-(b.dwell[c.id]??=m.tick)>=42)ready.push({c,d});
 }
 if(!ready.length)return;
 ready.sort((a,b)=>a.d-b.d);const tied=ready.filter(x=>Math.abs(x.d-ready[0]!.d)<1e-6);
 if(tied.length>1)m.rng=(Math.imul(m.rng,1664525)+1013904223)>>>0;
 const c=ready[m.rng%tied.length]!.c;
 c.carrying=true;b.carrier=c.id;b.dwell={};Object.assign(b,bedPoint(c));event(m,c,"picked up the Beacon");
}
