import * as T from "three";
import {CrewAvatar,type CrewKit} from "./avatar/runtime";
import {type AvatarSpec} from "./avatar/spec";
import measures from "./avatar/assets/crew-measures.json";
import {walkBindingFor} from "./avatar/walk";
import {accessibilityFindings,chairStep,chairVehicle,type ChairMove,type ChairStepResult} from "./avatar/wheelchair";
import {buildGarageShed,garageShedScene} from "./garage-shed";
import {moveWalkerCircle} from "./avatar/walk-circle";
import {ownedRiser,planFlight,readGarageFlights,type GarageFlight,type GarageFootPose} from "./garage-stairs";
import type {Vehicle,PathObstacle} from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";

const binding=(s:AvatarSpec)=>walkBindingFor(s,measures,{match:"free-roam"}).config;
const seated=(s:AvatarSpec)=>s.mobility.mode==="manual-wheelchair";
export function garageWalker(s:AvatarSpec):Vehicle {
 if(seated(s))return chairVehicle();
 const r=Math.round(binding(s).collisionRadiusM*1000);
 return {...chairVehicle(),track:2*r,layers:[{id:"walker · body",x:[-r,r],y:[-r,r],z:[0,s.body.statureMm]}]};
}
type GarageResult = {
 state:ChairStepResult["state"];end:GarageFootPose;travelled:number;stairCall?:string;assisted?:boolean;
 touch?:{obstacle:string;lower:number;layer:string};nearest?:ChairStepResult["nearest"]
};
export function garageMove(s:AvatarSpec,p:GarageFootPose,m:ChairMove,objects:readonly PathObstacle[],flights:readonly GarageFlight[]=[]):GarageResult{
 const chair=seated(s),threshold=chair?13:180;
 const obs=objects.filter(o=>!(o.kind==="box"&&o.z[0]<=0&&o.z[1]<=threshold&& !(!chair&&flights.some(g=>ownedRiser(g.flight,o)))));
 const v=garageWalker(s);
 if(chair)return chairStep(p,m,obs,{vehicle:v,margin:10,stopShort:true});
 const radius=v.track/2;
 const walk=(target:readonly PathObstacle[],low:number,high:number,assistance:boolean)=>{
  const r=moveWalkerCircle(p,m,{radius,z:[low,high]},target,{margin:10,assist:assistance,stopShort:assistance});
  return {...r,...(r.touch?{touch:{...r.touch,layer:"walker · body"}}:{touch:undefined})};
 };
 const flight=planFlight(p,m,flights,radius+10);
 if(!flight)return walk(obs,0,s.body.statureMm,true);
 if(flight.kind==="unsupported")return {state:"blocked",end:p,travelled:0,stairCall:"Stay on the stairs · move straight up or down"};
 const {flight:g,startHeight:a,endHeight:b,end}=flight;
 // Keep a conservative vertical union while climbing. No unrelated collider is removed.
 const full=walk(obs.filter(o=>!ownedRiser(g.flight,o)),g.floorMm+Math.min(a,b),g.floorMm+Math.max(a,b)+s.body.statureMm,false);
 if(full.travelled<1)return {...full,end:p};
 return {...full,end:{...full.end,...(end?{stair:end}:{})},
  ...(end&&end.riser>0?{stairCall:`${b<a?"Descending":end.riser===g.flight.risers?"On landing":m.kind==="spin"?"On stair":"Climbing"} · stair · riser ${end.riser} of ${g.flight.risers}`}:{})};
}

/** A free-roam break table and low bench sit in the southwest corner.
 * Their rendered boxes and swept-path obstacles share the same dimensions. */
export function breakArea():PathObstacle[]{
 const result:PathObstacle[]=[
  {id:"crew-table-top",kind:"box",x:[5010,5790],y:[6840,8030],z:[720,760]},
  {id:"crew-low-bench",kind:"box",x:[6060,6440],y:[6940,7900],z:[0,450]},
 ];
 for(const x of [5080,5720])for(const y of [6910,7960])
  result.push({id:"table-leg-"+x+"-"+y,kind:"box",x:[x-30,x+30],y:[y-30,y+30],z:[0,720]});
 return result;
}

export function openGarageWalk(kit:CrewKit,initial:AvatarSpec,edit:(spec:AvatarSpec,done:(spec:AvatarSpec)=>void)=>void,onClose:()=>void){
 const model=buildGarageShed(),room=garageShedScene(model),flights=readGarageFlights(model,room.stairs),pass=room.doors.find(d=>d.id==="shed-crew-pass");
 if(!pass)throw Error("Garage crew door missing");
 room.obstacles.push(...breakArea());
 const door=pass,openingY=door.centre.y;
 const spawn:GarageFootPose={x:10400,y:openingY,headingDeg:180};
 const d=document.createElement("dialog");d.id="garageWalk";d.setAttribute("aria-labelledby","shedHeading");
 d.innerHTML=`<style>
 #garageWalk{width:min(1180px,96vw);max-width:97vw;height:min(730px,94dvh);max-height:95dvh;box-sizing:border-box;overflow:auto;background:#0e1c28;color:#edf3f5;padding:0;border:1px solid #688192;border-radius:12px;text-align:left;font:15px/1.42 system-ui,sans-serif;box-shadow:0 24px 70px #0008}
 #garageWalk::backdrop{background:#04121cce}
 #garageWalk header,#garageWalk footer{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 18px;background:#152736}
 #garageWalk h2,#garageWalk h3,#garageWalk p{margin:0}#garageWalk h2{font:800 21px/1.15 system-ui,sans-serif;letter-spacing:-.5px}
 #garageWalk small{font:700 11px/1.8 ui-monospace,monospace;letter-spacing:1.6px;color:#ffad61}
 #garageWalk .shedGrid{display:grid;grid-template-columns:minmax(0,1fr) 286px;height:calc(100% - 156px);min-height:330px}
 #garageWalk .shedView{position:relative;isolation:isolate;overflow:hidden;background:#aab6b9}
 #garageWalk canvas{position:absolute;inset:0;display:block;width:100%;height:100%}
 #garageWalk #shedCall{position:absolute;bottom:16px;left:16px;right:16px;display:block;max-width:max-content;border-left:4px solid #ff9a4e;border-radius:4px;padding:10px 14px;background:#091828f2;color:white;font-weight:680}
 #garageWalk aside{padding:19px;overflow:auto;background:#101f2b;display:block}
 #garageWalk h3{font:750 20px/1.3 system-ui,sans-serif}
 #garageWalk aside p{font-size:14px;color:#c6d6df;border-top:1px solid #304453;margin-top:14px;padding-top:12px}
 #garageWalk aside strong{color:#fff;display:block;margin-bottom:3px}
 #garageWalk button{font:650 14px/1.3 system-ui,sans-serif;min-height:40px;padding:9px 14px;background:#273d4e;color:white;border:1px solid #607586;border-radius:6px;cursor:pointer}
 #garageWalk button:focus-visible{outline:3px solid #ffb063;outline-offset:2px}#garageWalk button:disabled{opacity:.55;cursor:default}
 #garageWalk #shedLocker:enabled{color:#171f26;background:#ff9d4e;border-color:#ffb87b}
 #garageWalk footer{font-size:13px;gap:10px;flex-wrap:wrap}#garageWalk footer p{flex:1;min-width:200px}
 @media(max-width:760px){#garageWalk .shedGrid{height:auto;grid-template-columns:1fr}#garageWalk .shedView{min-height:350px}#garageWalk aside{max-height:210px}}
 </style><header><div><small>R1 &nbsp;/&nbsp; GARAGE FLOOR</small><h2 id="shedHeading">To the crew room</h2></div><button id="garageWalkClose" type="button">Back</button></header>
 <div class="shedGrid"><div class="shedView"><canvas aria-label="Explore the garage on foot or in a wheelchair"></canvas><output id="shedCall" role="status"></output></div>
 <aside id="garageAccessCard"><small>ACCESSIBILITY &nbsp;/&nbsp; R1</small><h3>Crew room</h3><div id="shedDetails"></div><p id="shedBody"></p></aside></div>
 <footer><p>↑ ↓ or W S to move · ← → or A D to turn<br>Enter the crew room, then press E to open your locker.</p><button id="shedReset">Return to door</button><button id="shedLocker">E · Locker room</button></footer>`;
 document.body.append(d);d.showModal();
 const find=(id:string)=>d.querySelector<HTMLElement>("#"+id)!;
 const locker=find("shedLocker") as HTMLButtonElement,call=find("shedCall"),details=find("shedDetails");
 const keys=new Set<string>();
 let spec=initial,pose=spawn,open=true,editing=false,frame=0,previous=performance.now(),nextMove=0,obstacleUntil=0;
 const label=(s:string)=>s.replace(/^shed-/,"").replace(/[-_:]+/g," ");
 const panel=(head:string,body:string)=>{
  const p=document.createElement("p"),h=document.createElement("strong");h.textContent=head;p.append(h,body);details.append(p);
 };
 for(const q of room.doors.filter(q=>q.personnel)){
  const mark=q.id===door.id?"Crew door":"Yard door";
  const limit=815;
  const issues=accessibilityFindings({doors:[{mark,where:"Garage",clearWidth:q.clearWidth,minimum:limit,rule:"Width comparison"}]});
  panel(mark+" · "+q.clearWidth.toFixed(0)+" mm",(q.clearWidth>=limit?"Clear":"Blocked")+" on width · "+limit+" mm reference ("+(issues[0]?.label??"read")+").");
 }
 const approach=garageMove({...initial,mobility:{mode:"manual-wheelchair",frame:"graphite"}},spawn,
  {kind:"roll",length:3700},room.obstacles);
 const shown=(r:ReturnType<typeof garageMove>)=>r.state==="clear"&&r.travelled===1?"Clear":r.state==="blocked"?"Blocked":"Not proven";
 panel("Into the crew room",shown(approach)+" · straight chair sweep with a 10 mm margin (ran).");
 const stair=garageMove({...initial,mobility:{mode:"manual-wheelchair",frame:"graphite"}},{x:11500,y:10000,headingDeg:90},{kind:"roll",length:2500},room.obstacles);
 panel("Mezzanine · "+shown(stair),stair.state==="blocked"?"No step-free route. First contact at "+label(stair.touch?.obstacle??stair.nearest?.obstacle??"the stair")+" (ran).":"Step-free access has not been established.");
 const canvas=d.querySelector("canvas")!,renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.055,90);
 scene.background=new T.Color(0xb8c9d0);scene.fog=new T.Fog(0xb8c9d0,16,47);
 const shed=new T.Group();scene.add(shed,new T.HemisphereLight(0xe8f5ff,0xb1a293,1.85));
 const key=new T.DirectionalLight(0xffedd2,2.2);key.position.set(12,12,-4);key.target.position.set(7,0,-9);
 key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-12,right:12,top:12,bottom:-12});key.shadow.bias=-.0006;scene.add(key,key.target);
 const box=(x:number,y:number,z:number,w:number,b:number,h:number,c:number)=>{
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,b),new T.MeshStandardMaterial({color:c,roughness:.84}));
  mesh.position.set(x,z,-y);mesh.castShadow=true;mesh.receiveShadow=true;shed.add(mesh);return mesh;
 };
 box(5,10,-.065,56,58,.12,0x7d888d);
 const walls:T.Mesh[]=[];
 for(const o of room.obstacles){
  if(o.kind!=="box"||o.z[1]<=0)continue;
  const c=o.id.includes("locker")?0x21526b:o.id.includes("bench")||o.id==="crew-table-top"?0xb87340:o.id.includes("stair")?0x536a74:o.id.includes("leaf")?0xd98a47:o.id.includes("jamb")?0xf59a3d:0xc6ceca;
  const [x,y,z]=[o.x,o.y,o.z].map(v=>(v[0]+v[1])/2000);
  const block=box(x!,y!,z!,(o.x[1]-o.x[0])/1000,(o.y[1]-o.y[0])/1000,(o.z[1]-o.z[0])/1000,c);
  block.rotation.y=(o.rotDeg??0)*Math.PI/180;if(o.z[1]>1500)walls.push(block);
 }
 for(const g of flights){
  const f=g.flight,b=g.slab,a=f.ascentDeg*Math.PI/180,C=Math.cos(a),S=Math.sin(a);
  const u=(b.from+b.to)/2,v=(b.left+b.right)/2;
  const deck=box((f.foot.x+C*u-S*v)/1000,(f.foot.y+S*u+C*v)/1000,
   (g.floorMm+f.risers*f.riserMm-b.thickness/2)/1000,(b.to-b.from)/1000,(b.right-b.left)/1000,b.thickness/1000,0x536a74);
  deck.rotation.y=a;
 }
 // Floor markings and room signs are visual guides. All colliders come from the shed.
 for(const side of [-1,1])box(9.7,openingY/1000+side*.56,.003,2.6,.055,.006,0xffc25d);
 for(let i=0;i<5;i++)box(9.1+i*.45,openingY/1000,.005,.2,.05,.008,0xf8eee0);
 for(let i=0;i<4;i++){
  box(7.74,6.85+.395*i,1,.024,.37,1.74,0x315d71);
  box(7.718,6.86+.395*i,1.4,.025,.17,.05,0xf2af58);
 }
 const sign=document.createElement("canvas");sign.width=768;sign.height=144;
 const ctx=sign.getContext("2d")!;ctx.fillStyle="#172936";ctx.fillRect(0,0,768,144);
 ctx.fillStyle="#ff9b48";ctx.fillRect(0,0,20,144);ctx.font="bold 66px system-ui";ctx.fillStyle="white";ctx.fillText("C–01   CREW ROOM",54,95);
 const texture=new T.CanvasTexture(sign);texture.colorSpace=T.SRGBColorSpace;
 const notice=new T.Mesh(new T.PlaneGeometry(2.1,.394),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}));
 notice.rotation.y=Math.PI/2;notice.position.set(8.74,2.5,-openingY/1000);shed.add(notice);
 let player=new CrewAvatar(kit,spec);scene.add(player.root);
 const inRoom=()=>pose.x>4700&&pose.x<8450&&pose.y>6690&&pose.y<10810;
 const say=(message:string)=>{if(call.textContent!==message)call.textContent=message};
 const updateInfo=()=>{
  const inside=inRoom();locker.disabled=!inside;
  find("shedBody").textContent=(seated(spec)?"Chair · 680 × 1,025 mm":"Walking · "+Math.round(2000*binding(spec).collisionRadiusM)+" mm wide")+" · "+binding(spec).eyeHeightM.toFixed(2)+" m eye height · free roam";
  say(inside?"Inside C–01 · E opens the locker":"Follow the amber line through the crew door.");
 };
 updateInfo();
 function reset(){keys.clear();pose=spawn;obstacleUntil=0;updateInfo()}
 function change(){
  if(!inRoom()||editing)return;
  editing=true;keys.clear();
  edit(spec,s=>{
   if(!open)return;
   scene.remove(player.root);player.dispose();spec=s;player=new CrewAvatar(kit,spec);scene.add(player.root);
   // Keep the new hull clear of the lockers even after a mobility change.
   pose={x:6350,y:8850,headingDeg:0};editing=false;updateInfo();locker.focus();
  });
 }
 function keyEvent(e:KeyboardEvent){
  if(editing||!open)return;
  if(e.code==="KeyE"&&e.type==="keydown"&&!e.repeat){e.preventDefault();change();return}
  if(!["KeyW","KeyS","KeyA","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code))return;
  e.preventDefault();e.stopPropagation();
  if(e.type==="keydown")keys.add(e.code);else keys.delete(e.code);
 }
 const release=()=>keys.clear();
 const held=(a:string,b:string)=>Number(keys.has(a)||keys.has(b));
 const ray=new T.Raycaster(),target=new T.Vector3();
 function draw(t:number){
  if(!open)return;
  const dt=Math.max(0,Math.min(.1,(t-previous)/1000));previous=t;
  frame=requestAnimationFrame(draw);if(editing)return;
  const speed=held("KeyW","ArrowUp")-held("KeyS","ArrowDown"),steer=held("KeyA","ArrowLeft")-held("KeyD","ArrowRight");
  if((speed||steer)&&t>=nextMove){
   nextMove=t+99;
   const length=speed*180,deg=steer*9;
   const move:ChairMove=!speed||pose.stair&&steer?{kind:"spin",deg}:steer?{kind:"arc",radius:180*20/Math.PI,side:steer>0?"left":"right",deg:9*speed}:{kind:"roll",length};
   const r=garageMove(spec,pose,move,room.obstacles,flights);
   pose=r.end;locker.disabled=!inRoom();
   const who=r.touch,obstacle=who?.obstacle??r.nearest?.obstacle;
   if(r.assisted&&obstacle){obstacleUntil=t+520;say("Blocked ahead · "+label(obstacle)+" · guided around")}
   else if(t>=obstacleUntil||r.travelled<1)say(r.stairCall??(shown(r)+(r.travelled<1&&obstacle?" · "+(who?who.layer+" at ":"")+label(obstacle):inRoom()?" · E opens the locker":" · garage floor")));
  }
  const a=pose.headingDeg*Math.PI/180,x=pose.x/1000,z=-pose.y/1000;
  const foot=(pose.stair?.heightMm??0)/1000;
  player.root.position.set(x,foot,z);player.root.rotation.y=Math.PI/2+a;
  const action=seated(spec)?(steer?"chair_turn":speed?"chair_push":"sit"):(speed||steer?"walk":"idle");
  if(player.actionName!==action)player.setAction(action);
  const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
  if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio())){
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  const eye=binding(spec).eyeHeightM;
  camera.position.set(x-3.05*Math.cos(a),foot+eye+1.05,z+3.05*Math.sin(a));
  target.set(x+.7*Math.cos(a),foot+eye*.69,z-.7*Math.sin(a));camera.lookAt(target);
  for(const wall of walls)wall.visible=true;
  ray.set(camera.position,target.clone().sub(camera.position).normalize());ray.far=camera.position.distanceTo(target)-.55;
  for(const hit of ray.intersectObjects(walls,false))hit.object.visible=false;
  player.update(dt,camera);renderer.render(scene,camera);
 }
 find("garageWalkClose").onclick=()=>d.close();find("shedReset").onclick=reset;locker.onclick=change;
 d.addEventListener("keydown",keyEvent);d.addEventListener("keyup",keyEvent);window.addEventListener("blur",release);
 d.addEventListener("close",()=>{
  open=false;cancelAnimationFrame(frame);window.removeEventListener("blur",release);
  player.dispose();texture.dispose();shed.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}});
  renderer.dispose();d.remove();onClose();
 },{once:true});
 shed.updateMatrixWorld(true);frame=requestAnimationFrame(draw);
}
