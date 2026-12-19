// Run from the game root through checks/demo-bake.ts. The geometry is a
// synthetic training yard. Each box is authored and read back as a BIM part.
import {DEFAULT_SETTINGS,type ModelState,type Revision} from "../../../../moves-answer/packages/bim-kernel/src/index";
import {boxPart,snapshot} from "../../mech/toys/parts";
import {sin,cos} from "../../spine/deterministic-math";
import {clamp} from "./numeric";
import {readFileSync,writeFileSync} from "node:fs";
import {writePose} from "./buildings/codec";
import {bakeBuildings} from "./buildings/generate";
const empty:ModelState={modelId:"demo-shed",revision:0 as Revision,elements:{},connections:[],settings:DEFAULT_SETTINGS};
// Both layouts use the same yard level, BIM box axes and snapshot readback.
function materialize(id:string,boxes:{id:string,x:number,y:number,z:number,w:number,h:number,d:number}[]){
 const commands=boxes.map(p=>boxPart(p.id,[p.x,p.z,p.y],[p.w,p.d,p.h]));
 const model=snapshot({...empty,modelId:id},[{type:"create_level",levelId:"yard",name:"Quay 04",elevationMm:0},...commands]);
 return boxes.map(p=>{
  const el=model.elements[p.id];if(el.kind!=="part")throw Error(p.id);
  return {x:el.position.x/1000,z:el.position.y/1000,y:el.offsetMm/1000};
 });
}
function output(name:string,data:unknown){
 const path="modes/demo-day/"+name+".json",text=JSON.stringify(data)+"\n";
 if(process.argv.includes("--verify")){
  if(readFileSync(path,"utf8")!==text)throw Error(path+" differs from its bake");
 }else writeFileSync(path,text);
}
const members=[
 ["foundation",0,0,-.15,5,6,.3],["column",-2,2.6,3,.34,.34,6],
 ["column",2,2.6,3,.34,.34,6],["column",-2,-2.6,3,.34,.34,6],
 ["column",2,-2.6,3,.34,.34,6],["beam",0,2.6,6,4.6,.4,.38],
 ["beam",0,-2.6,6,4.6,.4,.38],["wall",0,-2.7,3,4.6,.15,5.8],
 ["slab",0,0,6.35,5,6,.25]
] as const;
const input=Array.from({length:4},(_,bay)=>members.map(([kind,x,z,y,w,d,h],part)=>{
 const id="shed-"+bay+"-"+kind+"-"+part;
 return {id,bay,part,kind,w,d,h,box:{id,x:(6+5*bay+x)*1000,z:(z-7)*1000,y:y*1000,w:w*1000,d:d*1000,h:h*1000}};
})).flat();
const positions=materialize("demo-shed",input.map(i=>i.box));
const pieces=input.map(({box,...p},i)=>{
 const {x,y,z}=positions[i];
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
 const data=Buffer.alloc(frames*count*10),view=new DataView(data.buffer,data.byteOffset,data.byteLength);
 for(let i=0;i<frames;i++)for(const p of pieces.slice(0,count)){
  const offset=(i*count+p.part)*10;
  const u=clamp((i-(8-p.part)*.7)/(36+v),0,1),drop=u*u;
  const dir=(p.part+v)%2?1:-1;
  const tall=p.kind==="column"||p.kind==="wall";
  const a=dir*(tall?1.55:.12)*drop;
  const x=p.x-6+dir*drop*(tall?.45:.2)*(1+v*.16),z=p.z+7+(p.part%3-1)*drop*.35;
  const y=p.kind==="foundation"?p.y:p.y*(1-drop)+(tall?.27:.48+p.part*.06)*drop;
  writePose(view,offset,x,y,z,[0,0,sin(a/2),cos(a/2)]);
 }
 return data.toString("base64");
});
output("shed",{frames,count,pieces,clips});
console.log(pieces.length,"BIM parts,",clips.length*frames*count*10,"clip bytes");
if(process.argv.includes("--buildings"))bakeBuildings(materialize,output);
