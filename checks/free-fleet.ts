import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {freeChoices,isFreeRig,isYardRig} from "../machines/free-fleet";
import {practice,practiceTools,site,botFrame,displayNotice,locked,stowPrompt,type Frame} from "../machines/free";
import {roster} from "../machines/yard/motion";

const world=site(),seen=new Set(freeChoices.map(row=>row.type));
assert.equal(seen.size,9);
assert.deepEqual(freeChoices.map(x=>x.type).filter(isYardRig),[...roster]);
for(const t of ["walker","chair","__proto__","constructor"])assert(!isFreeRig(t));
for(const t of roster){
  const game=practice([t,"ambulance"],world),other=practice(["pumper",t],world);
  for(const [slot,sim] of [game,other].entries()){
    const u=sim.units[slot],before={...u.c.pose};
    assert(practiceTools(t).length>=2,t+" has no working parts");
    for(let i=0;i<120;i++)sim.step(slot?[{},{throttle:.65,steer:.3}]:[{throttle:.65,steer:.3},{}]);
    const distance=Math.hypot(u.c.pose.x-before.x,u.c.pose.y-before.y);
    assert(distance>500,t+" did not move");
    assert.notEqual(u.c.pose.h,before.h,t+" did not steer");
    console.log(t,slot===0?"Amber":"Teal",Math.round(distance)+" mm",u.c.pose.h.toFixed(2)+"°");
  }
}
const types:["ambulance","pumper"]=["ambulance","pumper"];
const gate=practice(types,world),ambulance=gate.units[0];
ambulance.q.doorR=1;
gate.step([{throttle:1},{}]);
assert.equal(ambulance.c.v,0);
assert.equal(ambulance.notice,"Rear right door · Stow all to drive");
ambulance.q.doorR=0;
assert(!locked(ambulance));
assert.equal(stowPrompt(ambulance),"");
assert.equal(displayNotice("Held · Bay leg -1"),"Held · Low Bay post (south)");
assert.equal(displayNotice("Mast held · Gun leg 1"),"Mast held · Gun Bay post (north)");
assert.equal(displayNotice("Needle -10"),"Needle -10");
const game=practice(types,world,"legacy"),live=practice(types,world),inputs:Frame[]=[],hashes:string[]=[],current:string[]=[];
for(let t=0;t<1200;t++){
  const frame=botFrame(types,t);inputs.push(frame);game.step(frame);live.step(frame);
  if((t+1)%30===0){hashes.push(game.hash());current.push(live.hash())}
}
const expected=readFileSync("checks/expected.sha256","utf8").split("\n").find(s=>s.endsWith("  proof/Free-drive.json"))?.split(/\s+/)[0];
const bytes=JSON.stringify({format:"free-drive/1",types,inputs,hashes});
assert.equal(createHash("sha256").update(bytes).digest("hex"),expected);
if(process.env.ROW_FREE_TAPES){
  const dir=process.env.ROW_FREE_TAPES;
  writeFileSync(dir+"/original.json",bytes);
  writeFileSync(dir+"/untagged.json",JSON.stringify({format:"free-drive/1",types,inputs,hashes:current}));
  writeFileSync(dir+"/quick.json",JSON.stringify({format:"free-drive/1",pace:"quick",types,inputs,hashes:current}));
  writeFileSync(dir+"/bad.json",JSON.stringify({format:"free-drive/1",types,inputs,hashes:["bad",...current.slice(1)]}));
}
const replay=practice(types,world);
for(const frame of inputs){
  replay.step(frame);
  if(replay.match.tick%30===0)assert.equal(replay.hash(),current[replay.match.tick/30-1]);
}
console.log("All six yard rigs drove and steered in both seats; fixed response tape matches the committed pin ("+hashes.length+" checkpoints).");
