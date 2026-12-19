import silo from "./silo.json";
import deck from "./deck.json";
import portal from "./portal.json";
import {clamp} from "../numeric";
import type {Bay} from "../shed";
import type {Obstacle} from "../stack";
import {readPose} from "./codec";
import type {Baked} from "./generate";
import type {BuildingId} from "./layouts";

export type {BuildingId} from "./layouts";
const catalogue:Record<BuildingId,Baked>={silo,deck,portal};
const absent=(b:Bay,part:number)=>!!(b.removed&(1<<part));
const bayX=(i:number)=>6+i*5;

// The array is the entire replay state, just as in shed(seed). JSON snapshots
// omit its methods and static assets. Decode clips lazily on the viewer only.
export function building(id:BuildingId,seed:number){
 if(!Object.hasOwn(catalogue,id)||!Number.isInteger(seed)||seed<0||seed>0xffffffff)
  throw RangeError("Unknown building or invalid seed");
 const {pieces,frames,count,clips,spans,boxesAtRest}=catalogue[id];
 const views:DataView[]=[];
 function pose(variant:number,age:number,part:number){
  const view=views[variant]??=new DataView(Uint8Array.from(atob(clips[variant]),c=>c.charCodeAt(0)).buffer);
  return readPose(view,(Math.floor(clamp(age/2,0,frames-1))*count+part)*10);
 }
 const bays:Bay[]=spans.map((s,i)=>({
  id:i,tied:s.tie>=0,removed:0,start:-1,settled:false,owner:-1,
  variant:s.variants[((seed+Math.imul(i,0x9e3779b9))>>>0)%s.variants.length],overload:0
 }));
 function remove(i:number,part:number,owner:number){
  const b=bays[i];
  if(!b||!Number.isInteger(part)||part<1||part>=count||b.start>=0||absent(b,part))return false;
  const s=spans[i];
  // On the gable end, losing a leg while the roof is still fixed reverses
  // the hinge. Remember the order even if both cuts share a simulation tick.
  if(s.outward.length&&part<=4&&!absent(b,8)&&!s.outward.includes(b.variant))
   b.variant=s.outward[s.variants.indexOf(b.variant)];
  b.removed|=1<<part;b.owner=owner;
  return true;
 }
 const reached=new Uint8Array(pieces.length);
 function supports(){
  // The bake requires every local support to precede its dependent. One
  // ascending pass therefore resolves all foundation paths without a queue.
  for(let j=0;j<pieces.length;j++){
   const p=pieces[j],b=bays[p.bay];
   reached[j]=0;
   if(b.start>=0||absent(b,p.part))continue;
   if(!p.part)reached[j]=1;
   for(const k of p.rests)if(reached[k]){reached[j]=1;break}
  }
  return bays.map(b=>{
   const s=spans[b.id],first=b.id*count;
   let connected=true,legs=0,braces=0,anchors=0,load=b.overload;
   for(let j=first+1;j<first+count;j++){
    const p=pieces[j];
    if(absent(b,p.part))continue;
    load+=p.mass;
    if(!reached[j])connected=false;
    else if(p.kind==="column")legs++;
    else if(p.kind==="brace")braces++;
    else if(p.kind==="anchor")anchors++;
   }
   // Arcade capacities, expressed in kg of supported mass. Deck transfer
   // girders need a live bearing at each end and an anchored neighbour.
   const tie=b.tied&&s.tie>=0&&reached[first+7]&&reached[s.tie*count+18]&&reached[s.tie*count+8];
   const braced=id!=="silo"||braces===2;
   const percent=legs*28+(tie?28:0)-(braced?0:20)-(2-anchors)*16;
   const capacity=Math.floor(s.mass*Math.max(0,percent)/100);
   return {connected,capacity,load};
  });
 }
 function fail(tick:number){
  let dirty=false;
  for(const b of bays){
   if(b.start<0)continue;
   const age=tick-b.start,s=spans[b.id],next=bays[s.next];
   // Each span has at most one incoming impact. An expansion joint has none.
   if(age===28&&next&&next.start<0&&!next.overload){
    next.overload=Math.ceil(s.mass/5);next.owner=b.owner;
   }
   if(!b.settled&&age>=2*(frames-1)){b.settled=true;dirty=true}
  }
  const paths=supports();
  for(const b of bays){
   const p=paths[b.id];
   if(b.start<0&&(!p.connected||p.load>p.capacity))b.start=tick;
  }
  return dirty;
 }
 function bayBox(i:number):Obstacle{
  return {id:3+i,...spans[i].standing,yaw:0};
 }
 function rubble(){
  const result:Obstacle[]=[];
  for(const b of bays){
   if(!b.settled){result.push(bayBox(b.id));continue}
   for(let j=1;j<count;j++)if(!absent(b,j)){
    const p=boxesAtRest[b.variant][j];
    result.push({id:3+bays.length+b.id*count+j,x:bayX(b.id)+p.x,z:p.z-7,l:p.l,w:p.w,yaw:0});
   }
  }
  return result;
 }
 return Object.assign(bays,{pieces,count,frames,clips,pose,remove,supports,fail,bayBox,rubble,bayX});
}
