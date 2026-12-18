// A stopped platform and the top of the modeled loft are walkable supports.
// With both gates closed a fully boarded avatar is part of the moving load.
// Every other crew remains a held body in the original ToyRig check.
import {withModelPacks} from "../../../moves-answer/packages/bim-kernel/src/packs";
import type {ModelState} from "../../../moves-answer/packages/bim-kernel/src/index";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {ToyRig} from "../works/mech/toys/rig";
import {readBox} from "../works/mech/toys/solids";
import {localScene} from "../works/mech/toys/parts";
import type {ScissorLift} from "../works/mech/toys/scissor";
import type {Match,CrewState} from "../spine/contract";

const id="d10-scissor-platform",loft="shed-loft",top=3200;
const foot=(c:CrewState)=>c.def.type==="walker"||c.def.type==="chair";

export function platformAccess(m:Match,lift:ScissorLift){
 const deck=readBox(m.model,id),[x,y]=deck.centre,[w,d]=deck.size;
 const left=x-w/2,right=x+w/2,low=y-d/2,high=y+d/2;
 const floor=m.model.elements[loft];
 if(floor?.kind!=="slab"||floor.placement?.kind!=="area")throw Error("Missing Shed landing");
 const outline=floor.placement.outline;
 const west=Math.min(...outline.map(p=>p.x)),east=Math.max(...outline.map(p=>p.x));
 const south=Math.min(...outline.map(p=>p.y)),north=Math.max(...outline.map(p=>p.y));
 function fits(c:CrewState){
  if(!foot(c)||Math.abs(c.pose.z-lift.heightMm())>1e-6)return false;
  const a=c.pose.h*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a);
  for(const layer of c.def.layers)for(const u of layer.x)for(const v of layer.y){
   const X=c.pose.x+u*cos-v*sin,Y=c.pose.y+u*sin+v*cos;
   if(X<left||X>right||Y<low||Y>high||layer.z[0]<0)return false;
  }
  return true;
 }
 function barrier(name:string,x0:number,x1:number,y0:number,y1:number):PathObstacle{
  return {id:"works-access/"+name,kind:"box",x:[x0,x1],y:[y0,y1],z:[-50,top+2000],grade:"outer"};
 }
 const sides=[barrier("left",left-10,left,low,high),barrier("right",right,right+10,low,high)];
 const upper=[barrier("back",left,right,low-10,low),barrier("west",west-10,west,south,north),
  barrier("east",east,east+10,south,north),barrier("north",west,east,north,north+10),
  barrier("lip-west",west,left,south-10,south),barrier("lip-east",right,east,south-10,south)];
 const lower=barrier("end",left,right,high,high+10),shaft=barrier("closed-shaft",left,right,low,high);
 function obstacles(c:CrewState,all:PathObstacle[]){
  if(!foot(c))return all;
  const upperStop=c.pose.level==="works-shed-mezz";
  if(!upperStop&&(Math.abs(c.pose.x-x)>4500||Math.abs(c.pose.y-y)>5000))return all;
  const available=c.pose.z===lift.heightMm()&&m.mech.get(id)?.target===c.pose.z;
  const out=all.filter(o=>!(available&&o.id===id)&&!(upperStop&&(o.id===loft||o.id.startsWith(loft+"#"))));
  out.push(...sides,...(upperStop?upper:[lower]));
  if(!available)out.push(shaft);
  return out;
 }
 // Conservative single rigid prism contains the whole deck plus ALL layers
 // of its passengers. Expand the source proof window for standing headroom.
 function loaded(height:number):ModelState{
  const scene=localScene(m.model,[x-1000,y-1750,-500],[x+1000,y+1750,top+height+100],
   [id,"d10-scissor-gate-yard","d10-scissor-gate-mezz"]);
  const p=scene.elements[id];
  if(p?.kind!=="part")throw Error("Missing lift");
  const t=scene.elements[p.typeId];
  if(t?.kind!=="part_type")throw Error("Missing lift type");
  const shape=t.definition.geometry[0];
  if(shape?.kind!=="box"||t.definition.geometry.length!==1)throw Error("Unsupported lift");
  return {...scene,elements:{...scene.elements,[p.typeId]:{...t,definition:{...t.definition,
   geometry:[{...shape,center:[0,0,height/2],size:[w,d,deck.size[2]+height]}]}}}};
 }
 class OccupiedLift extends ToyRig{
  override advance(host:Parameters<ToyRig["advance"]>[0]){
   return withModelPacks(host.model.modelId,()=>{
    const riders=m.crews.filter(fits);
    if(!riders.length)return super.advance(host);
    const height=Math.max(...riders.flatMap(c=>c.def.layers.map(l=>l.z[1])));
    const payload=loaded(height);
    const driver=this.driver;
    const rig=new ToyRig({...driver,step:(live,ctx)=>driver.step(live,{
     check:(_scene,move,links)=>ctx.check(payload,move,links)})});
    const prior=lift.heightMm();
    const entries=rig.advance({...host,crews:host.crews.filter(c=>!riders.some(r=>r.id===c.id))});
    const z=lift.heightMm();
    for(const c of riders){
     c.v=0;
     c.pose.z=z;
     c.pose.level=z===0?"works-yard":z===top?"works-shed-mezz":"works-lift";
     if(prior!==z&&(prior===0||prior===top))m.log.push({tick:m.tick,crew:c.id,
      call:{basis:"game-rule",text:"Boarded lift · moving with the checked deck and passenger envelope"}});
    }
    return entries;
   });
  }
 }
 return {rig:new OccupiedLift(lift.rig.driver),obstacles,
  locked:(c:CrewState)=>foot(c)&&m.mech.get(id)?.target!==lift.heightMm()&&fits(c)};
}
