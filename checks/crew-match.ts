import assert from "node:assert/strict";
import {newMatch} from "../spine/match";
import {connect} from "../spine/sync";
import {startingGrid} from "../seats";
import {crewLooks,bindCrew,fitted,lookNotes,receiveLooks} from "../crew-state";
import {DEFAULT_SPEC,chairFit,specHash} from "../avatar/spec";
import measures from "../avatar/assets/crew-measures.json";
import {saveRecord} from "../spine/record";
import {serializeReplay,parseReplay} from "../spine/replay-bounds";
import {checkpoint} from "../spine/history";
async function run(){
 const all=[];
 for(const map of ["works","crossdock"] as const)for(const bodyMode of ["ranked","casual"] as const){
  const picks=map==="works"?["chair","walker"]:["walker","flatbed"];
  const grid=()=>startingGrid(picks,map).crews,crews=grid();
  const spec=fitted({...DEFAULT_SPEC,body:{...DEFAULT_SPEC.body,statureMm:1930,build:4},mobility:map==="works"?{mode:"manual-wheelchair",frame:"red"}:{mode:"walking"}});
  const looks=crewLooks(crews,spec,crews[3]!.id),options={bodyMode,crewLooks:looks,map};
  const current=looks[crews[3]!.id]!,notes=lookNotes(current),receiver=receiveLooks();
  assert(notes.every(n=>n.length<=200));
  for(const n of [...notes].reverse())receiver.receive(crews[3]!.id,n);
  assert.equal(receiver.verified.get(crews[3]!.id),specHash(spec));
  const altered=structuredClone(looks);altered[crews[3]!.id]!.hash="rw1-0000000000000000";
  assert.throws(()=>bindCrew(grid(),bodyMode,altered),/appearance hash/);
  const g=await newMatch(5308,crews,undefined,undefined,options);
  try{
   g.warmup();const c=crews[3]!,r=c.def.layers[0]!.y[1];
   if(bodyMode==="ranked"){
    assert.equal(c.def.cab,map==="works"?1280:1650);
    if(map==="crossdock")assert.equal(r,320);
   }
   if(map==="works")assert.ok(current.spec.body.build<=chairFit(current.spec,measures).buildCap);
   if(map==="crossdock"&&bodyMode==="casual")assert.notEqual(c.def.cab,1650);
   const hub=await connect(g.m.model,crews.map(c=>c.id),looks);
   try{
    await new Promise(r=>setTimeout(r,50));
    for(const [i,received] of hub.confirmedLooks.entries())for(const [j,peer] of crews.entries())if(i!==j)assert.equal(received[peer.id],looks[peer.id]!.hash);
   }finally{hub.close()}
   for(let i=0;i<310;i++)await g.step();
   const raw=serializeReplay(saveRecord(g.m)),record=parseReplay(raw);
   if(record.format==="right-of-way/3")throw Error("Expected v4.");
   const p=await newMatch(record.seed,grid(),undefined,record.worker,record.options);
   try{
    p.warmup();
    for(const frame of record.inputs)await p.step(frame,true);
    assert.deepEqual(checkpoint(p.m),record.final);
    assert.equal(serializeReplay(saveRecord(p.m)),raw);
   }finally{p.close()}
   all.push({map,bodyMode,seat:c.def.type,eyeMm:c.def.cab,walkerRadiusMm:map==="crossdock"?r:undefined,notes:notes.length,
    confirmedPeerCopies:56,tag:current.spec.nameTag,hash:current.hash,checkedTicks:g.m.tick,identicalResave:true});
  }finally{g.close()}
 }
 console.log(JSON.stringify(all,null,2));
}
run().catch(e=>{console.error(e);process.exitCode=1});
