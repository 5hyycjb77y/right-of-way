// Station 9's folding doors with real trucks driven through the real practice() step. Written before measuring:
//  1. No leaf ever comes nearer a truck than the truck's own 60 mm, or nearer a person than their skin, on any tick.
//  2. Every truck that fits gets in nose first and out backwards, and in backwards and out nose first, through all five bays, with nobody touching the door.
//  3. A door folds as far as that truck needs with 300 mm a side, and no further. When the truck has gone it shuts.
//  4. A door never shuts on a truck or a person. It holds, says who for, and carries on.
//  5. Nobody is shut in: on foot from both sides, with a door held shut, or with a drive saved before there were doors.
//  6. Doors travel inside the drive save, and a site without them is the site it always was.
// zsh checks/run.sh bay-doors-drive [drive [flatbed|pumper|...]|angle|hold|ask|foot|mess|save|trip|view] [--fault=ghost|slam]
// Planted faults, all must go red. ghost: the leaves are not in the trucks' way. slam: a door goes on moving when something is in its way.
import "./xl-globals";
import assert from "node:assert/strict";
import {practice,type Command,type Unit} from "../machines/free";
import type {FreeRig} from "../machines/free-fleet";
import {bays,site,plain} from "../station9/site";
import {crewBoxes} from "../mech/bodies";
import {between,foldFor,jamb,leaves,openingWidth,plan,room,toPlan,touch,travelTicks,wallLine,leafWidth} from "../station9/bay-door";
import {Doorkeeper,owner,type Person} from "../station9/doorkeeper";
import {footing,floorAt} from "../station9/footing";
import {edit,open} from "./resume/open";
import {readFileSync} from "node:fs";
import {key as DRIVE} from "../station9/drive-save";
const only=process.argv[2]?.startsWith("--")?undefined:process.argv[2],fault=process.argv.find(a=>a.startsWith("--fault="))?.slice(8)??"",want=(k:string)=>!only||only===k;
if(fault==="ghost")Doorkeeper.prototype.solids=()=>[];
const fits=["flatbed","pumper","ambulance","hazmat","tender","telehandler"] as const;
const world=()=>site(false,false,undefined,false,false,true) as ReturnType<typeof site>&{doors:Doorkeeper};
const edge=(u:Unit)=>{const ys=crewBoxes(u.c).flatMap(plan).map(p=>p[1]);return {lo:Math.min(...ys),hi:Math.max(...ys)}};
const width=(u:Unit)=>Math.max(...u.c.def.layers.map(l=>Math.max(l.y[1],-l.y[0])));
function game(types:FreeRig[]){
 const w=world(),g=practice(types,w),doors=w.doors;let least=Infinity,skin=Infinity,ticks=0;
 if(fault==="slam"){const step=doors.step.bind(doors);doors.step=(...a)=>{step(...a);for(const d of doors.doors)if(d.held)d.q+=Math.sign(d.target-d.q)/travelTicks}}
 Object.assign(g.units[1].c.pose,{x:300000,y:-200000,h:0});
 /** One tick, and then every leaf against every truck and everyone on foot, by plain geometry and not by the game's own answer. */
 function tick(a:Command={},b:Command={},people:Person[]=[]){
  doors.people=people;g.step([a,b]);look(people);
 }
 function look(people:Person[]=[]){
  ticks++;
  for(const u of g.units){
   if(Math.abs(u.c.pose.y-wallLine)>16000||Math.abs(u.c.pose.x-73000)>30000)continue;
   const plans=crewBoxes(u.c).filter(o=>o.z[0]<4267).map(plan);
   doors.doors.forEach((d,i)=>{for(const l of leaves(i,d.q))for(const p of plans){
    if(between(l.corners,p)>=Math.min(least,1000))continue;
    const r=room(l.corners,p);least=Math.min(least,r);
    assert(r>=touch-1,"leaf "+r.toFixed(1)+" mm from "+u.t+" · bay "+(i+1)+" q "+d.q.toFixed(3)+" y "+u.c.pose.y.toFixed(0)+" tick "+ticks);
   }});
  }
  for(const p of people)doors.doors.forEach((d,i)=>{for(const l of leaves(i,d.q)){
   const r=toPlan([p.x*1000,p.y*1000],l.corners)-240;skin=Math.min(skin,r);assert(r>=-1e-6,"a leaf touches "+p.id+" by "+(-r).toFixed(1)+" mm at bay "+(i+1)+" q "+d.q.toFixed(3));
  }});
 }
 const shut=(n=1500)=>{for(let i=0;i<n&&doors.doors.some(d=>d.q);i++)tick();assert(doors.doors.every(d=>d.q===0&&d.target===0),"a door is still open: "+doors.doors.map(d=>d.q.toFixed(2)))};
 return {g,doors,tick,look,shut,u:g.units[0],get least(){return least},get skin(){return skin},get ticks(){return ticks}};
}
const put=(u:Unit,x:number,y:number,h:number)=>{Object.assign(u.c.pose,{x,y,h});u.c.v=u.c.steer=0;u.until=0};
const halt=(s:ReturnType<typeof game>)=>{for(let i=0;i<400&&s.u.c.v;i++)s.tick()};
/** Drive one way until done. A truck may wait for a door, and no longer than the door takes to open. */
function go(s:ReturnType<typeof game>,gas:number,done:()=>boolean,name:string,steer=()=>0){
 let still=0,wait=0,n=0;
 while(!done()){
  const was=s.u.c.pose.y;s.tick({throttle:gas,steer:steer()});n++;
  if(s.u.c.pose.y===was){still++;wait=Math.max(wait,still)}else still=0;
  assert(still<travelTicks+60,name+": stopped for good at y "+s.u.c.pose.y.toFixed(0)+" "+s.u.notice+" "+JSON.stringify(s.doors.doors.map(d=>[+d.q.toFixed(2),+d.target.toFixed(2),d.held])));
  assert(n<6000,name+": never got there");
 }
 return wait;
}
if(want("drive")){
 // One truck by name keeps it under a minute: drive pumper.
 for(const t of fits.filter(t=>!process.argv[3]||process.argv[3].startsWith("--")||t===process.argv[3])){
  const s=game([t,"ambulance"]),u=s.u,waits=[0,0,0,0];let folds:number[]=[];
  for(const [i,m] of bays.entries()){
   const x=m*1000,need=foldFor(i,x-width(u)-300,x+width(u)+300)??1,peak=()=>folds.push(s.doors.doors[i].q);
   const inside=()=>edge(u).lo>wallLine+leafWidth+900,outside=()=>edge(u).hi<wallLine-9000,most=(name:string)=>{const q=Math.max(...folds);assert(Math.abs(q-need)<.002,t+" bay "+(i+1)+" "+name+": folded "+q.toFixed(4)+", needs "+need.toFixed(4));folds=[]};
   const others=()=>assert(s.doors.doors.every((d,k)=>k===i||d.q===0),"another door opened as well");
   put(u,x,20000,90);assert(s.doors.doors.every(d=>!d.q));
   waits[0]=Math.max(waits[0],go(s,1,()=>(peak(),others(),inside()),t+" in, bay "+(i+1)));halt(s);most("in");s.shut();
   assert(inside()&&edge(u).hi<63910-60);
   waits[1]=Math.max(waits[1],go(s,-1,()=>(peak(),others(),outside()),t+" out backwards, bay "+(i+1)));halt(s);most("out backwards");s.shut();
   put(u,x,20000,270);
   waits[2]=Math.max(waits[2],go(s,-1,()=>(peak(),others(),inside()),t+" in backwards, bay "+(i+1)));halt(s);most("in backwards");s.shut();
   waits[3]=Math.max(waits[3],go(s,1,()=>(peak(),others(),outside()),t+" out, bay "+(i+1)));halt(s);most("out");s.shut();
  }
  console.log(t.padEnd(12),"five bays, four ways | folds",((foldFor(2,73000-width(u)-300,73000+width(u)+300)??1)*100).toFixed(1)+"%","| nearest a leaf came",s.least.toFixed(0),"mm | longest wait in, out backwards, in backwards, out:",waits.map(n=>(n/60).toFixed(1)+" s").join(", "),"|",s.ticks,"ticks");
 }
}
if(want("angle")){
 // Turned a few degrees, off to one side, and straightening up on the way in. It may fail to line up; it may not get stuck for good.
 let through=0,refused=0;const s=game(["pumper","ambulance"]),{u,doors}=s;
 for(const h of [-9,5])for(const dx of [-350,0,350])for(const back of [false,true]){
  const i=2,x=73000+dx;put(u,x-Math.tan(h*Math.PI/180)*-9000,back?53500:33000,90+h);if(back){u.c.pose.x=x;u.c.pose.h=90+h*.3}
  doors.load(undefined,s.g.units);const gas=back?-1:1;let still=0,n=0;const out=()=>back?edge(u).hi<wallLine-6000:edge(u).lo>wallLine+leafWidth+400;
  while(!out()&&still<520&&n++<4000){
   const e=(73000-u.c.pose.x)/1000,lean=Math.max(-8,Math.min(8,-e*6*gas)),err=((90+lean-u.c.pose.h+540)%360)-180,was=u.c.pose.y;
   s.tick({throttle:gas*.4,steer:Math.max(-1,Math.min(1,err*.4*gas))});still=u.c.pose.y===was?still+1:0;
  }
  if(out())through++;else{
   refused++;const from=edge(u).lo;let moved=0;for(let k=0;k<900&&Math.abs(moved)<800;k++){s.tick({throttle:-gas});moved=edge(u).lo-from}
   assert(Math.abs(moved)>=800,"stuck at an angle: "+JSON.stringify([h,dx,back,u.notice,u.c.pose,doors.doors[i]]));
  }
  doors.load(undefined,s.g.units);
 }
 console.log("crooked pumper: through",through,"| turned away by a pier or a leaf and free to back off",refused,"| nearest a leaf came",s.least.toFixed(0),"mm");
 assert(through>=6);
}
if(want("hold")){
 const s=game(["pumper","flatbed"]),{u,doors}=s,d=doors.doors[2],name=(id:string)=>({Amber:"the pumper",Teal:"the flatbed"} as Record<string,string>)[owner(id)]??id,says=()=>doors.says(2,id=>name(id));
 assert.equal(says(),"Bay 3 door · shut · Opens as you come up to it");
 // Held shut, with somebody driving at it. Then let go.
 doors.press(2);doors.press(2);assert.equal(d.hold,"shut");put(u,73000,30000,90);
 for(let i=0;i<600;i++)s.tick({throttle:1});
 assert.equal(u.c.v,0);assert.equal(d.q,0);assert.equal(says(),"Bay 3 door · held shut");assert.match(plain(u.notice),/^Bay 3 door is held shut/);assert(edge(u).hi>wallLine-400,"stopped a long way off");
 doors.press(2);assert.equal(d.hold,"auto");s.tick({throttle:1});for(let i=0;i<90;i++)s.tick({throttle:1});assert.match(says(),/^Bay 3 door · opening 94% for the pumper$/);assert.match(plain(u.notice),/^Bay 3 door · Wait for it to fold$/);
 go(s,1,()=>edge(u).lo>wallLine-3000,"pumper after the wait");halt(s);
 // Standing in the doorway for a minute, and somebody presses shut.
 assert(edge(u).lo<wallLine&&edge(u).hi>wallLine);
 for(let i=0;i<3600;i++)s.tick();assert(d.q>.93,"it shut on a parked truck");
 doors.command(2,"shut");for(let i=0;i<900;i++)s.tick();assert(d.q>0&&d.held,"nothing held it");assert.equal(says(),"Bay 3 door · holding for the pumper");
 go(s,1,()=>edge(u).lo>wallLine+leafWidth+600,"out from under a door that wants to shut");halt(s);for(let i=0;i<700;i++)s.tick();assert.equal(d.q,0);
 // Parked behind a door somebody holds shut. The driver can always undo it.
 for(let i=0;i<300;i++)s.tick({throttle:-1});assert.equal(d.q,0);doors.press(2);go(s,-1,()=>edge(u).hi<wallLine-3000,"out again");halt(s);s.shut();
 // Held open stays open with nobody there.
 doors.press(2);for(let i=0;i<1500;i++)s.tick();assert.equal(d.q,1);assert.equal(says(),"Bay 3 door · held open");doors.press(2);doors.press(2);s.shut();
 // The other truck in the way of a different one. Nose out, close behind the door, so the leaves can't fold in.
 const v=s.g.units[1];put(v,73000,53000,270);put(u,73000,30000,90);Object.assign(v.c.pose,{y:wallLine+58+6340+70});
 for(let i=0;i<700;i++)s.tick({throttle:1});assert(d.held&&d.q<d.target);assert.equal(says(),"Bay 3 door · holding for the flatbed · Move clear and it folds in");
 for(let i=0;i<700&&d.q<d.target;i++)s.tick({throttle:1},{throttle:v.c.pose.y<55000?-1:0});assert(d.q===d.target,"it never carried on");
 console.log("held shut, held open, pressed shut on a parked truck, and a truck in the way of the fold: it waits, says why, and carries on");
}
if(want("ask")){
 // Let go of the pedal while the door is still opening. It said wait, so it finishes opening, gives you a moment, and then shuts.
 for(const t of ["flatbed","pumper","ambulance","tender"] as const)for(const gas of [1,-1]){
  const s=game([t,"ambulance"]),d=s.doors.doors[2],x=73000,w=width(s.u),need=foldFor(2,x-w-300,x+w+300)??1;put(s.u,x,40000,90);s.u.c.pose.y+=gas>0?wallLine-3000-edge(s.u).hi:wallLine+leafWidth+2500-edge(s.u).lo;
  for(let k=0;k<30;k++)s.tick({throttle:gas*.4});let most=0;for(let k=0;k<900;k++){s.tick();most=Math.max(most,d.q)}
  assert(Math.abs(most-need)<.002,t+": it gave up at "+most.toFixed(3)+", needs "+need.toFixed(3));s.shut();
 }
 // Driving along the front, a little toward the wall, asks for nothing.
 for(const h of [0,1,3,5,8])for(const pace of [.3,1]){
  const s=game(["flatbed","ambulance"]);put(s.u,h>4?55000:40000,h>4?37000:40000,h);let most=0;for(let k=0;k<1500&&s.u.c.pose.x<96000;k++){s.tick({throttle:pace});most=Math.max(most,...s.doors.doors.map(d=>d.q))}
  assert.equal(most,0,"a drive past at "+h+" degrees opened a door to "+most.toFixed(2));
 }
 // A long truck coming in at a slant: if it is told to wait for a door, that door is the one that opens.
 let told=0;for(const t of ["pumper","tender"] as const)for(const h of [30,40,50,130,140,150])for(const off of [-1200,-600,0,600,1200]){
  // Aimed so its leading corner meets bay 3's line, from a few metres back.
  const s=game([t,"ambulance"]),a=h*Math.PI/180;put(s.u,73000,30000,h);const tip=crewBoxes(s.u.c).flatMap(plan).reduce((a,b)=>b[1]>a[1]?b:a),up=wallLine-tip[1]-4000;
  s.u.c.pose.y+=up;s.u.c.pose.x+=73000+off-tip[0]-4000/Math.tan(a);
  for(let k=0;k<600;k++)s.tick({throttle:.5});
  const m=plain(s.u.notice).match(/^Bay (\d) door · Wait/);if(!m)continue;told++;const d=s.doors.doors[+m[1]-1];
  assert(d.target>0,t+" at "+h+" degrees was told to wait for bay "+m[1]+", which never moves: "+JSON.stringify(s.doors.doors.map(d=>+d.q.toFixed(2))));
 }
 assert(told>2,"the slanted trucks never reached a door: "+told);
 console.log("let go and it still finishes opening; a drive past opens nothing; a slanted truck told to wait gets that door |",told,"told to wait");
}
if(want("foot")){
 // The same rules walk.ts uses: a floor to stand on, the doors, and a slide along one axis when the way is blocked.
 const s=game(["pumper","flatbed"]),{doors}=s;
 function walk(from:[number,number],to:[number,number],pace:number,limit=2400){
  let p={id:"Rhea",x:from[0],y:from[1],z:0},n=0,waited=0;
  while(Math.hypot(to[0]-p.x,to[1]-p.y)>.06){
   if(n++>limit)return {p,n:-1,waited};
   s.tick({},{},[p]);
   const l=Math.hypot(to[0]-p.x,to[1]-p.y),k=Math.min(pace/60,l)/l,dx=(to[0]-p.x)*k,dy=(to[1]-p.y)*k;
   const step=(a:number,b:number)=>{const q={x:p.x+a,y:p.y+b},z=footing(q,p);if(z===null||doors.stops(q.x,q.y))return false;p={...p,...q,z};return true};
   if(!step(dx,dy)){waited++;if(Math.abs(dx)>1e-7)step(dx,0);if(Math.abs(dy)>1e-7)step(0,dy)}
   s.look([p]);
  }
  return {p,n,waited};
 }
 let worst=0;
 for(const [i,x] of bays.entries())for(const off of [0,-1.2,1.2])for(const pace of [2.25,4.6])for(const [a,b,name] of [[40,56,"in"],[56,40,"out"]] as const){
  const r=walk([x+off,a],[x+off,b],pace);assert(r.n>0,"could not walk "+name+" through bay "+(i+1)+" at "+off+", stopped at "+JSON.stringify(r.p));worst=Math.max(worst,r.waited);
  for(let k=0;k<1500&&doors.doors.some(d=>d.q);k++)s.tick();assert(doors.doors.every(d=>!d.q));
 }
 console.log("on foot in and out of all five bays, walking and running, middle and edges | longest wait",(worst/60).toFixed(1),"s | nearest a leaf came to anyone",s.skin.toFixed(0),"mm");
 // Out for a stroll along the front: nobody opens five doors for that.
 {let most=0,p={id:"Rhea",x:61,y:43.5};for(;p.x<85;p.x+=2.25/60){s.tick({},{},[p]);most=Math.max(most,...doors.doors.map(d=>d.q))}assert.equal(most,0);}
 // Standing with a shoulder against the inside of a shut door. The leaves fold in, so it waits, says so, and stepping back is enough.
 {const x=73,y=(wallLine+57.15+240)/1000+.001,p={id:"Rhea",x,y};doors.load(undefined,s.g.units);
  for(let k=0;k<300;k++)s.tick({},{},[p]);const d=doors.doors[2];assert(d.held==="Rhea"&&d.q<.1,JSON.stringify(d));assert.match(doors.says(2,id=>id),/holding for Rhea · Move clear/);
  const r=walk([x,y],[x,49],2.25);assert(r.n>0);const back=walk([x,49],[x,40],2.25);assert(back.n>0,"shut in");for(let k=0;k<1500&&doors.doors.some(d=>d.q);k++)s.tick();}
 // In the doorway when somebody presses shut, for a minute.
 for(const x of [73,71.3,74.6]){doors.command(2,"open");for(let k=0;k<430;k++)s.tick();const p={id:"Rhea",x,y:46.35};doors.command(2,"shut");for(let k=0;k<3600;k++)s.tick({},{},[p]);
  const d=doors.doors[2];assert(d.q>0&&d.held==="Rhea");const r=walk([x,46.35],[x,42],2.25);assert(r.n>0,"trapped in the doorway");for(let k=0;k<600;k++)s.tick();assert.equal(d.q,0,"it never carried on");doors.command(2,"auto")}
 // A shut door is a wall, from both sides, at every width.
 doors.doors.forEach((_,i)=>doors.command(i,"shut"));for(let k=0;k<500;k++)s.tick();
 for(const x of [70.95,71.6,73,74.4,75.05])for(const [a,b] of [[44,50],[50,44]] as const){const r=walk([x,a],[x,b],4.6,400);assert(r.n<0&&(a<46?r.p.y<46.1:r.p.y>46.6),"walked through a shut door at "+JSON.stringify(r.p))}
 doors.doors.forEach((_,i)=>doors.command(i,"auto"));for(let k=0;k<600;k++)s.tick();
 assert.equal(floorAt(73,46.35)!==null,true);
 console.log("nobody walks through a leaf, nobody is shut in or pinned, and a stroll past opens nothing");
}
if(want("mess")){
 // Two trucks and somebody on foot, all pressing anything, with the doors ordered about. Nothing may touch, and whoever could leave an open bay can leave this one.
 let seed=9;const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),pick=<T,>(a:readonly T[])=>a[Math.floor(rnd()*a.length)];
 let trials=0,free=0,held=0;
 for(let round=0;round<14;round++){
  const pair:FreeRig[]=[pick(fits),pick(fits)],s=game(pair),{g,doors}=s,[a,b]=g.units,i=Math.floor(rnd()*5),j=(i+1+Math.floor(rnd()*4))%5;
  put(a,bays[i]*1000+(rnd()-.5)*300,rnd()<.5?33000:52500,rnd()<.5?90:270);put(b,bays[j]*1000+(rnd()-.5)*300,rnd()<.5?33000:52500,rnd()<.5?90:270);doors.load(undefined,g.units);
  let p={id:"Rhea",x:bays[i]+1.7*(rnd()-.5),y:43+6*rnd(),z:0},c:Command[]=[{},{}],walkTo=[0,0];
  if(crewBoxes(a.c).concat(crewBoxes(b.c)).some(o=>toPlan([p.x*1000,p.y*1000],plan(o))<400))p={...p,x:73,y:30};
  for(let n=0;n<1500;n++){
   if(n%50===0)c=[0,1].map(()=>({throttle:pick([1,-1,1,-1,0]),steer:pick([0,0,0,.4,-.4,1,-1])}));
   if(n%40===0)walkTo=[(rnd()-.5)*.08,(rnd()-.5)*.08];if(n%400===200)doors.press(Math.floor(rnd()*5));
   s.tick(c[0],c[1],[p]);held+=doors.doors.some(d=>d.held)?1:0;
   const q={x:p.x+walkTo[0],y:p.y+walkTo[1]},z=footing(q,p);
   if(z!==null&&!doors.stops(q.x,q.y)&&!crewBoxes(a.c).concat(crewBoxes(b.c)).some(o=>o.z[0]<1880&&toPlan([q.x*1000,q.y*1000],plan(o))<250)){p={...q,id:p.id,z};s.look([p])}
  }
  doors.doors.forEach((_,k)=>doors.command(k,"auto"));
  // Each truck in turn, straight ahead or straight back, beside the same truck in an open bay.
  for(const k of [0,1])for(const gas of [1,-1]){
   const poses=g.units.map(u=>({...u.c.pose})),bare=practice(pair,site());bare.units.forEach((u,n)=>{Object.assign(u.c.pose,poses[n])});
   for(let n=0;n<60;n++)bare.step([k?{}:{throttle:gas*.3},k?{throttle:gas*.3}:{}]);
   const could=Math.hypot(bare.units[k].c.pose.x-poses[k].x,bare.units[k].c.pose.y-poses[k].y);
   if(could<300)continue;
   trials++;g.units.forEach(u=>{u.c.v=u.c.steer=0});let moved=0;
   for(let n=0;n<700&&moved<300;n++){s.tick(k?{}:{throttle:gas*.3},k?{throttle:gas*.3}:{});moved=Math.hypot(g.units[k].c.pose.x-poses[k].x,g.units[k].c.pose.y-poses[k].y)}
   const other=(()=>{if(moved>=300)return true;let m=0;const at={...g.units[k].c.pose};for(let n=0;n<700&&m<300;n++){s.tick(k?{}:{throttle:-gas*.3},k?{throttle:-gas*.3}:{});m=Math.hypot(g.units[k].c.pose.x-at.x,g.units[k].c.pose.y-at.y)}return m>=300})();
   assert(other,"stranded: "+JSON.stringify([pair,poses,doors.doors.map(d=>[d.q,d.target,d.held])]));if(moved>=300)free++;
  }
 }
 console.log("14 messy minutes: nothing touched |",held,"ticks with a door waiting for somebody |",free,"of",trials,"ways out taken straight off, the rest after moving the other way first");
}
if(want("save")){
 const start=(x:number,y:number,h:number,disk=new Map<string,string>(),hung=true)=>{const s=open(disk,undefined,hung);put(s.unit,x,y,h);s.world.doors?.load(undefined,s.game.units);return s};
 const state=(s:ReturnType<typeof open>)=>JSON.stringify([s.all().units,s.world.doors!.save()]);
 // In through bay 3, a wait, and out backwards. Closed and opened again at every stage, against the drive that never stopped.
 {const s=start(73000,28000,90),keys=(n:number)=>n<420?1:n<1300?0:n<1900?-1:0,at=[60,200,330,420,560,900,1290,1330,1500,1800,2100],kept=new Map<number,Map<string,string>>(),later=new Map<number,string>(),seen:string[]=[];
  for(let n=0;n<=2700;n++){
   if(at.includes(n)){s.leave();kept.set(n,new Map(s.disk));seen.push(s.world.doors!.doors[2].q.toFixed(2))}
   if(at.includes(n-600))later.set(n-600,state(s));s.step(keys(n));
  }
  for(const n of at){const t=open(new Map(kept.get(n)!),undefined,true);assert.equal(t.drive.status,"Restored");for(let k=n;k<n+600;k++)t.step(keys(k));assert.equal(state(t),later.get(n),"opened at "+n+", and it went on differently")}
  console.log("closed and opened again at",at.length,"moments, door 3 at",seen.join(" "),"| ten seconds on, the trucks and the doors are the same to the last digit");}
 // Saved by the game as it was before there were doors, with a truck left anywhere in a bay.
 let opened=0;
 for(const [x,y,h] of [[73000,46900,90],[73000,43000,90],[73000,40500,90],[73000,48000,90],[73000,50000,270],[73000,47000,270],[73600,46000,90],[72129,46400,90],[73871,45000,90],[73250,45600,92],[72800,49300,265],[73000,52400,90]] as const){
  const old=start(x,y,h,new Map(),false);old.game.units[1].c.pose.x=77877;old.game.units[1].c.pose.y=45000;old.step();old.leave();
  assert(!old.disk.get(DRIVE)!.includes("doors"),"a site without doors wrote some");
  for(const gas of [1,-1]){
   const bare=open(new Map(old.disk)),t=open(new Map(old.disk),undefined,true),doors=t.world.doors!;
   assert.equal(t.drive.status,bare.drive.status);assert.deepEqual(t.unit.c.pose,bare.unit.c.pose);if(t.drive.status!=="Restored")continue;
   const plans=t.game.units.flatMap(u=>crewBoxes(u.c).filter(o=>o.z[0]<4267).map(plan)),least=Math.min(...doors.doors.flatMap((d,i)=>leaves(i,d.q).flatMap(l=>plans.map(p=>room(l.corners,p)))));assert(least>0,"opened with a leaf through a truck at "+[x,y,h]+": "+least);
   for(let k=0;k<200;k++)bare.step(gas);const could=Math.abs(bare.unit.c.pose.y-y);if(could<100)continue;
   let k=0;for(;k<700&&Math.abs(t.unit.c.pose.y-y)<Math.min(could-20,3000);k++)t.step(gas);assert(k<700,"stranded by the doors at "+[x,y,h,gas]+" "+t.unit.notice);opened++;
  }
 }
 console.log("old saves with a truck left in a bay or a doorway:",opened,"ways to drive on, none lost to a door");
 // A save with doors, opened by a game without, and door notes that make no sense.
 {const s=start(73000,46900,90);s.step();s.leave();assert(s.disk.get(DRIVE)!.includes("doors"));const plain=open(new Map(s.disk));assert.equal(plain.drive.status,"Restored");assert.deepEqual(plain.unit.c.pose,s.unit.c.pose);
  for(const junk of ["x",7,[],[{q:-4}],[1,2,3],Array(5).fill({q:0,hold:"shut",target:0}),Array(5).fill({q:null,hold:9,target:"a",linger:1e9})]){const t=open(edit(new Map(s.disk),a=>{a.doors=junk}),undefined,true);assert.equal(t.drive.status,"Restored");assert(t.world.doors!.doors[2].q>.5,"shut on the truck");for(let k=0;k<300;k++)t.step(1);assert(t.unit.c.pose.y>48000)}
  s.drive.tow();assert(s.world.doors!.doors.every(d=>d.q===0));assert.equal(s.unit.c.pose.y,10000);for(let k=0;k<900;k++)s.step(1);assert(s.unit.c.pose.y>47000,"could not drive in after a tow");
  console.log("a game without doors opens the save, nonsense in it is ignored, and a tow leaves every door shut and working");}
}
if(want("trip")){
 // The recorded family trip, 31,472 ticks, ending in bay 3. The tape can't wait for a door, so the two drives must agree to the last digit until bay 3's door asks it to.
 const tape=JSON.parse(readFileSync("checks/trip/whole.json","utf8")),a=open(),b=open(new Map(),undefined,true),mark=(s:typeof a)=>JSON.stringify(s.game.units.map(u=>[u.c.pose,u.c.v,u.c.steer]));
 let tick=0,opened=0,parted=0,extra=0;
 for(const [n,gas,turn,key] of tape){if(key)for(const k of key){a.press(k);b.press(k)}
  for(let i=0;i<n;i++,tick++){a.step(gas,turn);b.step(gas,turn);if(b.world.doors!.doors.some(d=>d.q))opened||=tick;if(!parted&&mark(a)!==mark(b)){parted=tick;assert.match(plain(b.unit.notice),/^Bay 3 door · Wait/)}}}
 assert(opened>31000,"a door opened at "+opened+", long before the bay");assert(b.world.doors!.doors.every((d,i)=>i===2||d.q===0),"the wrong door opened");
 for(;b.unit.c.pose.y<52000&&extra<900;extra++)b.step(1);assert(extra<900,"could not drive on");
 console.log("the whole trip: bay 3 starts to open at tick",opened,"| same drive to the last digit until",parted||"the end","of",tick,"|",parted?"it waits there and is in the bay "+(extra/60).toFixed(1)+" s after the tape ends":"never made to wait");
}
if(want("view")){
 // The follow camera behind a truck whose door has shut: what is drawn starts past the leaves and short of the truck.
 const s=game(["pumper","flatbed"]),{u,doors}=s;let shown=0;
 for(const t of [["in",73000,53000,90,42,54.5],["out",73000,37000,270,50,35.5]] as const){
  put(u,t[1],t[2],t[3]);const eye=[73.3,t[4],3.4],target=[73,t[5],.7],d=target.map((v,k)=>v-eye[k]),l=Math.hypot(...d),deep=(p:readonly number[])=>p.reduce((n,v,k)=>n+(v-eye[k])*d[k]/l,0);
  doors.load(undefined,s.g.units);const cut=doors.cutaway(u,eye,target),truck=Math.min(...crewBoxes(u.c).flatMap(b=>plan(b).flatMap(([x,y])=>b.z.map(z=>deep([x/1000,y/1000,z/1000])))));
  const door=Math.max(...leaves(2,0).flatMap(({corners})=>corners.flatMap(([x,y])=>[0,4.267].map(z=>deep([x/1000,y/1000,z])))));
  assert(cut>door&&cut<truck,"behind a shut door, truck "+t[0]+": "+[cut,door,truck]);shown++;
  doors.command(2,"open");let was=cut;for(let k=0;k<420;k++){s.tick();const c=doors.cutaway(u,eye,target);assert(Math.abs(c-was)<.2,"the picture jumps");was=c}assert.equal(was,0,"still cut with the door open");doors.command(2,"auto");s.shut();
 }
 put(u,73000,30000,90);assert.equal(doors.cutaway(u,[73,17,3],[73,31,.6]),0);put(u,73000,-200000,90);assert.equal(doors.cutaway(u,[73,-212,3],[73,-199,.6]),0);
 console.log("camera: past a shut door from both sides, nothing cut when it is open or far away");
}
console.log("Bay doors pass");
