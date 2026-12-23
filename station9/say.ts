// The dump truck's status line. Words only: this reads the game and never writes to it.
//  job   the dig first, and the road on the south side. This is how the page has always opened.
//  near  the live message, then the hint for where the truck is. The dig speaks at the dig, or when nothing closer has anything to say.
import {bypass} from "./detour";
import {localTruck,type Bowl} from "./bowl";
import {nearby,parked,plain,prompt} from "./site";
import {isTouchViewport} from "../web/viewport";
import {decks} from "./klitsa/berth";
import type {Unit} from "../machines/free";

/** side: near also says which side touched, after "Check your line". */
export type Say={near:boolean;side?:boolean};
/** Read once, when the page opens. trial=N picks from the number, and nothing on the page says which it picked. trial2=N does the same for the side, with near on both times. */
export function chosen(q:URLSearchParams):Say{
 const one=q.get("trial"),two=q.get("trial2");
 if(one||two)return one?{near:coin(one)}:{near:true,side:coin(two!,"side")};
 return {near:q.get("say")==="near",side:q.get("side")==="on"};
}
// Every odd number and the even one after it hold one of each, in an order nobody can guess.
function coin(n:string,deal="say"){
 const k=Math.max(1,Math.floor(Number(n)||1));let h=2166136261;
 for(const c of deal+Math.ceil(k/2))h=Math.imul(h^c.charCodeAt(0),16777619);
 h^=h>>>15;h=Math.imul(h,2246822519);h^=h>>>13;
 return !!((h^k)&1);
}
/** Same reach as the dig's own "Follow the west route". */
export const atDig=(t:{x:number;y:number})=>Math.abs(t.x)<=140&&t.y>=-120&&t.y<=270;
/** The two ends of the trip. They read the same in both settings, so they are no part of either trial. */
export function ends(u:Unit){
 const {x,y,h}=u.c.pose,touch=isTouchViewport();
 // Station 9's doors are ahead and the pumper is on the right, so the first move is back. It stops talking once the truck has backed up and is pulling forward.
 if(u.metres<40&&Math.abs(x-73000)<4000&&y> -4000&&y<14000&&Math.sin(h*Math.PI/180)>.9&&(u.c.v<50||u.metres> -1))
  return y>4500?"Back up first  ·  Hold "+(touch?"Brake / R":"S"):"Far enough  ·  Now "+(touch?"Gas":"W")+", and turn onto the road";
 return u.metres>150&&parked(u)?"Home  ·  Parked  ·  "+(touch?"Exit cab":"E")+" to step out":"";
}
/** What the line says at one tick. closer is whatever the ramp, salvage or freight yard under the truck has to say. going is the way to the place picked on the map, word for word. */
export function line(say:Say,u:Unit,tick:number,job:Bowl,closer?:string,going?:string){
 const t=localTruck(u.c),dig=job.excavating,p=u.c.pose,live=u.until>tick?u.notice:"";
 if(!dig&&!live){const end=ends(u);if(end||going)return end||going!}
 // With an empty bed and the dig behind you, nothing says you are going back to it. Station 9 is the nearest thing with a name.
 const astray=!dig&&!job.bed&&(u.c.v<0?-1:1)*(t.x*Math.cos(t.h)+t.y*Math.sin(t.h))>0?prompt(u,true):"";
 if(say.near){
  if(live)return plain(live)+(say.side&&/Check your line$/.test(live)?" · Too far "+decks.get(u)!.side:"");
  const here=dig||atDig(t)?"":closer||nearby(u)||astray;
  if(here)return here;
 // On the south road, Chester's hill and the ferry, the way ahead matters more than the way to the dig.
 }else if(!dig&&p.y< -52000&&p.x>105000)return live&&plain(live)||prompt(u,true);
 // Whatever stopped the truck comes first, with a load aboard or at the dig too.
 else if(!dig&&live)return plain(live);
 else if(!dig&&!atDig(t)&&!job.bed){const here=closer||nearby(u)||astray;if(here)return here}
 const cue=job.tooth&&!dig&&job.bed&&!job.spoil(t)?bypass(t):"";
 return (cue||job.hint(t))+(job.tooth?" · "+job.tooth.shower.label:"");
}
/** The line over time. The game keeps a refusal for 0.75 s. near keeps it until the truck moves or the hint under it changes, so lifting off the gas does not bring back "Green". */
export function speaker(say:Say){
 let said="",spot="",under="";
 return (u:Unit,tick:number,job:Bowl,closer?:string,going?:string)=>{
  if(!say.near)return line(say,u,tick,job,closer,going);
  const rest=line(say,u,Infinity,job,closer,going),{x,y,h}=u.c.pose,at=[x,y,h].join(),hint=rest.replace(/\d+/g,"#");
  if(u.until>tick){said=line(say,u,tick,job,closer,going);spot=at;under=hint}
  else if(at!==spot||hint!==under)said="";
  return said||rest;
 };
}
