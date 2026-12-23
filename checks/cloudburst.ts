// Station 9's 100-year storm: 30 pinned frames with the drain open and shut, a reload halfway, a stale save refused.
import assert from "node:assert/strict";
import {Flood} from "../station9/flood";
import ground from "./fixtures/station-9-ground.json";
import open from "./fixtures/station-9-cloudburst-open.json";
import shut from "./fixtures/station-9-cloudburst-shut.json";
for(const [mode,run] of [["open",open],["shut",shut]] as const){
 const data=new Map([["row.xl.s9.apron.1","legacy"]]);
 const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)} as any;
 const load=()=>new Flood((x,y)=>((ground as any).zUm[Math.floor(x-49)+48*Math.floor(y-14)]??0)/1e6,()=>store);
 let f=load();if(mode==="open")f.drain();f.start();
 for(let i=1;i<=45000;i++){
  f.tick();
  if(i===19501){f.flush(true);f=load();assert.equal(f.notice,"");assert.equal(f.s.ms,i*200)}
  if(i%1500===0){
   const row=(run as any).frames[i/1500-1];
   assert.equal(f.depth,row.depthMm);assert.equal(f.s.total.in.rain,row.rainUl);assert.equal(f.s.total.out.outlets["game-grate"]??0,row.outUl);
  }
 }
 assert.equal(f.running,false);assert.equal(data.get("row.xl.s9.apron.1"),"legacy");
 const key="row.xl.s9.watershed.1",bad=JSON.parse(data.get(key)!);bad.digest="obsolete";data.set(key,JSON.stringify(bad));
 const refused=load();assert.ok(refused.notice);refused.start();assert.equal(data.get(key),JSON.stringify(bad));
 console.log(mode,"30 frames, reload and stale save OK");
}
