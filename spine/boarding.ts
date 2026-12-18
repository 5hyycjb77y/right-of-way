import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {machine,walker} from "../garage";
import {posedVehicle,crewBoxes} from "../mech/bodies";
import {Button,type CrewState,type Input,type Match,type Pose,type MachineDef} from "./contract";

export const BOARD_TICKS=60; // Game rule, including the chair platform cycle.
export const foot=(c:CrewState)=>["walker","chair"].includes(c.def.type);
export const controls=["d10-bridge-leaf","works-train","works-bay"];
export const signs=["H · Bridge","X · Crossing","O · Bay"];
export const distance=(a:Pose,b:Pose)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const at=(x:number,y:number,h=0):Pose=>({x,y,z:0,h,level:"yard"});
export function offset(p:Pose,x:number,y:number,z=0){
 const a=p.h*Math.PI/180,C=Math.cos(a),S=Math.sin(a),q=(n:number)=>Math.round(n*1e6)/1e6;
 return {...p,x:q(p.x+x*C-y*S),y:q(p.y+x*S+y*C),z:p.z+z};
}
export function cab(c:CrewState){
 const width=Math.max(...c.def.layers.map(l=>l.y[1]));
 return offset(c.pose,c.def.cabX,width+1050);
}
export const bed=(c:CrewState,slot:number,out=false)=>offset(c.pose,-1340,(slot?1:-1)*(out?2300:555),out?0:1120);
type Transfer={rig:string;slot:number;end:number};
type Dispatch={who:string;due:number;ready:number};
export interface Fleet{
 original:Record<string,string>; bodies:Record<string,MachineDef>; driver:Record<string,string>;
 parked:CrewState[]; riding:Record<string,Transfer>; boarding:Record<string,Transfer>;
 stations:Pose[]; signals:Record<string,Dispatch>; cargo:{name:string;pose:Pose;owner?:string;done?:boolean}[];
}
export function fleet(m:Match):Fleet|undefined{return m.state.fleet}
export function install(m:Match){
 const show=m.state.options.scriptId==="lift-run",works=m.state.options.map==="works";
 const f:Fleet=m.state.fleet={original:{},bodies:{},driver:{},parked:[],riding:{},boarding:{},stations:[],signals:{},cargo:[]};
 for(const c of m.crews){
  f.original[c.id]=c.def.type;f.bodies[c.id]=foot(c)?c.def:walker;
  if(!foot(c))f.driver[c.id]="rig-"+c.id;
 }
 if(!works||m.state.options.scriptId==="tournament")return;
 if(m.state.options.district||m.modeState.mode==="certified-time-trial"){
  f.stations.push(...m.crews.filter(foot).map(c=>({...c.pose})));
  if(!f.stations.length)f.stations.push({...m.crews[0].pose});
  return;
 }
 for(const team of [0,1]){
  const p=at(team?121000:-121000,10000,team?180:0);
  if(show&&!team){p.x=-145000;p.h=180}
  const person=m.crews.find(c=>c.team===team&&foot(c));
  if(!person)continue;
  const rig={...person,id:"pool-"+team,pose:p,def:machine(team?"telehandler":"flatbed"),human:false};
  rig.mast=rig.def.mast?.loweredTop??0;
  f.parked.push(rig);
  person.pose=cab(rig);
  const station=offset(person.pose,0,1200);
  f.stations.push(station);
  for(const [i,name] of ["Key","Survey mark"].entries())f.cargo.push({name,pose:offset(person.pose,2400+i*2800,0)});
  if(show&&!team){
   m.crews[1].pose=bed(rig,0,true);m.crews[2].pose=bed(rig,1,true);
   const board=m.modeState.config.beaconBoard;
   const pickup={x:-163000,y:7750,r:4200};
   // Authored relay drill uses its own pickup, with the usual Dock home pad.
   m.modeState.config={...m.modeState.config,beaconBoard:{...board,pickup}};
   m.modeState.state={...m.modeState.state,board:{...board,pickup},token:{...m.modeState.state.token,...pickup}};
   Object.assign(m.state.beacon,pickup);
  }
 }
 m.state.spawn=m.crews.map(c=>({...c.pose}));
}
export function mount(m:Match,id:string){
 const f=fleet(m)!;
 return f.parked.find(p=>p.id===id)??m.crews.find(c=>f.driver[c.id]===id);
}
export function closest(m:Match,c:CrewState){
 const f=fleet(m)!;
 let best:Transfer|undefined,d=1950;
 for(const rig of [...f.parked,...m.crews.filter(r=>f.driver[r.id])]){
  if(rig.v!==0)continue;
  const id=f.driver[rig.id]??rig.id;
  for(const slot of [-1,0,1]){
   if(slot===-1?!f.parked.includes(rig):rig.def.type!=="flatbed")continue;
   if([...Object.values(f.boarding),...Object.values(f.riding)].some(t=>t.rig===id&&t.slot===slot))continue;
   const gap=distance(c.pose,slot<0?cab(rig):bed(rig,slot,true));
   if(gap<d){best={rig:id,slot,end:m.tick+BOARD_TICKS};d=gap}
  }
 }
 return best;
}
export function linkRiders(m:Match){
 const f=fleet(m)!;
 for(const c of m.crews){
  const r=f.riding[c.id];if(!r)continue;
  const host=mount(m,r.rig)!;
  c.pose=bed(host,r.slot);c.v=host.v;
 }
}
export function loaded(m:Match,c:CrewState){
 const v=posedVehicle(c),f=fleet(m);
 if(!f||c.def.type!=="flatbed")return v;
 const layers=[...v.layers];
 for(const r of m.crews){
  const seat=f.riding[r.id];
  if(!seat||seat.rig!==(f.driver[c.id]??c.id))continue;
  for(const l of r.def.layers){
   const y=seat.slot?555:-555;
   layers.push({...l,id:r.id+"/"+l.id,x:[l.x[0]-1340,l.x[1]-1340],y:[l.y[0]+y,l.y[1]+y],z:[l.z[0]+1120+c.pose.z,l.z[1]+1120+c.pose.z]});
  }
 }
 return {...v,layers};
}
export function dispatcher(m:Match,obstacles:(c:CrewState)=>PathObstacle[],send:(c:CrewState,i:Input)=>void){
 const f=fleet(m)!;
 function say(c:CrewState,text:string,detail?:unknown){
  m.log.push({tick:m.tick,crew:c.id,call:{basis:"game-rule",text,detail}});
 }
 function clear(c:CrewState,vehicle:CrewState,others:PathObstacle[]=[],platform?:CrewState){
  // Query the grid at the proposed body, not at the old rear axle.
  const test={...vehicle,id:c.id};
  const p=test.pose;
  const result=checkSweptPath({vehicle:posedVehicle(test),start:{x:p.x,y:p.y,headingDeg:p.h},segments:[{kind:"straight",length:1}],obstacles:[...obstacles(test).filter(o=>!platform||!o.id.startsWith('["crew","'+platform.id+'",')),...others]});
  const near=result.clearance.find(x=>x.lower<60);
  if(result.state==="clear"&&!near)return true;
  say(c,"Transfer held · "+(result.state==="blocked"?"blocked":near?"60 mm buffer":"Not proven")+" · "+(result.firstContact?.obstacle??near?.obstacle??"clearance"));
  return false;
 }
 function use(c:CrewState){
  const id=c.id,pass=f.riding[id],rig=pass?mount(m,pass.rig)!:c;
  if(c.holdUntil>m.tick||f.boarding[id])return;
  if(pass||f.driver[id]){
   if(rig.v!==0)return say(c,"Stop before leaving");
   const p=pass?bed(rig,pass.slot,true):cab(rig);
   if(p.z!==0)return say(c,"Exit held · use a level yard landing");
   const person={...c,pose:p,def:f.bodies[id],mast:0,steer:0,v:0};
   if(!clear(c,person,pass?[]:crewBoxes(rig)))return;
   const key=pass?.rig??f.driver[id];
   if(!pass){f.parked.push({...c,id:key,human:false,carrying:false});delete f.driver[id]}
   else delete f.riding[id];
   Object.assign(c,person);say(c,pass?"Left the flatbed":"Left the cab",{rig:key,pose:p,body:c.def.type});return;
  }
  const choice=closest(m,c);
  if(!choice)return say(c,"Move to a free cab or stopped flatbed side");
  c.v=0;f.boarding[id]=choice;say(c,choice.slot<0?"Boarding · platform lift":"Boarding · passenger",choice);
 }
 function advance(){
  for(const c of m.crews){
   const id=c.id,t=f.boarding[id];
   if(!t||t.end>m.tick)continue;
   delete f.boarding[id];const rig=mount(m,t.rig);
   if(!rig||rig.pose.z!==0||rig.v!==0||c.holdUntil>m.tick||distance(c.pose,t.slot<0?cab(rig):bed(rig,t.slot,true))>=1950){
    say(c,"Boarding held · stop alongside");continue;
   }
   if(t.slot<0){
    if(!f.parked.includes(rig))continue;
    f.parked.splice(f.parked.indexOf(rig),1);
    f.driver[id]=t.rig;Object.assign(c,{pose:{...rig.pose},def:rig.def,mast:rig.mast,v:0,steer:0});
    say(c,"Took the cab · "+rig.def.name,t);
   }else{
    const seat={...c,pose:bed(rig,t.slot)};
    if(!clear(c,seat,[],rig))continue;
    f.riding[id]=t;say(c,"Riding · seat "+(1+t.slot),t);
   }
  }
  linkRiders(m);
  for(const [elementId,s] of Object.entries(f.signals))if(s.due===m.tick){
   send(m.crews.find(c=>c.id===s.who)!,{buttons:Button.Use,steer:0,throttle:0,action:{elementId}});
  }
 }
 function request(c:CrewState,id:string){
  if(foot(c)&&!f.stations.some(p=>distance(p,c.pose)<=8300))return say(c,"Use the H / X / O kiosk by a pool cab");
  if(f.signals[id]?.ready>m.tick)return say(c,"Control cooling down");
  f.signals[id]={who:c.id,due:m.tick+180,ready:m.tick+1800};
  say(c,"Warning · "+signs[controls.indexOf(id)]+" in 3 s");
 }
 function items(){
  for(const item of f.cargo){
   if(item.done)continue;
   const c=m.crews.find(c=>item.owner===c.id||(!item.owner&&foot(c)&&!f.riding[c.id]&&distance(c.pose,item.pose)<1450));
   if(!c)continue;
   if(!item.owner){item.owner=c.id;say(c,"Collected "+item.name+" · return to kiosk")}
   else if(f.stations.some(p=>distance(c.pose,p)<1800)){item.done=true;say(c,"Delivered "+item.name)}
  }
 }
 return {advance,use,request,items};
}
export function transferBot(m:Match,c:CrewState):Input|undefined{
 const t=m.tick,f=fleet(m)!,show=m.state.options.scriptId==="lift-run";
 const drive=(throttle=0,id="")=>({throttle,steer:0,buttons:id?Button.Use:0,...(id?{action:{elementId:id}}:{})});
 if(show&&t<1250){
  if(!m.crews.slice(0,3).includes(c))return drive();
  if(t<15)return drive(0,"cab");
  if(c!==m.crews[0])return t>=310&&f.riding[c.id]?drive(0,"cab"):drive();
  if(t>=95&&t<205)return drive(.71);
  if(t>=260&&!foot(c))return drive(0,"cab");
  if(t>=280&&foot(c)&&c.pose.x> -183000)return drive(c.carrying||c.pose.x> -161500?1:0);
  return drive();
 }
 if(!m.state.options.district&&m.state.options.map==="works"&&f.original[c.id]==="walker"&&t<130&&foot(c)&&closest(m,c))return drive(0,"cab");
}
