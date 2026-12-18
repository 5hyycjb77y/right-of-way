import assert from "node:assert/strict";
import {buildWorks} from "../works/world";
import {seedWorksToys} from "../works/toys";
import {modelObstacleSnapshot} from "../works/drive";
import {modelSha} from "../spine/history";
import site from "../works/works-map.v3.json";
import {createOverwatch,rebuildOverwatch,modelPointToPaper,paperPointToModel,queuePaperClick} from "../mech/overwatch";
import {connect} from "../spine/sync";
async function main(){
 for(const options of [{originalYard:true},{compactYard:true},{}]){
  const model=buildWorks(options).model;
  console.log(options,Object.keys(model.elements).length,modelObstacleSnapshot(model).obstacles.length,modelSha(model));
  if(!Object.keys(options).length){
   assert.equal(Object.keys(model.elements).length,729);
   const seeded=seedWorksToys(model);
   console.log("installed",Object.keys(seeded.elements).length,modelSha(seeded));
   const h=await connect(seeded,["amber-1","teal-1"]);
   try{
    const map=createOverwatch(seeded);
    const result=await h.apply(map.commands);
    const svg=rebuildOverwatch(map.state,result.model,0,true);
    assert(svg.includes("<svg"));assert(!svg.includes("NaN"));
    const marks=[...Object.values(site.gatesM),...site.laydowns.map(d=>[(d.rectM[0]+d.rectM[2])/2,(d.rectM[1]+d.rectM[3])/2])];
    for(const [x,y] of marks){
     const point={x:x*1000,y:y*1000},paper=modelPointToPaper(result.model,map.state,point);
     const back=paperPointToModel(result.model,map.state,paper);
     assert(Math.hypot(point.x-back.x,point.y-back.y)<1e-6);
     assert(queuePaperClick(result.model,map.state,"amber-1",paper));
    }
    console.log(marks.length,"gate and laydown map round trips",svg.length,"SVG characters");
    console.log("Hub joined, Overwatch installed",result.seq,modelSha(result.model));
   }finally{h.close()}
  }
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
