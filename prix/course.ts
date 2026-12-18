import {checkSweptPath,type PathObstacle,type PathSegment} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {prefilterSweptObstacles} from "../spatial";
import {worksSite} from "../works-site";
import {courseObstacles} from "../works-drive";
import {garage,walker} from "../garage";
import {chair} from "../chair";
import {at} from "../spine/boarding";
import type {MachineDef,Pose} from "../spine/contract";
import {sin,cos} from "../spine/deterministic-math";
import {replayWitness} from "../spine/witness";
import {digest} from "../spine/history";

type XY=[number,number];
type Part={start:Pose;segment:PathSegment;length:number};
export type Path={start:Pose;parts:Part[];end:Pose;length:number};
const rad=Math.PI/180;
const round=(n:number)=>Math.round(n*1e6)/1e6;
export function along(part:Part,mm:number){
 const {segment:s,start:p}=part;
 const delta=s.kind==="arc"?mm/s.radius*(s.side==="left"?1:-1):0;
 const chord=delta?2*mm*sin(delta/2)/delta:mm;
 return at(round(p.x+chord*cos(p.h*rad+delta/2)),round(p.y+chord*sin(p.h*rad+delta/2)),round((p.h+delta/rad+360)%360));
}
export function point(path:Path,d:number){
 for(const part of path.parts){if(d<=part.length)return along(part,d);d-=part.length}
 return {...path.end};
}
export function trace(p:Pose){
 const path:Path={start:p,parts:[],end:p,length:0};
 function add(segment:PathSegment,length:number){
  if(length<0)throw Error("Negative road");
  const part={start:path.end,segment,length};path.parts.push(part);path.length+=length;path.end=along(part,length);
 }
 const line=(m:number)=>add({kind:"straight",length:m*1000},m*1000);
 const arc=(degrees:number,r=24)=>add({kind:"arc",radius:r*1000,deg:Math.abs(degrees),side:degrees>0?"left":"right"},r*1000*Math.abs(degrees)*rad);
 return {path,line,arc};
}
export type Fork={name:string;routes:Path[];solids:PathObstacle[];switchId?:number;centre?:Pose};
// First Bell. Millimetre swept lines round the corners of Dot's centreline graph.
// Dispatch pads turn the cab at the two dead ends, at rest.
function build(){
 let start=at(190000,-150000,180);
 const gates:Fork[]=[];
 function road(name:string,fn:(t:ReturnType<typeof trace>,bypass:boolean)=>void,alternate=false,switchId?:number,solids:PathObstacle[]=[]){
  const routes=(alternate?[false,true]:[false]).map(b=>{const t=trace(start);fn(t,b);return t.path});
  start=routes[0].end;
  for(const r of routes)if(Math.hypot(r.end.x-start.x,r.end.y-start.y)>1e-3||r.end.h!==start.h)throw Error("Disconnected "+name);
  gates.push({name,routes,solids,switchId});
 }
 const grid=Array.from({length:8},(_,slot)=>{
  const side=slot%2?1:-1,angle=20,offset=48*(1-cos(angle*rad));
  const x=187+Math.floor(slot/2)*11+slot%2*2;
  const t=trace(at(x*1000,(-150+side*offset)*1000,180));
  t.line(x-169-48*sin(angle*rad));t.arc(side*angle);t.arc(-side*angle);
  t.arc(-90);t.line(22);
  return t.path;
 });
 gates.push({name:"Batch release",routes:grid,solids:[]});start=grid[0].end;
 road("East straight",({line})=>line(90));
 road("Forge",({line,arc})=>{arc(-90);line(21)});
 start=at(190000,10000,180);
 road("Channel fork",({line})=>line(21));
 road("Crossdock 8",({line,arc},south)=>{
  if(south){arc(90);line(30);arc(-90);line(242);arc(-90);line(30);arc(90);line(17)}
  else line(355);
 },true,0);
 start=at(-186000,10000);
 road("West riser",({line,arc})=>{line(17);arc(90);line(92)});
 road("North ring",({line,arc})=>arc(-90));
 // Wide race portals. Only overhead clearance selects machines here.
 function portal(name:string,top:number,switchId?:number){
  const x=start.x+47000,y=start.y;
  const box=(id:string,a:number,b:number,z:number):PathObstacle=>({id:name+"/"+id,kind:"box",x:[x-1400,x+1400],y:[y+a,y+b],z:[z,6200],grade:"exact"});
  road(name,({line,arc},outside)=>{
   if(!outside){line(94);return}
   const bend=42,span=48*sin(bend*rad);
   line(3);arc(bend);arc(-bend);line(88-2*span);arc(-bend);arc(bend);line(3);
  },true,switchId,[box("lintel",-5000,5000,top),box("post-L",5000,5400,0),box("post-R",-5400,-5000,0)]);
  gates.at(-1)!.centre=at(x,y);
 }
 portal("Low bay",3300,2);
 portal("Service hatch",2520);
 portal("Rail crossing",3900,1);
 road("Dig",({line})=>line(29));
 return gates;
}
// Game-rule course furniture, fixed to the Works road centre lines. Both alternatives
// share the exact start/end tangent. A 30 degree double bend uses the shoulder.
function circuit(){
 let start=at(-186000,10000);
 const gates:Fork[]=[];
 function road(name:string,fn:(t:ReturnType<typeof trace>,bypass:boolean)=>void,alternate=false,switchId?:number,solids:PathObstacle[]=[]){
  const routes=(alternate?[false,true]:[false]).map(b=>{const t=trace(start);fn(t,b);return t.path});
  start=routes[0].end;
  for(const r of routes)if(Math.hypot(r.end.x-start.x,r.end.y-start.y)>1e-4||r.end.h!==start.h)throw Error("Disconnected "+name);
  gates.push({name,routes,solids,switchId});
 }
 function cut(name:string,width:number,top:number,switchId?:number,side=1){
  const p=along({start,segment:{kind:"straight",length:60000},length:60000},60000);
  const solid=(suffix:string,y0:number,y1:number,z:number):PathObstacle=>{
   const a=start.h*rad,x=p.x-(y0+y1)/2*sin(a),y=p.y+(y0+y1)/2*cos(a);
   return {id:name+"/"+suffix,kind:"box",rotDeg:start.h,x:[x-2700,x+2700],y:[y-(y1-y0)/2,y+(y1-y0)/2],z:[z,6400],grade:"exact"};
  };
  const solids=[solid("left",width/2,4800,0),solid("right",-4800,-width/2,0)];
  if(top)solids.push(solid("lintel",-width/2,width/2,top));
  road(name,({line,arc},wide)=>{
   if(!wide){line(120);return}
   const angle=40*side,x=48*sin(Math.abs(angle)*rad);
   line(9);arc(angle);arc(-angle);line(102-2*x);arc(-angle);arc(angle);line(9);
  },true,switchId,solids);
  gates.at(-1)!.centre=p;
 }
 road("Dock release",({line})=>line(17));
 road("Bridge",({line,arc},south)=>{
  if(south){arc(-90);line(30);arc(90);line(242);arc(90);line(124)}
  else{line(290);arc(90);line(46)}
 },true,0);
 road("Forge exchange",({line})=>line(32));
 road("North bank",({line,arc})=>{line(14);arc(90);line(26)});
 cut("Low bay",5200,3300,2);
 road("Crane turn",({line,arc})=>{line(96);arc(90);line(16)});
 cut("Needle alley",2500,0);
 road("Rail apron",({line,arc})=>{line(116);arc(90);line(11)});
 cut("Rack crossing",3700,3900,1);
 road("Batch bend",({line,arc})=>{line(111);arc(90);line(86)});
 road("Forge finish",({line})=>line(50));
 return gates;
}
export const gates=build(),works=circuit();
export const rigs=[...garage,walker,chair];
export type Proof={state:string;id:string;contact?:string;witness?:unknown};
export function judge(path:Path,def:MachineDef,obs:PathObstacle[]):Proof{
 const start={x:path.start.x,y:path.start.y,headingDeg:path.start.h},segments=path.parts.map(p=>p.segment);
 const nearby=prefilterSweptObstacles(def,start,segments,obs,60);
 const result=checkSweptPath({vehicle:def,start,segments,obstacles:nearby});
 // Decide on the complete unrounded answer. Only serialize the diagnostic
 // witness using the same precision as v4. Replay recomputes the sweep.
 // A second sweep includes 60 mm headroom. A margin-only failure is a hold.
 const padded={...def,layers:def.layers.map(l=>({...l,z:[l.z[0],l.z[1]+60] as const}))};
 const margin=result.state==="clear"?checkSweptPath({vehicle:padded,start,segments,obstacles:prefilterSweptObstacles(padded,start,segments,obs,60)}):undefined;
 const state=margin?.state==="clear"&&margin.clearance.every(c=>c.lower>=60)?"clear":
  result.state==="blocked"&&result.firstContact?.obstacle?"blocked":"not proven";
 const witness=replayWitness(result.firstContact);
 const id=digest({start,segments,vehicle:def,nearby,state,witness});
 return state==="blocked"?{state,id,contact:result.firstContact!.obstacle,witness}:{state,id};
}
export function survey(bell=false){
 const gates=bell?build():circuit();
 const base=worksSite().base;
 const obstacles=[...courseObstacles(base),...gates.flatMap(g=>g.solids)];
 const table=Object.fromEntries(rigs.map(d=>[d.type,gates.map(g=>g.routes.map(r=>judge(r,d,obstacles)))]));
 // Bound all orientations of each stowed layer throughout the two pad rotations.
 const pads=Object.fromEntries(rigs.map(d=>[d.type,(bell?[3,5]:[]).map(i=>{
  const t=trace(gates[i].routes[0].start);t.line(.001);
  const layers=d.layers.map(l=>{
   const a=Math.ceil(Math.hypot(Math.max(...l.x.map(Math.abs)),Math.max(...l.y.map(Math.abs))));
   return {...l,x:[-a,a] as const,y:[-a,a] as const};
  });
  return judge(t.path,{...d,layers},obstacles);
 })]));
 return {base,gates,bell,obstacles,table,pads,id:digest({table,pads}),fork:bell?4:1,cuts:bell?[7,8,9]:[4,6,8],switches:bell?[4,9,7]:[1,8,4]};
}
export type Survey=ReturnType<typeof survey>;
