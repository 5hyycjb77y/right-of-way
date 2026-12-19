// zsh checks/hunt/run.sh lite <in.json.gz> <out.json.gz>: shrink a room tape for shipping. Keeps the plan and every
// frame, and the hash at every 600th tick plus the last; verify.ts replays a lite tape and checks each kept hash.
import {readFileSync,writeFileSync} from "node:fs";
import {gunzipSync,gzipSync} from "node:zlib";
const [src,dst]=process.argv.slice(2),t=JSON.parse(gunzipSync(readFileSync(src)).toString());
const checkpoints:Record<number,string>={};
t.hashes.forEach((h:string,i:number)=>{if((i+1)%600===0||i===t.hashes.length-1)checkpoints[i+1]=h});
writeFileSync(dst,gzipSync(JSON.stringify({lite:true,plan:t.plan,frames:t.frames,ticks:t.hashes.length,checkpoints})));
