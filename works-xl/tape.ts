// R2-only race recorder. The first crew supplies keys and the other seven run
// the normal deterministic bot controller. Each run is [ticks, held key mask].
import {digest} from "../spine/history";
import {FilledHeat} from "./filled";
import {Key} from "./track";

type Run=[number,number];
export type Tape={
 revision:2; crews:8; index:number; mask:number; map:string;
 inputs:Run[]; ticks:number; hash:string;
};

function session(index:number,mask:number){
 const game=new FilledHeat(index,mask,{d17Trench:"off"});
 if(game.drivers.length!==8)throw Error("Wrong XL grid");
 const {yard}=game,controlled=yard.machines.filter(m=>m.phase);
 const map=digest({track:game.track,sites:yard.sites,machines:yard.machines.map(
  ({id,area,solids,barrier})=>({id,area,solids,barrier}))});
 const header={revision:2,crews:8,index,mask,map} as const;
 const trace:string[]=[];
 const step=(key:number)=>{
  if(game.tick>=60000||game.done)throw Error("Input after limit or flag");
  if(!Number.isInteger(key)||key<0||key>(Key.Gas|Key.Brake|Key.Left|Key.Right|Key.Fire))
   throw Error("Invalid XL input");
  const before=game.events.length;
  game.step(key);
  // Full-precision driver states, including pad cooldowns, plus each event
  // exactly once. Clock order is pinned by the machine list in the header.
  trace.push(digest([game.tick,key,game.drivers,game.events.slice(before),yard.snapshot(),
   controlled.map(m=>yard.phase(m.id))]));
 };
 return {game,header,trace,step,hash:()=>digest({...header,trace})};
}

export function record(index:number,mask:number,control:(tick:number)=>number):Tape{
 const {game,header,step,hash}=session(index,mask),inputs:Run[]=[];
 while(!game.done){
  const key=control(game.tick),last=inputs.at(-1);
  if(last&&last[1]===key)last[0]++;
  else inputs.push([1,key]);
  step(key);
 }
 return {...header,inputs,ticks:game.tick,hash:hash()};
}

export function replay(tape:Tape){
 const {index,mask,revision,crews,map,ticks,inputs}=tape;
 if(revision!==2||crews!==8||!Number.isInteger(ticks)||ticks<1||ticks>60000)throw Error("Invalid XL tape");
 const {game,header,trace,step,hash}=session(index,mask);
 if(map!==header.map)throw Error("Wrong XL map");
 for(const [count,key] of inputs){
  if(!Number.isInteger(count)||count<1||count+game.tick>ticks)throw Error("Invalid XL input run");
  for(let i=0;i<count;i++)step(key);
 }
 if(game.tick!==ticks||!game.done)throw Error("Incomplete XL tape");
 return {trace,hash:hash()};
}
