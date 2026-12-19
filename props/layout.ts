import {point,type Survey} from "../prix/course";
import {cos,sin} from "../spine/deterministic-math";

export type Kind="cones"|"pallets"|"barrels"|"containers"|"scaffold";
// Millimetres in a road-aligned frame. X is forward, Y is left and Z is up.
// Masses are racing weights in kg, chosen for the arcade braking model.
export const sizes={
 cones:[400,400,700,4],pallets:[1200,1000,185,28],barrels:[580,580,880,20],
 containers:[3000,1650,1540,260],scaffold:[2020,1540,7300,340]
} as const;
export function body(kind:Kind,x:number,y:number,z:number){
 return {kind,x,y,z,vx:0,vy:0,vz:0,roll:0,spin:0,quiet:0};
}
export type Body=ReturnType<typeof body>;
function stack(kind:Kind,side:number){
 const parts:Body[]=[];
 const add=(x:number,y:number,z:number,k:Kind=kind)=>parts.push(body(k,x,side*y,z));
 switch(kind){
  case "cones":for(let i=0;i<5;i++)add((i-2)*720,i*185,350);break;
  case "pallets":for(let i=0;i<5;i++)add(i%2*70,0,93+185*i);break;
  case "barrels":
   for(let level=0;level<3;level++)for(let i=0;i<3-level;i++)
    add(0,590*(i-1)+295*level,440+880*level);
   break;
  case "containers":add(0,0,770);add(0,0,2310);break;
  case "scaffold":
   add(0,0,3650);
   for(let i=-1;i<=1;i++)add(i*550,0,4800,"cones");
   break;
 }
 return parts;
}

// Gate, branch, chainage (metres), load, lateral offset (mm). Both courses
// leave the grid, swap depot, lift, Forge ramp and bridge foot crossing clear.
type Site=[number,number,number,Kind,number];
const circuit:Site[]=[
 [1,0,19,"cones",610],[1,1,24,"pallets",1100],[1,0,78,"barrels",-1910],
 [1,1,119,"cones",1750],[1,1,282,"containers",2350],[1,0,271,"pallets",1780],
 [3,0,31,"cones",1780],[4,0,34,"pallets",-1350],[4,1,58,"barrels",1690],
 [5,0,108,"cones",-1870],[6,0,29,"barrels",1410],[6,1,66,"pallets",930],
 [7,0,22,"containers",2400],[6,0,78,"scaffold",1450],[8,1,50,"cones",-1250],
 [9,0,128,"barrels",-2260],[9,0,198,"pallets",1790],[10,0,26,"cones",-1800]
];
const bell:Site[]=[
 [1,0,16,"cones",1560],[1,0,73,"containers",-2350],[2,0,23,"barrels",2020],
 [4,0,44,"pallets",1050],[4,1,83,"cones",-1650],[4,1,233,"barrels",1220],
 [4,0,291,"cones",1360],[5,0,103,"pallets",1820],[6,0,18,"cones",-1700],
 [7,0,28,"barrels",1780],[7,1,51,"containers",1220],[8,0,28,"pallets",1150],
 [8,1,55,"cones",-1230],[8,0,61,"scaffold",1450],[9,1,54,"barrels",1410],
 [10,0,14,"pallets",1950]
];
// Conservative whole-pile exclusion, including 8 m of possible throw.
// The outer districts hold the Crane Yard lift and Forge step-free ramp.
export function protectedZone(x:number,y:number,margin=0){
 return Math.abs(x)+margin>=210000||
  (Math.abs(x+6000)<56000+margin&&Math.abs(y-10000)<18000+margin);
}
export function layout(fit:Survey,seed:number){
 let state=seed>>>0;
 const next=()=>state=(Math.imul(state,1664525)+1013904223)>>>0;
 return (fit.bell?bell:circuit).map(([gate,lane,m,kind,offset],id)=>{
  const mm=m*1000+((next()>>>16)%3-1)*1300;
  const side=(next()>>>31)?1:-1;
  const d=side*(offset+(kind==="scaffold"?0:((next()>>>16)%3-1)*170));
  const path=fit.gates[gate].routes[lane],p=point(path,mm);
  const c=cos(p.h*Math.PI/180),s=sin(p.h*Math.PI/180);
  const x=Math.round(p.x-s*d),y=Math.round(p.y+c*d);
  if(mm>=path.length||protectedZone(x,y,12000))throw Error("Unsafe race prop placement "+id);
  return {id,gate,lane,mm,kind,side:Math.sign(d),x,y,c,s,heading:p.h,
   bodies:stack(kind,Math.sign(d)),hits:0,active:false,cleared:false,fall:0};
 });
}
export type Spot=ReturnType<typeof layout>[number];
