import esbuild from "../../../moves-answer/node_modules/esbuild/lib/main.js";
import {readFile} from "node:fs/promises";
function one(text,needle,value) {
 if(text.split(needle).length!==2)throw Error("Pinned override anchor changed: "+needle);
 return text.replace(needle,value);
}
// Check-only configuration. Never modifies either source on disk.
await esbuild.build({entryPoints:["checks/net-wan-2.ts"],outfile:"checks/out/net-wan-2.cjs",bundle:true,platform:"node",logLevel:"error",plugins:[{name:"wan2-check-knobs",setup(b){
 b.onLoad({filter:/[/\\]net[/\\]protocol\.ts$/},async a=>({loader:"ts",contents:one(await readFile(a.path,"utf8"),"export const lead=3, interval=50","export const lead=Number(process.env.WAN2_LEAD??3), interval=50")}));
 b.onLoad({filter:/[/\\]server[/\\]seats\.ts$/},async a=>({loader:"ts",contents:one(await readFile(a.path,"utf8"),")*interval>=1500",")*interval>=Number(process.env.WAN2_SILENCE??1500)")}));
}}]});
