import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {resolve} from "node:path";

const esbuild=createRequire(import.meta.url)("../../../moves-answer/node_modules/esbuild");
const jsc="/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc";
const file="checks/out/props-matrix.js";
const bundle=esbuild.buildSync({entryPoints:["checks/props-trace.ts"],nodePaths:[resolve("../../moves-answer/node_modules")],
 write:false,bundle:true,target:"es2022",format:"iife",globalName:"Yard"}).outputFiles[0].text;
// The JSC command-line host has no Web text codecs.
const shim=`if(!globalThis.TextEncoder)globalThis.TextEncoder=class {
 encode(s=""){return Uint8Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0))}
};
if(!globalThis.TextDecoder)globalThis.TextDecoder=class {
 decode(bytes=[]){return decodeURIComponent(Array.from(new Uint8Array(bytes),x=>"%"+x.toString(16).padStart(2,"0")).join(""))}
};`;
writeFileSync(file,shim+"\n"+bundle+"\nYard.trace(typeof print==='function'?print:console.log);");
const run=exe=>execFileSync(exe,[file],{encoding:"utf8"}).trim().split("\n");
const node=run(process.execPath),other=run(jsc);
assert.equal(node.length,1801);assert.equal(node.length,other.length);
const result=JSON.parse(node.pop());
assert.deepEqual(JSON.parse(other.pop()),result);
for(const [i,h] of node.entries()){
 assert.match(h,/^[0-9a-f]{64}$/);
 assert.equal(other[i],h,"GP hash mismatch at tick "+(i+1));
}
console.log(JSON.stringify({...result,engines:[process.version,"JavaScriptCore"],matchingTicks:node.length,
 sha256:createHash("sha256").update(node.join("\n")).digest("hex")}));
