import {prepare,site,bound} from "../toys/plant";
import {Seat,valid} from "../toys/seat";
import {second} from "../toys/second";
import {restore,save} from "../toys/timeline";
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
async function main(){
 for(const n of [2,8]){
  const s=await site(n),shadow=await site(n),b=new Seat(s.m),receipts:any[]=[];
  const post=async(o:any)=>{
   const p=await prepare(shadow,bound(shadow.m,o));
   console.log(n,o.id,p.frames.length,p.duration,p.frames.at(-1)?.panel,valid(p));
   assert(valid(p));if(p.evidence.length)receipts.push({id:o.id,witness:p.witness,proof:p.evidence});
   return p;
  };
  if(process.argv[2]){
   const tape=JSON.parse(readFileSync("proof/second-"+n+".json","utf8")).tape;
   await restore(b,5308,tape,post,async()=>{throw Error("unexpected reset")});
   assert.deepEqual(save(b,5308),tape);console.log("Chrome replay matched",n,b.stamp,b.tick);
  }else for(const id of second){
   assert(b.request(id));const o=b.pending[0],p=await post(o);
   assert(b.receive(o.n,p));if(id==="T07"){while(b.tick<360)b.step();assert(!b.active);b.control("reserve")}
   for(let i=0;i<3000&&b.done.at(-1)?.id!==id;i++)b.step();assert.equal(b.done.at(-1)?.id,id);
  }
  assert.deepEqual(Object.keys(b.receipts).sort(),["T07","T11"]);assert(!b.heldLocks.size);
  writeFileSync("proof/receipts-"+n+".json",JSON.stringify(receipts));s.game.close();shadow.game.close();
 }
}
main().catch(e=>{console.error(e);process.exit(1)});
