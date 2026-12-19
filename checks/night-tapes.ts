import assert from "node:assert/strict";
import {resolveObjectURL,type Blob} from "node:buffer";
import {execFileSync} from "node:child_process";
import {saveTapes} from "../night/tapes";

async function check(){
 const rounds=[3,5,12],downloads:Blob[]=[];
 const bodies=rounds.map(n=>JSON.stringify({reason:"finish",frames:[{seq:0}],hashes:["a","b","c"],note:"⚑ "+n},null,2)+"\n");
 let last=new Response(bodies[2]);
 Object.assign(globalThis,{
  document:{createElement(tag:string){
   assert.equal(tag,"a");
   return {href:"",download:"",click(){
    assert.equal(this.download,"Right-of-Way-night.zip");downloads.push(resolveObjectURL(this.href)!);
   }};
  }},
  fetch:async(path:string,init:RequestInit)=>{
   assert.equal(new Headers(init.headers).get("Authorization"),"Bearer fixture");
   const i=rounds.findIndex(n=>path==="/room/test/tape?race="+n);
   assert(i>=0);return i===2?last:new Response(bodies[i]);
  }
 });
 const save=()=>saveTapes("test","fixture",rounds);
 await save();
 assert.equal(downloads.length,1);
 // Independent reader verifies offsets, sizes and CRCs before comparing bytes.
 const files=execFileSync("python3",["-I","-c",`
import io, sys, zipfile
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
    assert z.namelist() == ["Right-of-Way-%d.json" % i for i in (3,5,12)]
    for f in z.infolist():
        assert f.compress_type == zipfile.ZIP_STORED
        sys.stdout.buffer.write(z.read(f))
`],{input:Buffer.from(await downloads[0].arrayBuffer())});
 assert.deepEqual(files,Buffer.from(bodies.join("")));
 for(last of [new Response("",{status:404}),new Response("{"),Response.json({reason:"split"}),
   Response.json({...JSON.parse(bodies[2]),split:{}}),Response.json({...JSON.parse(bodies[2]),hashes:[]})]){
  await assert.rejects(save());
 }
 assert.equal(downloads.length,1);
 console.log("Night ZIP preserves each race byte for byte. Five failed last tapes prevented partial downloads.");
}
void check();
