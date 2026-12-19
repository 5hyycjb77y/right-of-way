import {writeFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";

export function soloMatrix(dir,game,esbuild,jsc,prelude){
 const file=join(dir,"solo.js");
 const bundle=esbuild.buildSync({absWorkingDir:game,entryPoints:["checks/xengine/solo.ts"],nodePaths:[join(game,"../../moves-answer/node_modules")],
  bundle:true,write:false,format:"iife",globalName:"Solo",target:"es2022"}).outputFiles[0].text;
 // The JSC CLI lacks structuredClone. The Works design consists of plain
 // records and arrays. Copy values directly to preserve signed zeros.
 const clone=`if(typeof structuredClone==="undefined")globalThis.structuredClone=function copy(x){
  if(!x||typeof x!=="object")return x;
  if(Array.isArray(x))return x.map(copy);
  if(Object.getPrototypeOf(x)!==Object.prototype)throw Error("Expected a plain design record");
  return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,copy(v)]));
 };\n`;
 writeFileSync(file,prelude+clone+bundle+'\nSolo.trace(typeof print==="function"?print:console.log);');
 const run=cmd=>execFileSync(cmd,[file],{encoding:"utf8",maxBuffer:4194304}).trim().split("\n");
 const a=run(process.execPath),b=run(jsc);
 if(a.length<900||a.length!==b.length)throw Error("Incomplete solo matrix");
 const splits=a.flatMap((hash,i)=>hash===b[i]?[]:[i+1]);
 return {seed:5308,ticks:a.length,count:splits.length,firstTick:splits[0]??null,sha256:createHash("sha256").update(a.join("\n")).digest("hex")};
}
