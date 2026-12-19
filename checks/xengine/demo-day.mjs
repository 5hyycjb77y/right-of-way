import {writeFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";

// Emit full states so a split identifies the offending field, including signed zero.
export function demoMatrix(dir,game,esbuild,jsc){
 const file=join(dir,"demo-day.js");
 const bundle=esbuild.buildSync({absWorkingDir:game,entryPoints:["modes/demo-day/trace.ts"],
  bundle:true,write:false,format:"iife",globalName:"Demo",target:"es2022"}).outputFiles[0].text;
 const sites={};
 const vectors=["Domino ×5 • Stack 02","🚧",...Array.from({length:6},(_,i)=>"x".repeat(53+i)),"異".repeat(12000),"short",""];
 const expectedHashes=vectors.map(s=>createHash("sha256").update(s).digest("hex"));
 // JavaScriptCore CLI has no TextEncoder. Exercise the same UTF-8 bytes
 // as the browser's encodeInto path, including calls with • and ×.
 const setup=`if(typeof TextEncoder==="undefined")globalThis.TextEncoder=class {
  encode(s){
   const raw=encodeURIComponent(s),out=[];
   for(let i=0;i<raw.length;i++){
    if(raw[i]==="%"){out.push(parseInt(raw.slice(i+1,i+3),16));i+=2}
    else out.push(raw.charCodeAt(i));
   }
   return Uint8Array.from(out);
  }
 };\n`+bundle+`\nif(JSON.stringify(${JSON.stringify(vectors)}.map(Demo.snapshotHash))!==${JSON.stringify(JSON.stringify(expectedHashes))})throw Error("UTF-8 SHA-256 differs");\n`;
 for(const id of ["shed","silo","deck","portal"]){
  const entry=id==="shed"?"trace":"traceSite";
  writeFileSync(file,setup+'Demo.'+entry+'(typeof print==="function"?print:console.log,"'+id+'");');
  const run=cmd=>execFileSync(cmd,[file],{encoding:"utf8",maxBuffer:64*1024*1024}).trim().split("\n");
  const a=run(process.execPath),b=run(jsc);
  const expected=id==="shed"?600:960;
  if(a.length!==expected||b.length!==expected)throw Error("Incomplete Demo Day tape");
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
  sites[id]={ticks:a.length,count,firstTick,fields,sha256:createHash("sha256").update(a.join("\n")).digest("hex")};
 }
 return {...sites.shed,sites,count:Object.values(sites).reduce((n,r)=>n+r.count,0)};
}
