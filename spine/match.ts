import {type Command} from "../../../moves-answer/packages/bim-kernel/src/index";
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {Button,HASH_EVERY,type Match,type Mechanic,type CrewState,type Input,type Shot,type Call} from "./contract";
import {connect} from "./sync";
import {switchPower} from "./power";
import {installDigSite} from "../dig/site";
import {makeExcavation} from "../earthwork";
import {pitBarricades,PAD} from "../mech/dig";
import {buildWorld,obstaclesFromModel} from "../world";
import {initDoors,createDoors} from "../mech/safety";
import {lowBridge} from "../mech/bridge";
import {crewBoxes,posedVehicle} from "../mech/bodies";
import {createOverwatch,overwatchMechanic,readOverwatchPings} from "../mech/overwatch";
import {initialBeacon} from "../mech/beacon";
import {PICKUP,PADS} from "../game";
import {createModeState,emitModeEvent,advanceMode,beaconFrame,forceDrop,type ModeId} from "../mode-host";
import {seedLivingYard,createLivingYard} from "../living-yard";
import {glassOffice} from "../mech/glass";
import {boxedIn} from "../mech/boxedin";
import {replayWorker} from "../mech/replay-worker";
import {bindCrew,type BodyMode,type CrewLooks} from "../crew-state";
import {SURF_VERSION} from "../physics/surface";
import type {TrapDispatch} from "../mech/trap-worker";
import {bot,roster,BOT_RULES_VERSION} from "./bots";
import {drive,stand,shoot,foam,sight} from "./referee";
import {WALK_CIRCLE_RULE} from "../avatar/walk-rule";
import {checkpoint,modelSha} from "./history";
import {worksSite} from "../works-site";
import {liveEdits} from "../works-edits";
import {createLoadYard} from "../works-load";
import {createWorksYard} from "../works-yard";
import {createWorksDrive,worksElevation} from "../works-drive";
import {setupWorks} from "../works-map";
import {worksMast} from "../works-equipment";
import {worksBeam} from "./referee";
import {tagBasis} from "../modes/tag";
import {fleet,install,dispatcher,controls,linkRiders,loaded,transferBot} from "./boarding";
import {orderedLog} from "./events";
import {isToyboxRule,type ToyboxRule} from "../toybox/rules";
import {createCrossdockToybox} from "../toybox/crossdock";

import {IDLE_INPUT,snapshotInput,snapshotInputFrame} from "./input-frame";
export const idle=IDLE_INPUT;
export type MapId="works"|"crossdock";
export type MatchOptions={walkRule?:typeof WALK_CIRCLE_RULE;pourL2?:1;boarding?:boolean;bodyMode?:BodyMode;crewLooks?:CrewLooks;botRules?:typeof BOT_RULES_VERSION;physics?:typeof SURF_VERSION;map?:MapId;mode?:ModeId; variant?:"classic"|"infection";scriptId?:string;customGrid?:boolean;busyRigs?:boolean;trip?:number;district?:string;toys?:ToyboxRule};
export async function newMatch(seed=5308,crews=roster(),dispatch?:TrapDispatch,replay?:Match["workerResults"],options:MatchOptions={}){
 if(crews.length<2||crews.length>8||new Set(crews.map(c=>c.id)).size!==crews.length||new Set(crews.map(c=>c.team)).size!==2||crews.some(c=>![0,1].includes(c.team)))throw Error("Choose 2–8 unique crews on two teams");
 if(options.walkRule!==undefined&&options.walkRule!==WALK_CIRCLE_RULE)throw Error("Unknown walker rule.");
 if(options.physics!==undefined&&options.physics!==SURF_VERSION)throw Error("Unknown movement rules.");
 if(options.botRules!==undefined&&options.botRules!==BOT_RULES_VERSION)throw Error("Unknown bot rules.");
 if(options.toys!==undefined&&!isToyboxRule(options.toys))throw Error("Unknown toys rule.");
 // A fixed tape from an earlier v4 build has no producer tag. Keep its original hashed options.
 if(replay===undefined)options={...options,botRules:BOT_RULES_VERSION};
 const playback=replay===undefined?undefined:replayWorker(replay);
 bindCrew(crews,options.bodyMode,options.crewLooks);
 const map=options.map??"crossdock",works=map==="works";
 if(options.pourL2!==undefined&&(options.pourL2!==1||!works||options.mode!=="the-pour"))throw Error("POUR-L2 v1 is a Works The Pour rule only");
 if(!works&&map!=="crossdock")throw Error("Unknown arena");
 // The wider ranked walker previously touched the tunnel at x = ±11.6 m.
 // Shift only the personalised Crossdock start inwards. Authored scripts stay fixed.
 if(!works&&options.crewLooks&&!options.customGrid)for(const c of crews)
  if(c.def.type==="walker"&&Math.abs(c.pose.x)===11600&&c.pose.y===4400)c.pose={...c.pose,x:Math.sign(c.pose.x)*11350};
 const site=works?worksSite():undefined,base=site?.base;
 const model=site?.model??seedLivingYard(buildWorld()),sheet=createOverwatch(model);
 const mode=options.mode??"capture-the-beacon",variant=options.variant??"classic";
 if(!works&&crews.some(c=>c.def.type==="chair"))throw Error("Select The Works for this shift.");
 if(works&&mode==="commissioning")throw Error("Select Crossdock for practice.");
 const layout=works?setupWorks(crews,seed,options):undefined;
 const surveyor=crews.find(c=>c.human)??crews[0];
 const crewInfo=crews.map(c=>({id:c.id,team:mode==="commissioning"?"0":String(c.team),machine:c.def.type==="chair"&&mode==="capture-the-beacon"?"walker":c.def.type,
  ...(mode==="yard-tag"&&variant==="classic"&&c===surveyor?{role:"surveyor" as const}:{})}));
 const timed=works&&mode==="certified-time-trial";
 const entrants=timed?(crews.some(c=>c.human)?crews.filter(c=>c.human).slice(0,2):crews.slice(0,1)):crews;
 const isRacer=(c:CrewState)=>entrants.includes(c);
 const modeState=createModeState(mode,seed,crewInfo.filter((_,i)=>isRacer(crews[i])),{beaconBoard:layout?.board??{pickup:PICKUP,pads:{"0":PADS[0],"1":PADS[1]}},variant,scanGate:5});
 const state={policy:"common bim-sync features + documents:sheet_markups",options:{...options,map,mode,variant},spawn:crews.map(c=>({...c.pose})),plan:sheet.state,beacon:{...initialBeacon(),...layout?.board.pickup},pings:[],shots:[],foam:[],bots:{},blocked:{},ready:{},respawn:{},tags:[0,0]};
 const m:Match={seed,crews,model,tick:0,mech:new Map(),modeState,seq:0,log:orderedLog(state),scores:[0,0],rng:seed>>>0,last:{},inputs:[],hashes:[],workerResults:[],replay:replay!==undefined,state};
 if(layout)m.state.worksMap=layout;
 if(options.boarding)install(m);
 const rides=fleet(m);
 const crewIds=new Set(crews.map(c=>c.id));
 let hub=await connect(model,[...crewIds],options.crewLooks);
 const mechanics:Mechanic[]=[];
 let walls:PathObstacle[]=[],rim:PathObstacle[]=[];
 async function apply(commands:readonly Command[],crew?:string){
  if(!commands.length)return;
  for(const command of commands){
   const {model,seq}=await hub.apply([command],crew);
   m.model=model;m.seq=seq;m.log.push({tick:m.tick,command,crew,seq});
  }
  // A drawing annotation or a bay's named switch position has no static
  // driving solid. Dynamic mechanisms still receive the new model below.
  const geometryChanged=commands.some(command=>command.type!=="add_sheet_markup"&&
    !(command.type==="set_part_position"&&command.ids.every(id=>/^bay-[ew]-(north|south)-switch$/.test(id))));
  if(geometryChanged&&!works){
   walls=obstaclesFromModel(m.model);
   rim=m.model.elements[PAD]?pitBarricades(m.model):[];
  }
  for(const mech of mechanics)mech.onModelChange?.(m);
 }
 try{if(!works)await installDigSite({apply});await apply(sheet.commands)}catch(e){hub.close();throw e}
 const excavator=makeExcavation(m,apply);
 m.state.mapSha=modelSha(m.model);
 const yard=works?(options.busyRigs?createLoadYard(m):createWorksYard(m,false)):undefined;
 let roads=base?createWorksDrive(base):undefined,beamBase=base;
 const edits=base&&yard&&"bank" in yard?liveEdits(m,yard,base,()=>hub,next=>{
  roads=next.roads;beamBase=next.fixed;hub=next.hub;
  for(const k of mechanics)k.onModelChange?.(m);
 }):undefined;
 let stepping=false,preparing=false;
 async function prepareFrame(frame:Record<string,Input>){
  if(!edits||!Object.values(frame).some(i=>i.action?.elementId==="works-trench"))return;
  if(stepping||preparing)throw Error("Referee busy preparing the Works");
  const controls=snapshotInputFrame(frame,crewIds,false);
  preparing=true;
  try{await edits.prepare(controls)}finally{preparing=false}
 }
 if(!works)initDoors(m);
 const doors=createDoors(),bridge=lowBridge(),living=createLivingYard();
 // The other seven crews share one posed hull until their serial turn.
 // Invalidate on every axle, heading, deck, mast or machine change.
 const cachedCrew=new WeakMap<CrewState,{def:CrewState["def"];x:number;y:number;z:number;h:number;mast:number;boxes:PathObstacle[]}>();
 function currentBoxes(c:CrewState){
  const p=c.pose,b=cachedCrew.get(c);
  if(b&&b.def===c.def&&b.x===p.x&&b.y===p.y&&b.z===p.z&&b.h===p.h&&b.mast===c.mast)return b.boxes;
  const boxes=crewBoxes(c);
  cachedCrew.set(c,{def:c.def,x:p.x,y:p.y,z:p.z,h:p.h,mast:c.mast,boxes});
  return boxes;
 }
 function obstaclesFor(c:CrewState){
  if(yard&&roads){
   const obstacles=[...roads.obstaclesFor(m,c,yard.obstacles())];
   for(const other of crews)if(other.id!==c.id)obstacles.push(...currentBoxes(other));
   if(rides)for(const rig of rides.parked)obstacles.push(...currentBoxes(rig));
   return "access" in yard ? yard.access(c,obstacles) : obstacles;
  }
  return [...walls,...rim,...[...m.crews,...(rides?.parked??[])].filter(o=>o.id!==c.id).flatMap(crewBoxes),...mechanics.flatMap(k=>k.obstaclesFor?.(m,c)??[])];
 }
 const transfers=rides?dispatcher(m,obstaclesFor,(c,i)=>yard?.action(c,i)):undefined;
 const glass=glassOffice((m,c)=>m.state.shots.find((s:Shot)=>s.crew===c.id&&s.tick===m.tick));
 if(yard&&base)mechanics.push(overwatchMechanic(m.state.plan),worksMast(obstaclesFor),worksBeam(()=>beamBase!,()=>yard.obstacles()));
 else{
  mechanics.push(doors,bridge,glass,overwatchMechanic(m.state.plan),boxedIn((_,c)=>obstaclesFor(c),dispatch,playback),living.mechanic);
  if(options.toys==="toybox-2")mechanics.push(createCrossdockToybox(m));
 }
 if(!works)living.mechanic.onModelChange?.(m);
 // Resolve the initially closed leaves once while constructing every match.
 // First paint, starting-grid checks and replay all read the same mechanism pose.
 try{if(!works)m.log.push(...doors.preStep!(m))}catch(error){hub.close();throw error}
 const call=(c:CrewState,text:string)=>m.log.push({crew:c.id,tick:m.tick,call:{basis:"game-rule",text}});
 function canPlace(c:CrewState,p:CrewState["pose"]){
  const r=checkSweptPath({vehicle:posedVehicle({...c,pose:p}),start:{x:p.x,y:p.y,headingDeg:p.h},segments:[{kind:"straight",length:1}],obstacles:obstaclesFor(c)});
  return r.state==="clear"&&r.clearance.every(o=>o.lower>=60);
 }
 function warmup(){
  for(let j=0;j<30;j++){
   const c=crews[j%crews.length];
   if(!canPlace(c,c.pose))throw Error("Spawn obstructed · "+c.id+" @ "+[c.pose.x,c.pose.y].join(",")+" · "+JSON.stringify(checkSweptPath({vehicle:posedVehicle(c),start:stand(c),segments:[{kind:"straight",length:1}],obstacles:obstaclesFor(c)}).clearance.filter(o=>o.lower<60).slice(0,4)));
  }
 }
 function stairs(c:CrewState){
  if(c.def.type!=="walker")return;
  const p=c.pose,s=Math.sign(p.x);
  if(p.level==="mezzanine"||p.level==="dock"&&Math.abs(Math.abs(p.x)-4200)<650&&Math.abs(p.y-7100)<900){
   const up=p.level==="dock";
   if(!up&&Math.abs(p.y-6300)>950)return;
   const next={...p,x:(s||1)*(up?3250:4200),y:up?6300:7100,z:up?5200:1200,level:up?"mezzanine":"dock"};
   if(canPlace(c,next)){c.pose=next;c.zones=[next.level];call(c,up?"Climbed to gallery":"Back on dock")}
   return;
  }
  if(Math.abs(Math.abs(p.x)-9000)>2400||Math.abs(p.y-4400)>900)return;
  const up=p.level==="yard",next={...p,x:s*(up?8100:10300),y:4400,z:up?1200:0,level:up?"dock":"yard"};
  if(canPlace(c,next)){c.pose=next;c.zones=[next.level];call(c,up?"Climbed to dock":"Returned to yard")}
 }
 async function act(c:CrewState,input:Input,button:Button){
  const s=m.state,key=c.id+"/"+button;
  if(transfers&&button===Button.Use&&c.holdUntil<=m.tick){
   const id=input.action?.elementId??"";
   if(id==="cab"){if(s.ready["cab/"+c.id]>m.tick)return;s.ready["cab/"+c.id]=m.tick+20;transfers.use(c);return}
   if(works&&controls.includes(id)){transfers.request(c,id);return}
  }
  if(m.tick<(s.ready[key]??0)||c.holdUntil>m.tick)return;
  s.ready[key]=m.tick+({1:210,2:180,4:30,8:30,16:60,32:60}[button]??1);
  let shot:Shot|undefined;
  if(yard&&(button===Button.Use||button===Button.Walk)){
   if(input.action?.elementId!=="works-trench")yard.action(c,input);
   return;
  }
  if(button===Button.Walk){stairs(c);return}
  if(button===Button.Laser){
   shot=shoot(m,c,input,mechanics);
   if(mode==="yard-tag"&&shot.tagged&&shot.hit&&shot.transmission>=.5)
    emitModeEvent(m,{kind:"tag",basis:tagBasis.laser,method:"laser",by:c.id,victim:shot.hit,transmission:shot.transmission});
  }
  if(button===Button.Foam){
   if(works){call(c,"Foam is available at Crossdock");return}
   const f=foam(m,c,input,mechanics);
   if(f){await apply([f.command],c.id);s.foam.push(f.barrier);call(c,"Foam deployed · 30 s")}
   else call(c,"No room for foam");
   return;
  }
  if(button===Button.Use){
   const id=input.action?.elementId;
   if(id==="d9-dig"){await excavator.actuate(c.id);return}
   if(id==="d9-trench-box"){await excavator.useTrenchBox(c.id);return}
   if(id==="d10-bridge-leaf"){
    const up=input.action?.raise??input.action?.open??(m.mech.get(id)!.target===0);
    living.bridge.request(m,up);call(c,up?"Bridge lift requested":"Bridge return requested");return;
   }
   if(id==="d10-scissor-platform"){
    const stop=(input.action?.raise??(m.mech.get(id)!.target===0))?"mezz":"yard";
    const ok=living.scissor.request(m,stop);
    call(c,ok?"Lift requested · "+stop:"Lift held · close both gates");return;
   }
   if(id==="d10-scissor-gate"){
    const stop=living.scissor.heightMm()===0?"yard":"mezz";
    const open=input.action?.open??(m.mech.get(id+"-"+stop)!.value===0);
    const ok=living.scissor.gate(m,stop,open);
    call(c,ok?"Gate "+(open?"open":"closed"):"Gate held · wait for landing");return;
   }
   if(id==="lp-y"){switchPower(m,id,c.id,input.action?.power);return}
   if(id==="wl-w"||id==="wl-e"){
    const tower=m.model.elements[id];
    if(tower?.kind==="part")sight(m,mechanics,{...tower.position,z:4200},{...c.pose,z:c.pose.z+c.def.cab},"work-light");
    switchPower(m,id,c.id,input.action?.power);return;
   }
   if(c.def.type==="broom"){
    const f=s.foam.find((b:any)=>Math.hypot(c.pose.x+7400*Math.cos(c.pose.h*Math.PI/180)-b.x,c.pose.y+7400*Math.sin(c.pose.h*Math.PI/180)-b.y)<3600);
    if(f){f.until=m.tick;call(c,"Brush cleared foam");return}
   }
   if(input.action?.crank)s.ready[key]=m.tick+1;
  }
  for(const k of mechanics){
   const a=k.onAction?.(m,c,button,input,shot);if(!a)continue;
   if(a.commands)await apply(a.commands,c.id);
   for(const line of a.calls??[])m.log.push({tick:m.tick,crew:c.id,call:line});
  }
  if(button===Button.Ping){
   const seen=readOverwatchPings(s.plan,m.model,true);
   for(const p of seen)if(p.author===c.id&&!s.pings.some((a:any)=>a.markupId===p.markupId)&&p.markupId.endsWith("-"+m.tick))s.pings.push({...p,team:c.team,until:m.tick+600});
  }
 }
 async function step(inputs:Record<string,Input>={},fromLog=false){
  if(stepping||preparing)throw Error("Referee already processing a fixed tick");
  const controls=snapshotInputFrame(inputs,crewIds,fromLog);
  stepping=true;
  try{await stepAccepted(controls)}finally{stepping=false}
 }
 async function stepAccepted(inputs:Readonly<Record<string,Input>>){
  const s=m.state,t=m.tick,n=crews.length;
  edits?.begin(inputs);
  if(s.earthwork?.pending)await excavator.advance();
  yard?.advance();transfers?.advance();
  const order=Array.from({length:n},(_,j)=>crews[(j+t+(seed>>>0))%n]);
  for(const k of mechanics)for(const e of k.preStep?.(m)??[]){
   m.log.push(e);
   if(e.call?.text.startsWith("Safety reverse"))await apply([{type:"set_part_position",ids:[(e.call.detail as any).door+"-switch"],position:"open"}]);
   if(e.tagOut){
    const c=crews.find(x=>x.id===e.tagOut!.victim)!;s.tags[1-c.team]++;c.v=0;c.holdUntil=t+240;s.respawn[c.id]=t+240;
    if(mode==="capture-the-beacon")forceDrop(m,c,"tag-out");
    if(mode==="yard-tag"&&s.boxed?.[c.id]?.lastVerdict?.tick===t&&s.boxed[c.id].lastVerdict.call.basis==="certified")
     emitModeEvent(m,{kind:"tag",basis:tagBasis.confinement,method:"confinement",by:e.tagOut.by,victim:e.tagOut.victim});
   }
   if(e.stallDrop&&mode==="capture-the-beacon")forceDrop(m,crews.find(c=>c.id===e.stallDrop)!,"stall");
   if(mode==="commissioning"&&e.crew&&e.challenge&&!m.modeState.state.stamps.includes(e.challenge.item))
    emitModeEvent(m,{kind:"commission",crew:e.crew,item:e.challenge.item,basis:"game rule",receipt:e.challenge.part+"@"+m.tick});
  }
  playback?.finishTick(t);
  const frame:Record<string,Input>=Object.create(null);
  for(const [index,c] of crews.entries()){
   if(s.respawn[c.id]<=t&&canPlace(c,s.spawn[index])){c.pose={...s.spawn[index]};delete s.respawn[c.id];call(c,"Back in play")}
   if(!c.human){
    const replan=t===0||(t+index*3)%15===0;
    if(replan)s.bots[c.id]=inputs[c.id]??(isRacer(c)?snapshotInput((rides&&transferBot(m,c))||bot(m,c,obstaclesFor(c))):idle);
   }
   frame[c.id]=inputs[c.id]??(c.human?m.last[c.id]:s.bots[c.id])??idle;
  }
  Object.freeze(frame);m.inputs.push(frame);m.last=frame;
  for(const c of order){
   if(rides&&(rides.riding[c.id]||rides.boarding[c.id]))continue;
   if(yard&&!yard.canDrive(c)){c.v=0;continue}
   drive(m,c,frame[c.id],rides&&c.def.type==="flatbed"?loaded(m,c):yard?posedVehicle(c):bridge.vehicleFor(m,c),obstaclesFor(c).filter(o=>!rides||!o.id.startsWith('["crew",')||!Object.entries(rides.riding).some(([id,r])=>r.rig===rides.driver[c.id]&&o.id.startsWith('["crew","'+id+'",'))));
   if(yard)worksElevation(c);
  }
  if(rides){linkRiders(m);transfers!.items()}
  for(const c of order){
   const i=frame[c.id];
   for(const button of [Button.Laser,Button.Foam,Button.Mast,Button.Use,Button.Ping,Button.Walk])if(i.buttons&button)await act(c,i,button);
  }
  const expired=s.foam.filter((x:any)=>x.until<=t);
  if(expired.length){await apply([{type:"delete_elements",ids:expired.map((x:any)=>x.id),policy:"refuse"}]);s.foam=s.foam.filter((x:any)=>x.until>t)}
  if(mode==="capture-the-beacon")beaconFrame(m);
  advanceMode(m,t+1);
  for(const c of crews){
   const zone=m.model.elements["shed-front"]&&c.pose.x>38000?"annex":c.pose.level;
   if(c.zones[0]!==zone)c.zones=[zone];
  }
  s.shots=s.shots.filter((x:Shot)=>t-x.tick<12);s.pings=s.pings.filter((p:any)=>p.until>t);
  // Presence is sent at 20 Hz. Every client receives the full roster snapshot.
  if((t+1)%3===0){
   hub.inputBundle({firstTick:t-2,ticks:m.inputs.slice(-3)});
   hub.presence(crews);
  }
  if(++m.tick%HASH_EVERY===0)m.hashes.push(checkpoint(m));
 }
 // The stationary Works dispatch session has no network input bundles.
 return {m,step,apply,warmup,obstaclesFor,mechanics,yard,prepareFrame,beginWorksEdit:edits?.begin,prepareDig:excavator.prepare,close:()=>{edits?.close();hub.close()},get metrics(){return hub.metrics},
  get lastPacket(){return hub.lastPacket}};
}
export type Game=Awaited<ReturnType<typeof newMatch>>;
