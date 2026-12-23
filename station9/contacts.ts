import type {Practice,Site} from "../machines/free";
import {pose} from "./site";

// Reuse the driving referee's first contact. A 60 mm proximity warning or
// unresolved sweep is never a hit. The next tick sweeps the rebound normally.
export function contactResponse(world:Site){
 const ids=new Set(world.obstacles.map(b=>b.id));
 const recent=new Map<string,number>();
 let last:{tick:number;target:string;crew:string;speed:number;east:number;north:number;up:number}|undefined;
 return {
  get last(){return last},
  save:()=>({last,recent:[...recent]}),
  load(a:{last?:typeof last;recent:[string,number][]}){last=a.last;recent.clear();for(const [id,tick] of a.recent)recent.set(id,tick)},
  step(game:Practice,start:number,speeds:number[]){
   for(const e of game.match.log.slice(start)){
    const d=e.call?.detail as {state?:string;id?:string;witness?:{obstacle?:string;layer?:string}}|undefined;
    const target=d?.id;
    if(!target||d?.state!=="blocked"||d.witness?.obstacle!==target)continue;
    if(!ids.has(target)&&!target.startsWith('["crew",'))continue;
    const i=game.units.findIndex(u=>u.c.id===e.crew);
    if(i<0||!Number.isFinite(speeds[i])||Math.abs(speeds[i])<2500)continue;
    const unit=game.units[i],c=unit.c;
    if(c.v!==0||game.match.tick-(recent.get(c.id)??-100)<18)continue;
    const layer=c.def.layers.find(l=>l.id===d.witness?.layer);
    if(!layer)continue;
    recent.set(c.id,game.match.tick);
    const p=pose(unit),f=layer.x[speeds[i]>0?1:0]/1000,w=(layer.y[0]+layer.y[1])/2000;
    last={tick:game.match.tick,target,crew:c.id,speed:speeds[i]/1000,
     east:p.x+Math.cos(p.h)*f-Math.sin(p.h)*w,north:p.y+Math.sin(p.h)*f+Math.cos(p.h)*w,
     up:p.z+f*Math.sin(p.pitch)+layer.z[0]/1000+.15};
    // Drop zones have their own stop and destruction rules.
    if(!/^(Freight|Salvage) 0/.test(target))c.v=-Math.sign(speeds[i])*Math.min(1250,.15*Math.abs(speeds[i]));
   }
  }
 };
}
