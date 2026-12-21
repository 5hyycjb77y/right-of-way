// checks/duet-u02-caption-sync.ts · U02 launcher: the HUD laser label and the caster use one take.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u02-caption-sync   (no browser, no audio device)
// The web build swaps voice/runtime.ts for voice/player.ts (web/build-web.mjs, row-web-providers),
// which is how items/calls.ts reaches the live player. This launcher bundles
// checks/duet-u02-web.ts with that same swap, then runs it. Writes checks/out/duet-u02-caption-sync.json.
import {join} from "node:path";
import {execFileSync} from "node:child_process";

const root=process.cwd();
const esbuild=require(join(process.env.NODE_PATH!,"esbuild"));
async function main(){
 await esbuild.build({
  entryPoints:[join(root,"checks/duet-u02-web.ts")],bundle:true,platform:"node",format:"cjs",logLevel:"error",
  outfile:join(root,"checks/out/duet-u02-web.cjs"),
  plugins:[{name:"web-voice-runtime",setup(b:any){b.onResolve({filter:/\/voice\/runtime$/},()=>({path:join(root,"voice/player.ts")}))}}],
 });
 try{execFileSync(process.execPath,[join(root,"checks/out/duet-u02-web.cjs")],{stdio:"inherit"})}
 catch{process.exit(1)}
}
main().catch(e=>{console.error(e);process.exit(1)});
