import "./xl-globals";
import {xlGround} from "../works-xl/scene";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
const q=new URLSearchParams("map=works-xl&mode=solo&shift=free&weather=1&creek=1");
function fingerprint(query:string){
 Object.assign(globalThis,{location:{search:"?"+query}});
 const data:unknown[]=[];
 xlGround((...args)=>data.push(args),false,{machines:[]},true,true);
 return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}
console.log(fingerprint(""));
const base="af60cb6cc4c1d33abdd35b1c92f130f75c8ea230d8cf0a73e0f1f084073bff8a";
for(const key of q.keys()){
 const disabled=new URLSearchParams(q);disabled.delete(key);
 assert.equal(fingerprint(disabled.toString()),base);
}
assert.notEqual(fingerprint(q.toString()),base);
console.log("All five missing switches restore pre-creek ground boxes");
