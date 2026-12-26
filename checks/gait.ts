// zsh heavy.sh zsh checks/run.sh gait
// A run, a stop and a jump, against the numbers in Mutiny's own walker. Then forty people run and jump about the real ground:
// nobody ends up inside anything, nobody falls further than they can climb back, and nobody is ever stuck.
import assert from "node:assert/strict";
import {Gait,hop,mutiny,pace} from "../station9/gait";
import {footing,tread,type Foot} from "../station9/footing";
import {yard,site} from "../station9/site";
import {arch,aloft,blocks,box,stairs} from "../station9/props";
import {checkSweptPath,type VehicleDef} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {footfall,under,type Under} from "../station9/steps";
import {practice} from "../machines/free";
import {freeNames} from "../machines/free-fleet";
const near=(a:number,b:number,e:number,what:string)=>assert(Math.abs(a-b)<=e,what+": "+a.toFixed(4)+" is not "+b);
/** One tick. The answer is the speed of a landing. */
const tick=(g:Gait,x=0,y=0,run=false)=>{g.steer(x,y,run);return g.fly()};

// Get going and stop.
{const g=new Gait();let t=0;while(g.speed<.9*pace.walk){tick(g,1);t++}assert(t>6&&t<20,"walk in "+t+" ticks");
 while(g.speed<.95*pace.run){tick(g,1,0,true);t++}assert(t>25&&t<75,"run in "+t+" ticks");
 let far=0,n=0;while(g.speed){tick(g);far+=g.speed/60;n++}assert(far>.2&&far<.5&&n<40,"stops in "+far.toFixed(2)+" m, "+n+" ticks");
 for(let i=0;i<60;i++)tick(g);assert.equal(g.speed,0)}
// A jump goes as high and lasts as long as Mutiny's.
{const g=new Gait();g.ask();let top=0,n=0,hit=0;while(!hit&&n<200){hit=tick(g);n++;top=Math.max(top,g.lift)}
 near(top,mutiny.jump**2/2/mutiny.gravity,.002,"height");near(n/60,2*mutiny.jump/mutiny.gravity,.035,"time");near(hit,mutiny.jump,.17,"landing");
 let give=0;for(let i=0;i<60;i++){tick(g);give=Math.max(give,g.give)}near(give,mutiny.knees*mutiny.jump/mutiny.settle/Math.E,.003,"knees");assert(g.give<1e-3)}
// One jump at a time. A press just before landing counts, and an old one does not.
{const g=new Gait();g.ask();tick(g);let most=g.rise;for(let i=0;i<12;i++){g.ask();tick(g);assert(g.rise<most);most=g.rise}
 while(g.rise>0||g.lift>.2)tick(g);g.ask();let again=false;for(let i=0;i<12;i++){tick(g);again||=g.rise>3}assert(again,"early press");
 const h=new Gait();h.ask();tick(h);h.ask();for(let i=0;i<70;i++)tick(h);assert(!h.air,"an old press")}
// Off the ground a run keeps its way, and steering only bends it.
{const g=new Gait();for(let i=0;i<90;i++)tick(g,1,0,true);const v=g.speed;g.ask();tick(g,1,0,true);let far=0;while(g.air){tick(g);far+=g.vx/60}
 assert(far>.78*v*.734&&far<v*.734,"a running jump is "+far.toFixed(2)+" m")}
// The shape of the jump does not depend on the ground passing underneath.
{const g=new Gait();g.ask();for(let i=0;i<20;i++)tick(g);const boots=g.lift;g.over(0,.3);near(boots-.3,g.lift,1e-12,"boots")}

let seed=19;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
let steps=0,jumps=0,up=0,down=0,walked=0,held=0;
const starts:Foot[]=[];
// Eight of them start on the plant yard, two of those up on the container.
for(const [x,y,z] of [[214,-163,0],[228,-166,0],[box.x,box.y,box.floor],[191,-172.5,0],[222,-158,0],[205,-176.5,0],[box.x,box.y,box.roof],[box.x+4,box.y,box.roof]])starts.push({x,y,z});
for(let i=0;starts.length<48&&i<4000;i++){
 // Half of them start beside something solid.
 const m=yard.machines[Math.floor(rand()*yard.machines.length)],[l,b,r,t]=m.area,close=i%2;
 const x=close?l+rand()*(r-l):-640+rand()*1280,y=close?b+rand()*(t-b):-420+rand()*880,at={x,y,z:0},z=footing(at,at);
 if(z!==null)starts.push({x,y,z});
}
assert.equal(starts.length,48);
for(const start of starts){
 const g=new Gait();let pos=start,way=rand()*6.283,run=false,go=true;
 for(let n=0;n<60*45;n++){
  if(rand()<.02)way+=(rand()-.5)*3;if(rand()<.01)run=!run;if(rand()<.01)go=!go;if(rand()<.03){g.ask()}
  const was=g.air;g.steer(go?Math.cos(way):0,go?Math.sin(way):0,run);
  const from=pos,step=(dx:number,dy:number)=>{const to=tread(pos,dx,dy,g.air?g.lift:null,()=>false);if(!to)return false;if(g.air)g.over(pos.z,to.z);
   assert(g.air?pos.z-to.z<=hop+1e-9||aloft(pos):Math.abs(pos.z-to.z)<=.2051,"a step of "+(to.z-pos.z));up=Math.max(up,to.z-pos.z);down=Math.max(down,pos.z-to.z);pos=to;return true};
  const dx=g.vx/60,dy=g.vy/60;if((dx||dy)&&!step(dx,dy)){held++;step(dx,0);step(0,dy);g.bump(pos.x-from.x,pos.y-from.y);way+=(rand()-.5)*2}
  g.fly();if(!was&&g.air)jumps++;steps++;walked+=Math.hypot(pos.x-from.x,pos.y-from.y);
  assert(g.lift>=0&&pos.z+g.lift<mutiny.jump**2/2/mutiny.gravity+Math.max(hop,box.roof)+.8,"too high: "+g.lift);
  if(!g.air)assert(footing(pos,pos)!==null,"standing in something at "+[pos.x,pos.y,pos.z]);
 }
 // And there is always a way to take a step from where they end.
 while(g.air)g.fly();
 assert(Array.from({length:16},(_,k)=>k*Math.PI/8).some(a=>tread(pos,.1*Math.cos(a),.1*Math.sin(a),null,()=>false)||tread(pos,.1*Math.cos(a),.1*Math.sin(a),.6,()=>false)),"stuck at "+[pos.x,pos.y,pos.z]);
}
assert(jumps>500&&walked>1500);

/** Walk one way, jumping or not, until something is true. */
function go(from:Foot,to:{x:number;y:number},leap:boolean,done:(p:Foot,g:Gait)=>boolean,most=600){
 const g=new Gait();let pos=from;
 for(let n=0;n<most;n++){
  const d=Math.hypot(to.x-pos.x,to.y-pos.y)||1;if(leap&&!g.air&&n%4===0)g.ask();
  g.steer(d>.12?(to.x-pos.x)/d:0,d>.12?(to.y-pos.y)/d:0,false);
  const step=(dx:number,dy:number)=>{let p=tread(pos,dx,dy,g.air?g.lift:null,()=>false);if(!p&&!g.air){p=tread(pos,dx,dy,0,()=>false);if(!p||pos.z-p.z<=.205)return false;g.fall()}if(!p)return false;if(g.air)g.over(pos.z,p.z);pos=p;return true};
  const dx=g.vx/60,dy=g.vy/60;if((dx||dy)&&!step(dx,dy)){step(dx,0);step(0,dy)}
  g.fly();if(!g.air&&done(pos,g))return pos;
 }
 return null;
}
// Up the pallets a jump at a time, over to the roof, and off the far side. Nobody walks up, and nobody jumps two at once.
{let at:Foot={x:stairs[0].x-1.6,y:stairs[0].y,z:0};
 assert.equal(go(at,stairs[0],false,p=>p.z>.1),null,"walked up a stack");assert.equal(tread({...at,x:stairs[1].x-.9},.4,0,.66,()=>false)?.z===stairs[1].top,false,"jumped two at once");
 for(const s of stairs){const up=go(at,s,true,p=>Math.abs(p.z-s.top)<1e-9);assert(up,"no way up to "+s.top);at=up}
 const roof=go(at,{x:at.x,y:box.y},false,p=>p.z===box.roof);assert(roof,"no step across to the roof");
 const down=go(roof,{x:roof.x,y:box.y-3},false,p=>p.z===0);assert(down&&down.y<box.y-1.24,"no way off the roof");
 // In at the doors, to the back wall, and no further. Nobody comes through a side.
 const inside=go({x:box.x+9,y:box.y,z:0},{x:box.x-8,y:box.y},true,p=>p.z===box.floor&&p.x<box.x-5.5);assert(inside,"no way in");
 assert.equal(go(inside,{x:box.x-9,y:box.y},true,p=>p.x<box.x-6),null,"through the back wall");
 assert.equal(go({x:box.x-3,y:box.y-3,z:0},{x:box.x-3,y:box.y},true,p=>p.y>box.y-1.2),null,"through the side")}
// Every machine that is not too tall for it goes under the arch, and none goes through a leg.
{const world=site().obstacles,fits:string[]=[],not:string[]=[],base=site().base;
 for(const t of Object.keys(freeNames) as (keyof typeof freeNames)[]){
  const unit=practice([t,t==="pumper"?"flatbed":"pumper"],{base,obstacles:[]} as any).units[0];
  const run=(x:number)=>checkSweptPath({vehicle:unit.c.def as unknown as VehicleDef,start:{x:x*1000,y:-153000,headingDeg:270},segments:[{kind:"straight",length:20000}],obstacles:world}).state;
  (run(arch.x)==="clear"?fits:not).push(t);assert.notEqual(run(arch.x-2.7),"clear",t+" drove through a leg");
 }
 assert(fits.length>=1,"nothing fits: "+not);console.log("Under the arch:",fits.join(", ")||"none",not.length?"· too big: "+not.join(", "):"")}
// Every surface has its own sound: short, never clipped, silent at both ends, and louder on a landing.
{const on={grass:[-300,60,0],road:[-300,10,0],gravel:[214,-172,0],wood:[box.x,box.y,box.floor],steel:[box.x,box.y,box.roof],concrete:[73,30,0]} as const;
 for(const [name,[x,y,z]] of Object.entries(on)){assert.equal(under({x,y,z}),name);
  const [soft,hard]=[false,true].map(h=>footfall(name as Under,h,48000,3)),loud=(s:Float32Array)=>Math.sqrt(s.reduce((a,v)=>a+v*v,0)/s.length);
  for(const s of [soft,hard]){assert(s.length<48000*.4&&s.every(v=>Math.abs(v)<=.76));assert(s[0]===0&&Math.abs(s.at(-1)!)<1e-3)}
  assert(loud(hard)>loud(soft)*1.15&&loud(soft)>.004,name+" "+loud(soft)+" "+loud(hard))}}
// The plant yard stands clear of every road, and of everything that was there before it.
for(const b of blocks)for(const m of yard.machines)for(const [l,s,r,t] of m.solids??[])assert(b.r<=l||b.l>=r||b.t<=s||b.b>=t,b.id+" stands in "+m.id);
console.log(`Gait: ${starts.length} people, ${steps} ticks, ${Math.round(walked)} m, ${jumps} jumps, stopped ${held} times; biggest step up ${up.toFixed(2)} m, down ${down.toFixed(2)} m`);
