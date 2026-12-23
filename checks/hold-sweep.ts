// Independent sweep of the hold. Every moving box, every tick of every gate and ramp movement, against a body of 0.25 m at every place on a 50 mm grid.
// A place is a hole when the hold does not stop for shoes there, somebody could have been standing there, and the steel comes closer than their skin.
import assert from "node:assert/strict";
import {stage} from "./klitsa-trip";
import FC from "../station9/klitsa/core.js";
import {floorAt} from "../station9/footing";
const grid=Number(process.argv.find(a=>a.startsWith("--grid="))?.slice(7)??50),every=Number(process.argv.find(a=>a.startsWith("--every="))?.slice(8)??4);
const R=250,H=[250,400,550,700,850,1000,1150,1300,1450,1550];
const s=stage(true),b=s.berth;
type Box={id:string;c:number[];A:number[][];h:number[];r:number};
const moving=(B:any)=>(B.obstacles as Box[]).filter(o=>/^(ramp\.|span\.|quay\.gate\.|deck\.gate|deck\.fargate)/.test(o.id));
function gap(boxes:Box[],p:number[]){let least=Infinity,id="",up=0;for(const o of boxes){if(Math.hypot(p[0]-o.c[0],p[1]-o.c[1])>o.r+R)continue;
 for(const z of H){const d=[p[0]-o.c[0],p[1]-o.c[1],p[2]+z-o.c[2]];let far=0,deep=-Infinity;for(let i=0;i<3;i++){const k=Math.abs(d[0]*o.A[i][0]+d[1]*o.A[i][1]+d[2]*o.A[i][2])-o.h[i];if(k>0)far+=k*k;if(k>deep)deep=k}
 const g=(far>0?Math.sqrt(far):deep)-R;if(g<least){least=g;id=o.id;up=z}}}return {g:least,id,up}}
const feet=(x:number,y:number,a:number)=>[[-140,-100],[-140,100],[140,-100],[140,100]].map(([f,l])=>[x+Math.cos(a)*f-Math.sin(a)*l,y+Math.sin(a)*f+Math.cos(a)*l]);
const holed:string[]=[];
// frame "world": spot in berth millimetres. frame "deck": spot rides the deck.
function sweep(name:string,frame:"world"|"deck",box:[number,number,number,number],run:(tick:()=>void)=>void,held:()=>boolean){
 const spots:[number,number][]=[];for(let x=box[0];x<=box[1];x+=grid)for(let y=box[2];y<=box[3];y+=grid)spots.push([x,y]);
 const heads=[0,Math.PI/4,Math.PI/2,-Math.PI/4],was=new Float64Array(spots.length).fill(NaN),could=spots.map(()=>[false,false,false,false]);
 let n=0,looks=0,touched=0,worst=0,at="",holesN=0;const open=new Set<string>();const where:any[]=[];
 run(()=>{if(n++%every)return;const boxes=moving(b.run.B),D=b.run.B.D;
  for(let i=0;i<spots.length;i++){
   const [x,y]=spots[i],p=frame==="deck"?FC.at(D,x,y,0):[x,y,0];
   const e=500+p[1]/1000,north=-549-p[0]/1000,near=gap(boxes,frame==="deck"?p:[x,y,0]);
   const back=was[i];was[i]=near.g;looks++;
   if(near.g>=400)continue;
   const z=near.g>=15?floorAt(e,north):null,g=near;
   for(let k=0;k<4;k++){
    b.people=[{id:"x",touch:feet(x,y,heads[k]).map(([u,v])=>{const q=frame==="deck"?FC.at(D,u,v,0):[u,v,0];return [500+q[1]/1000,-549-q[0]/1000]})}];
    const hold=held();
    if(hold)could[i][k]=false;
    else if(z!==null)could[i][k]=true;
    else if(g.g<0&&g.g<back-1e-6&&could[i][k]){touched++;open.add(x+","+y);if(g.g<worst){worst=g.g;at=frame+" "+x+", "+y+" (E "+e.toFixed(3)+" N "+north.toFixed(3)+"), facing "+Math.round(heads[k]*57.3)+", "+g.id+" at "+g.up+" mm, trip "+b.trip+" ramp "+(b.run.angle/FC.RAD).toFixed(1)+" span "+(b.far.gear.angle/FC.RAD).toFixed(1)+" gq "+b.run.gq.toFixed(2)+" gd "+b.run.gd.toFixed(2)+" q "+b.far.gear.q.toFixed(2)}}
   }
   b.people=[];
  }});
 if(open.size)holed.push(name);console.log(open.size?"HOLE":"ok  ",name,"| ticks",n,"spots",spots.length,"looks",looks,"| places touched",open.size,"worst",worst.toFixed(1),"mm",at);
 if(open.size){const xs=[...open].map(k=>k.split(",").map(Number));console.log("      x",Math.min(...xs.map(v=>v[0])),"to",Math.max(...xs.map(v=>v[0])),"y",[...new Set(xs.map(v=>Math.abs(v[1])))].sort((a,b)=>a-b).join(" "))}
}
// The real rule, asked without letting anything move: which of the two does lie() call, the terminal's tick or its freeze?
const near=()=>b.nearHeld(),lie=()=>{
 const f=b.far,g=f.gear,keep=[g.mode,g.aside,b.asked,b.trip,b.speed,b.run.B];let froze=false;
 f.tick=()=>({B:keep[5]});f.freeze=()=>{froze=true;return {B:keep[5]}};
 b.lie();const opened=keep[0]==="closing"&&g.mode==="open";delete f.tick;delete f.freeze;[g.mode,g.aside,b.asked,b.trip,b.speed,b.run.B]=keep as any;return froze||opened};
const only=process.argv.find(a=>a.startsWith("--only="))?.slice(7),go=(k:string)=>!only||only===k;
const quay:[number,number,number,number]=[-2600,0,-3400,3400],nose:[number,number,number,number]=[0,4600,-3600,3600];
// Snapshots, so that each part runs from the same moment.
s.quay();let arrive=b.save();
// 1. arriving at the quay: gates fold, ramp comes down
{const start=()=>assert.ok(b.load(arrive,s.truck));
 // the arrival started long ago; take a fresh berth sequence from the first tick the gates move
}
const cast=()=>{assert.ok(s.wait(1800,()=>b.run.released));s.roll(1,.18,()=>s.p().y<=-572.6);assert.ok(s.wait(400,()=>!!b.trip))};
cast();const off=b.save();
const until=(done:()=>boolean,n=3000)=>(tick:()=>void)=>{for(let i=0;i<n&&!done();i++){tick();s.step()}tick()};
if(go("off-quay")){assert.ok(b.load(off,s.truck));sweep("casting off at Chester, quay side","world",quay,until(()=>b.trip>240),near)}
if(go("off-deck")){assert.ok(b.load(off,s.truck));sweep("casting off at Chester, on her deck","deck",nose,until(()=>b.trip>240),near)}
assert.ok(b.load(off,s.truck));assert.ok(s.wait(2600,()=>b.docked));const landed=b.save(),loa=FC.GEO.ferry.loa;
const farDeck:[number,number,number,number]=[loa-4600,loa,-3600,3600],apron:[number,number,number,number]=[229549-600,229549+1500,-3400,3400];
if(go("in-far-deck")){assert.ok(b.load(landed,s.truck));sweep("arriving at Malahat, on her deck","deck",farDeck,until(()=>b.far.gear.released),lie)}
if(go("in-far-apron")){assert.ok(b.load(landed,s.truck));sweep("arriving at Malahat, on the pier","world",apron,until(()=>b.far.gear.released),lie)}
assert.ok(b.load(landed,s.truck));assert.ok(s.wait(2400,()=>b.far.gear.released));b.depart();
assert.ok(s.wait(900,()=>b.far.gear.mode==="closing"));const leave=b.save();
if(go("out-far-deck")){assert.ok(b.load(leave,s.truck));sweep("leaving Malahat, on her deck","deck",farDeck,until(()=>b.trip>2401),lie)}
if(go("out-far-apron")){assert.ok(b.load(leave,s.truck));sweep("leaving Malahat, on the pier","world",apron,until(()=>b.trip>2401),lie)}
assert.ok(b.load(leave,s.truck));assert.ok(s.wait(4000,()=>b.trip>=2401+1800-5));const home=b.save();
if(go("home-quay")){assert.ok(b.load(home,s.truck));sweep("home again, quay side","world",quay,until(()=>b.run.released),near)}
if(go("home-deck")){assert.ok(b.load(home,s.truck));sweep("home again, on her deck","deck",nose,until(()=>b.run.released),near)}
assert.deepEqual(holed,[],"steel moved into somebody the hold did not see");
