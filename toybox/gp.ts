import type {Race,Runner} from "../prix/race";
import {point} from "../prix/course";
import type {Pose} from "../spine/contract";
import {digest} from "../spine/history";
import type {ToyActionPrompt,ToySpec} from "./rules";

export const GP_TOY_SPECS:readonly ToySpec[]=[
 {
  id:"swing-bridge",
  name:"Swing Bridge",
  actionId:"toy-swing-bridge",
  label:"SWING",
  decisionSec:1.8,
  placement:"Gate 1 Bridge south bypass (mm 190,000; First Bell: Gate 4 Crossdock 8 bypass)",
  why:"Gives the causeway bypass a real timing choice instead of a free detour when the lift bridge is up.",
 },
 {
  id:"hangar-door",
  name:"Roll-Up Hangar Door",
  actionId:"toy-hangar-door",
  label:"SIGNAL",
  decisionSec:1.8,
  placement:"Gate 3 North bank (mm 58,000; First Bell: Gate 2 Forge mm 46,000)",
  why:"Puts an interactive shutter gate on the Leg 1-to-2 transition: signal early to roll through for 15 s or wait on the auto-loop.",
 },
 {
  id:"gantry-crane",
  name:"Rolling Gantry Crane",
  actionId:"toy-gantry-crane",
  label:"JOG",
  decisionSec:1.5,
  placement:"Gate 5 Crane turn (mm 62,000; First Bell: Gate 1 East straight mm 54,000)",
  why:"Sweeps laterally across the 96 m Crane turn straight; jog-brake the bogie out of the lane or yield for its crossing.",
 },
 {
  id:"drop-zone",
  name:"Tower-Crane Load Drop Zone",
  actionId:"toy-drop-zone",
  label:"HOLD",
  decisionSec:1.0,
  placement:"Gate 6 Needle alley inside lane (mm 94,000; First Bell: Gate 8 Service hatch mm 74,000)",
  why:"Rewards the tight inside cut with speed while adding a 1.0 s shadow warning drop pad: call HOLD, brake, or take the outside bypass.",
 },
 {
  id:"scissor-lift",
  name:"Scissor-Lift Shortcut",
  actionId:"toy-scissor-lift",
  label:"RIDE",
  decisionSec:1.6,
  placement:"Gate 7 Rail apron (apron mm 36,000-74,000 to gallery exit mm 130,000; First Bell: Gate 5 West riser)",
  why:"Press A on the boarding apron to rise onto the overhead express gallery (1.38x burst, one rig per 5 s lift cycle).",
 },
 {
  id:"belt-boost",
  name:"Conveyor Belt Boost Lane",
  actionId:"toy-belt-boost",
  label:"ENGAGE",
  decisionSec:1.5,
  placement:"Gate 9 Batch bend straight (mm 26,000-94,000; First Bell: Gate 4 Crossdock 8 inside mm 210,000-280,000)",
  why:"Alternating 68 m telescoping belt before the final corner: press A to flip reverse drag (0.78x) into forward boost (1.34x).",
 },
];

export interface DriveModifier{
 target:number;
 stopMm:number;
 accelMul:number;
}
export interface SwingBridgeState{
 gate:number;
 lane:number;
 mm:number;
 stopMm:number;
 apronStart:number;
 apronEnd:number;
 phase:number;
 holdUntil:number;
 ready:number;
 openAngle:number; // 0 = closed/passable, 1 = swung open/blocked
 warn:boolean;
 blocked:boolean;
}
export interface HangarDoorState{
 gate:number;
 lane:number;
 mm:number;
 stopMm:number;
 apronStart:number;
 apronEnd:number;
 openReady:number;
 openUntil:number;
 autoAt:number;
 lift:number; // 0 = closed, 1 = open
 blocked:boolean;
}
export interface GantryCraneState{
 gate:number;
 lane:number;
 mm:number;
 stopMm:number;
 apronStart:number;
 apronEnd:number;
 phase:number;
 clock:number;
 jogUntil:number;
 ready:number;
 offsetMm:number;
 warn:boolean;
 blocked:boolean;
}
export interface DropZoneState{
 gate:number;
 lane:number;
 mm:number;
 stopMm:number;
 apronStart:number;
 apronEnd:number;
 phase:number;
 clock:number;
 holdUntil:number;
 ready:number;
 loadZ:number;   // metres above road (10.5 high -> 0.6 lowered)
 shadow:number;  // 0..1 expanding warning shadow on asphalt
 warn:boolean;
 blocked:boolean;
}
export interface ScissorLiftState{
 gate:number;
 lane:number;
 apronStart:number;
 apronEnd:number;
 exitMm:number;
 rider:number;
 boardMm:number;
 ready:number;
 deckZ:number; // 0..3.6 m visual platform height
}
export interface BeltBoostState{
 gate:number;
 lane:number;
 startMm:number;
 endMm:number;
 apronStart:number;
 apronEnd:number;
 phase:number;
 overrideUntil:number;
 ready:number;
 dir:1|-1;     // +1 forward boost, -1 reverse drag
 scroll:number;// 0..1 visual chevron offset
}
export interface GpToyboxSnapshot{
 swing:{holdUntil:number;ready:number;openAngle:number;warn:boolean;blocked:boolean};
 hangar:{openReady:number;openUntil:number;autoAt:number;lift:number;blocked:boolean};
 gantry:{clock:number;jogUntil:number;ready:number;offsetMm:number;warn:boolean;blocked:boolean};
 drop:{clock:number;holdUntil:number;ready:number;loadZ:number;shadow:number;warn:boolean;blocked:boolean};
 scissor:{rider:number;boardMm:number;ready:number;deckZ:number};
 belt:{overrideUntil:number;ready:number;dir:1|-1;scroll:number};
 uses:Record<string,number>;
 caught:Record<string,number>;
}

function toyRand(seed:number,salt:number,a:number,b=0){
 let h=(seed^Math.imul(salt+31,0x9e3779b1)^Math.imul(a+17,0x6c8e9cf5)^Math.imul(b+5,0x27d4eb2d))>>>0;
 h=Math.imul(h^(h>>>16),0x45d9f3b);h=Math.imul(h^(h>>>16),0x45d9f3b);
 return (h^(h>>>16))>>>0;
}

const SWING_PERIOD=1080; // 18 s cycle
const SWING_PASS=600;    // 10 s passable
const SWING_WARN=120;    // 2.0 s amber warning
const SWING_HOLD_ADD=210;// 3.5 s latch-hold extension on A
const SWING_COOLDOWN=480;// 8.0 s operator cooldown
const HANGAR_OPEN_TICKS=900; // 15 s open once signalled
const HANGAR_ROLL_UP=15;     // 0.25 s fast roll-up after signal
const HANGAR_AUTO_WAIT=75;   // 1.25 s auto-sensor wait if driver misses SIGNAL
const GANTRY_PERIOD=540;     // 9.0 s full lateral sweep
const GANTRY_HALF_SPAN=11000;// +/-11 m lateral rail travel
const GANTRY_BLOCK_HALF=3200;// +/-3.2 m blocks carriageway
const GANTRY_WARN_HALF=7800; // ~1.0 s strobe warning before crossing
const GANTRY_JOG_TICKS=90;   // 1.5 s crane jog-brake pause
const GANTRY_COOLDOWN=360;   // 6.0 s cooldown
const DROP_PERIOD=600;       // 10.0 s drop cycle
const DROP_IDLE=360;         // 6.0 s hoist high
const DROP_WARN=60;          // 1.0 s shadow warning ahead of drop
const DROP_HOLD_TICKS=105;   // 1.75 s hoist hold on A
const DROP_COOLDOWN=420;     // 7.0 s cooldown
const SCISSOR_COOLDOWN=300;  // 5.0 s lift return cycle
const SCISSOR_BOOST=1.38;    // Express gallery speed multiplier
const SCISSOR_GALLERY_Z=3600;// mm elevated gallery deck height
const BELT_PERIOD=480;       // 8.0 s belt direction cycle
const BELT_FORWARD=300;      // 5.0 s forward, 3.0 s reverse
const BELT_OVERRIDE_TICKS=240;// 4.0 s forward overdrive on A
const BELT_COOLDOWN=480;     // 8.0 s operator cooldown
const BELT_BOOST_MUL=1.34;
const BELT_DRAG_MUL=0.78;

export class GpToybox{
 readonly swing:SwingBridgeState;
 readonly hangar:HangarDoorState;
 readonly gantry:GantryCraneState;
 readonly drop:DropZoneState;
 readonly scissor:ScissorLiftState;
 readonly belt:BeltBoostState;
 readonly uses:Record<string,number>={"swing-bridge":0,"hangar-door":0,"gantry-crane":0,"drop-zone":0,"scissor-lift":0,"belt-boost":0};
 readonly caught:Record<string,number>={"swing-bridge":0,"hangar-door":0,"gantry-crane":0,"drop-zone":0,"scissor-lift":0,"belt-boost":0};
 private readonly caughtTick=new Map<string,number>();

 constructor(readonly race:Race){
  const bell=race.fit.bell;
  this.swing={
   gate:bell?4:1,
   lane:1,
   mm:190000,
   stopMm:182000,
   apronStart:154000,
   apronEnd:186000,
   phase:toyRand(race.config.seed,101,bell?1:0)%SWING_PERIOD,
   holdUntil:-1,
   ready:0,
   openAngle:0,
   warn:false,
   blocked:false,
  };
  this.hangar={
   gate:bell?2:3,
   lane:0,
   mm:bell?46000:58000,
   stopMm:bell?43000:55000,
   apronStart:bell?16000:26000,
   apronEnd:bell?44000:56000,
   openReady:-1,
   openUntil:-1,
   autoAt:-1,
   lift:0,
   blocked:true,
  };
  this.gantry={
   gate:bell?1:5,
   lane:0,
   mm:bell?54000:62000,
   stopMm:bell?48000:56000,
   apronStart:bell?18000:26000,
   apronEnd:bell?50000:58000,
   phase:toyRand(race.config.seed,103,bell?1:0)%GANTRY_PERIOD,
   clock:0,
   jogUntil:-1,
   ready:0,
   offsetMm:GANTRY_HALF_SPAN,
   warn:false,
   blocked:false,
  };
  this.drop={
   gate:bell?8:6,
   lane:0,
   mm:bell?74000:94000,
   stopMm:bell?68000:88000,
   apronStart:bell?46000:60000,
   apronEnd:bell?70000:90000,
   phase:toyRand(race.config.seed,104,bell?1:0)%DROP_PERIOD,
   clock:0,
   holdUntil:-1,
   ready:0,
   loadZ:10.5,
   shadow:0,
   warn:false,
   blocked:false,
  };
  this.scissor={
   gate:bell?5:7,
   lane:0,
   apronStart:bell?42000:36000,
   apronEnd:bell?80000:74000,
   exitMm:bell?132000:130000,
   rider:-1,
   boardMm:0,
   ready:0,
   deckZ:0,
  };
  this.belt={
   gate:bell?4:9,
   lane:0,
   startMm:bell?210000:26000,
   endMm:bell?280000:94000,
   apronStart:bell?190000:6000,
   apronEnd:bell?276000:90000,
   phase:toyRand(race.config.seed,106,bell?1:0)%BELT_PERIOD,
   overrideUntil:-1,
   ready:0,
   dir:1,
   scroll:0,
  };
 }

 private noteCaught(id:string,runnerIndex:number){
  const key=id+"/"+runnerIndex;
  const last=this.caughtTick.get(key)??-999;
  if(this.race.tick-last>360){
   this.caught[id]=(this.caught[id]??0)+1;
   this.caughtTick.set(key,this.race.tick);
  }
 }

 private deckOccupied(){
  const s=this.swing;
  return this.race.runners.some(r=>!r.finish&&r.gate===s.gate&&r.route===s.lane&&r.mm>s.stopMm-1000&&r.mm<s.mm+12000);
 }

 begin(){
  const t=this.race.tick;
  const s=this.swing;
  const cycle=(t+s.phase)%SWING_PERIOD;
  const scheduledWarn=cycle>=SWING_PASS&&cycle<SWING_PASS+SWING_WARN;
  const scheduledOpen=cycle>=SWING_PASS+SWING_WARN;
  const heldClosed=t<s.holdUntil||this.deckOccupied();
  if(scheduledOpen&&!heldClosed){
   s.blocked=true;s.warn=false;
   const into=cycle-(SWING_PASS+SWING_WARN),out=SWING_PERIOD-cycle;
   s.openAngle=Math.min(1,Math.min(into,out)/30);
  }else{
   s.blocked=false;
   s.warn=scheduledWarn||(scheduledOpen&&heldClosed);
   s.openAngle=Math.max(0,s.openAngle-1/30);
  }
  // Toy 2: Roll-Up Hangar Door
  const h=this.hangar;
  const underHangar=this.race.runners.some(r=>!r.finish&&r.gate===h.gate&&r.route===h.lane&&r.mm>h.stopMm-500&&r.mm<h.mm+7000);
  if(h.autoAt>=0&&t>=h.autoAt){
   h.openReady=t;h.openUntil=t+HANGAR_OPEN_TICKS;h.autoAt=-1;
  }
  const open=h.openReady>=0&&t>=h.openReady&&t<h.openUntil;
  if(!open&&h.openReady>=0&&t>=h.openUntil){
   if(underHangar)h.openUntil=t+15;
   else{h.openReady=-1;h.openUntil=-1}
  }
  const waitingAtShutter=!open&&h.openReady<0&&this.race.runners.some(r=>!r.finish&&r.gate===h.gate&&r.route===h.lane&&r.mm>=h.stopMm-1500&&r.mm<=h.stopMm+500);
  if(waitingAtShutter&&h.autoAt<0)h.autoAt=t+HANGAR_AUTO_WAIT;
  h.blocked=!(h.openReady>=0&&t>=h.openReady&&t<h.openUntil)&&!underHangar;
  const targetLift=(h.openReady>=0&&t<h.openUntil)||underHangar?1:0;
  h.lift=targetLift>h.lift?Math.min(1,h.lift+1/HANGAR_ROLL_UP):Math.max(0,h.lift-1/30);

  // Toy 3: Rolling Gantry Crane
  const g=this.gantry;
  const underGantry=this.race.runners.some(r=>!r.finish&&r.gate===g.gate&&r.route===g.lane&&r.mm>g.stopMm-500&&r.mm<g.mm+8000);
  const nextPhase=(g.clock+1+g.phase)%GANTRY_PERIOD;
  const half=GANTRY_PERIOD/2;
  const nextU=nextPhase<half?nextPhase/half:(GANTRY_PERIOD-nextPhase)/half;
  const nextOffset=-GANTRY_HALF_SPAN+nextU*2*GANTRY_HALF_SPAN;
  const holdForRig=underGantry&&!g.blocked&&Math.abs(nextOffset)<=GANTRY_BLOCK_HALF;
  if(t>=g.jogUntil&&!holdForRig)g.clock++;
  const gPhase=(g.clock+g.phase)%GANTRY_PERIOD;
  const gU=gPhase<half?gPhase/half:(GANTRY_PERIOD-gPhase)/half;
  const gDir=gPhase<half?1:-1;
  g.offsetMm=Math.round((-GANTRY_HALF_SPAN+gU*2*GANTRY_HALF_SPAN)*1000)/1000;
  g.blocked=Math.abs(g.offsetMm)<=GANTRY_BLOCK_HALF&&!underGantry;
  g.warn=!g.blocked&&Math.abs(g.offsetMm)<=GANTRY_WARN_HALF&&(g.offsetMm*gDir<0);

  // Toy 4: Tower-Crane Load Drop Zone
  const d=this.drop;
  const underDrop=this.race.runners.some(r=>!r.finish&&r.gate===d.gate&&r.route===d.lane&&r.mm>d.stopMm-500&&r.mm<d.mm+6000);
  const nextDropPhase=(d.clock+1+d.phase)%DROP_PERIOD;
  const holdDrop=underDrop&&!d.blocked&&nextDropPhase>=DROP_IDLE+DROP_WARN;
  if(t>=d.holdUntil&&!holdDrop)d.clock++;
  const dPhase=(d.clock+d.phase)%DROP_PERIOD;
  if(dPhase<DROP_IDLE){
   d.warn=false;d.blocked=false;d.shadow=0;d.loadZ=10.5;
  }else if(dPhase<DROP_IDLE+DROP_WARN){
   const u=(dPhase-DROP_IDLE)/DROP_WARN;
   d.warn=true;d.blocked=false;d.shadow=Math.round((0.3+0.7*u)*1000)/1000;
   d.loadZ=Math.round((10.5-5.0*u)*1000)/1000;
  }else{
   d.warn=false;d.blocked=!underDrop;d.shadow=1;
   const liftOut=DROP_PERIOD-dPhase;
   const downIn=dPhase-(DROP_IDLE+DROP_WARN);
   const lowU=Math.min(1,Math.min(downIn/20,liftOut/30));
   d.loadZ=Math.round((5.5-4.9*lowU)*1000)/1000;
  }

  // Toy 5: Scissor-Lift Shortcut
  const sc=this.scissor;
  if(sc.rider>=0){
   const rider=this.race.runners[sc.rider];
   if(!rider||rider.finish||rider.gate!==sc.gate||rider.route!==sc.lane||rider.mm>=sc.exitMm){
    sc.rider=-1;
   }
  }
  const targetDeck=sc.rider>=0?3.6:(t<sc.ready?Math.max(0,3.6*(sc.ready-t)/SCISSOR_COOLDOWN):0);
  sc.deckZ=Math.round((sc.deckZ+(targetDeck-sc.deckZ)*0.22)*1000)/1000;

  // Toy 6: Conveyor Belt Boost Lane
  const b=this.belt;
  const bPhase=(t+b.phase)%BELT_PERIOD;
  b.dir=t<b.overrideUntil||bPhase<BELT_FORWARD?1:-1;
  b.scroll=Math.round((((b.scroll+b.dir*0.045)%1)+1)%1*1000)/1000;
 }

 actionFor(r:Runner):ToyActionPrompt|undefined{
  const t=this.race.tick;
  if(r.finish||r.pit||r.service||r.miss||r.route<0)return undefined;
  const s=this.swing;
  if(r.gate===s.gate&&r.route===s.lane&&r.mm>=s.apronStart&&r.mm<=s.apronEnd&&s.ready<=t){
   return {actionId:"toy-swing-bridge",label:"SWING",code:"Space"};
  }
  const h=this.hangar;
  if(r.gate===h.gate&&r.route===h.lane&&r.mm>=h.apronStart&&r.mm<=h.apronEnd&&(h.openReady<0||(t>=h.openReady&&h.openUntil-t<=180))){
   return {actionId:"toy-hangar-door",label:"SIGNAL",code:"Space"};
  }
  const g=this.gantry;
  if(r.gate===g.gate&&r.route===g.lane&&r.mm>=g.apronStart&&r.mm<=g.apronEnd&&g.ready<=t){
   return {actionId:"toy-gantry-crane",label:"JOG",code:"Space"};
  }
  const d=this.drop;
  if(r.gate===d.gate&&r.route===d.lane&&r.mm>=d.apronStart&&r.mm<=d.apronEnd&&d.ready<=t){
   return {actionId:"toy-drop-zone",label:"HOLD",code:"Space"};
  }
  const sc=this.scissor;
  if(r.gate===sc.gate&&r.route===sc.lane&&r.mm>=sc.apronStart&&r.mm<=sc.apronEnd&&sc.rider<0&&sc.ready<=t){
   return {actionId:"toy-scissor-lift",label:"RIDE",code:"Space"};
  }
  const b=this.belt;
  if(r.gate===b.gate&&r.route===b.lane&&r.mm>=b.apronStart&&r.mm<=b.apronEnd&&b.ready<=t){
   return {actionId:"toy-belt-boost",label:"ENGAGE",code:"Space"};
  }
  return undefined;
 }

 press(r:Runner):boolean{
  const prompt=this.actionFor(r);
  if(!prompt)return false;
  const t=this.race.tick;
  if(prompt.actionId==="toy-swing-bridge"){
   const s=this.swing;
   s.holdUntil=Math.max(s.holdUntil,t+SWING_HOLD_ADD);
   s.ready=t+SWING_COOLDOWN;
   s.blocked=false;
   this.uses["swing-bridge"]++;
   this.race.log(r,"toy","Swing Bridge · deck latched 3.5 s");
   return true;
  }
  if(prompt.actionId==="toy-hangar-door"){
   const h=this.hangar;
   const alreadyOpen=h.openReady>=0&&t>=h.openReady&&t<h.openUntil;
   h.openReady=alreadyOpen?h.openReady:t+HANGAR_ROLL_UP;
   h.openUntil=(alreadyOpen?t:h.openReady)+HANGAR_OPEN_TICKS;
   h.autoAt=-1;
   this.uses["hangar-door"]++;
   this.race.log(r,"toy","Hangar Door · open 15 s");
   return true;
  }
  if(prompt.actionId==="toy-gantry-crane"){
   const g=this.gantry;
   g.jogUntil=Math.max(g.jogUntil,t+GANTRY_JOG_TICKS);
   g.ready=t+GANTRY_COOLDOWN;
   this.uses["gantry-crane"]++;
   this.race.log(r,"toy","Gantry Crane · bogie held 1.5 s");
   return true;
  }
  if(prompt.actionId==="toy-drop-zone"){
   const d=this.drop;
   d.holdUntil=Math.max(d.holdUntil,t+DROP_HOLD_TICKS);
   d.ready=t+DROP_COOLDOWN;
   this.uses["drop-zone"]++;
   this.race.log(r,"toy","Crane Drop Zone · hoist held 1.75 s");
   return true;
  }
  if(prompt.actionId==="toy-scissor-lift"){
   const sc=this.scissor;
   sc.rider=r.i;
   sc.boardMm=r.mm;
   sc.ready=t+SCISSOR_COOLDOWN;
   this.uses["scissor-lift"]++;
   this.race.log(r,"toy","Scissor-Lift · riding gallery shortcut");
   return true;
  }
  if(prompt.actionId==="toy-belt-boost"){
   const b=this.belt;
   b.overrideUntil=Math.max(b.overrideUntil,t+BELT_OVERRIDE_TICKS);
   b.ready=t+BELT_COOLDOWN;
   b.dir=1;
   this.uses["belt-boost"]++;
   this.race.log(r,"toy","Belt Boost · overdrive engaged 4 s");
   return true;
  }
  return false;
 }

 botOrder(r:Runner):boolean{
  const prompt=this.actionFor(r);
  if(!prompt)return false;
  if(prompt.actionId==="toy-swing-bridge"){
   if(!this.swing.warn&&!this.swing.blocked)return false;
   // Bots react cleanly ~65% of the time; the rest mistime it and wait at the stop bar.
   return toyRand(this.race.config.seed,201,r.i,Math.floor(this.race.tick/60))%100<65;
  }
  if(prompt.actionId==="toy-hangar-door"){
   // ~68% of bots signal on approach; the rest get caught briefly by the auto-sensor.
   return toyRand(this.race.config.seed,202,r.i,this.hangar.gate)%100<68;
  }
  if(prompt.actionId==="toy-gantry-crane"){
   // Jog-brake when gantry is warning to hold it out of the lane (~60% hit rate).
   if(!this.gantry.warn)return false;
   return toyRand(this.race.config.seed,203,r.i,Math.floor(this.race.tick/60))%100<60;
  }
  if(prompt.actionId==="toy-drop-zone"){
   // Hold hoist during shadow warning ~62% of the time; others brake for the load.
   if(!this.drop.warn)return false;
   return toyRand(this.race.config.seed,204,r.i,Math.floor(this.race.tick/60))%100<62;
  }
  if(prompt.actionId==="toy-scissor-lift"){
   // ~72% of bots board the scissor gallery when ready; others stay low or miss the cycle.
   return toyRand(this.race.config.seed,205,r.i,this.scissor.gate)%100<72;
  }
  if(prompt.actionId==="toy-belt-boost"){
   // Flip reverse belt ~65% of the time; occasionally lock forward overdrive (~25%).
   const odds=this.belt.dir<0?65:25;
   return toyRand(this.race.config.seed,206,r.i,Math.floor(this.race.tick/60))%100<odds;
  }
  return false;
 }

 drive(r:Runner,baseTarget:number,cruise:number):DriveModifier{
  void cruise;
  let target=baseTarget,stopMm=Infinity,accelMul=1;
  if(r.miss||r.route<0)return {target,stopMm,accelMul};
  const s=this.swing;
  if(r.gate===s.gate&&r.route===s.lane&&s.blocked&&r.mm<=s.stopMm+1000){
   stopMm=Math.min(stopMm,s.stopMm);
   const limit=Math.sqrt(Math.max(0,2*r.c.def.accel*(s.stopMm-r.mm)));
   target=Math.min(target,limit);
   if(r.mm>=s.stopMm-4000)this.noteCaught("swing-bridge",r.i);
  }
  const h=this.hangar;
  if(r.gate===h.gate&&r.route===h.lane&&h.blocked&&r.mm<=h.stopMm+800){
   stopMm=Math.min(stopMm,h.stopMm);
   const limit=Math.sqrt(Math.max(0,2*r.c.def.accel*(h.stopMm-r.mm)));
   target=Math.min(target,limit);
   if(r.mm>=h.stopMm-3000)this.noteCaught("hangar-door",r.i);
  }
  const g=this.gantry;
  if(r.gate===g.gate&&r.route===g.lane&&g.blocked&&r.mm<=g.stopMm+800){
   stopMm=Math.min(stopMm,g.stopMm);
   const limit=Math.sqrt(Math.max(0,2*r.c.def.accel*(g.stopMm-r.mm)));
   target=Math.min(target,limit);
   if(r.mm>=g.stopMm-3500)this.noteCaught("gantry-crane",r.i);
  }
  const d=this.drop;
  if(r.gate===d.gate&&r.route===d.lane&&d.blocked&&r.mm<=d.stopMm+800){
   stopMm=Math.min(stopMm,d.stopMm);
   const limit=Math.sqrt(Math.max(0,2*r.c.def.accel*(d.stopMm-r.mm)));
   target=Math.min(target,limit);
   if(r.mm>=d.stopMm-3500)this.noteCaught("drop-zone",r.i);
  }
  const sc=this.scissor;
  if(sc.rider===r.i&&r.gate===sc.gate&&r.route===sc.lane&&r.mm<=sc.exitMm&&baseTarget>0){
   target=Math.max(target,cruise*SCISSOR_BOOST);
   accelMul=Math.max(accelMul,1.35);
  }else if(r.gate===sc.gate&&r.route===sc.lane&&r.mm>=sc.apronStart&&r.mm<=sc.apronEnd&&(sc.rider>=0||sc.ready>this.race.tick)){
   // Trailing rig reached the apron while platform is busy/returning.
   this.noteCaught("scissor-lift",r.i);
  }
  const b=this.belt;
  if(r.gate===b.gate&&r.route===b.lane&&r.mm>=b.startMm&&r.mm<=b.endMm&&baseTarget>0){
   if(b.dir>0){
    target=Math.max(target,cruise*BELT_BOOST_MUL);
    accelMul=Math.max(accelMul,1.4);
   }else{
    target=Math.min(target,cruise*BELT_DRAG_MUL);
    this.noteCaught("belt-boost",r.i);
   }
  }
  return {target,stopMm,accelMul};
 }

 pose(r:Runner):Pose|undefined{
  const sc=this.scissor;
  if(sc.rider===r.i&&r.gate===sc.gate&&r.route===sc.lane&&r.mm>=sc.boardMm&&r.mm<=sc.exitMm){
   const base=point(this.race.fit.gates[r.gate].routes[r.route],r.mm);
   const up=Math.min(1,(r.mm-sc.boardMm)/12000);
   const down=Math.min(1,(sc.exitMm-r.mm)/12000);
   const z=Math.round(SCISSOR_GALLERY_Z*Math.min(up,down));
   return {...base,z};
  }
  return undefined;
 }

 anchor(gate:number,lane:number,mm:number):Pose{
  return point(this.race.fit.gates[gate].routes[lane],mm);
 }

 snapshot():GpToyboxSnapshot{
  const s=this.swing,h=this.hangar,g=this.gantry,d=this.drop,sc=this.scissor,b=this.belt;
  return {
   swing:{holdUntil:s.holdUntil,ready:s.ready,openAngle:s.openAngle,warn:s.warn,blocked:s.blocked},
   hangar:{openReady:h.openReady,openUntil:h.openUntil,autoAt:h.autoAt,lift:h.lift,blocked:h.blocked},
   gantry:{clock:g.clock,jogUntil:g.jogUntil,ready:g.ready,offsetMm:g.offsetMm,warn:g.warn,blocked:g.blocked},
   drop:{clock:d.clock,holdUntil:d.holdUntil,ready:d.ready,loadZ:d.loadZ,shadow:d.shadow,warn:d.warn,blocked:d.blocked},
   scissor:{rider:sc.rider,boardMm:sc.boardMm,ready:sc.ready,deckZ:sc.deckZ},
   belt:{overrideUntil:b.overrideUntil,ready:b.ready,dir:b.dir,scroll:b.scroll},
   uses:{...this.uses},
   caught:{...this.caught},
  };
 }

 restore(snap:GpToyboxSnapshot){
  Object.assign(this.swing,snap.swing);
  Object.assign(this.hangar,snap.hangar);
  Object.assign(this.gantry,snap.gantry);
  Object.assign(this.drop,snap.drop);
  Object.assign(this.scissor,snap.scissor);
  Object.assign(this.belt,snap.belt);
  Object.assign(this.uses,snap.uses);
  Object.assign(this.caught,snap.caught);
  this.caughtTick.clear();
 }

 fingerprint():string{
  return digest(this.snapshot());
 }
}
