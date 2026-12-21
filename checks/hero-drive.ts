import {site,practice,botFrame,low,needle,testGate} from "../machines/free";
import {vehicle} from "../machines/rig";
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const world=site(),types=["ambulance","pumper"] as const;
const game=practice([...types],world,"legacy"),hashes=[],inputs=[];
for(let tick=0;tick<1200;tick++){
 const input=botFrame([...types],tick);inputs.push(input);game.step(input);
 const [a,p]=game.units;
 if(tick===196)assert(a.q.doorL===1/3&&a.q.doorR===1/3&&a.c.v===0&&a.c.pose.x < -347000);
 if(tick===355)assert(a.q.doorL===1&&a.q.doorR===1&&a.q.cot===1);
 if(tick===460)assert.equal(a.q.cot,0);
 if(tick===665)assert(p.q.tilt===1&&p.q.ladder===1&&p.q.shutterTail===1&&p.q.elevation===1);
 if(tick===1000)for(const u of game.units)assert(Math.abs(u.c.steer)>u.c.def.maxSteerDeg-1.001&&u.c.v>0);
 if(tick%60===59)console.log(tick+1,...game.units.map(u=>[u.c.pose.x,u.c.pose.y,u.c.v,u.c.steer,u.notice].join(" ")));
 if(tick%30===29)hashes.push(game.hash());
}
assert.equal(game.match.log.length,0);
assert.equal(hashes.length,40);
console.log(game.match.log.slice(0,2),game.units.map(u=>u.q));
for(const [g,q] of [[low,{mast:1}],[needle,{slideA:1}]] as const){
 console.log(testGate(vehicle("hazmat",{}),g),testGate(vehicle("hazmat",q),g));
}
writeFileSync("proof/Free-drive.json",JSON.stringify({format:"free-drive/1",types,inputs,hashes}));
console.log(hashes.at(-1));
