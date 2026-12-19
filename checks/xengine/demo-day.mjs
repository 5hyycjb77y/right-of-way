import {writeFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";

// Emit full states so a split identifies the offending field, including signed zero.
export function demoMatrix(dir,game,esbuild,jsc){
 const file=join(dir,"demo-day.js");
 const bundle=esbuild.buildSync({absWorkingDir:game,entryPoints:["modes/demo-day/trace.ts"],
  bundle:true,write:false,format:"iife",globalName:"Demo",target:"es2022"}).outputFiles[0].text;
 writeFileSync(file,'if(typeof TextEncoder==="undefined")globalThis.TextEncoder=class { encode(s){return Uint8Array.from(s,c=>c.charCodeAt(0))} };\n'+bundle+'\nDemo.trace(typeof print==="function"?print:console.log);');
 const run=cmd=>execFileSync(cmd,[file],{encoding:"utf8",maxBuffer:64*1024*1024}).trim().split("\n");
 const a=run(process.execPath),b=run(jsc);
 if(a.length!==600||b.length!==600)throw Error("Incomplete Demo Day tape");
 function bits(n){
  if(typeof n!=="number")return JSON.stringify(n);
  const buf=Buffer.alloc(8);buf.writeDoubleBE(n);return buf.toString("hex");
 }
 let count=0,firstTick=null;const fields=[];
 function diff(x,y,path){
  if(Object.is(x,y))return;
  if(x&&y&&typeof x==="object"&&typeof y==="object"){
   for(const k of new Set([...Object.keys(x),...Object.keys(y)]))diff(x[k],y[k],path+"."+k);
  }else fields.push({path,node:bits(x),jsc:bits(y)});
 }
 for(let i=0;i<a.length;i++)if(a[i]!==b[i]){
  count++;if(firstTick===null){firstTick=i+1;diff(JSON.parse(a[i]),JSON.parse(b[i]),"state")}
 }
 return {ticks:a.length,count,firstTick,fields,sha256:createHash("sha256").update(a.join("\n")).digest("hex")};
}
