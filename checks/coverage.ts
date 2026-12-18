import assert from "node:assert/strict";
import {siteOf} from "../../../moves-answer/packages/bim-kernel/src/index";
import {newMatch,idle} from "../spine/match";
import {roster} from "../spine/bots";
import {garage} from "../garage";
import {shoot} from "../spine/referee";
import {bayDoor,doorLocalScene} from "../mech/door";
import {fourLeafBay} from "../mech/bay";
import {BAY_LEAF_MM} from "../mech/safety";
import {capture} from "../mech/beacon";
import {Button} from "../spine/contract";
async function run(){
 const list=roster(),g=await newMatch(5308,[list[0],list[4]].map(c=>({...c,human:true}))),m=g.m,[a,b]=m.crews;
 try{
 const decals=siteOf(m.model).visualContext?.decals??[];
 assert(!m.model.elements["yard-release-paving"]);assert(decals.length>0);
 console.log("Paint records",decals.length,"without RF3 paving.");
 a.pose={...a.pose,x:-33000,y:-10500,h:0};b.pose={...b.pose,x:-13700,y:-10500,h:180};
 for(const def of garage){
   b.def=def;b.mast=def.mast?.loweredTop??0;b.holdUntil=0;
   const shot=shoot(m,a,{...idle,buttons:Button.Laser,aimPitch:Math.atan2(1450-a.def.cab,19500)*180/Math.PI},g.mechanics);
   assert(shot.tagged&&shot.hit===b.id,def.type);console.log(def.type,"tagged at T",shot.transmission);
 }
 a.pose={...a.pose,x:-4000,y:-4000,h:0};b.pose={...b.pose,x:4000,y:-4000,h:180};b.def=a.def;b.mast=0;b.holdUntil=0;
 const seed=m.rng;capture(m);m.tick=42;capture(m);
 assert(m.state.beacon.carrier&&m.rng!==seed);console.log("Seeded contest resolved",m.state.beacon.carrier);
 const {rigs}=fourLeafBay({id:"bay-w-south",levelId:"yard",originMm:[-16000,-6000],leafMm:BAY_LEAF_MM});
 const modelWithTypical={...m.model,elements:{...m.model.elements,fixture:{id:"fixture",kind:"typical_group"}}} as any;
 assert.equal(doorLocalScene(modelWithTypical,rigs[0]),modelWithTypical);
 const local=doorLocalScene(m.model,rigs[0]);assert(Object.keys(local.elements).some(id=>id.includes("jamb-")));
 console.log("Local bay kept the flanking jamb. Typical-group guard returns the entire model.");
 const mech=bayDoor({rigs});m.mech.clear();
 for(const r of rigs)r.target=88;
 const advance=()=>{const logs=mech.preStep!(m);m.tick++;return logs};
 for(let i=0;i<180;i++)advance();
 assert(rigs.every(r=>r.angle===88));
 a.pose={...a.pose,x:-16000,y:-10800,h:90};b.pose={...b.pose,x:33000,y:-10000,h:180};
 for(const state of m.mech.values())state.target=0;
 let hit=false,contactMs=0;
 for(let i=0;i<180&&!hit;i++){
   const t=performance.now(),events=advance();contactMs=performance.now()-t;
   hit=events.some(e=>e.call?.basis==="certified"&&e.call.text.includes("door stopped"));
 }
 assert(hit,"raw reversing-edge contact witness required");
 const r=rigs.find(r=>r.stoppedBy)!,angle=r.angle,costs=[];
 for(let i=0;i<30;i++){b.pose.x-=50;const t=performance.now();advance();costs.push(performance.now()-t);assert.equal(r.angle,angle)}
 costs.sort((x,y)=>x-y);
 console.log("Raw edge witness before safety policy",angle,"degrees. Contact ms",contactMs,"held with far motion ms",costs[15],costs[28],costs[29]);
 }finally{g.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
