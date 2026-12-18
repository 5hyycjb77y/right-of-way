import {eligible,movableSpan} from "../items/road";
import {point,survey} from "../prix/course";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import assert from "node:assert/strict";

const [file]=process.argv.slice(2);
const rows=JSON.parse(gunzipSync(readFileSync(file)).toString());
assert.equal(rows.length,1070);
const fits=[survey(false),survey(true)],seen=new Set<string>();
let direct=0,priorUnknown=0,expanded=0;
const denied=[];
for(const r of rows){
 const {seed,tick,site:s,bridge}=r,fit=fits[seed%2];
 const key=[seed,tick,r.crew].join("/");
 assert(!seen.has(key));seen.add(key);
 assert(eligible(fit,s,false),key+" no longer maps to original geometry");
 const refused=!eligible(fit,s),m=movableSpan(fit,point(fit.gates[s.gate].routes[s.lane],s.mm));
 assert.equal(refused,m.touches);
 if(bridge.wallRectangleIntersectsDeck)direct++;
 if(r.classification!=="agrees-scoped"){
  priorUnknown++;
  assert(refused,key+" remains open despite archived bridge-unknown flag");
 }else if(refused)expanded++;
 if(refused)denied.push({seed,tick,site:s,prior:r.classification,wall:m.wall,passage:m.passage});
}
assert.equal(direct,8);assert.equal(priorUnknown,35);
console.log(JSON.stringify({rows:rows.length,denied:denied.length,knownDeckWallReceipts:direct,allPriorBridgeUnknownDenied:priorUnknown,additionalConservativeEnvelopeRefusals:expanded,evidence:denied},null,2));
