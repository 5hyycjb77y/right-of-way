// Run from the game root through checks/demo-bake.ts. The geometry is a
// synthetic training yard. Each box is authored and read back as a BIM part.
import {DEFAULT_SETTINGS,type ModelState,type Revision} from "../../../../moves-answer/packages/bim-kernel/src/index";
import {boxPart,snapshot} from "../../mech/toys/parts";
import {sin,cos} from "../../spine/deterministic-math";
import {clamp} from "./numeric";
import {writeFileSync} from "node:fs";
const empty:ModelState={modelId:"demo-shed",revision:0 as Revision,elements:{},connections:[],settings:DEFAULT_SETTINGS};
const members=[
 ["foundation",0,0,-.15,5,6,.3],["column",-2,2.6,3,.34,.34,6],
 ["column",2,2.6,3,.34,.34,6],["column",-2,-2.6,3,.34,.34,6],
 ["column",2,-2.6,3,.34,.34,6],["beam",0,2.6,6,4.6,.4,.38],
 ["beam",0,-2.6,6,4.6,.4,.38],["wall",0,-2.7,3,4.6,.15,5.8],
 ["slab",0,0,6.35,5,6,.25]
] as const;
const input=Array.from({length:4},(_,bay)=>members.map(([kind,x,z,y,w,d,h],part)=>{
 const id="shed-"+bay+"-"+kind+"-"+part;
 return {id,bay,part,kind,w,d,h,command:boxPart(id,[(6+5*bay+x)*1000,(z-7)*1000,y*1000],[w*1000,d*1000,h*1000])};
})).flat();
const model=snapshot(empty,[{type:"create_level",levelId:"yard",name:"Quay 04",elevationMm:0},...input.map(i=>i.command)]);
const pieces=input.map(({command,...p})=>{
 const el=model.elements[p.id];if(el.kind!=="part")throw Error(p.id);
 const x=el.position.x/1000,z=el.position.y/1000,y=el.offsetMm/1000;
 const rests=p.kind==="foundation"?[]:input.filter(other=>{
  if(other.bay!==p.bay)return false;
  if(p.kind==="column"||p.kind==="wall")return other.kind==="foundation";
  if(p.kind==="beam")return other.kind==="column"&&members[other.part][2]===z+7;
  return other.kind==="beam";
 }).map(i=>i.bay*members.length+i.part);
 return {...p,x,y,z,rests};
});
const frames=46,count=members.length;
const clips=Array.from({length:4},(_,v)=>{
 const data=Buffer.alloc(frames*count*10);
 for(let i=0;i<frames;i++)for(const p of pieces.slice(0,count)){
  const offset=(i*count+p.part)*10;
  const u=clamp((i-(8-p.part)*.7)/(36+v),0,1),drop=u*u;
  const dir=(p.part+v)%2?1:-1;
  const tall=p.kind==="column"||p.kind==="wall";
  const a=dir*(tall?1.55:.12)*drop;
  const x=p.x-6+dir*drop*(tall?.45:.2)*(1+v*.16),z=p.z+7+(p.part%3-1)*drop*.35;
  const y=p.kind==="foundation"?p.y:p.y*(1-drop)+(tall?.27:.48+p.part*.06)*drop;
  [x,y,z].forEach((n,k)=>data.writeInt16LE(Math.round(clamp(n*1000,-32768,32767)),offset+2*k));
  // 2 index bits + three signed-normalized 10-bit channels, positive largest.
  const q=[0,0,sin(a/2),cos(a/2)];
  const largest=q.reduce((best,n,j)=>Math.abs(n)>Math.abs(q[best])?j:best,0);
  let bits=largest,shift=2;
  q.forEach((n,j)=>{if(j!==largest){
   const m=Math.round(clamp(n*Math.SQRT2*Math.sign(q[largest]),-1,1)*511)+511;
   bits|=m<<shift;shift+=10;
  }});
  data.writeUInt32LE(bits>>>0,offset+6);
 }
 return data.toString("base64");
});
writeFileSync("modes/demo-day/shed.json",JSON.stringify({frames,count,pieces,clips})+"\n");
console.log(pieces.length,"BIM parts,",clips.length*frames*count*10,"clip bytes");
