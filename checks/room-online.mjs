// Optional local workerd + real browser smoke test. No deployment.
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";
import {withChrome} from "./web.mjs";
const local=createRequire(import.meta.url);
const {Miniflare,convertV4MiniflareOptions}=local(process.env.MF??"miniflare");
const esbuild=local("../../../moves-answer/node_modules/esbuild");
const config=JSON.parse(readFileSync("server/wrangler.template.jsonc","utf8"));
const script=esbuild.buildSync({entryPoints:["server/worker.ts"],bundle:true,target:"es2022",format:"esm",
 write:false,nodePaths:[resolve("../../moves-answer/node_modules")]}).outputFiles[0].text;
const mf=new Miniflare(convertV4MiniflareOptions({host:"127.0.0.1",port:0,workers:[{
 name:"local-room",script,modules:true,compatibilityDate:config.compatibility_date,
 bindings:{...config.vars,ROOM_LOCAL:"1"},
 assets:{routerConfig:{has_user_worker:true},directory:resolve("dist/web"),binding:"ASSETS",run_worker_first:config.assets.run_worker_first},
 ratelimits:{API_RATE:{namespace_id:"1001",simple:config.ratelimits[0].simple}},
 durableObjects:{ROOMS:{className:"MatchRoom",useSQLite:true},BUDGET:{className:"BudgetGate",useSQLite:true}}
}]}));
try{
 const {origin}=await mf.ready;
 await withChrome(async({call,evaluate,waitFor,product,pause})=>{
  const click=id=>evaluate("document.getElementById("+JSON.stringify(id)+").click()");
  await call("Page.navigate",{url:origin+"/?intro=0&tier=low&pick=telehandler&toys=off"});
  await waitFor("window.row?.ready && !document.getElementById('solo').disabled");
  await click("net-create");
  await pause(3000);
  console.log("Lobby",await evaluate("({title:document.getElementById('net-title')?.textContent,info:document.getElementById('net-info')?.textContent,room:new URL(location.href).searchParams.has('room'),resting:!!document.getElementById('rooms-resting')})"));
  await waitFor("document.getElementById('net-grid')?.innerText.includes('Host')",12000);
  assert(await evaluate("!location.hash && !location.search.includes('ticket')"));
  const link=await evaluate("document.getElementById('net-link').value");
  assert(new URL(link).hash.startsWith("#ticket="));
  await evaluate("window.previousLink=document.getElementById('net-link').value");
  await click("net-fresh");
  await waitFor("document.getElementById('net-link').value!==window.previousLink");
  await click("net-pass");
  await waitFor("document.getElementById('net-token').value.length>100");
  await evaluate(`(()=>{
   const pass=document.getElementById("net-token").value;
   window.guest=new WebSocket(location.origin.replace("http","ws")+"/room/"+new URLSearchParams(location.search).get("room")+"?v=row-room/1&sig=0000000000000000",["row.v1","row.auth."+pass]);
  })()`);
  await waitFor("document.getElementById('net-grid').innerText.includes('Agent')");
  await evaluate("document.querySelector('#net-grid button').click()");
  await waitFor("!document.getElementById('net-grid').innerText.includes('Agent')");
  await click("net-dash");
  await waitFor("document.getElementById('net-status').textContent.includes('Crew')");
  await waitFor("document.getElementById('net-title').textContent.includes('Flag down')");
  console.log(product,"host, renewed invite, agent seat and removal, signed Dash finish passed");
 });
}finally{await mf.dispose()}
