import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {freeChoices,isFreeRig,isYardRig} from "../machines/free-fleet";
import {practice,practiceTools,site,botFrame,type Frame} from "../machines/free";
import {roster} from "../machines/yard/motion";

const world=site(),seen=new Set(freeChoices.map(row=>row.type));
assert.equal(seen.size,9);
assert.deepEqual(freeChoices.map(x=>x.type).filter(isYardRig),[...roster]);
for(const t of ["walker","chair","__proto__","constructor"])assert(!isFreeRig(t));
for(const t of roster){
  const game=practice([t,"ambulance"],world),other=practice(["pumper",t],world);
  for(const [slot,sim] of [game,other].entries()){
    const u=sim.units[slot],before={...u.c.pose};
    assert.deepEqual(practiceTools(t),[]);
    for(let i=0;i<120;i++)sim.step(slot?[{},{throttle:.65,steer:.3}]:[{throttle:.65,steer:.3},{}]);
    const distance=Math.hypot(u.c.pose.x-before.x,u.c.pose.y-before.y);
    assert(distance>500,t+" did not move");
    assert.notEqual(u.c.pose.h,before.h,t+" did not steer");
    console.log(t,slot===0?"Amber":"Teal",Math.round(distance)+" mm",u.c.pose.h.toFixed(2)+"°");
  }
}
const types:["ambulance","pumper"]=["ambulance","pumper"];
const game=practice(types,world),inputs:Frame[]=[],hashes:string[]=[];
for(let t=0;t<1200;t++){
  const frame=botFrame(types,t);inputs.push(frame);game.step(frame);
  if((t+1)%30===0)hashes.push(game.hash());
}
const expected=readFileSync("checks/expected.sha256","utf8").split("\n").find(s=>s.endsWith("  proof/Free-drive.json"))?.split(/\s+/)[0];
const bytes=JSON.stringify({format:"free-drive/1",types,inputs,hashes});
assert.equal(createHash("sha256").update(bytes).digest("hex"),expected);
console.log("All six yard rigs drove and steered in both seats; fixed response tape matches the committed pin ("+hashes.length+" checkpoints).");
