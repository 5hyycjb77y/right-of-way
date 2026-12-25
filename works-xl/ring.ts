// Outer ring. Cardinal footprints and the posed art share the same transform.
// All sheds and structures are off the road, with no entry or race shortcuts.
import type {Machine,Box,Rect} from "./machine";
import {stations} from "./ring-toys";

const ink=0x173443,steel=0x476979,alloy=0xa1bcc3,white=0xfff5d9,red=0xcc5034,teal=0x17848b,gold=0xffb836;
type Facade=(b:Box,accent:number)=>void;
export const ring:Machine[]=[...stations];
/** Each lot's pose, for the models that can stand in for its boxes. */
export const lots:{id:string;kind:Kind;x:number;y:number;quarter:number;paint:number}[]=[];
type Kind="hall"|"cabin"|"farm-silos"|"stand";
function lot(id:string,x:number,y:number,quarter:number,w:number,d:number,paint:number,front:Facade){
 const nx=[1,0,-1,0][quarter],ny=[0,1,0,-1][quarter];
 const dx=quarter%2?d/2:w/2,dy=quarter%2?w/2:d/2,area:Rect=[x-dx,y-dy,x+dx,y+dy];
 lots.push({id,kind:kinds.get(front)!,x,y,quarter,paint});
 ring.push({id,area,solids:[area],build(box){
  box(x,y,.14,dx*2,dy*2,.28,steel);
  front((u,v,z,l,b,h,c,yaw=0,pitch,shape)=>
   box(x+nx*u-ny*v,y+ny*u+nx*v,z,l,b,h,c,yaw+quarter*Math.PI/2,pitch,shape),paint);
 }});
}

const kinds=new Map<Facade,Kind>([[freight,"hall"],[dispatch,"cabin"],[silos,"farm-silos"],[stand,"stand"]]);
function dispatch(b:Box,paint:number){
 b(0,0,3,6,6,5.8,alloy);
 b(0,0,6,7.4,7.4,.85,paint);
 b(0,0,7.85,6.8,6.8,2.9,ink);
 b(0,0,9.6,7.8,7.8,.63,white);
 for(const x of [-3.3,3.3])for(const y of [-3.3,3.3])b(x,y,7.85,.42,.42,3,paint);
 b(0,-3.04,1.66,1.8,.2,3.16,ink);
 b(-2.2,1.3,12.35,.19,.19,5.2,ink);
 b(-1,1.3,14.1,2.6,.16,1.3,paint);
 b(-2.2,1.3,15,.35,.35,.36,gold);
}

function freight(b:Box,paint:number){
 b(0,1,6,54,18,11.6,alloy);
 b(0,1,9,54.2,18.4,1.75,steel);
 b(0,1,11.8,55,19,.65,white);
 b(0,-9.5,7.5,54,4,1.1,paint);
 for(const x of [-20,-10,0,10,20]){
  b(x,-8,3.6,7.4,.55,6.8,ink);
  b(x,-8.3,3.6,6.3,.16,6.7,steel);
  b(x,-8.42,4.73,5.9,.12,.78,alloy);
  b(x-4,-8.5,1,.45,.5,2,gold);
  b(x,1,12.55,5,14,.96,steel,0,.18);
 }
}

function silos(b:Box,paint:number){
 for(const x of [-12,0,12]){
  b(x,0,10.6,10,10,20.6,white,0,0,"cylinder");
  for(const z of [2,16.8,20.6])b(x,0,z,10.14,10.14,z===16.8?2.6:.55,paint,0,0,"cylinder");
  b(x,0,22,3,3,3,steel);
  b(x,-5.3,10.6,.37,.36,20.6,paint);
 }
 b(0,0,23.8,29,2.85,1.3,ink);
 b(0,0,24.85,28,2.4,.87,gold);
}

function stand(b:Box,paint:number){
 for(let j=0;j<6;j++){
  b(0,-6+j*2.6,1+j*.65,70,2.6,2+j*1.3,steel);
  b(0,-6+j*2.6,2.17+j*1.3,70,2.5,.34,j%3?paint:white);
 }
 for(const x of [-34,-17,0,17,34]){
  b(x,8.6,7,.75,.72,14,ink);
  b(x,1,13.6,17,.66,.76,ink,Math.PI/2,-.087);
  b(x,-8.4,14.14,4,.36,.83,white);
 }
 b(0,0,14.3,19.5,71,.62,alloy,Math.PI/2,-.087);
 b(0,-9.65,15.05,71,.58,1.1,paint);
}

// Western freight cut and the three return spurs.
lot("west-berths",-477,34,0,56,24,teal,freight);
lot("high-berths",-461,223,2,56,24,gold,freight);
lot("covered-way",-412,127,1,56,24,red,freight);
lot("dock-control",-164,-43,3,8,8,teal,dispatch);
lot("pit-control",-157.5,210,3,8,8,gold,dispatch);
lot("dig-control",126,194,1,8,8,red,dispatch);

// The north cut and both approaches to pit service.
lot("north-stand",230,373,0,72,20,red,stand);
lot("grid-stand",-26,309,1,72,20,teal,stand);
lot("gallery",232,303,2,56,24,teal,freight);
lot("apron-control",399,291,1,8,8,gold,dispatch);
lot("high-line",375,365,3,36,12,teal,silos);
lot("highway",493,268,0,56,24,red,freight);

// Batch and eastern links.
lot("weigh-house",202,-164,2,8,8,gold,dispatch);
lot("batch-feed",-26,-332,1,36,12,red,silos);
lot("east-berths",458,-112,2,56,24,teal,freight);

// Break up each long horizon of the grand loop.
for(const s of [-1,1]){
 for(const x of [-416,-145,126,461])lot("loop-hall-"+s+"-"+x,x,s*443,s<0?2:0,56,24,x<0?red:teal,freight);
 for(const y of [-304,-154,122,331])lot("loop-farm-"+s+"-"+y,s*621,y,s>0?3:1,36,12,y>0?gold:teal,silos);
}
