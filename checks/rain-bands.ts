// Regenerate with zsh heavy.sh zsh checks/run.sh rain-bands --write
import "./xl-globals";
import assert from "node:assert/strict";
import {writeFileSync,readFileSync} from "node:fs";
Object.assign(globalThis,{location:{search:"?map=works-xl&shift=free&mode=solo"}});
const {derive}=require("./northern-terrain.mjs");
const {summary,delay,kernel}=derive(require("../station9/headwaters"),require("../station9/creek-grade"));
const bands=[600,860,1120,1380].map(north=>({north,area:0,map:new Map<number,number>()}));
const all=new Map<number,number>();
for(let i=0;i<delay.length;i++){
 const lag=delay[i];
 if(lag<=0)continue;
 const n=summary.south+Math.floor(i/summary.nx)+.5;
 const b=bands[Math.min(3,Math.floor((n-summary.south)/260))];
 b.area++;
 b.map.set(lag,1+(b.map.get(lag)??0));
 all.set(lag,1+(all.get(lag)??0));
}
const sorted=(m:Map<number,number>)=>[...m].sort(([a],[b])=>a-b);
assert.deepEqual(sorted(all),kernel.travelSecondsAndAreaM2);
assert.equal(bands.reduce((s,b)=>s+b.area,0),266231);
const rows=bands.map(({north,area,map})=>({north,area,bins:sorted(map)}));
const path="station9/rain-bands.json";
if(process.argv.includes("--write"))writeFileSync(path,JSON.stringify(rows)+"\n");
assert.deepEqual(JSON.parse(readFileSync(path,"utf8")),rows);
console.log(rows.map(({north,area,bins})=>[north,area,bins.length,bins[0][0],bins.at(-1)![0]]));
