// Reproduce from an unmodified export of MutinyBIM 090615fcf
// packages/bim-pack-civil/src/ponding.ts (newer than the game dependency).
// zsh heavy.sh zsh checks/run.sh retention-civil /path/to/ponding.ts
import {createRequire} from "node:module";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";
import {approaches,survey} from "../station9/ditch-grade";
const file=resolve(process.argv[2]),bytes=readFileSync(file);
assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),"d27b5e5e0741899c4fa509e322fe64580a325537");
const {analyzePonding}=createRequire(__filename)(file);
const table:Record<string,unknown>={};
for(const d of [...approaches(false),approaches(true)[1]]){
 const tin=survey(d),faces=tin.faces;
 const points=tin.points.map(({easting:x,northing:y})=>({x:x*1000,y:y*1000,z:tin.floor(x,y)*1000}));
 const result=analyzePonding({points,faces,thresholdMm:0});
 assert.equal(result.status,"ok");
 const signature=JSON.stringify([points.map(p=>[p.x,p.y,p.z].map(x=>Math.round(x*1000))),faces.map(({a,b,c})=>[a,b,c])]);
 const grade=createHash("sha256").update(signature).digest("hex");
 const rows=[];
 for(const p of result.pockets){
  assert.equal(p.classification,"ponding");
  const at=(q:{x:number;y:number})=>points.findIndex(v=>v.x===q.x&&v.y===q.y);
  const low=at(p.lowPoint),spill=at(p.spillPoint);assert(low>=0&&spill>=0);
  assert.equal(points[spill].z,p.spillMm);
  rows.push([low,spill,Math.round(p.volumeMm3),Math.ceil(p.areaMm2/1e6)]);
 }
 table[d.id+"-"+d.endOffset]={grade,rows};
}
const output=JSON.stringify(table,null,1).replace(/\[\n +([0-9]+),\n +([0-9]+),\n +([0-9]+),\n +([0-9]+)\n +\]/g,"[$1,$2,$3,$4]")+"\n";
if(process.argv.includes("--print"))process.stdout.write(output);
else{
 assert.equal(readFileSync("station9/ditch-capacity.json","utf8"),output);
 console.log("Five Civil grades, all spill levels, volumes and contributing areas reproduced.");
}
