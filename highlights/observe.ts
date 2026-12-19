import type {Race} from "../prix/race";
import type {Driven} from "../royale/driven";
import {position} from "../royale/match";
import type {Observation} from "./pick";

export function observePrix(game:Race,rows:Observation[],old:number[]){
  const tick=game.tick;
  const hit=game.props?.biggest;
  if(hit?.count){
   const best=rows.find(r=>r.kind==="carnage");
   if(!best)rows.push({kind:"carnage",tick:hit.tick,seat:hit.seat,value:hit.count});
   else if(hit.count>best.value)Object.assign(best,{tick:hit.tick,seat:hit.seat,value:hit.count});
  }
  const order=game.standings().map(r=>r.i);
  if(old.length&&old[0]!==order[0]&&old[1]===order[0]&&order[1]===old[0]){
   const a=game.runners[order[0]!]!,b=game.runners[order[1]!]!,gates=game.fit.gates;
   const route=gates[a.gate]?.routes[a.route];
   if(route&&a.gate===b.gate&&a.route===b.route&&a.speed>0&&b.speed>0&&!a.finish&&!b.finish){
    const bound=Math.ceil((route.length-a.mm+gates.slice(a.gate+1).reduce((n,g)=>n+Math.max(...g.routes.map(r=>r.length)),0))/1000);
    if(bound>0&&bound<=200)rows.push({tick,seat:a.i,rival:b.i,kind:"late-pass",value:bound});
   }
  }
  old.splice(0,old.length,...order);
  if(tick%60===0&&game.runners.every(r=>r.gate>0&&!r.finish)){
   const seat=order.at(-1)!;
   if(!rows.some(r=>r.kind==="last-place"&&r.seat===seat))rows.push({tick,seat,kind:"last-place",value:order.length});
  }
  if(tick<600||tick%120!==0)return;
  const active=game.runners.filter(r=>r.speed>1000&&!r.finish).map(r=>({i:r.i,...game.pose(r)}));
  for(const a of active){
   const n=active.filter(b=>Math.abs(a.z-b.z)<1000&&Math.hypot(a.x-b.x,a.y-b.y)<=8000).length;
   if(n>=3){rows.push({tick,seat:a.i,kind:"crew-group",value:n});break}
  }
}

export function observeRolling(m:Driven,rows:Observation[]){
  const tick=m.frame;
  if(tick<600||tick%120!==0)return;
  const active=m.live.filter(c=>c.trip).map(c=>({i:c.i,...position(c,tick/60)}));
  for(const a of active){
   const n=active.filter(b=>Math.hypot(a.x-b.x,a.y-b.y)<=8).length;
   if(n>=3){rows.push({tick,seat:a.i,kind:"crew-group",value:n});break}
  }
}
