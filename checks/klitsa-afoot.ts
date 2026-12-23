// On foot aboard: out of the cab, along the deck to the rail while she sails, off at both ends and back in.
// Where the walls are is worked out here from the drawing's numbers, not borrowed from station9/klitsa/afoot.ts.
// --only=<part> runs one part: trip, cab, deck, holds, wait, lean, wheels, and restless, which only runs when it is named. --fault=ramp|rail|driver|toe breaks one thing and must turn this red.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {stage,recorder,type Stage} from "./klitsa-trip";
import FC from "../station9/klitsa/core.js";
import {footing,floorAt,type Foot} from "../station9/footing";
import {blocksRig,cabCenter,exitPoint,nearCab} from "../station9/cabs";
import {passenger,room} from "../station9/klitsa/afoot";
import {inside as dry} from "../station9/inlet";
const arg=(k:string)=>process.argv.find(a=>a.startsWith("--"+k+"="))?.slice(k.length+3);
const fault=arg("fault"),only=arg("only"),rows:any[]=[],bad:string[]=[];
const run=(name:string)=>!only||only===name;
const report=(name:string,expected:string,measured:any,ok:boolean)=>{rows.push({case:name,expected,measured:typeof measured==="string"?measured:JSON.stringify(measured),ok});if(!ok)bad.push(name+": expected "+expected+", got "+JSON.stringify(measured));console.log((ok?"ok   ":"FAIL ")+name+": "+(typeof measured==="string"?measured:JSON.stringify(measured)))};
const F=FC.GEO.ferry,R=FC.GEO.ramp,hinge=229549,clear=(p:{x:number;y:number})=>floorAt(p.x,p.y)!==null;
const N=(s:number)=>-549-s/1000,E=(l:number)=>500+l/1000;
/** Shoes and keys, the same moves station9/walk.ts makes. */
const shoeLength=290;
function walker(s:Stage,id="Arthur",driver=true){
 const units=s.game.units,ferry=passenger();let pos:Foot={x:0,y:0,z:0},heading=0,out=false;
 const w={
  get pos(){return pos},get out(){return out},get floor(){return ferry.floor},least:Infinity,steps:0,
  exit(){const p=exitPoint(units,0,clear);if(!p)return false;pos={...p,z:floorAt(p.x,p.y)!};heading=units[0].c.pose.h*Math.PI/180;ferry.stand(pos,true);out=true;return true},
  near:()=>nearCab(units,pos,clear),
  board(){if(w.near()!==0)return false;out=false;s.berth.people=[];return true},
  put(p:Foot){pos=p;out=true;ferry.stand(pos,true)},
  try(dx:number,dy:number){
   const p={x:pos.x+dx,y:pos.y+dy},z=footing(p,pos);
   if(z===null||Math.abs(z-pos.z)>.205||blocksRig(units,p))return false;
   pos={...p,z};return true;
  },
  shoes:()=>[[-.14,-.1],[-.14,.1],[.14,-.1],[.14,.1]].map(([f,l])=>[pos.x+Math.cos(heading)*f-Math.sin(heading)*l,pos.y+Math.sin(heading)*f+Math.cos(heading)*l] as const),
  /** One tick: she moves, then they do. dx, dy is where they want to go, at a walk. */
  tick(dx=0,dy=0,pace=2.25){
   s.berth.people=out?[{id,driver,touch:w.shoes()}]:[];
   s.step();if(!out)return;
   pos=ferry.ride(pos);const old=pos,n=Math.hypot(dx,dy);
   if(n){
    const k=pace/60/n;
    if(!w.try(dx*k,dy*k)){if(Math.abs(dx*k)>1e-7)w.try(dx*k,0);if(Math.abs(dy*k)>1e-7)w.try(0,dy*k)}
    if(pos!==old)heading=Math.atan2(pos.y-old.y,pos.x-old.x);
   }
   ferry.stand(pos,pos!==old);w.steps++;
  },
  /** Deck coordinates in mm, for someone aboard. */
  deck:()=>FC.into(s.berth.run.B.D,[-549000-pos.y*1000,pos.x*1000-500000,(pos.z+4.5)*1000]) as number[],
  /** Walk to a place on the quay, a ramp or the apron (berth mm), or on the deck. */
  go(to:[number,number],deck=false,n=4000,near=60){
   for(let i=0;i<n;i++){
    const [s0,l0]=deck?FC.at(s.berth.run.B.D,to[0],to[1],0):to,dx=E(l0)-pos.x,dy=N(s0)-pos.y;
    if(Math.hypot(dx,dy)*1000<near)return true;
    w.tick(dx,dy);
   }
   return false;
  },
 };
 return w;
}
type Walker=ReturnType<typeof walker>;
/** No shoe may be in the sea, through a gate or a rail, or left behind by the deck. Watched on every tick on foot. */
const seen={least:Infinity,at:"",ticks:0,float:0,floatAt:""};
function guard(s:Stage,w:Walker,name:string){
 let last:number[]|undefined,before:Foot|undefined;
 s.watch=()=>{};
 return ()=>{
  if(!w.out)return;seen.ticks++;
  const b=s.berth,B=b.run.B,at=name+" tick "+b.run.tick+" at E "+w.pos.x.toFixed(3)+" N "+w.pos.y.toFixed(3),q=[-549000-w.pos.y*1000,w.pos.x*1000-500000,(w.pos.z+4.5)*1000];
  // Over the water there has to be steel or timber under both shoes, worked out here from the outline and the ramps.
  const [x,y,z]=FC.into(B.D,q),k=Math.min(x,F.loa-x),half=FC.GEO.ferry.end.reduce((m:number,p:any,i:number,a:any)=>i&&k>=a[i-1][0]&&k<=p[0]?a[i-1][1]+(p[1]-a[i-1][1])*(k-a[i-1][0])/(p[0]-a[i-1][0]):m,k>7000?5900:0);
  const deck=k>=0&&Math.abs(y)<half,ramp=(o:number,way:1|-1)=>(q[0]-o)*way>=0&&(q[0]-o)*way<=R.length&&Math.abs(q[1])<=R.half;
  const quay=q[0]<=0,shore=q[0]>=hinge&&q[0]<=240300&&q[1]>=-8000&&q[1]<=14300;
  if(!deck&&!ramp(0,1)&&!ramp(hinge,-1)&&!quay&&!shore)bad.push(name+": in the sea, "+at);
  if(deck&&Math.abs(z)<200){
   if(Math.abs(y)>F.lane&&x>F.casing[0]&&x<F.casing[1])bad.push(name+": inside a casing, "+at);
   if(half-Math.abs(y)<240&&k>2000)bad.push(name+": over the side rail, "+at);
   // Through a shut leaf: from one side of the gate line to the other while it is shut. Outboard of the housings the side deck runs past it.
   if(last&&Math.abs(y)<F.gateHalf)for(const [g,q0] of [[F.gateX,b.run.gd],[F.loa-F.gateX-30,b.far.gear.q]] as const)if(q0===0&&(last[0]-g)*(x-g)<0)bad.push(name+": through a shut gate, "+at);
   last=[x,y];
  }else last=undefined;
  if(before&&b.run.gq===0&&(before.y+548.65)*(w.pos.y+548.65)<0&&Math.abs(w.pos.x-500)<2.8)bad.push(name+": through the shut quay gate, "+at);
  before=w.pos;
  const r=room(q[0],q[1],q[2]);if(r<seen.least){seen.least=r;seen.at=at}
  // Shoes on the floor: the declared faces and the rubber at the toes, highest at that point.
  let top=-Infinity;const rubber=(["ramp","span"] as const).flatMap(o=>(B.faces as any[]).some(f=>f.owner===o)?FC.fingers(B.frames[o]!,B.D).filter(f=>f.lies):[]);
  for(const f of [...B.faces as any[],...rubber]){let inn=true;for(let i=0;i<f.poly.length;i++){const a=f.poly[i],c=f.poly[(i+1)%f.poly.length];if((c[0]-a[0])*(q[1]-a[1])-(c[1]-a[1])*(q[0]-a[0])<0)inn=false}if(inn)top=Math.max(top,f.P[0]+f.P[1]*q[0]+f.P[2]*q[1])}
  const off=Math.abs(q[2]-(top===-Infinity?0:top));if(off>seen.float){seen.float=off;seen.floatAt=at}
 };
}
const each=(s:Stage,w:Walker,f:()=>void)=>{const t=w.tick;w.tick=(...a:any)=>{t(...a as [number,number,number]);f()}};
const hash=()=>{const h=createHash("sha256");return {add:(x:any)=>h.update(JSON.stringify(x)),done:()=>h.digest("hex").slice(0,16)}};
const parkAboard=(s:Stage)=>{s.quay();assert.ok(s.wait(1800,()=>s.berth.run.released));s.roll(1,.18,()=>s.p().y<=-572.6);s.wait(20,()=>s.truck.c.v===0);s.wait(5)};

// 1. The whole trip with the driver on foot: aboard in the truck, out, to the rail, across, ashore at Malahat for a look, back, home, ashore at the quay, and in again.
function onFoot(){
 const s=stage(true),b=s.berth,h=hash(),log:string[]=[];parkAboard(s);
 const w=walker(s),g=guard(s,w,"on foot");each(s,w,()=>{g();h.add([w.pos,b.trip,b.shift,b.run.angle,b.far.gear.angle,b.asked,b.word("Arthur"),b.blocks()])});
 const say=(t:string)=>log.push(t+" (tick "+b.run.tick+", "+b.word("Arthur")+")");
 assert.ok(w.exit(),"no way out of the cab aboard");
 // Port bow rail, then right aft to the other end, while she goes.
 assert.ok(w.go([15000,2600],true),"along the truck: "+w.deck());
 const sailed=()=>b.trip>0;for(let i=0;i<900&&!sailed();i++)w.tick();assert.ok(sailed(),"she never left: "+b.blocks());say("sailed");
 assert.ok(w.go([5200,2600],true));for(let i=0;i<500;i++)w.tick(1,.6);
 const rail=w.deck(),mark=w.deck();say("at the rail, deck "+rail.map(v=>v.toFixed(0)));
 for(let i=0;i<300;i++)w.tick();const still=w.deck(),drift=Math.hypot(still[0]-mark[0],still[1]-mark[1],still[2]-mark[2]);
 assert.ok(w.go([5200,2600],true)&&w.go([15000,2600],true)&&w.go([42800,2600],true));say("at the far gate");
 for(let i=0;i<3000&&!b.docked;i++)w.tick();for(let i=0;i<1500&&!b.far.gear.released;i++)w.tick();say("Malahat, ramp down");
 assert.ok(w.go([43500,0],true)&&w.go([hinge-4500,0])&&w.go([hinge+2500,0])&&w.go([235900,9000]));say("at the lookout");
 let held=0;for(let i=0;i<900;i++){w.tick();if(b.trip!==b.trip||!b.docked)held++}say("a quarter of a minute there, she is still in");
 const waited=b.docked&&!held;
 assert.ok(w.go([hinge+1500,0])&&w.go([hinge-4500,0])&&w.go([43000,0],true)&&w.go([42000,2600],true));
 const t0=b.run.tick;for(let i=0;i<2500&&b.docked;i++)w.tick();assert.ok(!b.docked,"she never went home: "+b.blocks()+" "+b.stirred);say("cast off "+(b.run.tick-t0)+" ticks after the driver was back");
 assert.ok(w.go([15000,2600],true));for(let i=0;i<4500&&b.trip;i++)w.tick();for(let i=0;i<1800&&!b.run.released;i++)w.tick();say("home, ramp down");
 assert.ok(w.go([5000,2300],true)&&w.go([4600,0],true)&&w.go([3000,0])&&w.go([-2600,0]));say("ashore at the quay");
 assert.ok(w.pos.y>-547,"not past the quay gate");
 assert.ok(w.go([3000,0])&&w.go([4600,0],true)&&w.go([5000,2300],true)&&w.go([15000,2300],true));
 const c=cabCenter(s.truck),d=()=>w.near();for(let i=0;i<900&&d()!==0;i++){const p=cabCenter(s.truck);w.tick(p.x+2.1-w.pos.x,p.y-w.pos.y)}
 const back=w.board();void c;
 h.add(s.truck.c.pose);
 return {hash:h.done(),ticks:w.steps,log,drift,waited,back,rail,pose:s.truck.c.pose};
}
if(run("trip")&&!fault){
 const a=onFoot(),b=onFoot();
 console.log("     "+a.log.join("\n     "));
 report("round trip on foot, twice","same result, back in the cab",{first:a.hash,second:b.hash,ticks:a.ticks,backInCab:a.back},a.hash===b.hash&&a.back&&b.back);
 report("stands still at the rail for 5 s under way","moves 0 mm on her deck",a.drift.toExponential(1)+" mm",a.drift<1e-6);
 report("ashore at Malahat with the truck aboard","she waits",a.waited?"15 s, still in":"left",a.waited);
 report("clear of all steel","never inside it",{leastMm:+seen.least.toFixed(2),at:seen.at,ticks:seen.ticks},seen.least>=0);
 report("shoes on the floor","within 0.01 mm on every tick",{mm:+seen.float.toFixed(4),at:seen.floatAt},seen.float<.01);
}
// 2. The same trip in the cab, off at Malahat and back. Nobody on foot, so nothing here may differ from the ride before this change.
if(run("cab")&&!fault){
 const ride=()=>{
  const s=stage(true),b=s.berth,rec=recorder(s);s.watch=()=>rec.tick();parkAboard(s);
  assert.ok(s.wait(3200,()=>b.docked)&&s.wait(2400,()=>b.far.gear.released),"no green at Malahat");
  s.roll(1,.18,()=>s.all("apron")&&s.p().y<-781.6);s.wait(120);s.roll(-1,.25,()=>s.p().y>=-745.5,4000);
  assert.ok(s.wait(6000,()=>!b.trip&&b.run.released),"not home");s.roll(-1,.4,()=>s.p().y>=-537,1600);s.wait(40);
  return {ticks:rec.ticks,hash:rec.done().slice(0,16),held:s.held,N:+s.p().y.toFixed(3)};
 },a=ride(),b=ride();
 report("round trip in the cab, twice","same result, no holds, ashore",{...a,again:b.hash},a.hash===b.hash&&!a.held&&a.N>=-537);
}
// 3. Every place on her that a person can get to: found by walking, one shoe-length at a time, from the cab step.
function flood(s:Stage,name:string,grid:number,inside:(q:number[],deck:number[])=>string,start=exitPoint(s.game.units,0,clear)){
 const units=s.game.units,B=s.berth.run.B,D=B.D;assert.ok(start,"no way out of the cab "+name);
 const o=FC.into(D,[-549000-start.y*1000,start.x*1000-500000,D.o[2]]),at=(i:number,j:number)=>{const q=FC.at(D,o[0]+i*grid,o[1]+j*grid,0);return {x:E(q[1]),y:N(q[0])}};
 const z=new Map<string,number>(),key=(i:number,j:number)=>i+","+j,queue:[number,number][]=[[0,0]];z.set("0,0",floorAt(start.x,start.y)!);
 const step=(i:number,j:number,h:number,di:number,dj:number)=>{ // one grid step in walker's ticks
  const a=at(i,j),b=at(i+di,j+dj),n=Math.ceil(grid/37.5);let p:Foot={...a,z:h};
  for(let k=1;k<=n;k++){const q={x:a.x+(b.x-a.x)*k/n,y:a.y+(b.y-a.y)*k/n},f=footing(q,p);if(f===null||Math.abs(f-p.z)>.205||blocksRig(units,q))return null;p={...q,z:f}}
  return p.z;
 };
 const ways=[[1,0],[-1,0],[0,1],[0,-1]],wrong:string[]=[],span={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity};
 const back=new Map<string,[number,number][]>(),land:[number,number][]=[];
 for(let h=0;h<queue.length;h++){
  const [i,j]=queue[h],p=at(i,j),q=[-549000-p.y*1000,p.x*1000-500000,0],d=FC.into(D,[q[0],q[1],D.o[2]]);
  span.x0=Math.min(span.x0,d[0]);span.x1=Math.max(span.x1,d[0]);span.y0=Math.min(span.y0,d[1]);span.y1=Math.max(span.y1,d[1]);
  const why=inside(q,d);if(why)wrong.push(why+" at E "+p.x.toFixed(3)+" N "+p.y.toFixed(3));
  if(q[0]<-1500||q[0]<0&&Math.abs(q[1])>2700){land.push([i,j]);continue} // ashore, and far enough inland
  for(const [di,dj] of ways){
   const to=step(i,j,z.get(key(i,j))!,di,dj);if(to===null)continue;const k=key(i+di,j+dj);
   back.set(k,[...back.get(k)??[],[i,j]]);if(!z.has(k)){z.set(k,to);queue.push([i+di,j+dj])}
  }
 }
 // And the way back: from every place within reach of the cab door, along the same steps the other way.
 const home=new Set<string>(land.map(p=>key(...p))),q2=land.slice();
 for(const [i,j] of queue){const p=at(i,j);if(nearCab(units,{...p,z:z.get(key(i,j))!} as any,clear)===0){home.add(key(i,j));q2.push([i,j])}}
 for(let h=0;h<q2.length;h++)for(const [i,j] of back.get(key(...q2[h]))??[])if(!home.has(key(i,j))){home.add(key(i,j));q2.push([i,j])}
 const lost=queue.filter(([i,j])=>!home.has(key(i,j))).map(([i,j])=>{const p=at(i,j);return "E "+p.x.toFixed(2)+" N "+p.y.toFixed(2)});
 return {places:queue.length,doors:q2.length&&[...home].length,lost,wrong,span};
}
/** What the drawing says, in deck millimetres: hull edge, bulwark 160 mm, casings, gates. A person is 240 mm from the middle to the skin. */
const beam=(x:number)=>{const k=Math.min(x,F.loa-x);for(let i=1;i<F.end.length;i++){const [a,b]=[F.end[i-1],F.end[i]];if(k<=b[0])return a[1]+(b[1]-a[1])*(k-a[0])/(b[0]-a[0])}return 5900};
const aboardRule=(q:number[],[x,y]:number[])=>{
 const k=Math.min(x,F.loa-x);
 if(k<0||Math.abs(y)>beam(x))return "in the sea";
 if(k<F.gateX+30+240&&Math.abs(y)<F.gateHalf)return "through a gate";
 if(x>F.casing[0]-240&&x<F.casing[1]+240&&Math.abs(y)>F.lane-240)return x>F.casing[0]&&x<F.casing[1]||Math.abs(y)>F.lane?"inside a casing":"";
 return k>F.end[1][0]&&beam(x)-Math.abs(y)<160+240-90?"over the side rail":"";
};
if(run("deck")){
 const s=stage(true),b=s.berth;parkAboard(s);
 assert.ok(s.wait(1500,()=>b.shift>85));
 if(fault==="rail")b.run.B={...b.run.B,obstacles:b.run.B.obstacles.filter((o:any)=>o.id!=="deck.side.E2")};
 const sea=flood(s,"at sea",100,aboardRule),full=sea.span.x0<2700&&sea.span.x1>F.loa-2760&&sea.span.y0<-4700&&sea.span.y1>4700;
 report("every place on deck, half way over","floor under it, inside the rails, and a way back to the cab",{places:sea.places,withAWayBack:sea.doors,wrong:sea.wrong.slice(0,2),lost:sea.lost.slice(0,2),deckMm:Object.values(sea.span).map(v=>Math.round(v))},!sea.wrong.length&&!sea.lost.length&&sea.places>8000&&full);
 if(!fault){
  assert.ok(s.wait(3200,()=>b.docked)&&s.wait(2400,()=>b.far.gear.released));
  const shore=(q:number[],d:number[])=>q[0]>hinge-R.length&&q[0]<=hinge?Math.abs(q[1])<=R.lane/2||q[0]<=171000+5500+F.loa?"":"off the side of the ramp":q[0]>hinge?q[1]>-8000&&q[1]<14300&&q[0]<240300?"":"off the pier":d[0]>F.loa-F.gateX-F.leaf-300?Math.abs(d[1])<beam(d[0])?"":"in the sea":aboardRule(q,d);
  const lies=flood(s,"at Malahat",150,shore);
  report("every place at Malahat, ramp down","deck, ramp and pier, nothing else, and a way back",{places:lies.places,withAWayBack:lies.doors,wrong:lies.wrong.slice(0,2),lost:lies.lost.slice(0,2)},!lies.wrong.length&&!lies.lost.length&&lies.places>8000);
  // The quay at Chester, first with her gate shut and the ramp up, then with the ramp down and the truck aboard.
  const quay=(q:number[],d:number[])=>q[0]<=0?Math.abs(q[1])<=R.lane/2||dry(E(q[1]),N(q[0]),.2)?"":"off the quay":q[0]<=R.length?Math.abs(q[1])<=R.lane/2||d[0]>0&&Math.abs(d[1])<beam(d[0])?"":"off the side of the ramp":d[0]<F.gateX+F.leaf+300?Math.abs(d[1])<beam(d[0])?"":"in the sea":aboardRule(q,d);
  const before=stage(true),c=before.berth;assert.ok(c.run.gq===0&&c.run.phase!=="seated");
  let past=0,tries=0,furthest=-Infinity;
  for(let l=-3400;l<=3400;l+=100)for(const lean of [-.4,0,.4]){ // straight at the gate and its posts, and on a slant
   let p:Foot={x:E(l),y:N(-1500),z:-4.5};if(footing(p,p)===null)continue;tries++;
   for(let k=0;k<120;k++){let moved=false;for(const [dx,dy] of [[lean,-1],[lean,0],[0,-1]]){const n=Math.hypot(dx,dy)*26.7;if(!n)continue;const q={x:p.x+dx/n,y:p.y+dy/n},f=footing(q,p);if(f!==null&&Math.abs(f-p.z)<=.205){p={...q,z:f};moved=true;break}}if(!moved)break}
   if(Math.abs(p.x-500)<FC.GEO.opening.half/1000){furthest=Math.max(furthest,-549000-p.y*1000);if(-549000-p.y*1000>-350-240)past++}
  }
  report("walking at the shut quay gate, everywhere across it","nobody past it",{tries,past,furthestMm:Math.round(furthest),gateMm:-350},!past&&tries>100);
  parkAboard(before);assert.equal(c.run.phase,"seated");
  const down=flood(before,"at Chester",150,quay);
  report("every place at Chester, ramp down","deck, ramp and quay, nothing else, and a way back",{places:down.places,withAWayBack:down.doors,wrong:down.wrong.slice(0,2),lost:down.lost.slice(0,2)},!down.wrong.length&&!down.lost.length&&down.places>8000);
 }
}
// 4. Somebody in the way as she is about to go. The truck's driver is in the cab; Esme is on foot and takes her time.
if(run("holds")&&(!fault||fault==="ramp")){
 let left=0,stuck=0,n=0,holding=0,worst=0;const where:string[]=[];
 const s=stage(true),b=s.berth;parkAboard(s);const bay=b.save();
 assert.ok(s.wait(3200,()=>b.docked)&&s.wait(2400,()=>b.far.gear.released));const green=b.save();
 if(fault==="ramp")b.standing=()=>[];
 for(const [save,on,home] of [[bay,3000,0],[green,hinge-3000,171]] as const)for(const way of [1,-1])for(let k=100;k<=460;k+=60){
  s.watch=()=>{};assert.ok(b.load(save,s.truck));
  const w=walker(s,"Esme",false),far=home>0,out=far?hinge+1200:-1600,deck:[number,number]=far?[42600,900]:[4900,900];if(far)b.stirred=true;
  // Way 1 walks aboard, -1 walks off. Either way they are k ticks behind the driver.
  const p0=way>0?[out,900]:FC.at(b.run.B.D,deck[0],deck[1],0),z0=floorAt(E(p0[1]),N(p0[0]));if(z0===null){bad.push("holds: nowhere to stand at "+p0);continue}
  w.put({x:E(p0[1]),y:N(p0[0]),z:z0});for(let i=0;i<k&&b.shift===home;i++)w.tick();if(b.shift!==home)continue;n++;
  const onSteel=()=>{const q=-549000-w.pos.y*1000,d=w.deck();return q>-shoeLength&&q<R.length+shoeLength&&home===0||far&&q>hinge-R.length-shoeLength&&q<hinge+shoeLength||d[0]>=0&&d[0]<F.gateX||d[0]>F.loa-F.gateX&&d[0]<=F.loa};
  const check=()=>{if(b.shift!==home&&onSteel()&&Math.abs(b.shift-home)<.06){left++;where.push("k "+k+" way "+way+" shift "+home+" at N "+w.pos.y.toFixed(2)+" tick "+b.run.tick)}};
  // To the middle of the ramp if they can get there. Stand a while. Then on to where they were going, or back if a gate has shut.
  for(let i=0;i<400&&b.shift===home;i++){const dx=E(900)-w.pos.x,dy=N(on)-w.pos.y;if(Math.hypot(dx,dy)<.05)break;w.tick(dx,dy);check()}
  for(let i=0;i<300&&b.shift===home;i++){w.tick();check();if(onSteel())holding++}
  // The rest of the way. If the ramp has gone up in front of them, back to where they came from.
  const t=b.run.tick,aim=(aboard:boolean)=>aboard?FC.at(b.run.B.D,deck[0],deck[1],0):[out,900];
  for(let i=0;i<4500&&b.shift===home;i++){const to=aim(way>0===i<1500),dx=E(to[1])-w.pos.x,dy=N(to[0])-w.pos.y;w.tick(Math.hypot(dx,dy)<.05?0:dx,Math.hypot(dx,dy)<.05?0:dy);check()}
  if(b.shift===home)stuck++;else worst=Math.max(worst,b.run.tick-t);
 }
 report("Esme stops on the ramp or in the gate as she is about to go, "+n+" times, both ends, both ways","she never leaves with Esme there, and always goes after",{left,stuck,ticksHeld:holding,longestWaitAfter:worst,where:where.slice(0,2)},!left&&!stuck&&n>20&&holding>1000);
}
// 5. Ashore with the truck aboard. She does not sail without whoever brought it, and once they are back there is time to change their mind.
if(run("wait")&&(!fault||fault==="driver")){
 const s=stage(true),b=s.berth;parkAboard(s);const w=walker(s);assert.ok(w.exit());if(fault==="driver")b.ashore=()=>[];
 for(let i=0;i<4000&&!b.docked;i++)w.tick();for(let i=0;i<2400&&!b.far.gear.released;i++)w.tick();
 assert.ok(w.go([30000,2300],true)&&w.go([42000,2300],true)&&w.go([43500,0],true)&&w.go([hinge-4500,0]),"to the ramp");
 const said=new Set<string>();let gone=0;w.go([hinge+2500,0],false,900);w.go([235900,9000],false,900);
 for(let i=1;i<=3600&&!gone;i++){w.tick();said.add(b.word("Arthur"));if(b.far.gear.mode!=="open"||!b.docked)gone=i}
 report("the driver walks ashore at Malahat and stays there a minute","she waits and says so",{gone,said:[...said]},!gone&&said.has("Malahat · She won't go without you"));
 if(!fault){
  assert.ok(w.go([hinge+1500,0])&&w.go([hinge-4500,0])&&w.go([43000,0],true),"back aboard");const words=b.word("Arthur");let t=0;for(;t<1500&&b.docked;t++)w.tick();
  report("then walks back on","ten seconds or more to reach the cab and drive off instead, then home",{ticks:t,words},t>=600&&t<900&&/Drive off to stay/.test(words));
 }
}
// 5b. Leaning on the shut gate, watching her come in, at both ends. The gate swings in over them, so it waits, says so, and opens once they step back.
if(run("lean")&&!fault){
 const s=stage(true),b=s.berth;parkAboard(s);const w=walker(s);assert.ok(w.exit());assert.ok(w.go([15000,2600],true));for(let i=0;i<900&&!b.trip;i++)w.tick();
 const lean=(name:string,from:[number,number],way:1|-1,moored:()=>boolean,open:()=>boolean,leaf:()=>number)=>{
  assert.ok(w.go(from,true));const said=new Map<string,number>();for(let i=0;i<200;i++)w.tick(0,way);const at=w.deck().map(v=>Math.round(v));
  let n=0;while(n<6000&&!moored()){w.tick();n++}let least=Infinity,moved=0;
  for(let i=0;i<1800;i++){w.tick();const t=b.word("Arthur");said.set(t,(said.get(t)??0)+1);const q=[-549000-w.pos.y*1000,w.pos.x*1000-500000,(w.pos.z+4.5)*1000];least=Math.min(least,room(q[0],q[1],q[2]));if(leaf())moved++}
  const words=[...said].sort((a,b)=>b[1]-a[1])[0][0];assert.ok(w.go([from[0],2000],true));let t=0;for(;t<1500&&!open();t++)w.tick();
  report("leaning on the gate as she comes in at "+name+", for 30 s","it does not touch them, says why, and opens when they step back",{deckMm:at.slice(0,2),gateMovedTicks:moved,leastMm:+least.toFixed(1),words,opensAfter:t},!moved&&least>=0&&/Step back so the gate can open/.test(words)&&t<1500);
 };
 lean("Malahat",[42000,1200],-1,()=>b.docked,()=>b.far.gear.released,()=>b.far.gear.q);
 assert.ok(w.go([43500,0],true)&&w.go([hinge+1500,0])&&w.go([43500,0],true)&&w.go([42000,2000],true));for(let i=0;i<3000&&b.docked;i++)w.tick();
 for(let i=0;i<900&&b.far.gear.phase!=="up";i++)w.tick();assert.ok(w.go([15000,2600],true));
 lean("Chester",[6000,1200],1,()=>b.shift===0,()=>b.run.released,()=>b.run.gd);
}
// 5c. Somebody who will not stand still: any way at all, walking and running, for whole trips. The same watch on every tick as the round trip.
if(only==="restless"&&(!fault||fault==="rail")){
 seen.least=Infinity;seen.float=0;seen.ticks=0;const count=bad.length,ends=new Set<string>(),floors=new Set<string>();let sailed=0;
 for(let seed=1;seed<=6;seed++){
  const s=stage(true),b=s.berth;parkAboard(s);const w=walker(s),name="restless "+seed;if(fault){const step=s.step;s.step=()=>{step();b.run.B={...b.run.B,obstacles:b.run.B.obstacles.filter((o:any)=>o.id!=="deck.side.E2")}}}
  each(s,w,guard(s,w,name));assert.ok(w.exit());
  let k=seed*2654435761>>>0;const r=()=>((k=Math.imul(k^k>>>15,2246822519)+3266489917>>>0)/4294967296);
  let trip=0;for(let t=0;t<8000;){
   const a=r()*2*Math.PI,n=10+Math.floor(r()*170),pace=r()<.5?2.25:4.6,still=r()<.12;
   for(let i=0;i<n&&t<8000;i++,t++){w.tick(still?0:Math.cos(a),still?0:Math.sin(a),pace);if(w.floor)floors.add(w.floor);if(b.trip&&!trip)sailed++;trip=b.trip}
  }
  ends.add(b.trip?b.docked?"Malahat":"under way":"Chester");
 }
 report("six people who never stand still, 48,000 ticks, walking and running","never in the sea, over a rail, through a gate or inside steel",{ticks:seen.ticks,leastMm:+seen.least.toFixed(2),at:seen.at,floatMm:+seen.float.toFixed(4),sailings:sailed,stoodOn:[...floors],endsAt:[...ends],broken:bad.slice(count,count+2)},bad.length===count&&seen.least>=0&&seen.float<.01&&sailed>0);
}
// 6. Shoes and chair wheels over both ramps, on the floor the game gives them. A chair takes a lip of 6.4 mm and a short slope of 1 in 8, as in access.md.
if(run("wheels")&&(!fault||fault==="toe")){
 if(fault==="toe")(FC as any).fingers=()=>[];
 const s=stage(true),b=s.berth;parkAboard(s);const bay=b.save();
 const roll=(name:string,from:number,to:number)=>{
  const lip={v:0,at:""},slope={v:0,at:""};let holes=0,hole="",n=0;
  for(let k=0;k<24;k++){
   for(const l of [-1450,-1200,-700,-250,250,700,1200,1450]){
    let last:number|null=null;const line:number[]=[];
    for(let u=from;u<=to;u+=4){
     const z=floorAt(E(l),N(u)),at="E "+E(l).toFixed(2)+" N "+N(u).toFixed(3)+", tick "+b.run.tick;n++;
     if(z===null){holes++;hole||=at;last=null;line.length=0;continue}
     if(last!==null){const d=Math.abs(z-last)*1000;if(d>lip.v){lip.v=d;lip.at=at}
      // Slope without the lips, over a wheelbase of 430 mm
      line.push(d>1.2?0:z-last);if(line.length>=107){const m=Math.abs(line.slice(-107).reduce((a,b)=>a+b,0))/.428;if(m>slope.v){slope.v=m;slope.at=at}}}
     last=z;
    }
   }
   s.wait(83);
  }
  report("a chair and shoes over the ramp at "+name+", 24 moments of the swell","no hole, no lip over 6.4 mm, no slope over 12.5%",{lipMm:+lip.v.toFixed(1),lipAt:lip.at,slopePct:+(100*slope.v).toFixed(1),slopeAt:slope.at,holes,hole,looks:n},!holes&&lip.v<=6.4&&slope.v<=.125);
 };
 b.people=[{id:"somebody",touch:[[500,N(3000)]]}];roll("Chester",-900,7200);b.people=[];
 assert.ok(b.load(bay,s.truck));assert.ok(s.wait(3200,()=>b.docked)&&s.wait(2400,()=>b.far.gear.released));roll("Malahat",hinge-7200,hinge+900);
}
for(const b of [...new Set(bad)].slice(0,8))console.log("RED",b);
assert.equal(bad.length,0,bad.length+" broken");
console.log("Everybody aboard who should be.");
