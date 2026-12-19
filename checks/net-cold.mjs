// Real workerd process replacement. No restart route in the shipped Worker.
import {createRequire} from "node:module";
import {mkdtempSync,realpathSync} from "node:fs";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {resolve} from "node:path";
import assert from "node:assert/strict";
import esbuild from "../../../moves-answer/node_modules/esbuild/lib/main.js";
const {Miniflare,convertV4MiniflareOptions}=createRequire(realpathSync(process.env.WRANGLER))("miniflare");
const dir=mkdtempSync(resolve("checks/out/cold-"));
await esbuild.build({entryPoints:["server/worker.ts"],bundle:true,format:"esm",outfile:dir+"/worker.mjs"});
await esbuild.build({entryPoints:["checks/net-demo.ts"],bundle:true,platform:"node",outfile:dir+"/demo.cjs"});
const open=port=>new Miniflare(convertV4MiniflareOptions({host:"127.0.0.1",port,resourcePersistencePath:dir+"/db",
 workers:[{name:"cold",modules:true,scriptPath:dir+"/worker.mjs",bindings:{ROOM_LOCAL:"1"},compatibilityDate:"2026-09-26",
 ratelimits:{API_RATE:{namespace_id:"1001",simple:{limit:12,period:60}}},
 durableObjects:{ROOMS:{className:"MatchRoom",useSQLite:true},BUDGET:{className:"BudgetGate",useSQLite:true}}}]}));
process.chdir(dir);
let mf=open(0);
try{
 const url=await mf.ready;
 const demo=spawn(process.execPath,[dir+"/demo.cjs","--origin",url.origin],{stdio:["ignore","pipe","inherit"]});
 const done=once(demo,"exit");
 let output="",restart;
 demo.stdout.on("data",data=>{
  process.stdout.write(data);output+=data;
  if(!restart&&output.includes("tick 300\n"))restart=(async()=>{
   await mf.dispose();mf=open(Number(url.port));await mf.ready;
   console.log("New workerd process using the same SQLite directory");
  })();
 });
 const [code]=await done;assert(restart);await restart;
 assert.equal(code,0);assert.match(output,/start at tick [1-9]/);
 assert.match(output,/handback/);assert.match(output,/full replay matched/);
}finally{await mf.dispose()}
