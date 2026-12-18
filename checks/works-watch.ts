import assert from "node:assert/strict";
import {newMatch} from "../spine/match";
import {modeResult} from "../mode-host";
async function main(){
 const game=await newMatch(5308,undefined,undefined,undefined,{map:"works"});
 try{
  const {m}=game;game.warmup();
  const ticks=Number(process.argv[2]??9000);
  for(let i=0;i<ticks&&!modeResult(m).over;i++){
   await game.step();
   if(m.tick%1200===0)console.log(m.tick,m.scores,m.state.beacon.carrier,m.crews.map(c=>[c.id,Math.round(c.pose.x/1000),Math.round(c.pose.y/1000)]));
  }
  console.log("Runner evidence",JSON.stringify(m.crews.filter(c=>c.id.endsWith("-1")).map(c=>({id:c.id,rig:c.def.type,pose:c.pose,speed:c.v,
   input:m.last[c.id],last:m.log.filter(e=>e.crew===c.id&&e.call).slice(-3).map(e=>[e.tick,e.call!.text])}))));
  const events=m.log.filter(e=>e.call&&/Beacon|scored|delivered/i.test(e.call.text)).map(e=>[e.tick,e.call?.text]);
  console.log("Beacon calls",events.slice(0,20),"total",events.length,"scores",m.scores,"ticks",m.tick);
  console.log("rail",m.state.worksYard.rail);
  assert(events.some(([,text])=>String(text).includes("picked up")),"The opening must result in a contested pickup.");
  assert(m.scores.some(n=>n>0),"At least one successful delivery during unattended watch.");
 }finally{game.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
