// Drive the family there and back. Every tape is replayed twice and must end in the same state to the last digit.
// up + down + home is one session. missed is another, from a fresh start. whole goes by ferry and never stops.
import assert from "node:assert/strict";
import {session,play,type Step} from "./trip/session";
import {coastHint} from "../station9/inlet";
import {existsSync,readFileSync,writeFileSync,mkdirSync} from "node:fs";
const dir="checks/trip/",read=(k:string)=>JSON.parse(readFileSync(dir+k+".json","utf8")) as Step[];
const runs={trip:["up","down","home"],missed:["missed"],whole:["whole"]} as const;
const only=process.argv.slice(2).find(a=>!a.startsWith("--"));
// Planted fault: "missed fault" lets go of one key a tick late in the second replay. It must go red.
const fault=process.argv[3]==="fault";
mkdirSync("checks/out/trip",{recursive:true});
const near=(p:{x:number;y:number},x:number,y:number,r:number)=>Math.hypot(p.x-x,p.y-y)<r;
for(const [name,parts] of Object.entries(runs)){
 if(only&&only!==name)continue;
 const seen:string[][]=[];
 let first:any;
 for(let pass=0;pass<2;pass++){
  const s=session(),hashes:string[]=[],track:number[][]=[],hints:any[]=[];
  let last="",chester=false,across=false;
  for(const part of parts){
   const tape=read(part);
   if(fault&&pass){const i=tape.length>>1;tape[i][0]++;tape[i+1][0]--}
   // Only what a keyboard can send, held for whole ticks.
   for(const [n,gas,turn] of tape)assert.ok(Number.isInteger(n)&&n>0&&[-1,0,1].includes(gas)&&[-1,0,1].includes(turn),part+" has a key a keyboard cannot make");
   const from=s.pose();
   play(s,tape,tick=>{
    const p=s.pose(),c=s.unit.c;
    assert.ok(p.supported,"Unsupported at tick "+tick+" "+JSON.stringify(p));
    if(track.length){const [,x,y]=track.at(-1)!;assert.ok(Math.hypot(p.x-x,p.y-y)<.2,"The truck jumped at tick "+tick+" "+JSON.stringify([x,y,p.x,p.y]))}
    chester||=near(p,140,-590,33)&&c.v===0;across||=s.world.surface.shift>170.9;
    track.push([tick,+p.x.toFixed(3),+p.y.toFixed(3),+p.z.toFixed(3),+(p.h*180/Math.PI).toFixed(2),+(c.v/1000).toFixed(3),+c.steer.toFixed(2)]);
    if(tick%60===0)hashes.push(s.hash());
    const h=s.hint(),line=JSON.stringify([h.prompt,h.job]).replace(/\d+( m)/g,"#$1");
    if(line!==last){hints.push({tick,x:+p.x.toFixed(1),n:+p.y.toFixed(1),v:+(c.v/1000).toFixed(1),prompt:h.prompt,job:h.job});last=line}
   });
   const p=s.pose();
   if(!pass)console.log(part,"ticks",tape.reduce((a,b)=>a+b[0],0),"key changes",tape.length,"from",from.x.toFixed(1),from.y.toFixed(1),"to",p.x.toFixed(3),p.y.toFixed(3),"heading",(p.h*180/Math.PI).toFixed(2),"v",s.unit.c.v);
   if(part==="up"||part==="missed")assert.ok(near(p,124,-584,5)&&s.unit.c.v===0,part+" did not reach Chester");
   if(part==="down")assert.ok(near(p,500,-410,5)&&s.unit.c.v===0,"down did not reach the quay road");
   if(part==="whole")assert.ok(chester&&across,"whole missed a stop "+JSON.stringify({chester,across}));
   if(part==="home"||part==="whole")assert.ok(s.hint().prompt==="Parked  ·  E to step out",part+" did not park in a bay");
   hashes.push(s.hash());
   if(!pass)writeFileSync("checks/out/trip/node-"+part+".json",JSON.stringify(s.state()));
  }
  assert.equal(s.game.match.log.length,0,"Touched something: "+JSON.stringify(s.game.match.log[0]));
  seen.push(hashes);
  if(!pass){first=s.state();writeFileSync("checks/out/trip/track-"+name+".json",JSON.stringify(track));writeFileSync("checks/out/trip/hints-"+name+".json",JSON.stringify(hints,null,1))}
  else assert.deepEqual(s.state(),first,"Second replay ended somewhere else");
 }
 assert.deepEqual(seen[0],seen[1],"Replays parted");
 // Two replays in one build only show that it repeats. These were written down when the drive was recorded, one a second, so a build that drives differently shows here.
 const file=dir+"recorded.json",kept=existsSync(file)?JSON.parse(readFileSync(file,"utf8")):{},now=seen[0].map(h=>h.slice(0,12));
 if(process.argv.includes("--write")){kept[name]=now;writeFileSync(file,JSON.stringify(kept))}
 const i=now.findIndex((h,i)=>h!==kept[name]?.[i]);
 assert.ok(i<0&&kept[name]?.length===now.length,name+" is not the drive that was recorded. First different in the second before tick "+Math.min((i+1)*60,first.tick)+" of "+first.tick);
 console.log(name,"replayed twice,",seen[0].length,"hashes equal, last",seen[0].at(-1));
}
