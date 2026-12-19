// Shared shell glue for the cross-engine tape replays (V8, JavaScriptCore, SpiderMonkey).
declare const readFile:any, read:any, os:any, print:any, DATA:string;
export const load=(name:string)=>JSON.parse(
 typeof readFile==="function"?readFile(DATA+"/"+name):          // jsc, and Node via xe-node.js
 typeof os==="object"&&os.file?os.file.readFile(DATA+"/"+name):   // SpiderMonkey
 read(DATA+"/"+name));
export const out=(s:string)=>(typeof print==="function"?print(s):console.log(s));
