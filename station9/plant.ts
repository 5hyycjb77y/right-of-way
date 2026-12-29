// North Road • fictional layout. Metres east, north, up. A separate foul-water system.
import type {Site} from "../machines/free";
import {creekEnabled} from "./creek-grade";
export function plantEnabled(){
 // Part of the map wherever the creek runs. plant=0 leaves it out.
 return creekEnabled()&&new URLSearchParams(location.search).get("plant")!=="0";
}
export function paved(x:number,n:number){
 return x>=-73&&x<=-38&&n>=16&&n<=48||x>=-58&&x<=-38&&n>=48&&n<=98||
  x>=-63.3&&x<=-57.9&&n>=15&&n<=49;
}
// Shared by the plant mesh and the spill survey. The last entry is the
// finished surface in metres. Paint and arrows have no hydraulic height.
export const plantSlabs=[
 [-73,19,-38,48,.004],[-58,48,-38,98,.004],
 [-63.3,15,-57.9,49,.009],[-72.7,16,-38.2,24,.008],
 [-57.82,19,-55.98,97.5,.015],[-40.57,19,-38.73,97.5,.015],
 [-57.8,95.7,-38.73,97.5,.016],[-57.8,20.1,-38.73,21.9,.016]
] as const;
export const pads=[[-58,24,-38,98],[-73,24,-61,48]] as const;
export const route=[[-48,81],[-48,93],[-38.8,93],[-38.8,10],[-38.8,-430],[-38.8,-760]] as const;
export const siteName="Ternwater";
export const stops=[
 {label:"Screens",title:"Screen house",info:"Bar screens catch debris before the first settling tank.",n:29.5},
 {label:"Settle",title:"Primary settling",info:"Heavy solids settle here. Sludge goes to the digesters across the lane.",n:44.5},
 {label:"Treat",title:"Aeration lanes",info:"Air feeds the biological treatment process in two parallel lanes.",n:62.5},
 {label:"Settle again",title:"Final settling",info:"Biological solids settle out. Clear water leaves by the outer channel.",n:81},
 {label:"Outfall",title:"Out to sea",info:"The covered main runs south under North Road to a separate offshore outlet. No discharge to the creek.",n:93},
] as const;
type Block={name:string;x:number;n:number;w:number;d:number;h:number;r?:number};
const tank=(name:string,x:number,n:number,r:number,h:number):Block=>({name,x,n,w:r*2,d:r*2,r,h});
export const structures:Block[]=[
 {name:"Screen house",x:-48,n:29.5,w:12.8,d:8.2,h:6.6},
 tank("Primary settler",-48,44.5,6.45,3.35),
 {name:"Aeration",x:-48,n:62.5,w:13.4,d:16.6,h:3.6},
 tank("Final settler",-48,81,6.95,3.15),
 {name:"Outfall vault",x:-48,n:93,w:8.4,d:4.8,h:2.4},
 {name:"Odour control",x:-68,n:27.5,w:8.6,d:5.8,h:5.25},
 tank("Digester A",-68,34.95,3.52,7.95),
 tank("Digester B",-68,43.45,3.52,7.95)
];
// Project the fascia, including its overhang, once for both mesh and runoff.
export function fascia(i:number){
 const {x,n,w,d,h}=structures[i];
 return {x,n,width:w+.42,depth:d+.4,top:h+.14};
}
export const truckLane={x:-60.6,from:15,to:48,width:5.4};
export const walkLoop=[[-56.9,16],[-56.9,96.6],[-39.65,96.6],[-39.65,21],[-56.9,21]] as const;
export const spawn=[-56.9,21,0,Math.PI/2,Math.PI/2];
// Round tanks use conservative strip contacts for truck bodies. Boots and chair
// probes use the exact circumference. No walkable stair or tank interior.
export function plantHit(x:number,n:number,margin=.32){
 if(x< -74-margin||x> -38+margin||n<23-margin||n>98+margin)return false;
 if(Math.abs(x+48)<.94+margin&&n>32&&n<91)return true;
 return structures.some(b=>b.r?Math.hypot(x-b.x,n-b.n)<b.r+margin:
  Math.abs(x-b.x)<b.w/2+margin&&Math.abs(n-b.n)<b.d/2+margin);
}
export function plantContacts(){
 const list:Site["obstacles"]=[];
 list.push({id:"Ternwater / pipe supports",kind:"box",x:[-48940,-47060],y:[32000,91000],z:[0,2500]});
 for(const b of structures){
  const count=b.r?16:1;
  for(let i=0;i<count;i++){
   const south=b.n-b.d/2+i*b.d/count,north=south+b.d/count;
   const dy=Math.max(0,south-b.n,b.n-north);
   const wide=b.r?Math.sqrt(b.r**2-dy**2):b.w/2;
   list.push({id:"Ternwater / "+b.name+" / "+i,kind:"box",
    x:[Math.floor((b.x-wide)*1000),Math.ceil((b.x+wide)*1000)],
    y:[Math.floor(south*1000),Math.ceil(north*1000)],z:[0,Math.ceil(b.h*1000)]});
  }
 }
 return list;
}
