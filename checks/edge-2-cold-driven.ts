import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {Driven,Input} from "../royale/driven";
const importsReadyMs=performance.now();
const seed=Number(process.argv[2]);
assert(Number.isSafeInteger(seed));
const start=performance.now();
const m=new Driven(seed,[0,1,2,3,4,5,6,7]);
const createMs=performance.now()-start;
const t=performance.now();m.tick(m.seats.map(()=>Input.Gas));const tickMs=performance.now()-t;
const s=performance.now(),snap=JSON.stringify(m),snapshotMs=performance.now()-s;
const r=performance.now(),first=m.hash(),reportMs=performance.now()-r;
console.log(JSON.stringify({job:"cold",mode:"driven-isolated",node:process.version,seed,importsReadyMs,createMs,tickMs,
 snapshotMs,reportMs,readyToReportMs:performance.now()-start,first,snapshotBytes:Buffer.byteLength(snap)}));
