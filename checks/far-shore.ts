// The first 150 m at Malahat, on the ground the game really uses.
// rc.sh <you> far-shore [--only=ground,walk,drive,off]   about a minute for all of it
// --fault=bump raises one point of the land 0.3 m, --fault=land opens a way round from the hill, --fault=key lets go of one key a tick late in the second drive. Each must go red.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {stage,recorder,roundTrip} from "./klitsa-trip";
import {along,spot,strip,half,profile,corners,size,land,joint,bridge,circle,bench,places,solids,shore,level} from "../station9/far-shore";
import {inside,hillHeight} from "../station9/inlet";
import {floorAt,footing} from "../station9/footing";
import {site} from "../station9/site";
import {support} from "../station9/support";
import {wheelContacts} from "../station9/tracks";
import {chair,CHAIR_SOURCE_MM as C} from "../chair";
import {chairVehicle} from "../avatar/wheelchair";
import {drive} from "../spine/referee";
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
const arg=(k:string)=>process.argv.find(a=>a.startsWith("--"+k+"="))?.split("=")[1],only=arg("only")?.split(",")??["ground","walk","drive","off"],fault=arg("fault");
const bad:string[]=[],say=(ok:boolean,text:string)=>{console.log((ok?"ok   ":"RED  ")+text);if(!ok)bad.push(text)};
const world=site(true,false,undefined,true,true),pct=(k:number)=>(100*k).toFixed(2)+"%",at=(x:number,n:number)=>"E "+x.toFixed(2)+" N "+n.toFixed(2);
if(fault==="bump")corners()[Math.round((land.north+792)/2)*size[0]+Math.round((412-land.west)/2)]+=.3;
const floor=(x:number,n:number)=>inside(x,n,0)?hillHeight(x,n):null;
const worst=()=>({v:0,at:""}),note=(w:{v:number;at:string},v:number,p:string)=>{if(v>w.v){w.v=v;w.at=p}};
const S=[0];for(let i=1;i<strip.length;i++)S.push(S[i-1]+Math.hypot(strip[i][0]-strip[i-1][0],strip[i][1]-strip[i-1][1]));
const long=S.at(-1)!,on=(s:number):[number,number]=>{s=Math.max(0,Math.min(long,s));let i=1;while(i<S.length-1&&S[i]<s)i++;const t=(s-S[i-1])/(S[i]-S[i-1]),[a,b]=strip[i-1],[c,d]=strip[i];return [a+t*(c-a),b+t*(d-b)]};
const face=(s:number)=>{const [a,b]=on(s-.5),[c,d]=on(s+.5);return Math.atan2(d-b,c-a)},beside=(s:number,o:number):[number,number]=>{const [x,n]=on(s),h=face(s);return [x-o*Math.sin(h),n+o*Math.cos(h)]};
if(only.includes("ground")){
 // Trucks: every line a wheel can take, over half a metre.
 const up=worst(),across=worst(),step=worst();let hole="";
 for(let o=-3.2;o<=2.85;o+=.2)for(let s=0;s<=134;s+=.1){
  const z=(k:number,q=o)=>{const [x,n]=spot(k,q);return floor(x,n)},[x,n]=spot(s,o),a=z(s),b=z(s+.5);
  if(a===null||b===null){hole||=at(x,n);continue}
  note(up,Math.abs(b-a)/.5,at(x,n));const c=z(s,o+.2);if(o<2.6&&c!==null)note(across,Math.abs(c-a)/.2,at(x,n));const d=z(s+.02);if(d!==null)note(step,Math.abs(d-a),at(x,n));
 }
 say(!hole&&up.v<=.08,"road, steepest along it "+pct(up.v)+" (limit 8%) "+up.at+(hole&&", no ground at "+hole));
 say(across.v<=.03&&step.v<=.002,"road, steepest across it "+pct(across.v)+" (limit 3%) "+across.at+", largest step in 20 mm "+(1000*step.v).toFixed(2)+" mm");
 let tilt=worst();for(let a=0;a<6.3;a+=.05)for(let r=circle.island+.3;r<circle.r;r+=.4){const x=circle.x+r*Math.cos(a),n=circle.n+r*Math.sin(a),z=floor(x,n);if(z!==null)note(tilt,Math.abs(z-level),at(x,n))}
 say(tilt.v<1e-9,"circle is level: worst "+(1000*tilt.v).toFixed(1)+" mm "+tilt.at);
 // People: the strip, both edges and the middle.
 const climb=worst(),lean=worst();let miss="";
 for(let o=-half;o<=half+1e-9;o+=half/4)for(let s=.6;s<long-1.4;s+=.1){
  const [x,n]=beside(s,o),h=face(s),z=(f:number,l:number)=>floor(x+f*Math.cos(h)-l*Math.sin(h),n+f*Math.sin(h)+l*Math.cos(h)),a=z(-.25,0),b=z(.25,0),l=z(0,-.1),r=z(0,.1);
  if(a===null||b===null){miss||=at(x,n);continue}note(climb,Math.abs(b-a)/.5,at(x,n));if(l!==null&&r!==null)note(lean,Math.abs(r-l)/.2,at(x,n));
 }
 say(!miss&&climb.v<=.05,"strip, steepest along it "+pct(climb.v)+" (limit 5%) "+climb.at+(miss&&", no ground at "+miss));
 say(lean.v<=.02,"strip, steepest across it "+pct(lean.v)+" (limit 2%) "+lean.at);
 let flat=0,gap=0;for(let i=1;i<profile.length-1;i++){const [a,z]=profile[i-1],[b,h]=profile[i];if(z===h){if(i>1)flat=flat?Math.min(flat,b-a):b-a}else gap=Math.max(gap,b-a)}
 say(flat>=3&&gap<=32.5,"level places to rest: shortest "+flat.toFixed(1)+" m, longest climb between them "+gap.toFixed(1)+" m");
 // Nobody gets here by land. Flood everything a wheel or a shoe can stand on, from the street.
 const grid=.5,seen=new Set<string>(),queue:[number,number][]=[[408,-830]];let north=-Infinity,count=0;
 const open=(x:number,n:number)=>fault==="land"&&n>-794&&n<=-699&&x>=402&&x<=406?true:inside(x,n,0);
 while(queue.length){const [x,n]=queue.pop()!,k=x+","+n;if(seen.has(k)||x<-650||x>650||n>-560)continue;seen.add(k);if(!open(x,n))continue;count++;north=Math.max(north,n);for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])queue.push([x+a*grid,n+b*grid])}
 say(north< -778,"by land the street reaches no further north than N "+north.toFixed(1)+" ("+(count*grid*grid).toFixed(0)+" m2); the hill stops at N -700");
 say(inside(300,-699.5,0)&&!inside(300,-700.5,0),"the hill's own limit still stands at N -700");
 let bare=0;for(let x=371;x<494;x+=.5)for(let n=-897;n<-778;n+=.5)if(inside(x,n,0)!==(floorAt(x,n)!==null)&&inside(x,n,.24))bare++;
 say(!bare,"shoes find a floor wherever there is room to stand");
}
if(only.includes("walk")){
 for(const pace of [2.25,4.6])for(const o of [0,-half+.24,half-.24])for(const back of [false,true]){
  let prev:any=null,big=worst(),stop="";
  for(let s=back?long-1.2:.3;back?s>.3:s<long-1.2;s+=(back?-1:1)*pace/60){const [x,n]=beside(s,o),z:number|null=prev?footing({x,y:n},prev):floorAt(x,n);if(z===null){stop=at(x,n);break}if(prev)note(big,Math.abs(z-prev.z),at(x,n));prev={x,y:n,z}}
  if(stop||big.v>.02||!o)say(!stop&&big.v<=.02,"on foot "+(back?"back to the pier":"pier to the hall")+" at "+pace+" m/s: "+(stop?"stopped at "+stop:"biggest step "+(1000*big.v).toFixed(1)+" mm "+big.at));
 }
 say(floorAt(bench.x,bench.n+.62)!==null&&floorAt(408,-876.4)!==null,"you can stand at the bench and at the hall's door");
 const obs=world.obstacles.filter(b=>b.id.startsWith("Malahat")) as PathObstacle[],wheels=[[0,C.driveWheelY],[0,-C.driveWheelY],[C.casterX,C.casterY],[C.casterX,-C.casterY]].map(p=>[p[0]/1000,p[1]/1000] as [number,number]);
 const turn=(want:number,have:number)=>Math.atan2(Math.sin(want-have),Math.cos(want-have))*180/Math.PI;
 const rider=(x:number,n:number,h:number)=>{const m:any={state:{options:{map:"works"},blocked:{}},modeState:{mode:"free-drive"},tick:0,log:[],model:null},c:any={id:"chair",team:0,def:chair,pose:{x:1000*x,y:1000*n,z:0,h:h*180/Math.PI,level:"works-yard"},v:0,steer:0,holdUntil:0,zones:[],mast:0};
  return {m,c,step(throttle:number,steer:number,more:PathObstacle[]=[]){drive(m,c,{throttle,steer,buttons:0} as any,c.def,[...obs,...more]);m.tick++;const p=c.pose;return support(floor,p.x/1000,p.y/1000,p.h*Math.PI/180,wheels)}}};
 // Two chairs set off from opposite ends, each keeping left, and meet somewhere on the way.
 const end=long-2.6,a=(()=>{const [x,n]=beside(1,.46);return rider(x,n,face(1))})(),b=(()=>{const [x,n]=beside(end,-.46);return rider(x,n,face(end)+Math.PI)})(),big={pitch:worst(),roll:worst(),rock:worst()};
 const box=(r:any):PathObstacle=>{const p=r.c.pose,h=p.h*Math.PI/180,x=p.x+205*Math.cos(h),y=p.y+205*Math.sin(h);return {kind:"box",id:"other chair",x:[Math.round(x-592),Math.round(x+592)],y:[Math.round(y-351),Math.round(y+351)],z:[0,1370],rotDeg:p.h}};
 let near=Infinity,where="",lost="",done=0,sa=1,sb=end;
 for(let t=0;t<16000&&done<2&&!lost;t++){done=0;for(const [r,dir,other] of [[a,1,b],[b,-1,a]] as const){
  const p=r.c.pose,x=p.x/1000,n=p.y/1000;let s=dir>0?sa:sb;for(let k=-.5;k<=1;k+=.05){const q=on(s+dir*k),w=on(dir>0?sa:sb);if(Math.hypot(q[0]-x,q[1]-n)<Math.hypot(w[0]-x,w[1]-n)){if(dir>0)sa=s+dir*k;else sb=s+dir*k}}
  s=dir>0?sa:sb;if(dir>0?s>=end:s<=1){done++;continue}
  const [u,v]=beside(s+dir*1.1,dir*.46),e=turn(Math.atan2(v-n,u-x),p.h*Math.PI/180),g=r.step(1,Math.abs(e)>1.2?Math.max(-1,Math.min(1,e/2.8)):0,[box(other)]);
  const from=(dir>0?"going up":"coming back")+" tick "+t+" "+at(x,n);if(!g.supported)lost=from+" has no floor";if(r.m.log.length>30)lost=from+" stuck: "+r.m.log.at(-1).call.text;
  note(big.pitch,Math.abs(Math.tan(g.pitch)),from);note(big.roll,Math.abs(Math.tan(g.roll)),from);note(big.rock,g.residual,from);
 }const d=Math.hypot(a.c.pose.x-b.c.pose.x,a.c.pose.y-b.c.pose.y);if(d<near){near=d;where="tick "+t+" "+at(a.c.pose.x/1000,a.c.pose.y/1000)}}
 say(!lost&&done===2&&!a.m.log.length&&!b.m.log.length,"two chairs, pier to hall and hall to pier, pass each other ("+(near/1000).toFixed(2)+" m between axles, "+where+")"+(lost&&": "+lost)+". Steepest under one: along "+pct(big.pitch.v)+", across "+pct(big.roll.v)+", one wheel light by "+(1000*big.rock.v).toFixed(1)+" mm "+big.rock.at);
}
if(only.includes("drive")){
 // The recorded keys, twice from a fresh start.
 const tape=JSON.parse(readFileSync("checks/trip/shore.json","utf8")) as [number,number,number][],hashes:string[]=[];
 for(let pass=0;pass<2;pass++){
  const s=stage(true,true),rec=recorder(s);Object.assign(s.truck.c.pose,{x:500000,y:-536000,h:-90});
  let loose=0,far=0,least={v:Infinity,at:""},side={v:Infinity,at:""},jump=0,px=500,py=-536,round=false,south=0,quiet=true,lean=worst();const wheels=wheelContacts("flatbed");
  s.watch=()=>{rec.tick();const p=s.p(),m=s.berth.current,t=s.game.match.tick;jump=Math.max(jump,Math.hypot(p.x-px,p.y-py));px=p.x;py=p.y;
   if(!p.supported)loose++;south=Math.min(south,p.y);if(p.y< -700&&p.x<491)far++;round||=Math.hypot(p.x-circle.x,p.y-circle.n)<9&&p.y<circle.n-3;note(lean,Math.abs(Math.tan(p.pitch)),"tick "+t+" "+at(p.x,p.y));
   if(p.y< -700&&!m)for(const [f,l] of wheels){const x=p.x+Math.cos(p.h)*f-Math.sin(p.h)*l,n=p.y+Math.sin(p.h)*f+Math.cos(p.h)*l;if(floor(x,n)===null)loose++}
   for(const k of m?.pairs??[])if(k.kind==="under"&&k.gap<least.v)least={v:k.gap,at:k.site+" tick "+t};else if(k.kind==="side"&&k.gap<side.v)side={v:k.gap,at:k.part+" and "+k.site+" tick "+t}};
  const late=tape.map(k=>[...k]);if(pass&&fault==="key"){const i=late.length>>1;late[i][0]++;late[i+1][0]--}
  for(const [n,gas,steer] of late)for(let i=0;i<n;i++)s.step(gas,steer);
  hashes.push(rec.done());const p=s.p();if(pass)continue;
  say(round&&far>1000&&p.y>-531,"off, up the street, round, back, aboard and home: "+rec.ticks+" ticks, "+tape.length+" key changes, "+(far/60).toFixed(0)+" s ashore, furthest south N "+south.toFixed(1)+", ends "+at(p.x,p.y));
  say(!loose&&jump<.2,"no wheel without ground on any tick, largest move in a tick "+(1000*jump).toFixed(0)+" mm, steepest under the truck "+pct(lean.v)+" "+lean.at);
  say(!s.held&&!s.game.match.log.length&&least.v>=0&&side.v>0,"nothing touched and nothing refused: belly "+least.v.toFixed(1)+" mm clear ("+least.at+"), sides "+side.v.toFixed(0)+" mm clear ("+side.at+")");
 }
 say(hashes[0]===hashes[1],"twice the same: "+hashes.map(h=>h.slice(0,16)).join(" "));
}
if(only.includes("off")){
 // Without the street: the same solids, the same floors and the same old round trip.
 const list=(w:any)=>createHash("sha256").update(JSON.stringify([w.obstacles,w.surface.run.B.faces,w.surface.run.B.obstacles])).digest("hex"),plain=list(site(true,false,undefined,true)),off=list(site(true,false,undefined,true,false));
 say(plain===off&&!inside(408,-830,0),"off: the pier and everything solid on it as it was "+off.slice(0,16));
 const a=roundTrip(stage(true,false)),b=roundTrip(stage(true,true));
 say(a.hash===b.hash&&a.ticks===b.ticks,"the old round trip that stays aboard, street off and on: "+a.ticks+" ticks "+a.hash.slice(0,16)+", "+b.ticks+" ticks "+b.hash.slice(0,16));
}
assert.deepEqual(bad,[]);console.log("There and back by the street.");
