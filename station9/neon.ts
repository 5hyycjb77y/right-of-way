import {refineScenery} from "../spatial";
import {fit,section} from "./section-fit";
import {benchHit,frame,grand,steps} from "./yard-frame";
// One layout for Works XL free drive. Dimensions in east, north, up metres.
// Quarter turns only, so even the open frames have exact axis-aligned stops.
import {bindLoose,type Loose,type KnockPose} from "./neon-knock";
import {X,grade,invert} from "./creek-grade";
export const impactYards=[[-414,32,"slab"],[286,-169,"gravel"],[-360,-187,"gravel-2"]] as const;
export const bridgeY=181;
export function dressing(creek:boolean){
 type Piece=Loose & {art:string;x:number;y:number;z:number;turn:number;stretch:number;pose?:()=>KnockPose};
 const pieces:Piece[]=[];
 const loose=new Map<number,Piece>();
 const boxes:{id:string;x:number;y:number;w:number;d:number;lo:number;hi:number}[]=[];
 function place(art:string,x:number,y:number,z=0,turn=0,stretch=1){
  const piece={art,x,y,z,turn,stretch};pieces.push(piece);
  if(/^(scaffold|barrel|pallet-load)$/.test(art))loose.set(boxes.length,piece);
  const c=Math.round(Math.cos(turn*Math.PI/2)),s=Math.round(Math.sin(turn*Math.PI/2));
  const metal=/post|rack|canopy|gate|light|guardrail|sign|overhead|box|gauge|bleacher/.test(art);
  return (w:number,d:number,h:number,u=0,v=0,bottom=0)=>{
   boxes.push({id:"Neon "+(metal?"steel ":"")+art+" "+boxes.length,
    x:x+c*u-s*v,y:y+s*u+c*v,w:s?d:w,d:s?w:d,lo:z+bottom,hi:z+h});
  };
 }
 // Service court south of the east hub. Leave both ends open.
 const roof=place("fuel-canopy",443,226);
 for(const a of [-1,1])for(const b of [-1,1])roof(.58,.58,5.6,6.35*a,3.2*b);
 roof(16,10,7,0,0,5.6);
 place("fuel-island",443,226)(5,1.3,2.1);
 place("service-rack",443,219)(3.2,.9,2.2);
 for(const y of [222,231]){
  place("ride-pad",461,y,-.142)(14,.25,.2,0,2.875);
  place("ride-post",469,y)(.84,.84,5.2);
 }
 // West spur and north straight. Only the high beams span asphalt.
 const gantry=place("overhead",-482,245,0,1);
 const gate=place("start-gate",183,420,0,1);
 for(const s of [-1,1]){
  gantry(.66,1.34,6.2,6.47*s);gate(1.04,1.76,6,6.68*s);
  place("guardrail-end",-509+9*s,238,0,s>0?2:0)(2,.39,.8);
 }
 gantry(13.6,1.34,7.6,0,0,6.2);gate(14.4,1.76,8,0,0,6);
 for(let i=0;i<4;i++){
  place("guardrail",-515+i*4,238)(4,.35,.8);
  place("delineator",-497+i*9,252)(.24,.24,1.1);
  place("tyre-wall",192+3*i,428)(3,.8,1.08);
  place("hay",192+1.3*i,412)(1.2,.6,.55);
 }
 place("barrier",-465,238)(3,.6,.85);
 place("sign-blank",-470,238,0,1)(.96,.28,2.6);
 place("sign-curve",-524,252,0,1)(.96,.28,2.6);
 const light=place("street-light",-494,238,0,-1);
 light(.52,.52,9);light(1.86,.52,9,-.67,0,8);
 place("light-tree",179,412,0,1)(.84,.64,3.4);
 place("speed-board",211,428,0,1)(2.88,.68,3.6);
 const seat=boxes.length;
 place("bleacher",grand.x,grand.y)(6,3.56,2.43,0,-.16);
 // Keep a straight approach to each impact target.
 for(const [x,y,ground] of impactYards){
  place(ground,x,y,-.009);
  place("scaffold",x-4,y)(2.02,1.54,7.3);
  place("barrel",x,y)(.58,.58,.88);
  place("pallet-load",x+4,y)(1.2,1,1.1);
  place("site-box",x+(y===-187?-10:10),y+4)(3,1.65,1.54);
 }
 place("gravel-3",-360,-199,-.009);
 place("ruts",-353,-196,-.009);
 place("road-plate",-355,-191,-.01);
 place("trench-box",-360,-195)(3,1.4,2.2);
 place("pipe-length",-364,-195)(2.5,.75,.75);
 place("manhole",-356,-195)(1.3,1.28,1.2);
 const heaps=boxes.length;
 place("spoil",-365,-199)(2.88,2.32,1.01);
 place("spoil-2",-363,-204)(4.77,3.86,1.71);
 place("spoil-3",-356,-201)(7.75,6.08,2.61);
 if(creek){
  // Put the .600 m plank tops at the walk surface, with 200 mm of
  // bearing on either bank. Rails stay outside the clear wheel path.
  const rail=place("footbridge",X,bridgeY,-.6,1,16.4/12);
  for(const s of [-1,1]){
   rail(.24,16.4,1.74,s*1.02,0,.6);
   place("gabion",X+s*9,bridgeY+2,0,1)(2,1,1);
  }
  // Twin box outlet on the north face of the 245 m crossing.
  const portal=place("culvert",X,250,-3,0);
  for(const u of [-3,0,3])portal(u?.74:.4,4,1.8,u);
  portal(7,4,3,0,0,1.8);
  place("trash-rack",X,252.6,invert(252.6))(2.6,.61,2);
  place("creek-gauge",X+6,253,grade(X+6,253))(.48,.48,2.6);
  for(let i=0;i<3;i++){
   const y=253+i*4;
   place(["riprap","riprap-2","riprap-3"][i],X-6,y,grade(X-6,y)-.32,1)(4.03,2.42,1.09);
  }
 }
 const span=(x:number,w:number):[number,number]=>[Math.round((x-w/2)*1000),Math.round((x+w/2)*1000)];
 const trucks=boxes.map(b=>({kind:"box" as const,id:b.id,x:span(b.x,b.w),y:span(b.y,b.d),z:span((b.lo+b.hi)/2,b.hi-b.lo)}));
 // The same moving box owns the contact id through impact, fall and reset.
 type Hit=(x:number,y:number,lo:number,hi:number,r:number)=>boolean;
 const detail=new Map<typeof boxes[number],Hit>();
 for(const [i,p] of loose){
  const b=boxes[i],t=trucks[i];
  const pose=p.pose=bindLoose(p,b,t);
  if(p.art==="barrel"){
   const post={kind:"post" as const,id:t.id,at:[b.x*1000,b.y*1000] as const,radius:290,z:t.z};
   refineScenery(t,()=>pose().angle===0?[post]:[t]);
   detail.set(b,(x,y,lo,hi,r)=>pose().angle!==0||(x-b.x)**2+(y-b.y)**2<=(.29+r)**2);
  }else if(p.art==="scaffold"){
   // Two aisles either side of the centre spine. Once struck use the swept
   // envelope again: people must not walk into falling steel.
   const {half,depth,side,mid,deck}=frame;
   const mm=(v:number)=>Math.round(v*1000);
   const rails=[[-half,-half+side],[-mid/2,mid/2],[half-side,half]];
   const shape=fit([...rails.map(([l,u])=>[mm(l),-mm(depth),0,mm(u),mm(depth),2100]),
    [-mm(half),-mm(depth),mm(deck-.06),mm(half),mm(depth),7300]],b.x,b.y,0);
   detail.set(b,(...args)=>pose().angle!==0||shape.touches(...args));
   // A shared upright assembly must still signal its original knock id.
   const parts=shape.trucks(t.id).map(q=>({...q,id:t.id}));
   refineScenery(t,()=>pose().angle===0?parts:[t]);
  }
 }
 for(let i=0;i<3;i++){
  const b=boxes[heaps+i],t=trucks[heaps+i];
  const shape=section(["spoil","spoil-2","spoil-3"][i],b.x,b.y,0)!;
  const parts=shape.trucks(t.id);
  refineScenery(t,()=>parts);detail.set(b,shape.touches);
 }
 detail.set(boxes[seat],benchHit);
 const benches=fit([...steps.map(s=>{
  const w=(s.bench?grand.width:grand.aisle)*500;
  return [-w,Math.round(s.v*1000),0,w,1620,Math.round(s.top*1000)];
 }),[-3000,1530,0,3000,1620,2430]],grand.x,grand.y,0).trucks(trucks[seat].id);
 refineScenery(trucks[seat],()=>benches);
 function touches(x:number,y:number,lo:number,hi:number,r:number){
  for(const b of boxes)if(lo<b.hi&&hi>b.lo&&Math.abs(x-b.x)<r+b.w/2&&Math.abs(y-b.y)<r+b.d/2&&(detail.get(b)?.(x,y,lo,hi,r)??true))return true;
  return false;
 }
 return {pieces,boxes,trucks,touches};
}
