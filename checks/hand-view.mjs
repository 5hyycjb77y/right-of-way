import {withChrome} from "./web.mjs";
import {mkdirSync,writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
const out=resolve(process.env.ROW_RESULT_DIR??"checks/out/crew-hands");
mkdirSync(out,{recursive:true});
mkdirSync("checks/out",{recursive:true});
const {build}=createRequire(resolve("../../moves-answer/package.json"))("esbuild");
await build({entryPoints:["checks/hand-view.ts"],bundle:true,loader:{".glb":"binary"},nodePaths:[resolve("../../moves-answer/node_modules")],outfile:"checks/out/hand.js"});
writeFileSync("checks/out/hand.html",'<style>body{margin:0}</style><body><script src="hand.js"></script>');
await withChrome(async({call,evaluate,waitFor})=>{
 await call("Page.navigate",{url:pathToFileURL(resolve("checks/out/hand.html")).href});
 await waitFor("typeof window.show==='function'");
 for(const [name,ticks,side] of [["idle",60,0],["walk",45,1],["sit",45,0]]){
  const data=await evaluate("window.show("+JSON.stringify(name)+","+ticks+","+side+")");
  writeFileSync(out+"/crew-"+name+".jpg",Buffer.from(data,"base64"));
 }
});
