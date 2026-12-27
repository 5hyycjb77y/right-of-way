// Free-drive metres (east, north, up). Only a rider on a route can use its elevated
// supports. The ground rules and every machine's collision footprint stay untouched.
import {lots} from "../works-xl/ring";
import {yard} from "./site";
import type {Foot} from "./footing";

export const kit={
 "hoist-car":{size:[1.8,2.4,2.6],clear:[1.5,2],gateA:2,gateB:2,floor:.15},
 "hoist-mast":{size:[.8,.8,1.5]},
 ladder:{size:[.8,.9,3],pitch:.3},
 "rest-deck":{size:[2.4,1.8,1.3],floor:.15,hole:.8,rail:1.25,gap:.9},
 wing:{size:[4.2,1.8,3.2],bar:2.1},
} as const;
export const hoist={x:-217.25,y:156.9,mastX:-218.6,height:57,pit:.15};
export type Deck=Foot & {width:number;depth:number;yaw:number;hole?:number};
export type Point=Foot & {distance:number;deck?:Deck};
export type Route={
 id:string;kind:"ladder"|"stairs"|"hoist";foot:Point;top:Point;
 path:readonly Point[];rungs:readonly Foot[];decks:readonly Deck[];
};
type XYZ=[number,number,number];
const {cos,sin,PI,abs,hypot}=Math;
export function onDeck(d:Deck,p:Foot,margin=.24){
 const dx=p.x-d.x,dy=p.y-d.y,c=cos(d.yaw),s=sin(d.yaw),u=c*dx+s*dy,v=c*dy-s*dx;
 return abs(p.z-d.z)<1e-6&&abs(u)+margin<=d.width/2&&abs(v)+margin<=d.depth/2&&
  (!d.hole||u+margin<=d.width/2-d.hole||v+margin<=d.depth/2-d.hole);
}

function make(id:string,kind:Route["kind"],x:number,y:number,yaw=0){
 const path:Point[]=[],decks:Deck[]=[],rungs:Foot[]=[],c=cos(yaw),s=sin(yaw);
 const at=([u,v,z]:XYZ)=>({x:x+c*u-s*v,y:y+c*v+s*u,z});
 function add(p:Foot,deck?:Deck){
  const old=path.at(-1),distance=old?old.distance+hypot(p.x-old.x,p.y-old.y,p.z-old.z):0;
  path.push({...p,distance,...deck&&{deck}});
  if(deck)decks.push(deck);
 }
 const via=(...p:XYZ)=>add(at(p));
 function stand(p:XYZ,width:number,depth:number){
  add(at(p),{...at(p),width,depth,yaw});
 }
 function rise(z:number){
  const p=path.at(-1)!;
  // The old mesh simplifies some rungs. The gameplay ladder is pitched at 300 mm.
  for(let i=1;p.z+i*kit.ladder.pitch<=z+1e-8;i++)rungs.push({x:p.x,y:p.y,z:p.z+i*kit.ladder.pitch});
  add({x:p.x,y:p.y,z});
 }
 function stepOff(turn:number){
  // Put the back-right opening over the last rung. Feet rest in the solid middle.
  const a=yaw+turn,p=path.at(-1)!,{size:[w,d],hole}=kit["rest-deck"];
  const u=(w-hole)/2,v=(d-hole)/2;
  const center={x:p.x-u*cos(a)+v*sin(a),y:p.y-v*cos(a)-u*sin(a),z:p.z};
  add(center,{...center,width:w,depth:d,yaw:a,hole});
 }
 function finish():Route{return {id,kind,foot:path[0],top:path.at(-1)!,path,rungs,decks}}
 return {via,rise,stand,stepOff,finish};
}

function crane(){
 const b=make("T07","ladder",-224,160);
 // Near crane.glb, node mast. The three short steps sit left of the ladder.
 b.via(-2.15,-5.9,0);
 b.via(-2.15,-5.31,.24);b.via(-2.15,-5.13,.48);b.via(-2.15,-4.95,.72);
 b.via(-2.15,-4.6,.9);b.via(-2.15,-1.455,1.05);b.via(0,-1.455,1.05);
 for(let i=0;i<7;i++){
  const z=8.125+7.125*i;
  b.rise(z);
  b.stand([0,i===6?-.115:i%2?-.405:.405,z],3.2,i===6?4.33:3.29);
  b.via(0,i===6?-2.555:i%2?-1.455:1.445,z);
 }
 b.rise(56.55);b.via(.85,-2.865,56.55);b.rise(57);
 b.stepOff(0);
 return b.finish();
}
function lift(){
 const b=make("T07-hoist","hoist",hoist.x,hoist.y);
 b.via(0,-2,0);b.via(0,0,0);b.via(0,0,hoist.height);
 // A solid landing at gate B. No ladder opening on the wheelchair route.
 b.stand([0,2.1,hoist.height],2.4,1.8);
 return b.finish();
}
function localRoutes(){
 const routes:Route[]=[crane(),lift()];
 const solids=(id:string)=>yard.machines.find(m=>m.id===id)!.solids!;
 for(const {id,kind,quarter} of lots){
  if(kind!=="cabin"&&kind!=="farm-silos")continue;
  // Use the free-drive footprint, including the farm moved south for the bowl.
  const [l,b,r,t]=solids(id)[0];
  const a=make(id,kind==="cabin"?"stairs":"ladder",(l+r)/2,(b+t)/2,quarter*PI/2);
  if(kind==="cabin"){
   // Two ten-tread runs at right angles, a corner landing and the outside gallery.
   a.via(-2.3,4.7,0);a.via(-2.3,3.5,.09);
   for(let i=0;i<10;i++)a.via(-1.402+i*.4482,3.49,.3425+i*.2518);
   a.stand([3.46,3.46,2.88],.92,.92);
   for(let i=0;i<10;i++)a.via(3.49,2.659-i*.4209,3.1265+i*.2674);
   a.stand([3.49,-2,5.86],.74,1.5);
  }else{
   // There is one caged ladder at the west end of each three-silo group.
   a.via(-18.8,-4.1,0);a.via(-16.466,-2.791,.08);a.rise(20.6);a.stepOff(0);
  }
  routes.push(a.finish());
 }
 solids("batch-silos").forEach(([l,b,r,t],i)=>{
  const a=make("batch-silos-"+(i+1),"ladder",(l+r)/2,(b+t)/2);
  const sign=i===2?1:-1;
  a.via(sign*5,-5,0);a.via(sign*3.074,-3.074,0);
  a.rise([27.06,23.06,19.06][i]);a.stepOff(sign===1?PI/2:0);
  routes.push(a.finish());
 });
 return routes;
}
export const routes:readonly Route[]=localRoutes();

// T07 changes sides at the rest decks. Derive both the steel and the
// rider's datum from each vertical leg, including the short final step.
const tower=routes.find(r=>r.id==="T07")!;
export const flights=tower.path.flatMap((a,i)=>{
 const b=tower.path[i+1];
 if(!b||a.x!==b.x||a.y!==b.y||b.z<=a.z)return [];
 const sign=tower.path[i+2]?.x>a.x?-1:1;
 const pitch=kit.ladder.pitch,reach=.43;
 return [{a,b,sign,reach,pitch,count:Math.ceil((b.z-a.z)/pitch)+6}];
});
export function onFlight(p:Foot){
 return flights.find(({a,b})=>p.x===a.x&&p.y===a.y&&p.z>=a.z&&p.z<=b.z);
}
