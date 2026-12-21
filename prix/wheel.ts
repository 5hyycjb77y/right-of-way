import type {Race,Runner} from "./race";
import {point,type Path} from "./course";
import type {Pose} from "../spine/contract";
import {pursue} from "../shared-driving/pilot";
import {Wheel} from "../shared-driving/wheel";

// Project the rear axle onto the nearby route, never the route onto the axle.
const samples=new WeakMap<Path,{p:Pose;mm:number}[]>();
function closest(path:Path,pose:Pose){
 let line=samples.get(path);
 if(!line){
  line=[];for(let mm=0;mm<path.length;mm+=750)line.push({p:point(path,mm),mm});
  line.push({p:path.end,mm:path.length});samples.set(path,line);
 }
 let gap=Infinity,mm=0;
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],dx=b.p.x-a.p.x,dy=b.p.y-a.p.y,x=pose.x-a.p.x,y=pose.y-a.p.y;
  const f=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy||1)));
  const d=(x-f*dx)**2+(y-f*dy)**2;
  if(d<gap){gap=d;mm=a.mm+f*(b.mm-a.mm)}
 }
 return {mm,gap:Math.sqrt(gap)};
}
export class RaceWheel extends Wheel{
 cue="";lastGate=-1;
 pilot(race:Race,r:Runner,key:number){
  if(r.service||r.pit||r.held>race.tick||r.finish)return key;
  const g=race.fit.gates[r.gate];
  const lane=r.route>=0?r.route:!r.gate?r.startLane:g.routes.length===2&&
   (r.receipts[r.gate][0].state!=="clear"||g.switchId!==undefined&&race.held(g.switchId)||race.props?.closed(r.gate))?1:0;
  const path=g.routes[lane],aim=point(path,Math.min(path.length,r.mm+10000));
  return (key&~12)|pursue(this.c,aim);
 }
 move(race:Race,r:Runner,key:number,cap:number,limited:number,cruise:number){
  const g=race.fit.gates[r.gate],fork=g.routes.length===2;
  if(this.lastGate!==r.gate){
   this.lastGate=r.gate;
   if(race.fit.bell&&(r.gate===3||r.gate===5))this.reset(g.routes[0].start);
  }
  if(key&512){this.reset(point(g.routes[r.route],Math.max(0,r.mm-3000)));r.speed=0;return}
  this.c.v=r.speed;
  const slow=limited<cruise&&limited>=0&&!!(key&1)&&!(key&2);
  if(slow&&r.speed>=limited)key&=~1;
  this.step(key,race.tick,p=>{
   let lane=r.route,best=closest(g.routes[lane],p);
   if(fork){
    const other=1-lane,alt=closest(g.routes[other],p);
    const open=other===1||!(race.props?.closed(r.gate)||g.switchId!==undefined&&race.held(g.switchId)&&!r.pass);
    if(open&&alt.gap+350<best.gap&&alt.mm<g.routes[other].length-6500&&r.receipts[r.gate][other].state==="clear"){
     lane=other;best=alt;
    }
   }
   if(best.gap>10500||lane===r.route&&best.mm>cap+.001)return false;
   if(lane!==r.route){
    r.route=lane;r.stamp=r.receipts[r.gate][lane].id;r.pass=false;
    race.log(r,"steer",lane?"Bypass":"Inside");
   }
   const path=g.routes[lane];
   r.mm=best.mm;
   if(best.mm>=path.length-1)r.mm=Math.hypot(p.x-path.end.x,p.y-path.end.y)<=7500?path.length:path.length-1;
   return true;
  });
  r.speed=this.c.v;
  const path=g.routes[r.route],p=this.c.pose;
  const preview=r.mm+15500,next=race.fit.gates[r.gate+1]?.routes[0];
  const aim=preview>path.length&&next&&!(race.fit.bell&&(r.gate===2||r.gate===4))?
   point(next,preview-path.length):point(path,Math.min(path.length,preview));
  const delta=Math.atan2(aim.y-p.y,aim.x-p.x)-p.h*Math.PI/180;
  const deg=Math.atan2(Math.sin(delta),Math.cos(delta))*180/Math.PI;
  this.cue=this.notice||((Math.abs(deg)<6?"↑":deg>0?"↖ Left":"Right ↗")+"   "+Math.round(Math.abs(r.speed)*.0036)+" km/h   ·   "+Math.ceil((path.length-r.mm)/1000)+" m   "+g.name);
 }
}
