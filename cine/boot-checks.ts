import {spatialOcclusionOf,type ModelState} from "../../../moves-answer/packages/bim-kernel/src/index";
import {withModelPacks} from "../../../moves-answer/packages/bim-kernel/src/packs";
import {snapshot} from "../works/mech/toys/parts";
import {createOverwatch,rebuildOverwatch} from "../mech/overwatch";
import {fourLeafBay} from "../works/mech/toys/bay";
import {bayDoor,posedDoorLeaves} from "../works/mech/door";
import {worksSite} from "../works-site";
import {ensureWorksSite} from "../web/works-site-init";
import {buildWorld} from "../world";
import type {Match} from "../works/spine/contract";
import light from "../results/night/light.json";

export type Line={id:string,fnName:string,ms:number,ok:boolean,basis:string,value:string};
const shots=[[-260,10,-186,10,1.5],[-186,10,190,10,2],[-28,-90,-28,80,1.6],
 [-204,-180,-204,-148,1.4],[-284,165,-284,176,1.28],[-284,165,-284,176,4.5],
 [190,10,245,10,1.5],[243,8,243,31,2.52],[222,-155,222,-105,2.4],[215,150,215,192,1.5]];
function inspectBay(model:ModelState){
 const {rigs}=fourLeafBay({id:"works-as6-freestanding-bay",levelId:"works-yard",originMm:[-284000,193000],heightMm:4267.2});
 const scratch={model,crews:[],mech:new Map(),tick:0} as unknown as Match;
 const door=bayDoor({rigs,stepDegrees:2,prewarmSteps:true});
 door.onModelChange!(scratch);
 return {rigs,door,scratch};
}
export async function bootChecks(works:boolean,emit:(line:Line)=>void){
 let start=performance.now();
 function line(id:string,fnName:string,ok:boolean,value:string,basis="model"){
  emit({id,fnName,ok,value,basis,ms:performance.now()-start});start=performance.now();
 }
 if(works)await ensureWorksSite({priority:"high"});
 const model=works?worksSite().model:buildWorld();
 const elements=Object.values(model.elements);
 const count=(kind:string)=>elements.filter(e=>e.kind===kind).length;
 line("MODEL",works?"worksSite":"buildWorld",!!elements.length,elements.length+" elements · "+count("wall")+" walls · "+count("slab")+" slabs · "+count("civil.grading_surface")+" TIN");
 return withModelPacks(model.modelId,()=>{
  const {commands,state}=createOverwatch(model);
  const sheet=snapshot(model,commands),svg=rebuildOverwatch(state,sheet,0,true);
  const bytes=new TextEncoder().encode(svg).length;
  const info=sheet.elements[state.sheetId],vp=sheet.elements[state.viewportId];
  line("SHEET","rebuildOverwatch",svg.includes("<svg")&&!svg.includes("NaN"),
   ("number" in info?info.number:state.sheetId)+" · 1:"+("scale" in vp?vp.scale:"?")+" · "+bytes+" B");
  const bay=works?inspectBay(model):undefined;
  if(bay){
   const leaves=bay.rigs.flatMap(posedDoorLeaves);
   line("BAY","bayDoor",leaves.length===4&&bay.rigs.every(r=>!r.problem&&r.angle===0),leaves.length+" leaves · "+bay.rigs[0].angle.toFixed(1)+"°");
   const index=spatialOcclusionOf(model);
   const n=shots.filter(([x,y,u,v,z])=>Number.isFinite(index.rayTransmittance(x*1000,y*1000,z*1000,u*1000,v*1000,z*1000))).length;
   line("SIGHT","rayTransmittance",n===shots.length,n+"/"+shots.length+" sight probes resolved","sampled");
   const lm=light.derived.singleTowerUsableLm;
   line("LIGHTS","light.json",light.towers.every(t=>t.enabled)&&lm>0,light.towers.length+" towers · "+lm.toLocaleString("en-US")+" lm each · game rule","game-rule");
  }
  return {model,sheet,svg,state,bay,bytes};
 });
}
export type Boot=Awaited<ReturnType<typeof bootChecks>>;
