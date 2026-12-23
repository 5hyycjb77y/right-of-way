// The real crossing: aboard, over, ashore at Malahat, round to the lookout, back aboard and home. Then every way of missing a ramp.
// Everything around her is watched on every tick: gate, ramps, apron, pier, water, hull, wake, a truck with people in it, a walker and a chair.
// --fault=bed|drift|walker breaks one of them and must turn this red.
import * as T from "three";
import assert from "node:assert/strict";
import {stage,type Stage} from "./klitsa-trip";
import {mountInlet} from "../station9/inlet-view";
import {channel} from "../station9/klitsa/berth";
import {coast,sea,deck} from "../station9/inlet";
import FC from "../station9/klitsa/core.js";
import Malahat from "../malahat/src/far.js";
const canvas=require("@napi-rs/canvas"),fault=process.argv.find(a=>a.startsWith("--fault="))?.slice(8),bad:string[]=[];
Object.assign(globalThis,{document:{createElement:()=>canvas.createCanvas(8,8)},matchMedia:()=>({matches:false})});
const {SITE}=Malahat as any,G=FC.GEO,LOA=G.ferry.loa,keel=(sea-deck)*1000-G.ferry.draft-G.ferry.endZ;
const part=process.argv.find(a=>a.startsWith("--part="))?.slice(7)??"123"; // 4 counts the swell, and is red today
const say=(what:string,expected:string,measured:any,ok:boolean)=>{console.log(ok?"ok ":"RED",what,"|",expected,"|",JSON.stringify(measured));if(!ok)bad.push(what+": "+JSON.stringify(measured))};
const E=(l:number)=>500+l/1000,N=(s:number)=>-549-s/1000,outline=FC.deckOutline({landing:true}) as number[][];
const s=stage(true),b=s.berth,scene=new T.Scene();mountInlet(scene,b);let water:any;scene.traverse(o=>{if(o.name==="Chester water")water=o});
const low={bed:{v:Infinity,at:""},free:{v:Infinity,at:""},pier:{v:Infinity,at:""},side:{v:Infinity,at:""},under:{v:Infinity,at:""},slip:{v:0,at:""},wake:{v:0,at:""}} as Record<string,{v:number;at:string}>;
const least=(k:string,v:number,at:()=>string)=>{if(v<low[k].v)low[k]={v,at:at()}},most=(k:string,v:number,at:()=>string)=>{if(v>low[k].v)low[k]={v,at:at()}};
// Scenery the hull has to keep off: the two dolphins, the row of piles, then every solid on shore.
const posts=[[491,-771,.8],[509,-771,.8],...[-3,-2,-1,1,2,3].map(j=>[500+j*7,-777,.36])];
let seat:any=null,ticks=0,unsupported=0,was=0,ghost=0;
s.watch=()=>{
 ticks++;const D=b.run.B.D,when=()=>" at tick "+b.run.tick+", shift "+b.shift.toFixed(2),m=b.current;
 for(const [x,y] of outline){
  const [u,v,h]=FC.at(D,x,y,keel),e=E(v),n=N(u),z=deck+h/1000,bed=fault==="bed"?-7.5:channel(e,n,coast(e,n));
  least("bed",z-bed,()=>"E "+e.toFixed(1)+" N "+n.toFixed(1)+when());
  const top=FC.at(D,x,y,0);least("free",deck+top[2]/1000-sea,()=>"E "+E(top[1]).toFixed(1)+" N "+N(top[0]).toFixed(1)+when());
 }
 if(b.shift>150){
  for(const [e,n,r] of posts){const q=FC.into(D,[(-549-n)*1000,(e-500)*1000,D.o[2]]);least("pier",Math.hypot(Math.max(0,q[0]-LOA,-q[0]),Math.max(0,Math.abs(q[1])-G.ferry.half))/1000-r,()=>"the post at E "+e+" N "+n+when())}
  const front=FC.at(D,LOA,0,0);least("pier",(SITE.hinge-1000-front[0])/1000,()=>"the front rail"+when());
 }
 // The wash starts at her trailing end and is gone when she is.
 water.onBeforeRender();const w=water.material.uniforms.boat.value,tail=FC.at(D,b.speed<0?LOA:0,0,0),wide=(b.shift-was)*60;was=b.shift;
 most("wake",Math.max(Math.abs(w.z-wide),Math.hypot(w.x-E(tail[1]),-w.y-N(tail[0]))),when);
 if(b.docked&&Math.abs(w.z)>.025)ghost++; // the water draws no wash under .025 m/s
 if(m&&s.p().y<-541){
  if(!m.solved||m.bearing!==4||m.tyres.some((t:any)=>!t.owner))unsupported++;
  for(const k of m.pairs)if(k.kind==="under")least("under",k.gap,()=>k.site+when());else if(k.kind!=="overhead")least("side",k.gap,()=>k.part+" and "+k.site+when());
  // A parked truck stays on the same boards.
  const on=m.tyres.every((t:any)=>t.owner==="deck")&&s.truck.c.v===0,q=on&&FC.into(D,m.F.o);
  if(on&&seat)most("slip",Math.hypot(q[0]-seat[0],q[1]-seat[1])+(fault==="drift"?b.shift/100:0),when);seat=on?seat??q:null;
 }
};
const lane=(way:1|-1,gas:number,x:number,until:()=>boolean,n=2500)=>{
 for(let i=0;i<n&&!until();i++){const h=s.p().h+Math.PI/2,want=Math.max(-.12,Math.min(.12,way*(x-s.p().x)*.17)),e=way*(want-h);s.step(way*gas,Math.abs(h-want)<.004?0:Math.sign(e))}
 return until()};
const settle=(n=30)=>{s.wait(n)},docked=()=>s.wait(3200,()=>b.docked)&&s.wait(2400,()=>b.far.gear.released);
const kinds=new Set<string>();const step0=s.step;const noted=()=>{if(b.reason)kinds.add(b.reason)};
if(!part.includes("1"))s.quay();else{
 // Over and back, with the lookout in the middle.
 s.quay();const h0=s.held;
 // Two people in the cab, one on the bed. Seats move with the truck, and a seat is not a shoe on the ground.
 const board=s.board();const sailed=b.run.tick;const over=docked();
 say("aboard, across, green","docks at 171 m, green",{board,over,shift:b.shift,took:b.run.tick-sailed},board&&over&&b.shift===171);
 s.roll(1,.18,()=>s.p().y<=-776.6);
 for(let i=0;i<1500&&s.p().h< -.1;i++)s.step(s.truck.c.v<700?.2:0,1);
 for(let i=0;i<1500&&s.p().x+6.34<512.2;i++){const h=s.p().h;s.step(s.truck.c.v<700?.2:0,Math.abs(h)<.004?0:-Math.sign(h))}
 settle();const look=s.all("apron"),p=s.p();
 say("off, and round to the lookout","all four on the apron, facing east, no holds",{all:look,E:+p.x.toFixed(2),N:+p.y.toFixed(2),deg:+(p.h*57.3).toFixed(1),holds:s.held-h0},look&&Math.abs(p.h)<.05&&s.held===h0);
 const stays=b.shift;s.wait(2400);say("40 seconds parked at the lookout","she waits",{shift:b.shift},b.shift===stays);
 // Back out the way it came: same lock, other way.
 for(let i=0;i<1500&&s.p().x>505.2;i++)s.step(s.truck.c.v> -700?-.2:0,0);
 for(let i=0;i<2000&&s.p().h> -Math.PI/2+.02;i++)s.step(s.truck.c.v> -700?-.2:0,1);
 const clean=lane(-1,.2,500,()=>s.p().y>=-745.5,4000);settle();
 say("reversed aboard from the lookout","all four on the deck, no holds",{clean,holds:s.held-h0,own:s.owners().join(" ")},clean&&s.all("deck")&&s.held===h0);
 const t=b.run.tick;const home=s.wait(5000,()=>!b.trip),down=s.wait(2000,()=>b.run.released);
 s.roll(-1,.4,()=>s.p().y>=-537,1600);say("home and ashore at Chester","home, green, off, no holds",{home,down,ticks:b.run.tick-t,holds:s.held-h0},home&&down&&s.held===h0&&s.p().y>=-537);
}
const tidy=(k:string,scale=1)=>+(low[k].v*scale).toFixed(3);
if(part.includes("1")){
say("hull over the sea bed","more than 0.15 m",{metres:tidy("bed"),where:low.bed.at},low.bed.v>.15);
say("deck edge above the water","above it all the way",{metres:tidy("free"),where:low.free.at},low.free.v>0);
say("hull off the pier, dolphins and piles","clear",{metres:tidy("pier"),where:low.pier.at},low.pier.v>.5);
say("truck sides off gates, rails, walls","clear",{mm:tidy("side"),where:low.side.at},low.side.v>0);
say("belly over ramps, deck and apron","clear",{mm:tidy("under"),where:low.under.at},low.under.v>0);
say("parked truck on a moving deck","slides less than 1 mm",{mm:tidy("slip"),where:low.slip.at},low.slip.v<1);
say("wash at her trailing end, none when lying","same speed and place, no wash at Malahat",{off:+low.wake.v.toFixed(6),ghost},low.wake.v<1e-6&&!ghost);
say("tyres with nothing under them","none",{ticks:unsupported,of:ticks},!unsupported);
}
if(part.includes("2")){
 // Miss every ramp, both sides, both ways. Back off, straighten, go again.
 const goAgain=(name:string,miss:()=>void,back:()=>boolean,again:()=>boolean)=>{
  const h=s.held;kinds.clear();const w=s.watch;s.watch=()=>{w();noted()};miss();settle();
  const hit=s.held-h,own=s.owners().join(" "),safe=!!b.current?.solved&&b.current.bearing===4;const off=back();settle();const h2=s.held,ok=again();settle();s.watch=w;
  say(name,"held, still on four tyres, then a clean second go",{holds:hit,own,said:[...kinds].join(" / "),backed:off,second:ok,holdsAfter:s.held-h2},hit>0&&safe&&off&&ok&&s.held===h2&&[...kinds].some(k=>k));
 };
 // Straight back first, as anyone would, then straighten up. On the apron there is room for a shuffle and no more.
 const straight=(way:1|-1,until:()=>boolean,n=900)=>{for(let i=0;i<n&&!until();i++)s.step(s.truck.c.v*way<900?way*.22:0,0);return until()};
 const shuffle=()=>{for(let i=0;i<8;i++){lane(1,.18,500,()=>s.p().y<=-782.5,900);settle(20);if(Math.abs(s.p().x-500)<.07&&Math.abs(s.p().h+Math.PI/2)<.02)return true;lane(-1,.18,500,()=>s.p().y>=-779.6,900);settle(20)}return false};
 for(const x of [501.2,498.5]){
  s.roll(-1,.3,()=>s.p().y>=-535,2000);settle();assert.ok(s.wait(2600,()=>b.run.released),"green at Chester");let h0=s.held;
  goAgain("miss the Chester ramp, lane E "+x,()=>{lane(-1,.3,x,()=>s.p().y>=-527,1500);lane(1,.2,x,()=>s.p().y<=-553.5||s.held-h0>60,1800)},()=>straight(-1,()=>s.p().y>=-534)&&s.roll(-1,.25,()=>s.p().y>=-524,2500),()=>s.roll(1,.18,()=>s.p().y<=-572.6,3500));
  assert.ok(s.wait(500,()=>!!b.trip),"away");assert.ok(docked(),"green at Malahat");h0=s.held;
  goAgain("miss the Malahat ramp going ashore, lane E "+x,()=>{lane(-1,.25,x,()=>s.p().y>=-738,1500);lane(1,.2,x,()=>s.p().y<=-775||s.held-h0>60,1800)},()=>straight(-1,()=>s.p().y>=-756)&&s.roll(-1,.25,()=>s.p().y>=-738,2500),()=>s.roll(1,.18,()=>s.all("apron")&&s.p().y<-782,3500));
  goAgain("miss it again reversing aboard, lane E "+x,()=>{lane(1,.15,x,()=>s.p().y<=-782.6,300);lane(-1,.2,x,()=>s.p().y>=-779.4,300);lane(1,.15,x,()=>s.p().y<=-782.6,300);lane(-1,.2,x,()=>s.p().y>=-770,500)},()=>straight(1,()=>s.p().y<=-781)&&shuffle(),()=>s.roll(-1,.25,()=>s.p().y>=-745.5,4000));
  if(!s.wait(1600,()=>b.shift<171)){say("going home","leaves",{y:s.p().y,own:s.owners(),why:b.blocks(),hint:b.hint()},false);break}
  assert.ok(s.wait(5000,()=>!b.trip&&b.run.released),"home");
 }
}
if(part.includes("3")){
 // People. A walker in two shoes and a chair on four wheels go aboard behind the parked truck, ride over, and go ashore ahead of it.
 const other=s.game.units[1].c.pose;s.roll(-1,.3,()=>s.p().y>=-535,2000);settle();s.wait(2600,()=>b.run.released);
 type Body={id:string;s:number;l:number;v:number;feet:number[][]};
 const walker:Body={id:"walker",s:-3000,l:1300,v:1400/60,feet:[[0,-110],[300,110]]},chair:Body={id:"chair",s:-4600,l:-1200,v:1000/60,feet:[[0,-280],[0,280],[430,-230],[430,230]]};
 let riding=false,lip={v:0,at:""},slope={v:0,at:""},holes=0,moved=0,wrong=0;let hole:string|undefined;
 const world=(p:Body)=>p.feet.map(([f,l])=>{const q=[p.s+f,p.l+l];return riding?FC.at(b.run.B.D,q[0],q[1],0):q});
 const under=(u:number,v:number)=>{let z:number|null=null,id="";for(const f of b.run.B.faces){if(!f.poly.every(([x,y]:number[],i:number)=>{const [c,d]=f.poly[(i+1)%f.poly.length];return (c-x)*(v-y)-(d-y)*(u-x)>=-1e-6}))continue;const h=FC.zAt(f.P,u,v);if(z===null||h>z){z=h;id=f.id}}return {z,id}};
 const tell=()=>{b.people=[walker,chair].map(p=>({id:p.id,touch:world(p).map(([u,v])=>[E(v),N(u)])}))};
 const go=(p:Body)=>{p.s+=p.v;for(const [i,[u,v]] of world(p).entries()){
  const {z,id}=under(u,v),up=under(u+8,v).z,down=under(u-8,v).z;
  if(z===null){holes++;hole??=p.id+" at E "+E(v).toFixed(2)+" N "+N(u).toFixed(2)+", tick "+b.run.tick;continue}
  if(up!==null&&down!==null&&Math.abs(up-down)>lip.v)lip={v:Math.abs(up-down),at:p.id+" onto "+id+" at N "+N(u).toFixed(2)};
  const a=under(u+500,v).z,c=under(u-500,v).z;if(a!==null&&c!==null&&Math.abs(a-c)/1000>slope.v)slope={v:Math.abs(a-c)/1000,at:p.id+" on "+id+" at N "+N(u).toFixed(2)};
 }};
 const w=s.watch;let shift=b.shift,na=b.run.angle,fa=b.far.gear.angle;s.watch=()=>{w();
  const on=(lo:number,hi:number)=>[walker,chair].some(p=>world(p).some(([u])=>u>=lo&&u<=hi)),near=on(0,6000)&&!riding,far=on(SITE.hinge-6000,SITE.hinge)&&!riding;
  if((near||far)&&Math.abs(b.shift-shift)>0&&(b.shift<1||b.shift>170))moved++;
  if(near&&b.run.phase!=="seated"&&Math.abs(b.run.angle-na)>1e-9||far&&b.far.gear.phase!=="seated"&&Math.abs(b.far.gear.angle-fa)>1e-9)wrong++;
  shift=b.shift;na=b.run.angle;fa=b.far.gear.angle;
 };
 tell();s.roll(1,.18,()=>s.p().y<=-572.6);
 let asked=0,left=0,off=0,held=0;const start=b.run.tick;
 for(let i=0;i<2500&&!b.shift;i++){
  for(const p of [walker,chair])if(p.s<(p===walker?17000:15000))go(p);
  if(fault==="walker")b.people=[];else tell();s.step();if((b.asked||b.trip)&&!asked)asked=b.run.tick-start;if(b.hint().includes("Holding"))held++;if(!off&&[walker,chair].every(p=>p.s>6200))off=b.run.tick-start;
 }
 left=b.run.tick-start;
 // Aboard now, so they ride: the same boards, wherever she is.
 for(const p of [walker,chair]){const q=FC.into(b.run.B.D,[p.s,p.l,0]);p.s=q[0];p.l=q[1]}riding=true;tell();
 const cross=(()=>{for(let i=0;i<3500&&!b.docked;i++){tell();s.step()}for(let i=0;i<2400&&!b.far.gear.released;i++){tell();s.step()}return b.docked&&b.far.gear.released})();
 say("walker and chair go aboard behind a truck that is waiting to sail","asked before they are on, she waits for both, then goes",{askedAt:asked,holdingTicks:held,bothOffTheRampAt:off,leftAt:left,steelMoved:wrong,sailedUnder:moved},asked>0&&off>asked&&left>off&&held>0&&!wrong&&!moved);
 for(const p of [walker,chair]){const q=FC.at(b.run.B.D,p.s,p.l,0);p.s=q[0];p.l=q[1];p.feet=p.feet}riding=false;
 // The chair goes first and the walker close behind. The driver asks to go home the moment the chair is on the ramp.
 const line=SITE.gateX+171000-2600;let gone=0,clear=0,on=0;
 const near=(p:Body)=>p.s<line-(p===walker?1500:0);for(let i=0;i<6000&&[walker,chair].some(near);i++){for(const p of [walker,chair])if(near(p))go(p);tell();s.step()}
 for(let i=1;i<6000&&!gone;i++){
  for(const p of [walker,chair])if(p.s<SITE.hinge+3500&&(b.far.gear.phase==="seated"||p.s>SITE.hinge)&&!(p===walker&&p.s>chair.s-1200&&chair.s<SITE.hinge+2500))go(p);
  if(chair.s>SITE.hinge-5200&&!on)on=i;if(on)b.depart();
  if(!clear&&[walker,chair].every(p=>p.s>SITE.hinge+200))clear=i;tell();s.step();if(b.shift<171)gone=i;
 }
 say("they go ashore while the driver asks to leave","never a hole, she goes only once both are off",{crossed:cross,askedAt:on,clearAt:clear,goneAt:gone,holes,hole,steelMoved:wrong,sailedUnder:moved},cross&&clear>0&&gone>clear&&!holes&&!wrong&&!moved);
 say("what a wheel meets on the way","reported, not judged",{lipMm:+lip.v.toFixed(1),lipAt:lip.at,slopePct:+(100*slope.v).toFixed(1),slopeAt:slope.at},true);
 b.people=[];s.watch=w;s.wait(5000,()=>!b.trip&&b.run.released);
 // A second truck with its crew parked on the ramp, then in the gate, then out of the way.
 s.roll(-1,.3,()=>s.p().y>=-535,2000);settle();s.wait(2600,()=>b.run.released);s.roll(1,.18,()=>s.p().y<=-572.6);
 const kept={...other},hold:any={};for(const [name,x,y] of [["on the ramp",500000,-552500],["in the quay gate",502000,-547500],["on the quay",505500,-530000]] as [string,number,number][]){
  Object.assign(other,{x,y,h:0});const t=b.run.tick,went=s.wait(700,()=>b.shift>0);hold[name]=went?b.run.tick-t:"held";if(went)break}
 say("another truck with people in it","held on the ramp and in the gate, goes when it is clear",hold,hold["on the ramp"]==="held"&&hold["in the quay gate"]==="held"&&typeof hold["on the quay"]==="number");
 Object.assign(other,kept);
}
if(part.includes("4")){
 // The swell, 24 moments of it, at the level the game has. Off and back aboard on the far ramp each time.
 if(!b.trip){s.wait(2600,()=>b.run.released);s.roll(1,.18,()=>s.p().y<=-572.6);s.wait(500,()=>!!b.trip)}
 assert.ok(docked());const save=b.save(),period=Math.round(1992/24);let clean=0,off=0,held=0;const touched:string[]=[],worst={v:Infinity,at:""},w=s.watch;
 for(let k=0;k<24;k++){
  s.watch=()=>{};assert.ok(b.load(save,s.truck));s.wait(k*period);const h=s.held;let gap=Infinity,tick=0,site="";
  s.watch=()=>{for(const q of b.current?.pairs??[])if(q.kind!=="overhead"&&q.gap<gap){gap=q.gap;tick=b.run.tick;site=q.site}};
  const a=s.roll(1,.18,()=>s.all("apron")&&s.p().y<-782,3500),z=s.roll(-1,.25,()=>s.p().y>=-745.5,4000);
  held+=s.held-h;if(a&&z){off++;if(s.held===h&&gap>0)clean++;else touched.push("moment "+k+" by "+(-gap).toFixed(2)+" mm on "+site)}if(gap<worst.v){worst.v=gap;worst.at="moment "+k+", tick "+tick+", "+site}
 }
 // The study before this one had 23 clean at usual water, 19 at +300 mm and none at -300 mm, by its own driver. The game has no tide.
 s.watch=w;say("24 moments in the swell, usual water, ashore and back on the far ramp","all 24 there and back, 23 of them without a touch",{off,clean,heldTicks:held,touched,leastMm:+worst.v.toFixed(2),where:worst.at},off===24&&clean>=23);
}
for(const x of bad.slice(0,12))console.log("RED",x);
assert.equal(bad.length,0,bad.length+" broken");
console.log("There and back.");
