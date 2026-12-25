// node machines/scenery/check.mjs [folder]   Measures finished models against spec.json. It only reads bytes.
import {readFileSync,readdirSync} from "node:fs";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {inspect} from "./inspect.mjs";
const here=dirname(fileURLToPath(import.meta.url)),spec=JSON.parse(readFileSync(join(here,"spec.json"),"utf8"));
const dir=process.argv[2]??here,files=readdirSync(dir).filter(f=>f.endsWith(".glb")).sort();let bad=0;
for(const f of files){
 const r=inspect(readFileSync(join(dir,f)),f,spec);let wrong=r.wrong;
 if(!/-far\.glb$/.test(f)&&!files.includes(f.replace(/\.glb$/,"-far.glb")))wrong=[...wrong,"has no far version"];
 if(wrong.length)bad++;
 console.log(`${wrong.length?"NO ":"ok "} ${f}${r.size?`  ${r.size.join(" x ")} m, ${r.triangles} triangles, ${r.draws} parts, ${r.kb} KB`:""}`);
 for(const w of wrong)console.log("      "+w);
}
console.log(files.length?`${files.length} files, ${bad} with problems`:"No models here yet.");
process.exitCode=bad?1:0;
