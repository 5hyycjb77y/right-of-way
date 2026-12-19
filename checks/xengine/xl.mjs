import {writeFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";

export function xlMatrix(dir,game,esbuild,jsc){
 const file=join(dir,"xl-room.js");
 const bundle=esbuild.buildSync({absWorkingDir:game,entryPoints:["checks/xengine/xl.ts"],
  bundle:true,write:false,format:"iife",globalName:"Seven",target:"es2022"}).outputFiles[0].text;
 writeFileSync(file,'if(typeof TextEncoder==="undefined")globalThis.TextEncoder=class{encode(s=""){return Uint8Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0))}};\n'+bundle+'\nSeven.trace(typeof print==="function"?print:console.log);');
 const run=cmd=>execFileSync(cmd,[file],{encoding:"utf8",maxBuffer:4194304}).trim().split("\n");
 const a=run(process.execPath),b=run(jsc);
 if(a.length!==4800||b.length!==a.length)throw Error("Incomplete XL room matrix");
 const splits=a.flatMap((hash,i)=>hash===b[i]?[]:[i+1]);
 return {seed:5308,ticks:a.length,count:splits.length,firstTick:splits[0]??null,sha256:createHash("sha256").update(a.join("\n")).digest("hex")};
}
