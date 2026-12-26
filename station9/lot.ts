// The first evening on the lot at 519 Chester: a table, four mugs, a few chairs, a stack of timber, and whoever isn't driving.
// World metres, east and north. Angles run anticlockwise from east, like the truck's.
// This file reads the trucks and the walker and never writes to them, so every drive ends where it always did.
import {hillHeight,lot} from "./inlet";
import type {Unit} from "../machines/free";
export type XY={x:number;y:number};
/** w runs along yaw, d across it, h is the height. */
export type Thing=XY&{name:string;w:number;d:number;h:number;yaw:number};
export const floor=lot[2];
export const table:Thing={name:"Folding table",x:144.4,y:-614.2,w:1.83,d:.76,h:.74,yaw:1.49};
export const timber:Thing={name:"Timber",x:136.4,y:-618.9,w:4.9,d:1.12,h:.82,yaw:0};
// The chairs look out over the channel. The hill itself hides the dock from the whole lot.
export const seatHigh=.38;
export const chairs:Thing[]=[[147.9,-613.4,-.20],[148.6,-615.4,-.12],[148.7,-617.5,-.05],[148.2,-619.5,.04]].map(([x,y,yaw])=>({name:"Chair",x,y,yaw,w:.44,d:.56,h:.8}));
export const solids=[table,timber,...chairs];
/** What stops a truck: the tarp's folds, and the knees in front of a chair, count too. */
export const stops:Thing[]=[table,{...timber,x:timber.x-.07,w:5.1,d:1.3},...chairs.map((c,i)=>({...c,name:"Chair "+(i+1),x:c.x+.2*Math.cos(c.yaw),y:c.y+.2*Math.sin(c.yaw),w:1.1,d:.66}))];
/** Survey line half a metre inside the lot's own edge. Open where the trucks come and go, and at the top of the walk. */
export const line:readonly (readonly [number,number])[][]=[[[169.5,-569.5],[169.5,-622.5],[110.5,-622.5],[110.5,-557.5],[116.5,-557.5]]];
/** Table things: east and north from the table's centre along its own axes. */
export const kettle={a:.18,b:-.06},lantern={a:.70,b:.08};
export const on=(t:Thing,a:number,b:number):XY=>({x:t.x+a*Math.cos(t.yaw)-b*Math.sin(t.yaw),y:t.y+a*Math.sin(t.yaw)+b*Math.cos(t.yaw)});

const {hypot,cos,sin,abs,max,min,PI}=Math;
const wrap=(a:number)=>Math.atan2(sin(a),cos(a)),clamp=(v:number,a:number,b:number)=>max(a,min(b,v));
export const ease=(u:number)=>u*u*(3-2*u);
/** Distance to a thing's edge. Negative inside it. */
export function edge(t:Thing,x:number,y:number){
 const c=cos(t.yaw),s=sin(t.yaw),u=x-t.x,v=y-t.y,a=abs(u*c+v*s)-t.w/2,b=abs(v*c-u*s)-t.d/2;
 return hypot(max(0,a),max(0,b))+min(0,max(a,b));
}
const nearest=(x:number,y:number)=>solids.reduce((d,t)=>min(d,edge(t,x,y)),9);
const foot=.24;
/** Is there a table, a chair or timber in the way of a shoe? Moving away from one is always allowed. */
export function inTheWay(x:number,y:number,from?:XY){
 if(abs(x-142)>14||abs(y+616)>12)return false;
 const d=nearest(x,y);return d<foot&&!(from&&d>nearest(from.x,from.y));
}
/** Where each of them stands in front of their chair, and how far the hips go back from there. */
export const knee=[.396,.390,.317,.277];
export const sitAt=(k:number,i:number,ahead=knee[i]):XY=>({x:chairs[k].x+ahead*cos(chairs[k].yaw),y:chairs[k].y+ahead*sin(chairs[k].yaw)});

/** A truck as the people on the lot see it, in metres. */
export type Truck=XY&{h:number;v:number;bend:number;front:number;back:number;side:number;cab:number};
export function sight(u:Unit):Truck{
 const {pose,def,v,steer}=u.c;let front=0,back=0,side=0;
 for(const l of def.layers){front=max(front,l.x[1]);back=min(back,l.x[0]);side=max(side,-l.y[0],l.y[1])}
 return {x:pose.x/1000,y:pose.y/1000,h:pose.h*PI/180,v:v/1000,bend:Math.tan(steer*PI/180)*1000/def.wheelbase,front:front/1000,back:back/1000,side:side/1000,cab:def.cabX/1000};
}
/** How far a point is from a truck's outline, for a truck standing at x, y, h. */
export function gap(t:Truck,p:XY,x=t.x,y=t.y,h=t.h){
 const c=cos(h),s=sin(h),u=p.x-x,v=p.y-y,f=u*c+v*s,l=v*c-u*s;
 return hypot(max(0,f-t.front,t.back-f),max(0,abs(l)-t.side));
}
// Where a truck will be over the next two and a half seconds if nobody touches the wheel, and how much room to leave it.
// The further it gets, the less they trust it to go straight.
const ahead=Array.from({length:13},(_,k)=>k*.2);
type Spot=XY&{h:number;room:number;at:number};
export function course(t:Truck,gain=0):Spot[]{
 if(abs(t.v)<.05)return [0,.4,.8,1.2].map(at=>({x:t.x,y:t.y,h:t.h,room:.9,at}));
 // It may still be speeding up.
 return halt(t,ahead.map(at=>{const d=t.v*at+Math.sign(t.v)*gain*at*at/2;return {...bent(t,t.bend,d),room:.9+.45*at+min(2.6,.012*d*d),at}}));
}
// A table stops a truck, so the far side of one is a good place to be.
const bumps=stops.map(o=>[-.5,0,.5].flatMap(a=>[-.5,0,.5].map(b=>on(o,o.w*a,o.d*b))));
const meets=(t:Truck,s:Spot)=>stops.some((o,i)=>hypot(o.x-s.x,o.y-s.y)<9&&(bumps[i].some(p=>gap(t,p,s.x,s.y,s.h)<=0)||
 [t.front,t.back].some(f=>[-1,0,1].some(l=>edge(o,s.x+f*cos(s.h)-l*t.side*sin(s.h),s.y+f*sin(s.h)+l*t.side*cos(s.h))<0))));
function halt(t:Truck,spots:Spot[]){let last=-1;return spots.map((s,i)=>{if(last<0&&i&&meets(t,s))last=i-1;return last<0?s:{...spots[last],at:s.at}})}
/** Where it could be a second from now if the wheel turns either way. */
const swerve=(t:Truck):Spot[]=>abs(t.v)<.05?[]:[-.1,.1].flatMap(turn=>halt(t,ahead.slice(0,7).map(at=>({...bent(t,clamp(t.bend+turn,-.21,.21),t.v*at),room:.6+.3*at,at}))));
const bent=(t:Truck,bend:number,d:number)=>{const a=d*bend,k=abs(a)<1e-6?d:2*sin(a/2)/bend;return {x:t.x+k*cos(t.h+a/2),y:t.y+k*sin(t.h+a/2),h:t.h+a}};

// ---- the four of them. Each has a place of their own. The driver's stays empty.
type Home=XY&{yaw:number;chair:number;eye:readonly [number,number,number]};
const tray=(a:number,b:number,z:number)=>{const p=on(table,a,b);return [p.x,p.y,floor+z] as const};
export const homes:Home[]=[
 {x:139.62,y:-618.55,yaw:PI-.08,chair:-1,eye:[138.6,-618.7,floor+.72]},   // Arthur, at the open end of the timber
 {x:145.18,y:-614.12,yaw:PI+.05,chair:-1,eye:tray(kettle.a,kettle.b,.86)}, // Esme, across the table, with the kettle
 {...sitAt(2,2),yaw:chairs[2].yaw,chair:2,eye:[500,-655,2]},               // Aly, sitting, watching the water
 {x:144.52,y:-612.68,yaw:-PI/2+.1,chair:-1,eye:tray(lantern.a,lantern.b,.9)} // Ethel, at the end by the lantern
];
/** Seconds before each looks up. Arthur hears it first. */
const slow=[0,.55,1.5,.95];
export type Person={i:number;here:boolean;x:number;y:number;yaw:number;moved:number;seat:number;mode:"home"|"clear"|"back";
 eye:readonly [number,number,number]|null;turned:boolean;hello:boolean;pace:number;way:number;calm:number;close:number;shove:number};

const west=109,south=-624,size=.5,cols=128,rows=136;
const around=[-1,0,1].flatMap(a=>[-1,0,1].filter(b=>a||b).map(b=>[a*cols+b,size*hypot(a,b)] as const));
const paths=new Map<number,{key:string;f:Float32Array}>();
/** Walking distance to someone's place from every half metre of the lot, round the table, the timber and any truck that has stopped there. */
/** Cells no shoe fits in, whoever is parked where. */
let fixed:Uint8Array|undefined;
function route(i:number,trucks:readonly Truck[]){
 const parked=trucks.filter(t=>abs(t.v)<.05&&abs(t.x-140)<45&&abs(t.y+590)<45),key=parked.map(t=>[t.x,t.y,t.h].map(v=>v.toFixed(1))).join(),old=paths.get(i);
 if(old?.key===key)return old.f;
 const f=new Float32Array(cols*rows).fill(1e6),to=door(i);
 fixed??=Uint8Array.from({length:cols*rows},(_,k)=>{const c=k%cols,j=(k-c)/cols;return Number(!c||!j||c===cols-1||j===rows-1||nearest(west+c*size,south+j*size)<.34)});
 const shut=fixed.slice();
 for(const t of parked){const c1=Math.round((t.x-west)/size),j1=Math.round((t.y-south)/size),r=Math.ceil((hypot(max(t.front,-t.back),t.side)+1.1)/size)+1;for(let j=max(0,j1-r);j<=min(rows-1,j1+r);j++)for(let c=max(0,c1-r);c<=min(cols-1,c1+r);c++)if(gap(t,{x:west+c*size,y:south+j*size})<1.1)shut[j*cols+c]=1}
 const c0=Math.round((to.x-west)/size),j0=Math.round((to.y-south)/size);
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)f[(j0+a)*cols+c0+b]=hypot(west+(c0+b)*size-to.x,south+(j0+a)*size-to.y);
 // Outward from the door, one ring of cells after another.
 const next:number[]=[],waiting=new Uint8Array(cols*rows);
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)next.push((j0+a)*cols+c0+b);
 for(let h=0;h<next.length;h++){
  const k=next[h];waiting[k]=0;
  for(const [to,step] of around){const n=k+to,d=f[k]+step;if(!shut[n]&&d<f[n]-1e-5){f[n]=d;if(!waiting[n]){waiting[n]=1;next.push(n)}}}
 }
 paths.set(i,{key,f});return f;
}
/** The place to walk to: their own spot, or a step in front of their chair. */
function door(i:number):XY{const h=homes[i];return h.chair<0?h:{x:h.x+.42*cos(h.yaw),y:h.y+.42*sin(h.yaw)}}
const far=(f:Float32Array,x:number,y:number)=>{
 const a=clamp((x-west)/size,0,cols-1.001),b=clamp((y-south)/size,0,rows-1.001),i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,k=j*cols+i;
 // Only the open corners count, or a gap one cell wide would look shut.
 let sum=0,open=0;for(const [n,w] of [[k,(1-u)*(1-v)],[k+1,u*(1-v)],[k+cols,(1-u)*v],[k+cols+1,u*v]])if(f[n]<1e5){sum+=w*f[n];open+=w}
 return open>.05?sum/open+(1-open)*.5:1e6;
};
const ways=Array.from({length:16},(_,k)=>[cos(k*PI/8),sin(k*PI/8)] as const);

export class Lot{
 tick=0;people:Person[];
 private seen=-1;private moved=-1e4;private greeted=0;private out=-1e4;private walking=false;
 constructor(public driver=0){
  this.people=homes.map((h,i)=>({i,here:i!==driver,x:h.x,y:h.y,yaw:h.yaw,moved:0,seat:h.chair<0?0:1,mode:"home" as const,eye:h.eye,turned:false,hello:false,pace:0,way:-1,calm:0,close:-1e4,shove:0}));
 }
 /** Room for a person at a point: solids, trucks, each other and the walker. */
 private free(q:Person,x:number,y:number,trucks:readonly Truck[],you:XY|null){
  return x>110&&x<170&&y>-622&&y< -557&&nearest(x,y)>.3&&trucks.every(t=>gap(t,{x,y})>1)&&(!you||hypot(you.x-x,you.y-y)>.7)&&
   this.people.every(p=>p===q||!p.here||hypot(p.x-x,p.y-y)>.6);
 }
 /** Back to their own place, for somebody who has just stopped being the player. */
 private arrive(p:Person,trucks:readonly Truck[],you:XY|null){
  const h=homes[p.i];Object.assign(p,{here:true,x:h.x,y:h.y,yaw:h.yaw,seat:h.chair<0?0:1,mode:"home",moved:0,pace:0,way:-1});
  if(trucks.every(t=>gap(t,h)>1)&&(!you||hypot(you.x-h.x,you.y-h.y)>.7))return;
  for(let r=1;r<40;r+=.5)for(const [a,b] of ways)if(this.free(p,h.x+a*r,h.y+b*r,trucks,you)){Object.assign(p,{x:h.x+a*r,y:h.y+b*r,seat:0,mode:"back"});return}
 }
 /** The same for a walker's shoe, with the family in it too. */
 shut(x:number,y:number,from?:XY){
  return inTheWay(x,y,from)||this.people.some(p=>{const d=hypot(p.x-x,p.y-y);return p.here&&d<.46&&!(from&&d>hypot(p.x-from.x,p.y-from.y))});
 }
 /** The free chair in reach, or -1. */
 chair(x:number,y:number){
  let best=-1,most=1.5;
  chairs.forEach((t,k)=>{const d=hypot(t.x+.35*cos(t.yaw)-x,t.y+.35*sin(t.yaw)-y);if(d<most&&!this.people.some(p=>p.here&&homes[p.i].chair===k)&&(x-t.x)*cos(t.yaw)+(y-t.y)*sin(t.yaw)>-.12){most=d;best=k}});
  return best;
 }
 /** Who the player is. The one they were goes back to the lot. */
 be(driver:number,trucks:readonly Truck[],you:XY|null){
  if(driver===this.driver)return;
  this.driver=driver;for(const p of this.people)if(p.i===driver)p.here=false;else if(!p.here)this.arrive(p,trucks,you);
 }
 /** One tick. Trucks as they stand, which one the player drives, where the player is on foot, and who the player is. */
 step(trucks:readonly Truck[],driven=0,you:XY|null=null,driver=this.driver){
  this.tick++;const now=this.tick;
  this.be(driver,trucks,you);
  const t=trucks[driven],range=t?hypot(t.x-144,t.y+614):1e4;
  // They hear it on the hill. It goes quiet when it has stood for a while.
  if(t&&!you&&abs(t.v)>.3){this.moved=now;if(range<112&&this.seen<0){this.seen=now;this.greeted=0}}
  if(range>140)this.seen=-1;
  if(!!you!==this.walking){this.walking=!!you;if(you)this.out=now}
  const near=trucks.filter(t=>hypot(t.x-142,t.y+590)<110),paths=near.map(t=>course(t,this.gain(trucks.indexOf(t),abs(t.v)))),maybe=near.map(swerve);
  for(const p of this.people)if(p.here){p.hello=false;p.moved=0;this.mind(p,t,range,you);this.go(p,near,paths,maybe,you)}
  // One of them waves, once the truck is in sight.
  const w=this.people.filter(p=>p.here&&!p.seat&&p.mode==="home").sort((a,b)=>b.i-a.i)[0];
  if(w&&t&&!you&&this.seen>0&&this.greeted<2&&range<66&&now-this.seen>120&&now-this.moved<60&&abs(wrap(Math.atan2(t.y-w.y,t.x-w.x)-w.yaw))<.9&&(!this.greeted||now-this.waved>104)){w.hello=true;this.greeted++;this.waved=now}
  if(this.reply&&now>=this.reply){this.reply=0;const q=you&&this.people.filter(p=>p.here&&p.mode==="home"&&hypot(p.x-you.x,p.y-you.y)<45).sort((a,b)=>hypot(a.x-you.x,a.y-you.y)-hypot(b.x-you.x,b.y-you.y))[0];if(q)q.hello=true}
 }
 private waved=0;private pace:number[]=[];private reply=0;
 /** You waved. They look up, and whoever is nearest waves back. */
 hail(){if(!this.reply){this.out=this.tick;this.reply=this.tick+70}}
 /** How hard a truck is pulling away, in m/s each second. */
 private gain(k:number,v:number){const g=clamp((v-(this.pace[k]??v))*60,0,6);this.pace[k]=v;return g}
 /** What they look at: the truck as it comes, you as you step out or come near, and otherwise what they were doing. */
 private mind(p:Person,t:Truck|undefined,range:number,you:XY|null){
  const now=this.tick,h=homes[p.i],wait=60*slow[p.i];let at:XY|null=null,z=0;
  if(you){
   const d=hypot(you.x-p.x,you.y-p.y);
   if(d<3.4&&p.close<0)p.close=now;else if(d>4.6)p.close=-1e4;
   const since=now-this.out-wait*.7,by=now-p.close-wait*.4;
   if(d<75&&since>0&&since<390||by>0&&by<260){at=you;z=hillHeight(you.x,you.y)+1.45}
  }else if(t&&this.seen>0&&now-this.seen>wait&&now-this.moved<150&&range<125){at={x:t.x+t.cab*cos(t.h),y:t.y+t.cab*sin(t.h)};z=hillHeight(at.x,at.y)+1.9}
  p.turned=!!at;
  // Most of the time at the job in hand, then a look about.
  const busy=(now/60+p.i*2.3)%9<6.2;
  p.eye=at?[at.x,at.y,z]:p.mode==="home"&&busy?h.eye:null;
  if(p.mode!=="home"||p.seat>0)return;
  // The head does most of it. The feet follow when the neck runs out.
  const want=at?Math.atan2(at.y-p.y,at.x-p.x):h.yaw,off=wrap(want-p.yaw),slack=at?.45:.01;
  if(abs(off)>slack)p.yaw=wrap(p.yaw+clamp(off-Math.sign(off)*slack*.6,-.034,.034));
 }
 private go(p:Person,trucks:readonly Truck[],paths:Spot[][],maybe:Spot[][],you:XY|null){
  const h=homes[p.i],from={x:p.x,y:p.y};
  // Worst room left over the next couple of seconds, walking one way at one pace.
  // It takes a moment to get going.
  const room=(vx:number,vy:number,list=paths)=>{let w=9;for(let k=0;k<trucks.length;k++)for(const s of list[k]){const u=max(0,s.at-.15);w=min(w,gap(trucks[k],{x:p.x+vx*u,y:p.y+vy*u},s.x,s.y,s.h)-s.room)}return w};
  const now=min(room(0,0),room(0,0,maybe));
  // A truck across the yard is no reason to put the mugs down.
  if(now<0&&(p.mode!=="home"||trucks.some(t=>gap(t,p)<11))||p.mode==="clear"&&now<.35){p.mode="clear";p.calm=0}
  else if(p.mode==="clear"&&++p.calm>75){p.mode="back";p.way=-1}
  if(p.mode==="clear"&&p.seat>0){p.seat=max(0,p.seat-1/30);if(p.seat>0)return this.safe(p,trucks,from)}
  if(p.mode==="clear"&&now<.35){
   // The gentlest pace that does it, and no change of mind on the way.
   let best=-1,pace=0,score=-1e9;
   for(const v of [1.15,1.8,2.8,4.4]){
    for(const [k,[a,b]] of ways.entries()){
     const c=this.cost(p,a,b,you,v);if(c>50)continue;const w=room(a*v,b*v);
     const s=min(w,.7)*3+min(room(a*v,b*v,maybe),.7)*.8-c+(p.way<0?0:(.35+.15*p.pace)*(a*ways[p.way][0]+b*ways[p.way][1]));
     if(s>score+(v>pace&&pace?.25:0)){score=s;best=k;pace=v}
    }
    if(best>=0&&room(ways[best][0]*pace,ways[best][1]*pace)>=0)break;
   }
   p.way=best;p.pace+=clamp((best<0?0:pace)-p.pace,-.12,now<-.4?.32:.16);
   if(best>=0){p.x+=ways[best][0]*p.pace/60;p.y+=ways[best][1]*p.pace/60}
   // Step back facing it. Turn and walk if there is further to go.
   const t=trucks.reduce((a,b)=>gap(b,p)<gap(a,p)?b:a),to=p.pace>2.1&&best>=0?Math.atan2(ways[best][1],ways[best][0]):Math.atan2(t.y+t.cab*sin(t.h)-p.y,t.x+t.cab*cos(t.h)-p.x);
   p.yaw=wrap(p.yaw+clamp(wrap(to-p.yaw),-.075,.075));p.eye=[t.x+t.cab*cos(t.h),t.y+t.cab*sin(t.h),floor+1.9];
  }else if(p.mode==="clear")p.pace=0;
  else if(p.mode==="back"){
   const f=route(p.i,trucks),to=door(p.i),left=hypot(to.x-p.x,to.y-p.y);
   if(left<.05){p.pace=0;
    if(h.chair<0){p.mode="home";p.x=to.x;p.y=to.y}
    else if(abs(wrap(h.yaw-p.yaw))>.02)p.yaw=wrap(p.yaw+clamp(wrap(h.yaw-p.yaw),-.06,.06));
    else p.mode="home";
   }else{
    let a=(to.x-p.x)/left,b=(to.y-p.y)/left;
    if(left>.8){let low=1e9;for(const [u,v] of ways){const c=this.cost(p,u,v,you);if(c>50)continue;const s=far(f,p.x+u*.6,p.y+v*.6)+c*.5-.12*(p.way<0?0:u*ways[p.way][0]+v*ways[p.way][1]);if(s<low){low=s;a=u;b=v}}
     p.way=ways.findIndex(w=>w[0]===a&&w[1]===b);if(low>1e5)a=b=0}
    // Wait for you, or for a truck, rather than push past.
    const next=min(1.25,left),v=room(a*next,b*next)<0||you&&hypot(you.x-p.x-a*.4,you.y-p.y-b*.4)<.6?0:min(1.25,.35+left*1.6);
    p.pace+=clamp(v-p.pace,-.06,.04);const d=min(left,p.pace/60);p.x+=a*d;p.y+=b*d;
    if(p.pace>.1)p.yaw=wrap(p.yaw+clamp(wrap(Math.atan2(b,a)-p.yaw),-.09,.09));
   }
  }else if(p.mode==="home"){
   p.pace=0;
   // Back up to the chair and sit.
   if(h.chair>=0){const left=hypot(h.x-p.x,h.y-p.y);if(left>.001){const d=min(left,.011);p.x+=(h.x-p.x)/left*d;p.y+=(h.y-p.y)/left*d}else p.seat=min(1,p.seat+1/45)}
  }
  this.safe(p,trucks,from);p.moved=hypot(p.x-from.x,p.y-from.y);
 }
 /** Last resort: never inside a truck's reach, whatever the driver does. */
 private safe(p:Person,trucks:readonly Truck[],from:XY){
  p.shove=0;
  for(const t of trucks){
   const d=gap(t,p);if(d>=.4)continue;
   const c=cos(t.h),s=sin(t.h),u=p.x-t.x,v=p.y-t.y,f=u*c+v*s,l=v*c-u*s,out=[t.front+.4-f,f-t.back+.4,t.side+.4-l,l+t.side+.4],k=out.indexOf(min(...out));
   // As far as anybody moves in a sixtieth of a second, and further only when the truck would reach them.
   const e=min(out[k],max(0,.116-hypot(p.x-from.x,p.y-from.y),out[k]-.08)),a=k===0?e:k===1?-e:0,b=k===2?e:k===3?-e:0;
   p.x+=a*c-b*s;p.y+=a*s+b*c;p.shove=max(p.shove,e);
  }
 }
 /** What a step that way would cost: a table in the way is out of the question. */
 private cost(p:Person,a:number,b:number,you:XY|null,v=0){
  let c=0;const here=nearest(p.x,p.y);
  // Running into the table a second from now is no way out either.
  for(let r=.9;r<v*1.3;r+=.4)if(nearest(p.x+a*r,p.y+b*r)<.3){c+=1.2;break}
  for(const r of [.25,.6]){const x=p.x+a*r,y=p.y+b*r,d=nearest(x,y);if(d<.3&&d<here-1e-6)return 99;
   const off=max(111-x,x-169,-621.5-y,y+558);if(off>0)c+=1.5+.3*off;
   if(you&&hypot(you.x-x,you.y-y)<.65)c+=2;
   for(const q of this.people)if(q!==p&&q.here&&hypot(q.x-x,q.y-y)<.6)c+=1}
  const h=homes[p.i];return c+.02*hypot(p.x+a-h.x,p.y+b-h.y);
 }
}
