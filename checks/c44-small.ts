// The packed Station 9 is the same building as c44.json, number for number, and was packed from this c44.json.
// zsh checks/run.sh c44-small [--fault=corner|edge|colour|stale]
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {gunzipSync} from "three/examples/jsm/libs/fflate.module.js";
import {c44} from "../station9/c44";
const fault=process.argv.find(a=>a.startsWith("--fault="))?.slice(8);
const file=readFileSync("station9/c44.json"),small=JSON.parse(readFileSync("station9/c44-small.json","utf8"));
assert.equal(small.source,createHash("sha256").update(file).update(fault==="stale"?" ":"").digest("hex"),"c44.json changed: run node checks/pack-c44.mjs");
c44();let t=performance.now();
const old=JSON.parse(new TextDecoder().decode(gunzipSync(Uint8Array.from(atob(JSON.parse(String(file)).gzip),c=>c.charCodeAt(0)))));const before=performance.now()-t;
t=performance.now();const now=c44();const after=performance.now()-t;
if(fault==="corner")now[7]!.p[4]!++;
if(fault==="edge")now[3]!.i[now[3]!.i.length-1]!--;
if(fault==="colour")now[0]!.color++;
assert.deepEqual(now.map(b=>b.color),Object.keys(old).map(Number),"colours or their order");
let corners=0,triangles=0;
for(const b of now)for(const k of ["p","i"] as const){
 const a:number[]=old[b.color][k];assert.equal(b[k].length,a.length);
 for(let j=0;j<a.length;j++)if(!Object.is(a[j],b[k][j]))assert.fail(`${b.color.toString(16)} ${k} ${j}: ${b[k][j]}, was ${a[j]}`);
 if(k==="p")corners+=a.length/3;else triangles+=a.length/3;
}
assert.equal(triangles,365880);
console.log(`Packed Station 9 passed: ${corners} corners and ${triangles} triangles the same. File ${file.length} -> ${readFileSync("station9/c44-small.json").length} bytes. Reading it ${before.toFixed(0)} -> ${after.toFixed(0)} ms`);
