import {Race,Key} from "../prix/race";
import {survey} from "../prix/course";
import {caption,sting,triggers,files,dip,takes} from "../prix/score";
import {alternatives,best,edit} from "../prix/decision";
import {readFileSync,existsSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import assert from "node:assert/strict";
const names=Object.keys(triggers);
for(const event of names){
 const expected=/^match\.|^tag\.laser$/.test(event)?"game-rule":"certified";
 for(const basis of ["pending","game-rule","not-proven","certified"] as const)
  assert.equal(sting(event,basis),basis===expected?"sting."+triggers[event]+".take1":undefined);
}
assert.equal(sting("other","certified"),undefined);
assert.equal(sting("travel.clear","certified"),undefined);
for(const f of files){assert(f.durationS>0);assert(existsSync("audio/"+f.ogg)&&existsSync("audio/"+f.m4a))}
const sample={tick:1,gate:2,i:0,text:""};
for(const [state,expected] of [["clear","travel.clear"],["blocked","travel.blocked"],["not proven","travel.not-proven"],["pending",undefined]]){
 const e={...sample,kind:"flip",proof:{state:state!,id:"stamp",contact:"bay",witness:{}}};
 const call=caption(e);assert.equal(call?.event,expected);console.log(state,call);
}
assert.equal(caption({...sample,kind:"contact",proof:{state:"blocked",id:"id"}}),undefined);
assert.equal(caption({...sample,kind:"gate",proof:{state:"clear",id:"id"}})?.event,"path-verified");
assert.equal(caption({...sample,kind:"warning"}),undefined);
assert.equal(caption({...sample,kind:"hold"})?.event,"travel.not-proven");
console.log("All 7 sting bindings, non-certification guards, manifest pairs and captions passed. Duck multiplier",dip);
const path=process.argv[2]??"../b44/proof/prix.json.gz";
const data=readFileSync(path),rec=JSON.parse((path.endsWith(".gz")?gunzipSync(data):data).toString());
const f=survey(!!rec.config.bell);
const race=new Race(rec.config,f);
for(const k of rec.inputs){race.step(k);race.sync()}
assert.equal(race.fingerprint(),rec.final);
const a=[...alternatives(race,rec.inputs)],b=[...alternatives(race,rec.inputs)];
assert.deepEqual(a,b);assert.equal(a.length,race.events.filter(e=>e.use).length);
const chosen=best(a);assert.equal(edit(chosen,race).reduce((s,x)=>s+x.span,0),1200);
console.log("Recomputed twice",a.length,"decisions",a.map(c=>[c.event.use,c.changedWinner,c.shift]));
console.log("Picked",JSON.stringify(chosen));
if(rec.decision)assert.deepEqual(chosen,rec.decision);
