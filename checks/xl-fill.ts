// zsh heavy.sh zsh checks/run.sh xl-fill [--record]
// The checked-in R2 recording can only be replaced by an explicit --record
// after the original run, both replays and the independent safety gates agree.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {record,replay,type Tape} from "../works-xl/tape";
import {Key} from "../works-xl/track";
import {exercise} from "./xl-fill-fuzz";

const fixture="checks/xl-fill-tape.json";
const recording=process.argv[2]==="--record";
assert(!process.argv[2]||recording,"Expected --record or no arguments");
const tape:Tape=recording?record(4,0,t=>{
 const steering=t%1300;
 if(steering>=680&&steering<705)return Key.Brake;
 return Key.Gas|(steering<25?Key.Left:steering<50?Key.Right:0)|(t%801===60?Key.Fire:0);
}):JSON.parse(readFileSync(fixture,"utf8"));
assert.equal(tape.revision,2);
assert.equal(tape.crews,8);
assert.equal(tape.index,4);
assert(tape.ticks>=10000);
assert.throws(()=>replay({...tape,map:"stale"}),/Wrong XL map/);
assert.throws(()=>replay({...tape,inputs:[]}),/Incomplete XL tape/);
assert.throws(()=>replay({...tape,inputs:[[0,Key.Gas]]}),/Invalid XL input run/);

const modules=resolve("../../moves-answer/node_modules");
const esbuild=createRequire(resolve(modules,"_resolver.js"))("esbuild");
const bundle=esbuild.buildSync({entryPoints:["works-xl/tape.ts"],bundle:true,write:false,
 nodePaths:[modules],format:"iife",globalName:"XLTape",target:"es2022"}).outputFiles[0].text;
const script="checks/out/xl-fill-replay.js";
writeFileSync(script,`
if(typeof TextEncoder==="undefined")globalThis.TextEncoder=class{
 encode(s=""){const text=unescape(encodeURIComponent(s));return Uint8Array.from(text,c=>c.charCodeAt(0))}
};
${bundle}
const run=XLTape.replay(JSON.parse(${JSON.stringify(JSON.stringify(tape))}));
if(typeof print==="function")print(JSON.stringify({...run,shell:"jsc"}));
else console.log(JSON.stringify({...run,shell:"node"}));
`);
function run(engine:string,expected:string):ReturnType<typeof replay>{
 const raw=execFileSync(engine,[script],{encoding:"utf8",maxBuffer:8*1024*1024});
 const result=JSON.parse(raw);
 assert.equal(result.shell,expected,"unexpected replay shell");
 return result;
}
const mac="/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc";
const jsc=process.env.JSC??(existsSync(mac)?mac:"jsc");
const nodeRun=run(process.execPath,"node"),jscRun=run(jsc,"jsc");
assert.equal(nodeRun.trace.length,tape.ticks);
assert.equal(jscRun.trace.length,tape.ticks);
for(let i=0;i<tape.ticks;i++)assert.equal(jscRun.trace[i],nodeRun.trace[i],"XL R2 first engine split at tick "+(i+1));
assert.equal(nodeRun.hash,tape.hash,"Node replay diverged from recording");
assert.equal(jscRun.hash,tape.hash,"JavaScriptCore replay diverged from recording");
console.log("XL R2 eight crews",tape.ticks,"ticks. Node",process.version,"=",jsc,"=",tape.hash);
const fuzz=exercise();
writeFileSync("checks/out/xl-fill.json",JSON.stringify({node:process.version,jsc,hash:tape.hash,ticks:tape.ticks,fuzz},null,2)+"\n");
if(recording)writeFileSync(fixture,JSON.stringify(tape)+"\n");
