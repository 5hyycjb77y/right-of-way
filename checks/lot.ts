// The first evening on the lot at 519 Chester: things on the ground and out of the way, the right three waiting,
// boots that stay put, room for any truck, chairs you can walk to, and a drive that never feels any of it.
//   lot                 everything, about a minute and a half
//   lot --only=things   one part: things, who, drive, chase, foot
//   lot --fault=<name>  plant one fault; the line that covers it must go red (names: see BREAK)
import "./cast-env";
import * as T from "three";
import {readFileSync} from "node:fs";
import {session,type Step} from "./trip/session";
import {mountLot,company} from "../station9/lot-view";
import {chairs,edge,gap,homes,on,sight,solids,stops,table,timber,kettle,type XY} from "../station9/lot";
import {hillHeight} from "../station9/inlet";
import {path} from "../station9/chester-path";
import {floorAt,footing,type Foot} from "../station9/footing";
import {blocksRig,exitPoint} from "../station9/cabs";
import {cast,makeActor,type Actor} from "../family/actor";
const canvas=require("@napi-rs/canvas");
const make=()=>Object.assign(canvas.createCanvas(8,8),{style:{},addEventListener(){}});
Object.assign(globalThis,{document:{createElement:make,createElementNS:make},window:globalThis,matchMedia:()=>({matches:false})});
const args=process.argv.slice(2),opt=(k:string)=>args.find(a=>a.startsWith("--"+k+"="))?.split("=")[1]??"",only=opt("only"),bad=opt("fault");
const BREAK=["float","way","box","who","push","slide","sink","stay","jump","shut"];
if(bad&&!BREAK.includes(bad)){console.log("name one of "+BREAK.join(" "));process.exit(2)}
const parts={things:["float","way","box"],who:["who"],drive:["push","slide","sink"],chase:["stay","jump"],foot:["shut"]} as Record<string,string[]>;
const run=(k:string)=>bad?parts[k].includes(bad):!only||only===k;
let red=0;const say=(ok:boolean,name:string,want:string,got:string)=>{if(!ok)red++;console.log((ok?"pass  ":"FAIL  ")+name+"  | want "+want+" | got "+got)};
const mm=(v:number)=>(v*1000).toFixed(1)+" mm",at=(p:XY)=>"E "+p.x.toFixed(2)+" N "+p.y.toFixed(2);
const tape=(k:string)=>JSON.parse(readFileSync("checks/trip/"+k+".json","utf8")) as [number,number,number][];
const world=()=>{const scene=new T.Scene();mountLot(scene);return scene};
type Unit=ReturnType<typeof session>["unit"];
/** Boots, measured on the figures themselves, the way checks/cast.ts does it. */
class Boots{
 worst={slip:0,slipAt:"",stance:0,stanceAt:"",sink:0,sinkAt:"",gap:0,gapAt:"",hop:0,hopAt:""};looks=0;
 private last=new Map<string,{h:T.Vector3;b:T.Vector3;air:boolean;sum:number}>();private hips=new Map<number,T.Vector3>();
 look(a:Actor,when:string){
  const f=a.figure;if(bad==="slide")f.position.x+=.02*Math.sin(this.looks*.9);if(bad==="sink")f.position.y-=.03;
  f.updateMatrixWorld(true);this.looks++;const {limbs,hips}=a.joints,ankle=soles.get(a)!;
  limbs.forEach((m,j)=>{
   const ball=m.toe.position.z,h=m.foot.localToWorld(new T.Vector3(0,-ankle,-ball*.74)),b=m.toe.localToWorld(new T.Vector3(0,-m.toe.position.y-ankle,0)),tip=m.toe.localToWorld(new T.Vector3(0,-m.toe.position.y-ankle,ball*.75));
   const floor=(p:T.Vector3)=>hillHeight(p.x,-p.z),air=a.feet[j].air,k=a.i+"LR"[j],where=cast[a.i].name+" "+"LR"[j]+", "+when+", "+at({x:b.x,y:-b.z}),w=this.worst;
   for(const p of [h,b,tip])if(floor(p)-p.y>w.sink){w.sink=floor(p)-p.y;w.sinkAt=where}
   const old=this.last.get(k);let sum=0;
   if(!air){
    const lift=Math.min(h.y-floor(h),b.y-floor(b));if(lift>w.gap){w.gap=lift;w.gapAt=where}
    if(old&&!old.air){
     const on=(p:T.Vector3)=>p.y-floor(p)<.004,d=([[h,old.h],[b,old.b]] as const).filter(([p,q])=>on(p)&&on(q)).map(([p,q])=>Math.hypot(p.x-q.x,p.z-q.z)),s=d.length?Math.min(...d):0;
     sum=old.sum+s;if(s>w.slip){w.slip=s;w.slipAt=where}if(sum>w.stance){w.stance=sum;w.stanceAt=where}
    }
   }
   this.last.set(k,{h,b,air,sum});
  });
  const p=hips.getWorldPosition(new T.Vector3()),q=this.hips.get(a.i);if(q&&p.distanceTo(q)>this.worst.hop){this.worst.hop=p.distanceTo(q);this.worst.hopAt=cast[a.i].name+", "+when}this.hips.set(a.i,p);
 }
 /** Somebody came or went, or a new round starts. */
 forget(){this.last.clear();this.hips.clear()}
 report(name:string){
  const w=this.worst;
  say(this.looks>0&&w.slip<.002,"slide, "+name,"under 2 mm a tick",mm(w.slip)+" "+w.slipAt+" ("+this.looks+" looks)");say(w.stance<.008,"slide over one whole step, "+name,"under 8 mm",mm(w.stance)+" "+w.stanceAt);
  say(w.sink<.014,"sink, "+name,"under 14 mm",mm(w.sink)+" "+w.sinkAt);say(w.gap<.012,"planted boot off the ground, "+name,"under 12 mm",mm(w.gap)+" "+w.gapAt);
 }
}
function things(){
 const scene=world(),mesh=scene.getObjectByName("Chester lot things") as T.Mesh,P=(mesh.geometry.getAttribute("position").array as Float32Array),n=P.length/3;
 // Loose pieces are found by shared corners. Each must stand on the ground or on something that does.
 const key=new Map<string,number>(),up=new Int32Array(n);for(let i=0;i<n;i++){const k=[0,1,2].map(j=>Math.round(P[3*i+j]*5e3)).join();up[i]=key.get(k)??(key.set(k,i),i)}
 const root=(i:number)=>{while(up[i]!==i)i=up[i]=up[up[i]];return i};for(let i=0;i<n;i+=3){up[root(i+1)]=root(i);up[root(i+2)]=root(i)}
 type Box={lo:number[];hi:number[];ground:number};const boxes=new Map<number,Box>();
 for(let i=0;i<n;i++){const r=root(i),b=boxes.get(r)??{lo:[9e9,9e9,9e9],hi:[-9e9,-9e9,-9e9],ground:9e9};boxes.set(r,b);for(let j=0;j<3;j++){b.lo[j]=Math.min(b.lo[j],P[3*i+j]);b.hi[j]=Math.max(b.hi[j],P[3*i+j])}b.ground=Math.min(b.ground,P[3*i+1]-hillHeight(P[3*i],-P[3*i+2]))}
 const all=[...boxes.values()];if(bad==="float"){const k=on(table,kettle.a,kettle.b),mug=all.filter(b=>Math.abs((b.lo[0]+b.hi[0])/2-k.x)<1&&Math.abs((b.lo[2]+b.hi[2])/2+k.y)<1&&b.lo[1]>18.13);for(const b of mug){b.lo[1]+=.03;b.hi[1]+=.03;b.ground+=.03}}
 const held=new Set(all.filter(b=>b.ground<.004)),touch=(a:Box,b:Box)=>[0,1,2].every(j=>a.lo[j]<b.hi[j]+.004&&b.lo[j]<a.hi[j]+.004);
 for(let more=true;more;){more=false;for(const b of all)if(!held.has(b)&&[...held].some(h=>touch(b,h))){held.add(b);more=true}}
 const loose=all.filter(b=>!held.has(b));
 say(!loose.length&&all.length>200,"nothing floats","every piece on the ground or on something that is",loose.length+" loose of "+all.length+" pieces"+(loose[0]?", first at "+at({x:loose[0].lo[0],y:-loose[0].lo[2]})+" "+loose[0].lo[1].toFixed(2)+" m":""));
 const deep=Math.min(...all.filter(b=>b.hi[1]-b.lo[1]<.7||b.ground>-.1).map(b=>b.ground));say(deep>-.03,"nothing but the stakes goes into the ground","under 30 mm",mm(-deep));
 // The trucks that drove here: how near did an outline come to anything you can see?
 let near=9e9,where="";const move=bad==="way"?[-20,-32]:[0,0],pts:XY[]=[];for(let i=0;i<n;i++)if(P[3*i+1]-hillHeight(P[3*i],-P[3*i+2])>.05)pts.push({x:P[3*i]+move[0],y:-P[3*i+2]-move[1]});
 const coarse=new Map<string,XY>();for(const p of pts)coarse.set(Math.round(p.x*5)+","+Math.round(p.y*5),p);const thin=[...coarse.values()];
 const {unit}=session(),shape=sight(unit);
 for(const name of ["trip","missed"]){
  const rows=JSON.parse(readFileSync("checks/out/trip/track-"+name+".json","utf8")) as number[][];
  for(const [t,x,y,,h] of rows)if(t%5===0&&x<190&&y< -530)for(const p of thin){const d=gap(shape,p,x,y,h*Math.PI/180);if(d<near){near=d;where=name+" tick "+t+" "+at(p)}}
 }
 say(near>3,"nothing in the way of the recorded drives","more than 3 m from the truck",near.toFixed(2)+" m, "+where);
 // What stops a truck covers what you see.
 const boxed=bad==="box"?stops.slice(1):stops;let out=0,outAt="";
 for(const p of pts)if(Math.min(...solids.map(t=>edge(t,p.x,p.y)))<.35){const d=Math.min(...boxed.map(t=>edge(t,p.x,p.y)));if(d>out){out=d;outAt=at(p)}}
 say(out<.08,"table, chairs and timber are solid to a truck","no more than 80 mm outside their boxes",mm(out)+" "+outAt);
 say([table,timber].every(t=>Math.hypot(t.x-124,t.y+584)>25),"clear of where trucks stop","25 m or more from E 124 N -584",[table,timber].map(t=>Math.hypot(t.x-124,t.y+584).toFixed(1)).join(" and ")+" m");
}
/** How high each ankle is over the sole, read before anyone has moved. */
const soles=new Map<Actor,number>();
async function family(){
 const four=await Promise.all([0,1,2,3].map(makeActor));
 for(const a of four){a.figure.updateMatrixWorld(true);soles.set(a,a.joints.limbs[0].foot.getWorldPosition(new T.Vector3()).y)}
 return four;
}
async function who(){
 const scene=world(),actors=await family(),s=session(),u=s.unit;u.c.pose.x=124e3;u.c.pose.y=-584e3;u.c.pose.h=-90;
 const co=company(scene,actors,s.game.units),group=scene.getObjectByName("Chester lot")!,mine=new T.Group();
 const waiting=()=>cast.map((c,i)=>({c,i})).filter(({i})=>{let o:T.Object3D|null=actors[i].figure,v=true,l=false;while(o){v&&=o.visible;l||=o===group;o=o.parent}return v&&l}).map(({c})=>c.name);
 // A saved drive opens as somebody else, and the first picture comes before the first tick. The lot took that figure and kept it, so they were invisible on foot.
 for(const w of [1,2,3]){
  const lot=company(scene,actors,s.game.units);mine.add(actors[w].figure);if(bad!=="who")lot.be(w);u.c.v=0;(lot as any).draw();for(let k=0;k<3;k++){lot.step(0,null,w);lot.draw()}
  say(actors[w].figure.parent===mine,"A drive saved as "+cast[w].name+" opens","still the player's own figure",actors[w].figure.parent===mine?"yes":"taken by the lot");
 }
 for(const w of [0,1,2,3,1,0]){
  mine.add(actors[w].figure);actors[w].figure.visible=false; // what station9/walk.ts does with the player
  for(let k=0;k<30;k++){co.step(0,null,bad==="who"&&w===2?0:w);co.draw()}
  const got=waiting(),want=cast.map(c=>c.name).filter((_,i)=>i!==w);
  const spots=co.lot.people.filter(p=>p.here),apart=Math.min(...spots.flatMap((p,i)=>spots.slice(i+1).map(q=>Math.hypot(p.x-q.x,p.y-q.y))));
  say(got.join()===want.join()&&apart>.6,cast[w].name+" drives",want.join(", ")+" at the lot",got.join(", ")+", "+apart.toFixed(2)+" m apart at the closest");
 }
}
async function drive(){
 // The way up and the way down with the family there, and again without anyone. The last digit must agree.
 const boots=new Boots(),scene=world(),actors=await family(),a=session(),b=session(),co=company(scene,actors,a.game.units),steps=[...tape("up"),...tape("down")];
 let turned=[-1,-1,-1,-1],waved=0,wave=-1,back=[-1,-1,-1,-1],closest=9e9,closeAt="",moved=0,range=0;
 for(const [n,gas,turn] of steps)for(let k=0;k<n;k++){
  co.step(0,null,0);a.step(gas,turn);const t=a.game.match.tick,p=a.pose();if(bad==="push"&&t===9000)a.unit.c.pose.x+=.001;
  if(Math.hypot(p.x-140,p.y+590)>=230)continue;
  co.draw();const truck=sight(a.unit);
  for(const q of co.lot.people)if(q.here){
   boots.look(actors[q.i],"tick "+t);const d=gap(truck,q);if(d<closest){closest=d;closeAt=cast[q.i].name+" tick "+t}moved=Math.max(moved,Math.hypot(q.x-homes[q.i].x,q.y-homes[q.i].y));
   if(q.turned&&turned[q.i]<0){turned[q.i]=t;range=Math.max(range,Math.hypot(p.x-q.x,p.y-q.y))}
   if(q.hello){waved++;if(wave<0)wave=t}
   if(turned[q.i]>0&&!q.turned&&back[q.i]<0&&t>9410)back[q.i]=t;
  }
 }
 for(const [n,gas,turn] of steps)for(let k=0;k<n;k++)b.step(gas,turn);
 say(a.hash()===b.hash(),"the drive with them there and without","the same to the last digit",a.hash().slice(0,12)+" and "+b.hash().slice(0,12)+", "+a.game.match.tick+" ticks");
 say(turned.slice(1).every(t=>t>0&&t<9100),"they notice the truck","all three before it turns in at tick 9100","ticks "+turned.slice(1).join(", ")+", first at "+range.toFixed(0)+" m");
 say(wave>0&&wave<9410&&waved<=2,"one of them waves","once or twice, before it stops at tick 9410",waved+" waves, first at tick "+wave);
 say(back.slice(1).every(t=>t>0),"they go back to what they were doing","all three after it has stopped or gone","ticks "+back.slice(1).join(", "));
 say(moved<.01,"nobody has to move for the recorded drive","under 10 mm",mm(moved)+", truck never nearer than "+closest.toFixed(1)+" m ("+closeAt+")");
 boots.report("recorded drive");
}
/** A driver who goes straight for them, for two minutes, from ten places. */
async function chase(){
 const boots=new Boots(),actors=await family(),scene=world();let near=9e9,nearAt="",shove=0,shoveAt="",shoved=0,ticks=0,fast=0,fastAt="",brisk=0,walking=0,stuck=0,home=0,taken=0,jump=0,jumpAt="",most=0;
 const rounds=bad?2:8,spy=process.env.LOT_SPY?.split(":").map(Number);let seed=41; // LOT_SPY=round:person:from:to prints one person's steps
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let r=0;r<rounds;r++){
  const s=session(),u=s.unit,who=r%4,start:[number,number,number]=[[124,-584,-90],[131,-600,-60],[150,-590,-90],[120,-616,0],[160,-600,200],[140,-600,-70],[152,-600,-95],[130,-610,-20]][r] as never;
  [u.c.pose.x,u.c.pose.y,u.c.pose.h]=[start[0]*1e3,start[1]*1e3,start[2]];
  const group=scene.getObjectByName("Chester lot")!,co=company(scene,actors,s.game.units);boots.forget();const last=new Map<number,XY>();
  let back=0,still=0,mark={...s.pose()};
  for(let k=0;k<(r<6?2400:1500);k++){
   // Steer at whoever is nearest. Back off when something solid stops the truck.
   const t=sight(u),q=co.lot.people.filter(p=>p.here).sort((a,b)=>gap(t,a)-gap(t,b))[r%3===2?1:0],e=Math.atan2(q.y-t.y,q.x-t.x)-t.h,off=Math.atan2(Math.sin(e),Math.cos(e));
   if(k%30===0){const p=s.pose();still=Math.hypot(p.x-mark.x,p.y-mark.y)<.15?still+1:0;mark={...p};if(still>2){back=70+Math.floor(rnd()*60);still=0}}
   const quit=k>(r<6?1500:900);let gas=0,turn=0;
   if(quit){gas=0}else if(back>0){back--;gas=-1;turn=off>0?-1:1}else{gas=Math.abs(off)>1.9?-1:1;turn=gas*(off>.04?1:off<-.04?-1:0);if(r%2&&Math.abs(t.v)>3.2)gas=0}
   s.step(gas,turn);co.step(0,null,who);if(bad==="jump"&&k===100)co.lot.people[(who+1)%4].x+=.2;if(bad==="stay"){co.lot.people.forEach(p=>{p.x=homes[p.i].x;p.y=homes[p.i].y;p.shove=0})}co.draw();ticks++;
   const now=sight(u);
   for(const p of co.lot.people)if(p.here){
    if(spy&&spy[0]===r&&spy[1]===p.i&&k>=spy[2]&&k<=spy[3])console.log(k,"v",now.v.toFixed(1),"at",at(now),(now.h*57.3).toFixed(0),"bend",now.bend.toFixed(2),"|",p.mode,at(p),"pace",p.pace.toFixed(1),"way",p.way,"gap",gap(now,p).toFixed(2),"shove",mm(p.shove));
    const d=gap(now,p),when="round "+r+" tick "+k,old=last.get(p.i);if(d<near){near=d;nearAt=cast[p.i].name+" "+when+" "+at(p)+", truck at "+now.v.toFixed(1)+" m/s"}
    if(p.shove){shoved++;if(p.shove>shove){shove=p.shove;shoveAt=cast[p.i].name+" "+when+", truck at "+now.v.toFixed(1)+" m/s"}}
    if(old){const v=Math.hypot(p.x-old.x,p.y-old.y);if(v>jump){jump=v;jumpAt=cast[p.i].name+" "+when}if(v>fast&&!p.shove){fast=v;fastAt=cast[p.i].name+" "+when}if(v>.002){walking++;if(v*60>2)brisk++}}
    last.set(p.i,{x:p.x,y:p.y});if(!p.shove)boots.look(actors[p.i],when);else boots.forget();
    const inside=Math.min(...solids.map(t=>edge(t,p.x,p.y)));if(p.seat===0&&inside<0)most=Math.max(most,-inside);
   }
  }
  for(const p of co.lot.people)if(p.here){const h=homes[p.i],t=sight(u);
   if(p.mode==="home"&&Math.hypot(p.x-h.x,p.y-h.y)<.01)home++;
   else if(gap(t,h)<1.4){taken++;if(gap(t,p)<.85){stuck++;console.log("      too near the truck: "+cast[p.i].name+" round "+r+" "+at(p)+", "+gap(t,p).toFixed(2)+" m")}}
   else{stuck++;console.log("      not back: "+cast[p.i].name+" round "+r+" "+p.mode+" "+at(p)+", truck "+at(t)+", "+gap(t,h).toFixed(1)+" m from their place")}}
  while(group.children.length>2)group.remove(group.children[2]);
 }
 say(near>.3,"nobody can be hit","always more than 0.3 m from the truck",near.toFixed(2)+" m, "+nearAt);
 say(jump<.12,"nobody is thrown","under 120 mm in a tick",mm(jump)+" "+jumpAt);
 say(shoved<ticks*.002,"they get out of the way themselves","the last resort in under 0.2% of ticks",shoved+" of "+ticks+" ticks, worst "+mm(shove)+" "+shoveAt);
 say(fast*60<4.6,"no faster than the player's own run","under 4.6 m/s",(fast*60).toFixed(2)+" m/s "+fastAt+"; "+(100*brisk/Math.max(1,walking)).toFixed(0)+"% of their steps are faster than 2 m/s");
 say(most<.05,"they walk round the table, not through it","under 50 mm inside anything",mm(most));
 say(stuck===0,"back to their places afterwards","everyone whose place is free, within 15 s",home+" back, "+taken+" waiting beside a truck parked on their place, "+stuck+" wrong");
 boots.report("chased by a truck");
}
/** Every step a walker could take, from the cab and from the top of the gentler path, with the game's own footing. */
async function foot(){
 for(const w of [0,1,2,3]){
  const s=session(),u=s.unit;[u.c.pose.x,u.c.pose.y,u.c.pose.h]=[123961,-582001,-89.74];
  const scene=world(),co=company(scene,await family(),s.game.units);for(let k=0;k<5;k++)co.step(0,null,w);
  const shut=(p:XY,from?:Foot)=>bad==="shut"&&p.x>146.5&&p.x<147.1||co.lot.shut(p.x,p.y,from),clear=(p:XY)=>!shut(p)&&floorAt(p.x,p.y)!==null;
  const cab=exitPoint(s.game.units,0,clear),top=path.at(-1)!,free=chairs.map((_,k)=>k).filter(k=>!co.lot.people.some(p=>p.here&&homes[p.i].chair===k));
  for(const [name,from] of [["the cab",cab],["the top of the gentler path",{x:top[0],y:top[1]}]] as [string,XY|null][]){
   const got=new Set<number>();if(from){
    const g=.2,seen=new Set<string>(),z0=floorAt(from.x,from.y)!,queue:[number,number,Foot][]=[[0,0,{...from,z:z0}]];seen.add("0,0");
    for(let i=0;i<queue.length&&got.size<free.length;i++){
     const [a,b,p]=queue[i],c=co.lot.chair(p.x,p.y);if(c>=0)got.add(c);
     for(const [da,db] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=(a+da)+","+(b+db);if(seen.has(k))continue;const q={x:from.x+(a+da)*g,y:from.y+(b+db)*g};if(q.x<108||q.x>182||q.y< -626||q.y>-552)continue;
      const z=footing(q,p);if(z===null||shut(q,p)||blocksRig(s.game.units,q))continue;seen.add(k);queue.push([a+da,b+db,{...q,z}])}
    }
   }
   say(got.size===free.length,cast[w].name+" on foot from "+name,"chairs "+free.map(k=>k+1).join(", "),"chairs "+[...got].sort().map(k=>k+1).join(", "));
  }
 }
}
async function main(){
 if(run("things"))things();if(run("who"))await who();if(run("drive"))await drive();if(run("chase"))await chase();if(run("foot"))await foot();
 console.log(red?red+" red":"all green");process.exit(red?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
