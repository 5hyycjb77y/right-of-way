// Optional local workerd + real browser smoke test. No deployment.
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const local=createRequire(import.meta.url);
const {Miniflare,convertV4MiniflareOptions}=local(process.env.MF??"miniflare");
export const esbuild=local("../../../moves-answer/node_modules/esbuild");
const config=JSON.parse(readFileSync("server/wrangler.template.jsonc","utf8"));
export function localRooms(lab=false,entry=lab?"checks/room-lab.ts":"server/worker.ts"){
const script=esbuild.buildSync({entryPoints:[entry],bundle:true,target:"es2022",format:"esm",
 write:false,nodePaths:[resolve("../../moves-answer/node_modules")]}).outputFiles[0].text;
return new Miniflare(convertV4MiniflareOptions({host:"127.0.0.1",port:0,workers:[{
 name:"local-room",script,modules:true,compatibilityDate:config.compatibility_date,
 bindings:{...config.vars,ROOM_LOCAL:"1"},
 assets:{routerConfig:{has_user_worker:true},directory:resolve("dist/web"),binding:"ASSETS",run_worker_first:[...config.assets.run_worker_first,...(lab?["/lab-expire/*"]:[])]},
 ratelimits:{API_RATE:{namespace_id:"1001",simple:config.ratelimits[0].simple}},
 durableObjects:{ROOMS:{className:"MatchRoom",useSQLite:true},BUDGET:{className:"BudgetGate",useSQLite:true}}
}]}));
}
