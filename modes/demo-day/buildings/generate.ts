import {centre,groupCount,layout,type BuildingId} from "./layouts";
import {frames,motion} from "./motion";
import {footprint,readPose,writePose} from "./codec";

type Box={id:string,x:number,y:number,z:number,w:number,h:number,d:number};
type Survey=(id:string,boxes:Box[])=>{x:number,y:number,z:number}[];
function bake(id:BuildingId,survey:Survey){
 const groups=Array.from({length:groupCount[id]},(_,i)=>layout(id,i));
 const count=groups[0].length;
 if(count>31||groups.some(g=>g.length!==count)||count*groups.length>120)throw Error("Invalid group size");
 const boxes=groups.flatMap((group,bay)=>group.map((p,part)=>{
  const origin=centre(id,bay);
  return {...p,id:[id,bay,p.kind,part].join("-"),x:p.x+origin.x,z:p.z+origin.z};
 }));
 const positions=survey("demo-"+id,boxes);
 const pieces=boxes.map((p,i)=>{
  const bay=Math.floor(i/count),part=i%count;
  if((!part)!==(!p.rests.length)||p.rests.some(j=>j<0||j>=part))throw Error("Support order: "+p.id);
  const {kind,w,h,d}=p;
  // Effective bulk densities in kg/m³ for the game, including hollow parts.
  const density=kind==="bin"?320:kind==="roof"||kind==="wall"?650:
   kind==="brace"||kind==="ring"||kind==="beam"?1400:2400;
  return {id:p.id,bay,part,kind,w:w/1000,d:d/1000,h:h/1000,...positions[i],
   rests:p.rests.map(j=>j+bay*count),mass:Math.round(w*h*d*density/1e9)};
 });
 const clips:string[]=[],boxesAtRest:ReturnType<typeof footprint>[][]=[];
 function variants(bay:number,outward=false){
  const origin=centre(id,bay),dx=(origin.x-6000-5000*bay)/1000,dz=(origin.z+7000)/1000;
  return [0,1,2].map(v=>{
   const data=Buffer.alloc(frames*count*10),view=new DataView(data.buffer,data.byteOffset,data.length);
   for(let frame=0;frame<frames;frame++)for(let part=0;part<count;part++){
    const f=motion(id,groups[bay][part],part,frame,v,outward);
    writePose(view,(frame*count+part)*10,f.x+dx,f.y,f.z+dz,f.q);
   }
   const clip=data.toString("base64"),existing=clips.indexOf(clip);
   if(existing>=0)return existing; // Repeated spans share identical local motion.
   boxesAtRest.push(groups[bay].map((_,j)=>footprint(pieces[bay*count+j],
    readPose(view,((frames-1)*count+j)*10))));
   return clips.push(clip)-1;
  });
 }
 const spans=groups.map((_,bay)=>{
  const start=bay*count;
  const mass=pieces.slice(start,start+count).reduce((s,p)=>s+(p.kind==="foundation"?0:p.mass),0);
  const row=id==="deck"?bay>=3&&bay<5:id==="silo"&&bay<3;
  const floor=pieces[start+8],adjacent=pieces[start+count+8];
  const gap=row?adjacent.x-floor.x-(floor.w+adjacent.w)/2:Infinity;
  const options=variants(bay),first=Buffer.from(clips[options[0]],"base64");
  const view=new DataView(first.buffer,first.byteOffset,first.byteLength);
  const plan=pieces.slice(start,start+count).map((p,j)=>footprint(p,readPose(view,j*10)));
  const minX=Math.min(...plan.map(p=>p.x-p.l)),maxX=Math.max(...plan.map(p=>p.x+p.l));
  const minZ=Math.min(...plan.map(p=>p.z-p.w)),maxZ=Math.max(...plan.map(p=>p.z+p.w));
  const standing={x:6+5*bay+(minX+maxX)/2,z:-7+(minZ+maxZ)/2,l:(maxX-minX)/2,w:(maxZ-minZ)/2};
  // The silo impact jumps the bin spacing. Deck transfer stops at a gap
  // wider than the normal 10 mm seam.
  const next=row&&(id==="silo"||gap<.05)?bay+1:-1;
  return {mass,next,tie:id==="deck"&&bay===1?2:-1,variants:options,standing,
   outward:id==="portal"&&bay===0?variants(bay,true):[]};
 });
 return {frames,count,pieces,clips,spans,boxesAtRest};
}
export type Baked=ReturnType<typeof bake>;
export function bakeBuildings(survey:Survey,output:(name:string,data:unknown)=>void){
 for(const id of ["silo","deck","portal"] as const){
  const data=bake(id,survey);
  output("buildings/"+id,data);
  console.log(id,data.pieces.length,"BIM parts,",data.clips.length,"distinct clips");
 }
}
