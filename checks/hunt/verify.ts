// zsh checks/hunt/run.sh verify <tape.json>...: replay Driven solo key tapes and room tapes, compare the final hash.
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {replayDriven} from "./royale";
import {replay,createGame} from "../../net/game";
for(const f of process.argv.slice(2)){
 const raw=readFileSync(f),t=JSON.parse((f.endsWith(".gz")?gunzipSync(raw):raw).toString());
 if(t.lite){
  const g=createGame(t.plan);let tick=0,ok=true;
  for(const f of t.frames)for(const h of g.play(f)){tick++;if(t.checkpoints[tick]!==undefined&&t.checkpoints[tick]!==h)ok=false}
  console.log(f.split("/").pop(),"lite room replay",ok&&tick===t.ticks?"matched":"DIFFERS",tick,"ticks,",Object.keys(t.checkpoints).length,"checkpoints");
 }
 else if(t.plan){const g=replay(t);console.log(f.split("/").pop(),"room replay",g.fingerprint()===t.hashes.at(-1)?"matched":"DIFFERS",t.hashes.length,"ticks")}
 else{const keys=t.keys.flatMap(([k,n]:[number,number])=>Array(n).fill(k));const h=replayDriven(t.seed,t.seat,keys,t.bots);console.log(f.split("/").pop(),"Driven replay",h===t.hash?"matched":"DIFFERS",keys.length,"ticks")}
}
