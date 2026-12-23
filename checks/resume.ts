// Close the page anywhere, open it again, carry on. Each place is compared with a drive that never stopped, to the last digit.
// --only=places|ashore|storm|broken|still   --fault=storm|half|mm|clock (each must go red)
// --only=work is not in the default run: rain, three buckets, a stack rammed and loose things knocked about, then up to Chester. About two minutes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {open,run,edit,nudge,type Step,type Store} from "./resume/open";
import {key as DRIVE} from "../station9/drive-save";
const tape=(k:string)=>JSON.parse(readFileSync("checks/trip/"+k+".json","utf8")) as Step[];
const only=process.argv.find(a=>a.startsWith("--only="))?.slice(7),fault=process.argv.find(a=>a.startsWith("--fault="))?.slice(8);
mkdirSync("checks/out/resume",{recursive:true});
const red:string[]=[],say=(ok:boolean,what:string,...more:any[])=>{console.log(ok?"ok  ":"RED ",what,...more);if(!ok)red.push(what)};
/** Where two states first differ. */
function differ(a:any,b:any,at=""):string|undefined{
 if(Object.is(a,b))return;
 if(a===null||b===null||typeof a!=="object"||typeof b!=="object")return at+": "+JSON.stringify(a)?.slice(0,60)+" / "+JSON.stringify(b)?.slice(0,60);
 for(const k of new Set([...Object.keys(a),...Object.keys(b)])){const d=differ(a[k],b[k],at+"."+k);if(d)return d}
}
const length=(t:readonly Step[])=>t.reduce((n,[k])=>n+k,0),after=600;
/** Opened again from `disk` and driven on for ten seconds, against the drive that never stopped. */
function carryOn(name:string,tick:number,kept:Store,t:readonly Step[],want:any,start=0){
 const disk=new Map(kept);
 if(fault==="half")disk.set(DRIVE,disk.get(DRIVE)!.slice(0,disk.get(DRIVE)!.length>>1));
 if(fault==="mm")nudge(disk);
 const again=open(disk),p=again.pose(),size=disk.get(DRIVE)!.length,status=again.drive.status;
 run(again,t,tick-start,tick-start+after);
 const d=differ(again.all(),want);
 say(status==="Restored"&&!d,name.padEnd(27),"tick",tick,"E",p.x.toFixed(2),"N",p.y.toFixed(2),"up",p.z.toFixed(2),"save",size,status,d??"the same after "+after+" ticks");
}
const whole:Step[]=[...tape("whole"),[after,0,0]];
const places:[name:string,tick:number][]=[["yard, first metres",60],["south road",4000],["Chester's hill",7600],["Chester's lot",9410],["quay road",12600],["at the gate",13478],
 ["on the ramp",14650],["mint bay, asking to sail",15560],["mid-water, going out",16600],["alongside, ramp coming down",18000],["Malahat, open",18700],["mid-water, going home",20400],["home, green",22322],["yard, on the way back",30900],["parked in the bay",31472]];
if(!only||only==="places"||only==="ashore"){
 const s=open(),saved=new Map<number,Store>(),all=new Map<number,any>(),list=only==="ashore"?[]:places,want=new Set([18700,...list.map(p=>p[1])]);
 run(s,whole,0,only==="ashore"?18700:Infinity,tick=>{
  if(want.has(tick)){s.leave();saved.set(tick,new Map(s.disk))}
  if(want.has(tick-after))all.set(tick,s.all());
 });
 // For checks/resume.mjs, which does the same on the page.
 if(list.length&&!fault)writeFileSync("checks/out/resume/whole.json",JSON.stringify({places,end:s.game.match.tick,state:s.state()}));
 for(const [name,tick] of list)carryOn(name,tick,saved.get(tick)!,whole,all.get(tick+after));
 if(!only||only==="ashore"){
  // Off the ferry at Malahat, a wait on the pier, and back aboard backwards. A robot holds the lane, and what it pressed is the tape.
  const start=18700,a=open(new Map(saved.get(start)!)),t:Step[]=[],marks=new Map<number,string>(),disks=new Map<number,Store>(),alls=new Map<number,any>();let tick=start;
  const step=(gas:number,turn:number)=>{a.step(gas,turn);t.push([1,gas,turn]);tick++;if(marks.has(tick)){a.leave();disks.set(tick,new Map(a.disk))}if(marks.has(tick-after))alls.set(tick,a.all())};
  const lane=(way:1|-1,gas:number,until:()=>boolean,name:string,spot:()=>boolean)=>{let named=false;
   for(let i=0;i<4000&&!until();i++){
    if(!named&&spot()){named=true;marks.set(tick+1,name)}
    const p=a.pose(),h=p.h+Math.PI/2,want=Math.max(-.065,Math.min(.065,way*(500-p.x)*.17)),e=way*(want-h),v=a.unit.c.v;
    step(way*v<1000?way*gas:0,Math.abs(h-want)<.006?0:Math.sign(e));
   }
   for(let i=0;i<200&&a.unit.c.v;i++)step(Math.abs(a.unit.c.v)<200?0:-Math.sign(a.unit.c.v),0);
  };
  for(let i=0;i<2400&&!(a.world.surface as any).far.gear.released;i++)step(0,0);
  lane(1,1,()=>a.pose().y<=-781.6,"on the far ramp, rolling",()=>a.pose().y<=-768);
  marks.set(tick+40,"standing on the pier");for(let i=0;i<700;i++)step(0,0);
  lane(-1,1,()=>a.pose().y>=-746.2,"backing off the pier",()=>a.pose().y>=-776);
  for(let i=0;i<700;i++)step(0,0);
  if(!fault)writeFileSync("checks/out/resume/ashore.json",JSON.stringify({start,disk:[...saved.get(start)!],places:[...marks].map(([at,name])=>[name,at]),tape:t,end:a.game.match.tick,state:a.state()}));
  for(const [at,name] of marks)carryOn(name,at,disks.get(at)!,t,alls.get(at+after),start);
 }
}
if(only==="work"){
 const work=tape("work"),marks=JSON.parse(readFileSync("checks/trip/work-marks.json","utf8")) as Record<string,number>,s=open(),saved=new Map<number,Store>(),all=new Map<number,any>(),spots=new Map<number,string>();
 let cuts=0,hits=0,rolled=false;const end=marks.Chester+after;
 run(s,work,0,end,tick=>{
  // The second bucket full, half a second into the fall, and with the cones still rolling.
  if(s.job.cut!==cuts&&!s.job.busy){cuts=s.job.cut;if(cuts===2)spots.set(tick,"at the dig, bucket full")}
  if(s.row.hits!==hits){hits=s.row.hits;if(hits===1)spots.set(tick+30,"a stack half way down")}
  if(!rolled&&s.yard.rolling){rolled=true;spots.set(tick+10,"loose things still rolling")}
  if(tick===marks.Chester-3000)spots.set(tick+1,"loaded, on the way to Chester");if(tick===marks.Chester-1)spots.set(tick+1,"loaded, at Chester's lot");
  if(spots.has(tick)){s.leave();saved.set(tick,new Map(s.disk))}
  if(spots.has(tick-after))all.set(tick,s.all());
 });
 // The same hole, load and damage as trip-work measured before there was a small save.
 say(s.job.tooth!.removedML===3133136&&s.job.bed===900&&s.row.hits===5&&spots.size===5,"the working drive: the hole, the load and the damage are what they always were",s.job.tooth!.removedML,"mL,",s.job.bed,"L,",s.row.hits,"stacks down");
 for(const [tick,name] of spots)if(saved.has(tick))carryOn(name,tick,saved.get(tick)!,work,all.get(tick+after));
}
if(!only||only==="still"){
 // Parked and unchanged: nothing is written, however long it stands. Then one write for one short move.
 let writes=0,bytes=0;const disk:Store=new Map(),s=open(disk,()=>({getItem:(k:string)=>disk.get(k)??null,setItem(k:string,v:string){writes++;bytes+=v.length;disk.set(k,v)}}));
 // Something that only ticks, taken for a change.
 if(fault==="clock")Object.defineProperty(s.row,"hits",{get:()=>s.game.match.tick});
 for(let i=0;i<3000;i++)s.step();const fresh=writes;let still=0,stops=0;const watch=()=>{still=s.unit.c.v?0:still+1;if(still===20)stops++};
 run(s,tape("up"),0,1500,watch);for(let i=0;i<400;i++){s.step(s.unit.c.v>0?-1:0,0);watch()}
 // One every five seconds, one at each stop, and the rain in the hollow with every fourth.
 const drove=writes-fresh,most=Math.ceil(1500/300)+stops+Math.ceil(1500/1200);writes=0;for(let i=0;i<18000;i++)s.step();
 say(fresh===0,"a page opened and left alone writes nothing in 50 s",fresh);say(drove>0&&drove<=most,"driving 25 s with "+stops+" stops",drove,"writes, at most",most,"|",bytes,"characters");
 say(writes<=2,"parked for five minutes",writes,"writes (the rain in the hollow stops once, and that is noted)");
}
if(!only||only==="storm"){
 // Cloudburst at Station 9 as well: G, then away down the south road.
 const wet:Step[]=[[1,0,0,"G"],...tape("whole")],s=open(),saved=new Map<number,Store>(),all=new Map<number,any>(),spots=[61,2600];
 run(s,wet,0,2600+after,tick=>{if(spots.includes(tick)){s.leave();saved.set(tick,new Map(s.disk))}if(spots.includes(tick-after))all.set(tick,s.all())});
 // The dig and both waters from the first second, beside a drive that went on without them.
 if(fault==="storm")for(const [k,v] of saved.get(61)!)if(k!==DRIVE)saved.get(2600)!.set(k,v);
 for(const tick of spots)carryOn("cloudburst, "+(tick/60).toFixed()+" s",tick,saved.get(tick)!,wet,all.get(tick+after));
 // Killed without warning: nothing is flushed, and what is on disk is still one moment.
 for(const at of [1000,1777,2599]){
  const k=open();run(k,wet,0,at);const disk=new Map(k.disk),again=open(disk),tick=again.game.match.tick,twin=run(open(),wet,0,tick);
  const d=differ(again.all().units,twin.all().units)??differ([again.all().rain,again.all().apron],[twin.all().rain,twin.all().apron]);
  say(again.drive.status==="Restored"&&at-tick<=320&&!d,"killed at tick "+at,"opens at",tick,d??"the same as it was then");
 }
}
if(!only||only==="broken"){
 const mid=()=>new Map(kept),s=open();run(s,whole,0,16600);s.leave();const kept=new Map(s.disk),dig=[...kept.keys()].filter(k=>k!==DRIVE),storm=JSON.stringify(s.all().rain);
 const home=(g:ReturnType<typeof open>)=>{const p=g.pose();return Math.abs(p.x-73)<.01&&Math.abs(p.y-10)<3&&!!p.supported&&!g.unit.c.v};
 const digKept=(g:ReturnType<typeof open>)=>JSON.stringify(g.all().rain)===storm;
 const opens=(name:string,disk:Store,status:string,ok:(g:ReturnType<typeof open>)=>boolean,storage?:any)=>{const g=open(disk,storage);say(g.drive.status===status&&ok(g),name.padEnd(34),g.drive.status,"E",g.pose().x.toFixed(2),"N",g.pose().y.toFixed(2),"|",g.yard.notice||"(nothing said)");return g};
 const put=(x:number,y:number,h=0)=>edit(mid(),a=>{delete a.ferry;Object.assign(a.units[0].c.pose,{x:x*1000,y:y*1000,h});a.units[0].c.v=0});
 opens("untouched, mid-water",mid(),"Restored",g=>!home(g)&&digKept(g)&&!g.yard.notice);
 for(const [name,disk] of [["in the sea",put(520,-640)],["inside Loop hall",put(461,-443)],["off the edge of the world",put(4000,4000)],["inside the other rig",edit(mid(),a=>{delete a.ferry;a.units[0].c.pose={...a.units[1].c.pose}})]] as const)
  opens(name,disk,"moved",g=>home(g)&&digKept(g)&&/back at Station 9/.test(g.yard.notice));
 // Opened from a link with another rig beside the truck: the truck is where it was, and the other one starts on its mark.
 opens("another rig beside the truck",edit(mid(),a=>{a.units[1].t="mixer"}),"Restored",g=>!home(g)&&digKept(g)&&g.game.units[1].c.pose.x===87500&&g.game.units[1].c.pose.y===18000);
 const raw=kept.get(DRIVE)!;
 for(const [name,text] of [["cut in half",raw.slice(0,raw.length>>1)],["one digit changed",raw.replace(/\\"tick\\":(\d)/,(_,n)=>'\\"tick\\":'+(+n+1)%10)],["empty",""],["not a save","{nope"],["a truck with no speed",edit(mid(),a=>{delete a.ferry;a.units[0].c.v=null}).get(DRIVE)!]] as const){
  const g=opens(name,mid().set(DRIVE,text),name==="a truck with no speed"?"moved":"damaged",g=>home(g)&&digKept(g)&&/back at Station 9/.test(g.yard.notice));
  for(let i=0;i<400;i++)g.step(-1,0);g.leave();
  say(open(g.disk).drive.status==="Restored","  and it saves again after that");
 }
 const newer=JSON.stringify({...JSON.parse(raw),drive:2}),n=opens("from a newer game",mid().set(DRIVE,newer),"newer",g=>home(g)&&digKept(g)&&/kept/.test(g.yard.notice)),held=new Map(n.disk);
 for(let i=0;i<2000;i++)n.step(i<200?-1:0,0);n.leave();say([...held].every(([k,v])=>n.disk.get(k)===v),"  and it is left alone, with the dig beside it");
 const blocked=opens("storage blocked",new Map(),"blocked",g=>home(g)&&/won't let the game save/.test(g.yard.notice),()=>{throw Error("blocked")});
 for(let i=0;i<400;i++)blocked.step(-1,0);say(Math.abs(blocked.pose().y-10)>1,"  and it still drives");
 {let room=true;const disk=mid(),g=opens("storage fills up",disk,"Restored",g=>digKept(g),()=>({getItem:(k:string)=>disk.get(k)??null,setItem(k:string,v:string){if(!room)throw Error("QuotaExceededError");disk.set(k,v)}}));
  room=false;run(g,whole,16600,20000);g.leave();
  say(g.drive.status==="full"&&disk.get(DRIVE)===raw&&dig.every(k=>disk.get(k)===kept.get(k)),"  the last save is kept, and it says so |",g.said.at(-1));
  room=true;run(g,whole,20000,21000);g.leave();
  const back=open(new Map(disk));say(back.drive.status==="Restored"&&!differ(back.all().units,g.all().units),"  and it saves again once there is room",back.game.match.tick);}
 {const disk=mid(),a=open(disk),b=open(disk);run(a,whole,16600,17600);a.leave();const mine=new Map(disk);run(b,whole,16600,18200);b.leave();
  say(b.drive.status==="taken"&&/another tab/.test(b.said.at(-1)??"")&&[...mine].every(([k,v])=>k!==DRIVE&&!/r09/.test(k)||disk.get(k)===v),"two tabs: the second stops saving |",b.said.at(-1));
  run(a,whole,17600,18600);a.leave();say(a.drive.status==="Saved"&&open(new Map(disk)).game.match.tick===18600,"  and the first goes on saving");
  // The first has written its drive and not its dig. The second must not put its own dig beside that.
  const two=mid(),c=open(two),d=open(two);run(c,whole,16600,17000);const now=new Map(two);run(d,whole,16600,19000);d.leave();
  say([...now].every(([k,v])=>two.get(k)===v)&&two.size===now.size,"  and never half of each");}
}
console.log(red.length?red.length+" red":"All as expected");assert.deepEqual(red,[]);
