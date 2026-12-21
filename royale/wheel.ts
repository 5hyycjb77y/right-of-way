import {vehiclePace} from "../shared-driving/pace";
import {pursue,stoppingDistance} from "../shared-driving/pilot";
import {Wheel} from "../shared-driving/wheel";
import {chassis,stowedRig} from "../machines/chassis";
import {courseObstacles} from "../works-drive";
import {worksSite} from "../works-site";
import {at} from "../spine/boarding";
import {adj,links,nodes,path,other,radius} from "./roads";
import type {Driven} from "./driven";
import type {Crew} from "./match";
import {R} from "./rules";
import type {Kind} from "../machines/yard/motion";

let world:ReturnType<typeof courseObstacles>|undefined;
const rig=(n:number)=>R.roles[n].toLowerCase() as Kind;
export class RoadWheel extends Wheel{
 readonly #game:Driven;
 constructor(game:Driven,seat:number){
  const c=game.crews[seat],p=nodes[c.at],q=nodes[path(c.at,game.destination(c))[1]??c.at];
  super(chassis(stowedRig(rig(c.rig)),0),world??=courseObstacles(worksSite().base));
  this.#game=game;
  this.reset(at(p.x*1000,p.y*1000,Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI));
  if(c.axle){
   const {x,y,h,v,steer}=c.axle;
   this.reset(at(Math.round(x*1e9)/1e6,Math.round(y*1e9)/1e6,h));this.c.v=v;this.c.steer=steer;
  }else c.axle={x:p.x,y:p.y,r:radius[c.at],h:this.c.pose.h,v:0,steer:0};
 }
 pilot(c:Crew){
  const m=this.#game,car=this.c;
  if(c.job||c.ko||m.t<c.release&&!c.detour||c.done&&!c.escape&&!c.out)return 0;
  if(c.axle?.backOut)return c.axle.backOut>0?2:1;
  const goal=m.destination(c),route=path(c.at,goal),p=car.pose;
  const d=(n:number)=>Math.hypot(nodes[n].x*1000-p.x,nodes[n].y*1000-p.y);
  if(d(goal)<Math.max(1500,stoppingDistance(car)+800))return 0;
  // Interpolate the preview along the road. Jumping between nodes at 11 m
  // could alternate reverse and forward every tick beside a right angle.
  let remaining=11000;
  const q={x:p.x,y:p.y};
  for(const id of route.slice(route.length>1?1:0)){
   const dx=nodes[id].x*1000-q.x,dy=nodes[id].y*1000-q.y;
   const len=Math.hypot(dx,dy),f=Math.min(1,remaining/(len||1));
   q.x+=dx*f;q.y+=dy*f;remaining-=len;
   if(remaining<=0)break;
  }
  const a=p.h*Math.PI/180;
  const back=(q.x-p.x)*Math.cos(a)+(q.y-p.y)*Math.sin(a)<(car.v<0?500:-1500);
  return (back?2:1)|pursue(car,q,back);
 }
 direction(c:Crew){
  const route=path(c.at,this.#game.destination(c)),p=this.c.pose;
  if(route.length===1)return c.done?"BANKED":"STOP HERE";
  let i=1;
  while(i+1<route.length&&Math.hypot(nodes[route[i]].x-p.x/1000,nodes[route[i]].y-p.y/1000)<12)i++;
  const q=nodes[route[i]],a=Math.atan2(q.y-p.y/1000,q.x-p.x/1000)-p.h*Math.PI/180;
  const turn=Math.atan2(Math.sin(a),Math.cos(a))*180/Math.PI;
  if(Math.abs(turn)>140)return "TURN BACK";
  return Math.abs(turn)<10?"↑ AHEAD":turn>0?"↖ LEFT":"RIGHT ↗";
 }
 move(c:Crew,key:number){
  const m=this.#game,i=c.i;
  if(this.c.def.type!==rig(c.rig)){
   this.c.def=stowedRig(rig(c.rig));this.c.v=this.c.steer=0;
  }
  const old=c.trip,recover=c.axle?.backOut??0;
  const origin=old&&(old.progress??0)>.5?old.b:c.at;
  // A turning axle can enter the outgoing lane before it passes the junction centre.
  const junctions=adj[origin].map(e=>other(e,origin)).filter(v=>adj[v].length>2);
  this.step(key,m.frame,p=>{
   const x=p.x/1000,y=p.y/1000;
   let gap=Infinity,along=0,next=-1,len=0,width=0;
   let anchor=origin;
   for(const start of [origin,...junctions])for(const id of adj[start]){
    if(start!==origin&&(m.cured(origin,start)||other(id,start)===origin))continue;
    const from=nodes[start],l=links[id],v=other(id,start),b=nodes[v],dx=b.x-from.x,dy=b.y-from.y;
    const f=Math.max(0,Math.min(1,((x-from.x)*dx+(y-from.y)*dy)/(l.len*l.len)));
    const d=Math.hypot(x-from.x-dx*f,y-from.y-dy*f);
    if(d<gap){anchor=start;gap=d;next=v;along=f;len=l.len;width=l.width}
   }
   if(next<0||gap>width/2+2.5)return false;
   const near=along>.5?next:anchor;
   const distance=Math.hypot(x-nodes[near].x,y-nodes[near].y);
   const same=old&&(old.a===anchor&&old.b===next||old.a===next&&old.b===anchor);
   const atNode=distance<=Math.min(3.6,len*.48);
   if(!same&&(!atNode||near!==anchor)&&!m.can(anchor,next)){c.queued=true;return false}
   c.queued=false;
   c.axle={h:p.h,v:this.c.v,steer:this.c.steer,x,y,r:Math.min(radius[anchor]+along*len,radius[next]+(1-along)*len)+gap};
   if(atNode){
    if(c.at!==near||old)c.arrive=m.frame/60;
    c.at=near;c.trip=null;
   }else{
    const a=same?old.a:anchor,b=same?old.b:next,f=a===anchor?along:1-along;
    c.at=a;
    c.trip={a,b,start:same?old.start:m.frame/60,end:m.frame/60+Math.max(2,(1-f)*len/Math.max(1,Math.abs(this.c.v)/1000)),progress:f};
    if(!same)m.reserveRoad(c,a,b);
   }
   return true;
  });
  m.headings[i]=this.c.pose.h;m.throttle[i]=this.c.v/(this.c.def.maxSpeed*vehiclePace("rolling").speedScale);
  if(!c.trip&&!c.job&&Math.abs(this.c.v)<350)m.act(c);
  if(c.job){this.c.v=0;m.throttle[i]=0}
  Object.assign(c.axle!,{v:this.c.v,h:this.c.pose.h,steer:this.c.steer});
  // Derive recovery from recorded inputs so a substitute and a peer replay agree.
  if(recover&&Math.abs(recover)>1)c.axle!.backOut=recover-Math.sign(recover);
  else if(!c.queued&&(key&3)&&!this.c.v&&!c.job&&(this.match.state.blocked[this.c.id]===m.frame||this.notice.startsWith("Course edge")))c.axle!.backOut=key&1?72:-54;
  else delete c.axle!.backOut;
  if(c.trip)c.trip.end=Math.max(c.trip.end,m.frame/60+2);
 }
}
