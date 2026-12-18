/** Native archived wall-overlap replay. No physical lift angle inferred. */
import {Race} from "../prix/race";
import {survey} from "../prix/course";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {rules} from "../items/rules";
const [file]=process.argv.slice(2);
const archived=JSON.parse(gunzipSync(readFileSync(file)).toString()).filter((x:any)=>x.classification!=="agrees-scoped");
assert.equal(archived.length,35);
const fits=[survey(false),survey(true)],records=[];
for(const seed of [...new Set<number>(archived.map((x:any)=>x.seed))]){
 const actions=archived.filter((x:any)=>x.seed===seed);
 const replay=new Race({seed,items:true,bell:!!(seed%2),human:false,pick:"flatbed",round:1},fits[seed%2],"","archive-items1");
 const seen=new Set<string>(),closed=new Map<string,number[]>();
 const max=Math.max(...actions.map((x:any)=>x.tick))+rules.foam.life;
 while(!replay.done&&replay.tick<max){
  const t=replay.tick,shut=replay.shut(0),prior=replay.events.length;
  replay.step();
  for(const x of actions){
   if(x.tick===t){
    assert(replay.events.slice(prior).some(e=>e.kind==="wall"&&e.use===x.use),x.use);
    seen.add(x.use);
   }
   if(replay.items!.walls.some((w:any)=>w.id===x.use)&&shut){
    if(!closed.has(x.use))closed.set(x.use,[]);
    closed.get(x.use)!.push(t);
   }
  }
 }
 assert.equal(seen.size,actions.length);
 for(const x of actions){
  const run=closed.get(x.use)??[];
  records.push({seed,tick:x.tick,use:x.use,wallOnDeck:x.bridge.wallRectangleIntersectsDeck,closedTicksWhileWallLive:run.length,firstClosedWhileLive:run[0]??null});
 }
}
console.log(JSON.stringify({replayed:records.length,closedOverlap:records.filter(x=>x.closedTicksWhileWallLive),records},null,2))
