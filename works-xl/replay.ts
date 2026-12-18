import {Heat,Key} from "./track";
import {Contraction} from "./contraction";
import {digest} from "../spine/history";
export function replay(index:number,mask:number,interactive=false){
 const session={d17Trench:"off"},game=index===3?new Contraction(session,!interactive):new Heat(index,mask,session,!interactive);
 const ticks:number[]=[];let hash=2166136261;
 function mix(n:number){hash=Math.imul(hash^(n|0),16777619)>>>0}
 while(!game.done&&game.tick<36000){
  const input=interactive?(game.tick===10?Key.Pickup:game.tick>360&&game.tick<410?Key.Brake:Key.Gas):0;
  game.step(input);mix(input);mix(game.events.length);
  if(game instanceof Heat)for(const c of game.drivers){mix(c.index);mix(c.s*1000);mix(c.v*1000);mix(c.side*1000);mix(c.ammo);mix(c.finish)}
  else for(const c of game.crews){const p=game.pos(c);mix(p.x*1000);mix(p.y*1000);mix(c.out);mix(c.score);mix(+c.shuttle);mix(+c.ko)}
  ticks.push(hash);
 }
 if(!game.done)throw Error("Stalled");
 return {index,mask,interactive,tick:game.tick,seconds:game.tick/60,m:game instanceof Heat?game.track.total:0,
  hash:digest({ticks,events:game.events}),events:game.events,trace:ticks};
}
export function suite(){return [...[0,1].flatMap(i=>[0,1].map(mask=>replay(i,mask))),...Array.from({length:8},(_,mask)=>replay(2,mask)),replay(3,0),replay(1,0,true),replay(3,0,true)]}
