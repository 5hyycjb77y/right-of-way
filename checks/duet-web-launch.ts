// checks/duet-web-launch.ts · shared launcher for duet checks that need the web voice swap.
// web/build-web.mjs resolves voice/runtime to voice/player.ts in the web page, which is how
// items/calls.ts (the HUD laser label) reaches the live player. A plain checks/run.sh bundle keeps
// the offline runtime (no player), so such a check bundles its body with the same swap and runs it.
import {join} from "node:path";
import {execFileSync} from "node:child_process";
export async function launch(body:string){
 const root=process.cwd();
 const esbuild=require(join(process.env.NODE_PATH!,"esbuild"));
 const out=join(root,"checks/out/"+body+".cjs");
 await esbuild.build({entryPoints:[join(root,"checks/"+body+".ts")],bundle:true,platform:"node",format:"cjs",logLevel:"error",outfile:out,
  plugins:[{name:"web-voice-runtime",setup(b:any){b.onResolve({filter:/\/voice\/runtime$/},()=>({path:join(root,"voice/player.ts")}))}}]});
 try{execFileSync(process.execPath,[out,...process.argv.slice(2)],{stdio:"inherit"})}catch{process.exit(1)}
}
