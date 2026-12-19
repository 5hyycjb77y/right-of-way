import xl from "./works-xl.json";
import data from "./courses.json";
import original from "../works/works-map.v3.json";
import {digest} from "../spine/history";
export {xl,data};
export const points:Record<string,number[]>=xl.nodesM,edges:Record<string,typeof xl.edges[keyof typeof xl.edges]>=xl.edges;
export const widths=new Map(xl.lanes.map(l=>[l.id,l.widthM]));
export const bits={bridge:1,gallery:2,west:4};
export type Fork=keyof typeof bits;
export type State={d17Trench?:string};
export const pin="108a62db406daa66df7e7ebcde72383e428655d4ce599f3d7ababd54e96ef062";
export function preflight(state:State){
 if(state?.d17Trench!=="off")throw Error("Heat held · D17 must be confirmed off");
 if(xl.baseByteSha256!==pin||xl.origin!==original.origin||xl.units!=="m"||original.units!=="metres"||
  digest(xl.lanes.slice(0,17))!==digest(original.lanes)||digest(original.gatesM)!==digest(xl.gatesM)||
  digest(original.districts)!==digest(xl.districts)||xl.toySites.some(t=>t.startsEnabled||t.status!=="not_proven"))
  throw Error("XL map does not match Works");
}
export function segment(id:string,a:string){
 const e=edges[id];if(!e||e.a!==a&&e.b!==a)throw Error("Broken checkpoint "+id);
 const b=e.a===a?e.b:e.a,[x,y]=points[a],[u,v]=points[b],len=e.lengthM;
 return {id,a,b,x,y,dx:(u-x)/len,dy:(v-y)/len,len,width:widths.get(e.laneId)!,lane:e.laneId};
}
export type Segment=ReturnType<typeof segment>;
export function line(index:number,mask:number,state:State){
 return courseLine(data.courses[index],mask,state);
}
export function courseLine(card:typeof data.courses[number],mask:number,state:State){
 preflight(state);const out=[];let node=card.start,total=0;
 for(const [leg,steps] of card.legs.entries())for(const s of steps){
  const key=("fork" in s?s.fork:undefined) as Fork|undefined,f=key&&data.forks[key];
  const name=key&&f?(mask&bits[key]?f.controlled:f.plain):s.name;
  if(f&&node!==f.from)throw Error("Fork start");
  for(const id of f?(f.lines as Record<string,string[]>)[name]:("edges" in s?s.edges!:[])){
   const p=segment(id,node),site=xl.siteOnlyGovernorLaneIds.includes(p.lane);
   if(site&&card.class!=="Mixed")throw Error("Site governor required");
   const limit=card.class==="Site"||site?20:p.lane==="lane-north-bridge"?38:50;
   const pads=xl.reloadPads.filter(k=>k.edgeId===id).map(k=>({id:k.id,at:(p.a===edges[id].a?k.progressFromA:1-k.progressFromA)*p.len}));
   out.push({...p,leg,name,limit,pads,start:total});node=p.b;total+=p.len;
  }
  if(f&&node!==f.to)throw Error("Fork exit");
 }
 if(node!==card.start)throw Error("Open circuit");
 return {card,path:out,total};
}
export type Track=ReturnType<typeof line>;
export const enum Key{Gas=1,Brake=2,Left=4,Right=8,Fire=16,Pickup=32}
export const refill=(ammo:number)=>Math.min(3,ammo+1);
export function rig(i:number){return {i,s:0,v:0,side:0,index:0,ammo:1,cool:0,slow:0,finish:0,next:{} as Record<string,number>}}
export type Driver=ReturnType<typeof rig>;
export function place(p:Segment,s:number,side=0){
 return {x:p.x+p.dx*s-p.dy*side,y:p.y+p.dy*s+p.dx*side,dx:p.dx,dy:p.dy};
}
// Six simulated minutes without forward progress, longer than every archived XL run.
export const HEAT_IDLE_TICKS=6*60*60;
export class Heat{
 private lastProgress=0;
 tick=0;drivers=Array.from({length:6},(_,i)=>rig(i));events:(number|string)[][]=[];track:Track;
 constructor(public index:number,public mask:number,public state:State,public watch=false){
  this.track=this.route(index,mask,state);
 }
 protected route(index:number,mask:number,state:State){return line(index,mask,state)}
 slot(i:number){return this.watch?i:i===0?3:i<=3?i-1:i}
 get dnf(){return !this.watch&&this.tick-this.lastProgress>=HEAT_IDLE_TICKS}
 get done(){return !!this.drivers[0].finish||this.dnf}
 pos(c:Driver,ahead=0){
  const list=this.track.path;let i=c.index;
  while(i+1<list.length&&c.s+ahead>=list[i+1].start)i++;
  return place(list[i],c.s+ahead-list[i].start,c.side);
 }
 // The original tape uses the unobstructed route. Only R2 supplies a referee.
 protected automatic(i:number){return this.watch||i>0}
 protected controls(_i:number,key:number){return key}
 protected admits(_driver:Driver,_distance:number,_side:number){return true}
 step(input=0){
  if(this.state.d17Trench!=="off")throw Error("D17 changed · heat held");
  if(this.done)return;this.tick++;
  const {path,total}=this.track;
  for(const c of this.drivers){
   if(c.finish||this.tick<=this.slot(c.i)*54)continue;
   const bot=this.automatic(c.i),p=path[c.index],next=path[c.index+1],to=p.start+p.len-c.s;
   let target=p.limit/3.6;
   if(next){
    const corner=next.dx!==p.dx||next.dy!==p.dy;
    const k=Math.min(next.limit/3.6,corner?(p.limit<=20?3.5:6.6):100);
    target=Math.min(target,Math.sqrt(k*k+2*5.1*Math.max(0,to-.25)));
   }
   if(bot)target*=1-c.i*.006;
   if(c.slow>this.tick)target*=.58;
   const key=bot?Key.Gas:this.controls(c.i,input),gas=(key&Key.Gas)&&!(key&Key.Brake);
   const dv=gas?Math.min(3.7/60,Math.max(-6/60,target-c.v)):-(key&Key.Brake?7.5:1.8)/60;
   c.v=Math.max(0,Math.min(p.limit/3.6,c.v+dv));
   const edge=p.width/2-1.28;
   const side=Math.max(-edge,Math.min(edge,c.side+((key&Key.Left?1:0)-(key&Key.Right?1:0))*.055));
   if(!this.admits(c,c.v/60,side)){c.v=0;continue}
   c.side=side;
   const old=c.s;c.s+=c.v/60;
   if(c.i===0&&c.s>old)this.lastProgress=this.tick;
   for(const pad of p.pads)if(old<p.start+pad.at&&c.s>=p.start+pad.at&&this.tick>=(c.next[pad.id]??0)){
    c.next[pad.id]=this.tick+480;c.ammo=refill(c.ammo);this.events.push([this.tick,c.i,"pad",pad.id,c.ammo]);
   }
   if(key&Key.Fire&&c.ammo&&this.tick>=c.cool){
    const hit=this.drivers.filter(d=>d.index===c.index&&d.s>c.s&&d.s-c.s<38&&!d.finish).sort((a,b)=>a.s-b.s)[0];
    if(hit){c.ammo--;hit.slow=this.tick+90;c.cool=this.tick+120;this.events.push([this.tick,c.i,"tag",hit.i])}
   }
   if(c.s>=total){c.finish=this.tick;c.s=total;this.events.push([this.tick,c.i,"flag"])}
   else if(next&&c.s>=next.start){c.index++;if(next.leg!==p.leg)this.events.push([this.tick,c.i,"gate",next.leg])}
  }
  if(this.dnf)this.events.push([this.tick,0,"dnf"]);
 }
}
