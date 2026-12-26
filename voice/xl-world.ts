// Snapshots are sampled on the fixed simulation clock. Never keep mutable
// mechanism objects as history, especially the hoist and the ferry toe.
import type {Point} from "./xl-stage";
import type {FX} from "./xl-bank";
import {treeSolids,type TreeSolid} from "../station9/tree-solids";
import {underRoof} from "../station9/hour";
import {hoist} from "../station9/climb-routes";
import {X,reach,mouth,invert} from "../station9/creek-grade";
import {fixtures} from "../station9/job-bank";

export type WorldAudio={
 heavy:boolean;turning?:boolean;placement?:{kind:string;tick:number};
 creek?:{depth:number[];flow:number[]};
 car?:{gateA:number;gateB:number;floor:number};
 ramp?:Point&{far:boolean;over:number[]};
};
type Listener=Point&{world?:WorldAudio};
const range=(p:Point,q:Point)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export class WorldCues{
 private last?:WorldAudio;
 private sliding=0;
 constructor(private trees:readonly TreeSolid[]=treeSolids){}
 reset(){this.last=undefined;this.sliding=0}
 tick(f:Listener,loops:Map<FX,Point>,shot:(id:FX,p:Point)=>void){
  const w=f.world,prev=this.last;
  if(!w){this.reset();return false}
  this.last=w;
  function bed(id:FX,p:Point,k=1){
   const gain=k*clamp((56-range(f,p))/18);
   if(gain>.002)loops.set(id,{...p,gain});
  }
  let nearest=56,wood:Point|undefined;
  for(const t of this.trees){
   if(t.kind!=="trunk"||Math.abs(t.x-f.x)>nearest)continue;
   const p={x:t.x,y:t.y,z:Math.min(t.top,Math.max(f.z,t.bottom))},d=range(f,p);
   if(d<nearest){nearest=d;wood=p}
  }
  if(wood)bed("woods",wood,.46);
  if(w.turning)bed("gate-wheel",{x:fixtures.gate.x,y:fixtures.gate.y,z:1});
  const bag=w.placement;
  if(prev&&bag&&bag!==prev.placement&&(bag.kind==="west"||bag.kind==="east")){
   const {x,y}=fixtures[bag.kind],p={x,y,z:0};
   if(range(f,p)<45)shot("sandbag",p);
  }
  const a=prev?.car,b=w.car;
  if(a&&b&&((a.gateA>0&&b.gateA===0)||(a.gateB>0&&b.gateB===0))){
   const p={x:hoist.x,y:hoist.y,z:b.floor+1};
   if(range(f,p)<45)shot("hoist-gate",p);
  }
  const r=w.ramp,old=prev?.ramp;
  if(r&&prev&&(!old||r.far!==old.far)&&range(f,r)<80)shot("ferry-ramp",r);
  // A seated steel toe bears on the steel deck. Require actual change of
  // overlap at the same corner for six successive steps. Values are mm.
  const travel=r&&old&&r.far===old.far?Math.max(0,...r.over.map((v,i)=>
   v>0&&old.over[i]>0?Math.abs(v-old.over[i]):0)):0;
  this.sliding=travel>.05?this.sliding+1:0;
  if(r&&this.sliding>=6)bed("scrape-steel",r,Math.min(.65,travel*.4));
  if(w.creek){
   const y=Math.max(mouth,Math.min(470,f.y)),i=reach(y);
   const h=w.creek.depth[i],q=Math.abs(w.creek.flow[i]);
   const p={x:X,y,z:Math.min(0,invert(y)+h)};
   // Low and high are two recordings of one emitter, not two full beds.
   const mix=clamp((h-.6)/2+q/15),strength=clamp(h*3)*(.35+.65*clamp(q/2));
   bed("creek-low",p,strength*Math.sqrt(1-mix));
   bed("creek-flood",p,strength*Math.sqrt(mix));
  }
  const covered=w.heavy&&underRoof(f.x,f.y,f.z+1.5);
  if(covered)bed("rain-heavy",f,.78);
  return covered;
 }
}
