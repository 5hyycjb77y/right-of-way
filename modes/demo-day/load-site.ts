import {sha256HexOf} from "../../../../moves-answer/packages/bim-kernel/src/authorship/canonical";
import {catalogue,files} from "./buildings/data";
import {physics,type Site} from "./sites";
import type {Baked} from "./buildings/generate";

export async function loadSite(id:Site){
 if(id==="shed"||catalogue[id]?.clips.length)return;
 const file=files[id]!,embedded=document.getElementById("bake");
 let raw:string;
 if(embedded?.dataset.site===id)raw=embedded.textContent!;
 else{
  const response=await fetch(file.url);
  if(!response.ok)throw Error("Building unavailable");
  raw=await response.text();
 }
 if(sha256HexOf(raw)!==file.hash)throw Error("Building hash differs");
 const data:Baked=JSON.parse(raw);
 if(sha256HexOf(physics(data))!==file.physics)throw Error("Building physics differs");
 // A live room may already have a reference to this array from its start plan.
 const existing=catalogue[id];
 if(!existing)catalogue[id]=data;
 else if(!existing.clips.length)existing.clips.push(...data.clips);
}
