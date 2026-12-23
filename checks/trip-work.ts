// One unbroken session: rain at Station 9, a dig, a loaded tray, a freight stack knocked down, up to Chester, down to the quay road, home.
// Then the same drive again, with the page closed and opened again on the hill, at the lot and at the quay.
// "again" skips the driving and tests the states the last full run wrote. "again lose-load", "again heal" and "again cones" plant a fault and must go red.
import assert from "node:assert/strict";
import {session,play,type Step,type Store} from "./trip/session";
import {bypass} from "../station9/detour";
import {localTruck} from "../station9/bowl";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
mkdirSync("checks/out/trip",{recursive:true});
const tape=JSON.parse(readFileSync("checks/trip/work.json","utf8")) as Step[],marks=JSON.parse(readFileSync("checks/trip/work-marks.json","utf8")) as Record<string,number>;
const again=process.argv[2]==="again",fault=process.argv[3];
function split(tick:number,from=tape):[Step[],Step[]]{
 const a:Step[]=[],b:Step[]=[];let t=0;
 for(const e of from){
  const [n,g,s,k]=e,cut=Math.max(0,Math.min(n,tick-t));
  if(cut)a.push(k?[cut,g,s,k]:[cut,g,s]);
  if(n-cut)b.push(k&&!cut?[n-cut,g,s,k]:[n-cut,g,s]);
  t+=n;
 }
 return [a,b];
}
type State=ReturnType<ReturnType<typeof session>["state"]>;
// What must still be there. "Weather" is the clock and water of both storms, which keep running while you drive.
const parts:Record<string,(s:State)=>unknown>={
 hole:s=>s.loading.removed,spoil:s=>s.loading.piles,load:s=>[s.loading.bed,s.loading.bucket],loader:s=>[s.loading.x,s.loading.y,s.loading.held],
 damage:s=>[s.freight,s.salvage.bays],dirt:s=>s.yard,weather:s=>[s.hollow,s.apron],truck:s=>[s.units,s.pose],
};
const same=(a:unknown,b:unknown)=>{try{assert.deepEqual(a,b);return true}catch{return false}};
const list=(a:State,b:State)=>Object.fromEntries(Object.entries(parts).map(([k,f])=>[k,same(f(a),f(b))]));
// "quay": the page closed on the quay itself and out on the water, on the ferry tape. No dig in this one.
if(process.argv[2]==="quay"){
 const ride=JSON.parse(readFileSync("checks/trip/whole.json","utf8")) as Step[],m=JSON.parse(readFileSync("checks/trip/whole-marks.json","utf8")) as Record<string,number>;
 for(const [place,tick] of [["quay, at the gate",m["at the gate"]],["the ferry, under way",m["sailing"]+1200]] as const){
  const disk:Store=new Map(),[a,b]=split(tick,ride),s=play(session(disk),a);s.leave();
  const was=s.state(),after=session(new Map(disk)),now=after.state();
  play(after,b);const end=after.pose();
  console.log("reload on the",place,"at tick",tick,"at",JSON.stringify([was.pose.x,was.pose.y].map(v=>+v.toFixed(1))),"| kept",JSON.stringify(list(was,now)),"| truck now",JSON.stringify([now.pose.x,now.pose.y]),"| same tape ends at",JSON.stringify([end.x,end.y].map(v=>+v.toFixed(1))));
 }
 process.exit(0);
}
// 1. Straight through, twice.
const stored=(k:string)=>JSON.parse(readFileSync("checks/out/trip/"+k+".json","utf8"));
const at:Record<string,State>=again?stored("node-work-marks"):{};
let whole:State=again?stored("node-work"):undefined!,cue=again?bypass(localTruck({pose:whole.units[0].pose,v:0} as any)):"";
const hill=Math.round((marks["stack down"]+marks["Chester"])/2)+3000,places=[["hill",hill],["lot",marks["Chester"]],["quay road",marks["quay road"]]] as const;
// What the page writes when it is closed there, and the truck at that moment.
const shut:Record<string,{disk:Store;was:State;truck:any}>={};
for(let pass=again?2:0;pass<2;pass++){
 const disk:Store=new Map(),s=session(disk);let k=0;const names=Object.keys(marks);
 play(s,tape,tick=>{
  assert.ok(s.pose().supported,"Unsupported at tick "+tick);
  if(!pass)while(k<names.length&&marks[names[k]]<=tick)at[names[k++]]=s.state();
  // The second replay also flushes the saves on the way. That must not change the drive.
  else for(const [place,t] of places)if(t===tick){s.leave();const u=s.unit;shut[place]={disk:new Map(disk),was:s.state(),truck:structuredClone({pose:u.c.pose,v:u.c.v,steer:u.c.steer,metres:u.metres,notice:u.notice,until:u.until})}}
 });
 if(pass)assert.deepEqual(s.state(),whole,"Second replay ended somewhere else");else {whole=s.state();cue=s.hint().job}
 s.job.tooth!.check(s.job);
}
if(!again){
 writeFileSync("checks/out/trip/node-work.json",JSON.stringify(whole));
 writeFileSync("checks/out/trip/node-work-marks.json",JSON.stringify(at));
 console.log("whole trip twice, same state. ticks",whole.tick);
}
{
 const dug=at["loaded"],down=at["cones down"],back=at["back at the dig"],new0=JSON.parse(JSON.stringify(session().state())) as State;
 assert.ok(dug.loading.removed>0&&dug.loading.bed>0&&dug.loading.piles.length>0&&down.freight.hits===5);
 const knocked=down.yard.props.filter((p:any,i:number)=>JSON.stringify(p)!==JSON.stringify(new0.yard.props[i])).length;assert.ok(knocked>0,"Nothing in the yard was touched");
 if(fault==="lose-load")back.loading.bed=0;
 if(fault==="heal")back.freight.hits=0;
 if(fault==="cones")back.yard.props=new0.yard.props;
 assert.deepEqual([back.loading.removed,back.loading.piles,back.loading.bed,back.loading.bucket],[dug.loading.removed,dug.loading.piles,dug.loading.bed,dug.loading.bucket],"The dig changed while we were out");
 assert.deepEqual([back.freight.hits,back.salvage.bays],[down.freight.hits,down.salvage.bays],"The damage changed while we were out");
 assert.deepEqual(back.yard.props,down.yard.props);
 assert.equal(back.apron.time-down.apron.time,200*(back.tick-down.tick),"The storm stopped while we were out");
 assert.ok(/Mint arrows|Keep right|North bypass/.test(cue),"The detour is not signed: "+cue);
 console.log("hole mL",back.loading.removed,"spoil",JSON.stringify(back.loading.piles),"bed L",back.loading.bed,"stacks down",back.freight.hits,"yard things knocked about",knocked,"storm ms",back.apron.time,"apron mm",back.apron.depth,"hollow mm",back.hollow.peak,"detour:",cue);
}
// 2. Close the page and open it again, then carry on with the same tape.
if(again)process.exit(0);
for(const [place,tick] of places){
 const [,b]=split(tick),{disk,was,truck}=shut[place];
 const after=session(new Map(disk)),now=after.state();
 console.log("\nreload on the",place,"at tick",tick,"at",JSON.stringify([was.pose.x,was.pose.y,was.pose.z].map(v=>+v.toFixed(1))));
 console.log("  kept by the save:",JSON.stringify(list(was,now)),"truck now",JSON.stringify([now.pose.x,now.pose.y]),"notices",JSON.stringify([after.shift.status,after.flood.notice]));
 assert.ok(same([was.loading.removed,was.loading.piles,was.loading.bed],[now.loading.removed,now.loading.piles,now.loading.bed])&&same([was.hollow,was.apron],[now.hollow,now.apron]),"The save lost the dig or the water");
 // As the game is: the truck is back at Station 9.
 let end="";
 try{play(after,b);end=JSON.stringify(list(whole,after.state()))}catch(e){end="threw "+(e as Error).message}
 console.log("  same tape from there, against the drive that never stopped:",end,"truck",JSON.stringify([after.pose().x,after.pose().y].map(v=>+v.toFixed(1))));
 // What it would take: put back the truck, its speed and rack, and the clock, and nothing else.
 const fixed=session(new Map(disk)),u=fixed.unit,{pose,...rest}=structuredClone(truck);
 Object.assign(u.c.pose,pose);u.c.v=rest.v;u.c.steer=rest.steer;u.metres=rest.metres;u.notice=rest.notice;u.until=rest.until;fixed.game.match.tick=tick;
 play(fixed,b);
 console.log("  with the truck and the clock put back by this check:",JSON.stringify(list(whole,fixed.state())));
}
