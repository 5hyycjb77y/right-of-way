// The 1962 drawings give no height inside the hollow. The game may let you dig there, but it may never print a surveyed level there.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sample,supported,surveyed} from "../overnight/civil/site-ground";
import {centreOf} from "../station9/crawler";
import north from "../overnight/civil/north.json";
const m=north.surfaces.existing,own=m.ids.flatMap((id,i)=>id.startsWith("GAME-")?[i]:[]);
assert.deepEqual(own.map(i=>m.ids[i]),["GAME-inferred-floor-28mm"],"one invented point");
const faces=m.triangles.flatMap((t,i)=>t.some(v=>own.includes(v))?[i]:[]);
assert.deepEqual(m.triangles.flatMap((_,i)=>surveyed(i)?[]:[i]),faces,"only the faces that touch it");
let open=0,known=0;
for(let i=0;i<260*273;i++){
 if(!supported(i))continue;const {x,y}=centreOf(i),p=sample("existing",x,y);
 if(surveyed(p.index)){known++;continue}
 open++;
 // Inside the hollow every corner is either the invented point or on its rim.
 assert.ok(m.triangles[p.index].some(v=>own.includes(v)));
}
const words=readFileSync("station9/survey.ts","utf8"),hud=readFileSync("render/free-screen.ts","utf8");
assert.ok(words.includes('surveyed(p.face)?p.el.toFixed(3):"no survey"'),"the field book asks first");
assert.ok(hud.includes('job.tooth?" game soil"'),"the tray says game soil");
console.log(faces.length,"invented faces,",open,"tiles with no survey,",known,"surveyed tiles you can dig or stake");
