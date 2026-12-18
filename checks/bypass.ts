import assert from "node:assert/strict";
import {checkSweptPath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {newMatch} from "../spine/match";
import {garage,walker} from "../garage";
import {MACHINE_SPECS,toVehicle} from "../machines/spec";
import {obstaclesFromModel} from "../world";
import {DIG_SITE} from "../dig/site";
import {gradeBite,previewGrade,pitBarricades} from "../mech/dig";
import {DIG_BUCKET} from "../dig/site";

async function run(){
 const g=await newMatch();
 try{
  const {bypass,pad,depthMm,levelId}=DIG_SITE;
  const cut=previewGrade(g.m.model,gradeBite(levelId,DIG_BUCKET.x,DIG_BUCKET.y,DIG_BUCKET.length,DIG_BUCKET.width,depthMm)).candidate;
  const rims=pitBarricades(cut);
  assert.ok(rims.length);
  const obs=[...obstaclesFromModel(cut),...rims,...g.mechanics[0].obstaclesFor!(g.m,g.m.crews[0])];
  const test=(y:number,raised=false)=>[...garage,walker].map(stock=>{
   const vehicle=raised&&stock.type==="reach"?{...stock,...toVehicle(MACHINE_SPECS.reach!,{mast:"raised"})}:stock;
   const verdict=checkSweptPath({vehicle,start:{x:bypass.x[0],y,headingDeg:0},
     segments:[{kind:"straight",length:bypass.x[1]-bypass.x[0]}],obstacles:obs});
   const gap=verdict.clearance.reduce<any>((a,b)=>!a||b.lower<a.lower?b:a,undefined);
   return {machine:vehicle.type,state:verdict.state,margin:gap?.lower,against:verdict.firstContact?.obstacle??gap?.obstacle};
  });
  if(process.argv.includes("--survey")){
   for(let y=-13000;y<=-10000;y+=100){
    const measurements=test(y),least=measurements.sort((a,b)=>a.margin-b.margin)[0];
    console.log(y,measurements.every(m=>m.state==="clear"&&m.margin>=60),least.machine,least.margin,least.against);
   }
  }
  // Keep the old stowed route as a negative control. The 6.1 m head
  // meets the post at 4.11 m. Audit the same full path at the high stop.
  const stowed=test(bypass.y),blocked=stowed.filter(r=>r.state!=="clear"||r.margin<60);
  assert.deepEqual(blocked.map(r=>r.machine),["reach"]);
  assert.equal(blocked[0].state,"blocked");
  assert.match(blocked[0].against,/^wl-/);
  const routes=test(bypass.y,true);
  console.log(JSON.stringify({bypass,exclusion:"entire soft pad",stowed,reachConfiguration:"raised at entry",routes}));
  assert.equal(routes.length,6);
  assert.ok(Math.abs(pad.y-bypass.y)>pad.halfY+bypass.widthMm/2,"bypass overlaps a diggable area");
  assert.ok(routes.every(r=>r.state==="clear"&&r.margin>=60),"Detour must clear the dug world with the play margin");
 }finally{g.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
