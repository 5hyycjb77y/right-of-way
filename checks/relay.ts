import assert from "node:assert/strict";
import {roster} from "../spine/bots";
import {modelPointToPaper} from "../mech/overwatch";
import {garage,walker} from "../garage";
import {chair} from "../chair";
import {newMatch} from "../spine/match";
import {fleet,controls,bed,cab,foot,at,dispatcher} from "../spine/boarding";
import {serializeReplay} from "../spine/replay-bounds";
import {saveRecord} from "../spine/record";
async function run(){
 for(const body of [walker,chair]){
  const crews=roster();
  crews[0].def=body;crews[1].def=chair;crews[2].def=walker;
  const g=await newMatch(5308,crews,undefined,undefined,{map:"works",boarding:true,scriptId:"lift-run"});
  const {m}=g,f=fleet(m)!,c=crews[0];
  try{
   g.warmup();
   for(let tick=0;tick<1230;tick++){
    const rider=crews[body===walker?2:1];
    const command=(buttons:number,action?:any)=>({[rider.id]:{buttons,throttle:0,steer:0,action}});
    await g.step(tick===70?command(8,{elementId:"works-bay"}):tick===80?command(16,{paper:modelPointToPaper(m.model,m.state.plan,{x:0,y:0})}):tick===85?command(1):tick===170?command(8,{elementId:"cab"}):{});
    if(tick===71)assert.equal(f.signals["works-bay"].due,250);
    if(tick===81)assert(m.state.pings.length>0);
    if(tick===86)assert(m.log.some(e=>e.crew===rider.id&&e.shot));
    if(tick===171)assert(f.riding[rider.id]);
    if(tick===251)assert(m.log.some(e=>e.call?.text.includes("Works bay doors requested")));
    if([0,60,90,205,259,275,315,510,1050].includes(tick))console.log(tick,c.def.type,c.pose.x,c.v,c.carrying,Object.keys(f.riding));
   }
   console.log(m.log.filter(e=>e.crew&&e.call).slice(0,28).map(e=>[e.tick,e.crew,e.call!.text]));
   console.log(m.scores,serializeReplay(saveRecord(m)).length);
   assert.equal(m.scores[0],1);assert(foot(c));assert.equal(c.def.type,body.type);
   assert.equal(m.log.filter(e=>e.call?.text.startsWith("Riding")).length,2);
   assert.equal(m.log.filter(e=>e.call?.text.startsWith("Left the flatbed")).length,2);
   const rig=f.parked.find(r=>r.id==="pool-0")!;
   const ops=dispatcher(m,g.obstaclesFor,()=>{});
   c.pose=cab(rig);ops.use(c);m.tick+=60;ops.advance();
   assert(!foot(c));crews[2].pose=cab(c);ops.use(c);assert(!foot(c));
   crews[2].pose=at(0,0);ops.use(c);assert(foot(c));
   m.tick=f.signals["works-bay"].ready;
   c.pose=f.stations[0];for(const id of controls){ops.request(c,id);assert.equal(f.signals[id].due,m.tick+180)}
   for(const item of f.cargo.slice(0,2)){
    delete item.owner;delete item.done;
    c.pose={...item.pose};ops.items();assert.equal(item.owner,c.id);
    c.pose={...f.stations[0]};ops.items();assert.equal(item.done,true);
   }
   for(const rigDef of garage){
    rig.def=rigDef;rig.mast=rigDef.mast?.loweredTop??0;
    c.pose=cab(rig);const start=m.tick;ops.use(c);
    assert.equal(f.boarding[c.id].end-start,60);
    m.tick+=59;ops.advance();assert(foot(c));m.tick++;ops.advance();
    assert.equal(c.def.type,rigDef.type);ops.use(c);assert.equal(c.def.type,body.type);
    // Dismount creates a new parked snapshot.
    Object.assign(rig,f.parked.find(r=>r.id===rig.id)!);
    f.parked[f.parked.findIndex(r=>r.id===rig.id)]=rig;
   }
   console.log("All five garage cabs, key, survey mark, passenger laser, ping, bay dispatch and moving exit refusal passed");
   console.log(body.type,"relay, passenger pair, held exit, clear retry and H/X/O passed");
  }finally{g.close()}
 }
}
run().catch(e=>{console.error(e);process.exitCode=1});
