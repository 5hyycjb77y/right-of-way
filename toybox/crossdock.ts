import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {Button,type CrewState,type Input,type LogEntry,type Match,type Mechanic} from "../spine/contract";
import {crewBoxes} from "../mech/bodies";
import type {ToyActionPrompt,ToySpec} from "./rules";

export const CROSSDOCK_TOY_SPECS:readonly ToySpec[]=[
 {
  id:"dock-leveller",
  name:"Dock Leveller Shortcut",
  actionId:"toy-dock-leveller",
  label:"DROP",
  decisionSec:1.6,
  placement:"Crossdock 8 central south dock apron (x = 0, y = 2.0 m)",
  why:"Starts stowed as a central barrier lip; tap DROP to lay the steel ramp flat for 8 s and cut straight across the dock face.",
 },
 {
  id:"stack-shuffle",
  name:"Container Stack Shuffle",
  actionId:"toy-stack-shuffle",
  label:"SHIFT",
  decisionSec:1.5,
  placement:"Crossdock 8 south corridor between stack-sw and stack-se (x = +/-6.5 m, y = -25.5 m)",
  why:"Reach-stacker shuttle slides a 6 m container between west and east slots every 7 s; tap SHIFT to flip which corridor gap is open.",
 },
];

export interface CrossdockToyboxState{
 readonly version:"toybox-2";
 levellerOpenUntil:number;
 levellerAngle:number; // 0 = flat open, 1 = stowed upright barrier
 shuffleSlot:0|1;      // 0 = west (-6500 mm), 1 = east (+6500 mm)
 shuffleX:number;      // current centre X mm
 shuffleNextAuto:number;
 shuffleReady:number;
 uses:Record<string,number>;
 caught:Record<string,number>;
}

const LEVELLER_X=0;
const LEVELLER_Y=1100;
const LEVELLER_OPEN_TICKS=480; // 8 s flat shortcut
const SHUFFLE_Y=-25500;
const SHUFFLE_WEST=-6500;
const SHUFFLE_EAST=6500;
const SHUFFLE_HALF_W=3000;
const SHUFFLE_HALF_D=1200;
const SHUFFLE_H=2600;
const SHUFFLE_PERIOD=420;      // 7 s auto shuttle
const SHUFFLE_COOLDOWN=360;    // 6 s operator cooldown
const SHUFFLE_STEP_MM=75;      // 4500 mm/s at 60 Hz

function toyRand(seed:number,salt:number,a:number,b=0){
 let h=(seed^Math.imul(salt+61,0x9e3779b1)^Math.imul(a+29,0x6c8e9cf5)^Math.imul(b+13,0x27d4eb2d))>>>0;
 h=Math.imul(h^(h>>>16),0x45d9f3b);h=Math.imul(h^(h>>>16),0x45d9f3b);
 return (h^(h>>>16))>>>0;
}

function overlapsBox(obs:readonly PathObstacle[],x0:number,x1:number,y0:number,y1:number){
 for(const o of obs){
  if(o.kind!=="box")continue;
  if(o.x[1]>x0&&o.x[0]<x1&&o.y[1]>y0&&o.y[0]<y1)return true;
 }
 return false;
}

function anyCrewInBox(m:Match,x0:number,x1:number,y0:number,y1:number){
 for(const c of m.crews){
  if(overlapsBox(crewBoxes(c),x0,x1,y0,y1))return true;
 }
 return false;
}

export function initCrossdockToybox(m:Match):CrossdockToyboxState{
 const startSlot=(toyRand(m.seed,501,1)%2) as 0|1;
 const state:CrossdockToyboxState={
  version:"toybox-2",
  levellerOpenUntil:-1,
  levellerAngle:1,
  shuffleSlot:startSlot,
  shuffleX:startSlot===0?SHUFFLE_WEST:SHUFFLE_EAST,
  shuffleNextAuto:SHUFFLE_PERIOD,
  shuffleReady:0,
  uses:{"dock-leveller":0,"stack-shuffle":0},
  caught:{"dock-leveller":0,"stack-shuffle":0},
 };
 m.state.crossdockToybox=state;
 return state;
}

export function crossdockToyTargets(m:Match):Array<ToyActionPrompt&{x:number;y:number;radius:number}>{
 const tb=m.state.crossdockToybox as CrossdockToyboxState|undefined;
 if(!tb)return [];
 const out:Array<ToyActionPrompt&{x:number;y:number;radius:number}>=[];
 if(m.tick>=tb.levellerOpenUntil-120){
  out.push({actionId:"toy-dock-leveller",label:"DROP",code:"KeyF",x:LEVELLER_X/1000,y:LEVELLER_Y/1000,radius:6.8});
 }
 if(m.tick>=tb.shuffleReady){
  out.push({actionId:"toy-stack-shuffle",label:"SHIFT",code:"KeyF",x:tb.shuffleX/1000,y:SHUFFLE_Y/1000,radius:12});
 }
 return out;
}

export function createCrossdockToybox(m:Match):Mechanic{
 const tb=initCrossdockToybox(m);
 const botCooldown=new Map<string,number>();

 return {
  id:"toybox-2-crossdock",
  preStep(match:Match):readonly LogEntry[]{
   const t=match.tick;
   const logs:LogEntry[]=[];

   // Toy 5: Dock Leveller retract check (never lifts onto an occupied crew prism).
   const crewOnLeveller=anyCrewInBox(match,-2600,2600,100,2100);
   if(tb.levellerOpenUntil>t||crewOnLeveller){
    if(crewOnLeveller&&tb.levellerOpenUntil<=t)tb.levellerOpenUntil=t+15;
    tb.levellerAngle=Math.max(0,Math.round((tb.levellerAngle-0.08)*1000)/1000);
   }else{
    tb.levellerAngle=Math.min(1,Math.round((tb.levellerAngle+0.06)*1000)/1000);
   }

   // Toy 6: Container Stack Shuffle auto-schedule & collision-safe slide.
   if(t>=tb.shuffleNextAuto){
    tb.shuffleSlot=(1-tb.shuffleSlot) as 0|1;
    tb.shuffleNextAuto=t+SHUFFLE_PERIOD;
   }
   const targetX=tb.shuffleSlot===0?SHUFFLE_WEST:SHUFFLE_EAST;
   if(tb.shuffleX!==targetX){
    const step=Math.sign(targetX-tb.shuffleX)*Math.min(SHUFFLE_STEP_MM,Math.abs(targetX-tb.shuffleX));
    const nextX=tb.shuffleX+step;
    // Non-violent interlock: hold the container slide if a crew prism occupies the next footprint.
    const blocked=anyCrewInBox(match,nextX-SHUFFLE_HALF_W-200,nextX+SHUFFLE_HALF_W+200,SHUFFLE_Y-SHUFFLE_HALF_D-200,SHUFFLE_Y+SHUFFLE_HALF_D+200);
    if(!blocked){
     tb.shuffleX=nextX;
    }else if(t%60===0){
     tb.caught["stack-shuffle"]++;
    }
   }

   // Let bots interact naturally with both toys (~65% when near an apron).
   if(t%30===0){
    for(const c of match.crews){
     if(c.human)continue;
     if((botCooldown.get(c.id)??0)>t)continue;
     const dLev=Math.hypot(c.pose.x-LEVELLER_X,c.pose.y-LEVELLER_Y);
     if(dLev<6800&&tb.levellerOpenUntil<=t){
      if(toyRand(match.seed,510,t,c.team)%100<65){
       tb.levellerOpenUntil=t+LEVELLER_OPEN_TICKS;
       tb.uses["dock-leveller"]++;
       botCooldown.set(c.id,t+180);
       logs.push({tick:t,crew:c.id,call:{basis:"game-rule",text:"Dock Leveller dropped · 8 s"}});
      }else{
       tb.caught["dock-leveller"]++;
       botCooldown.set(c.id,t+120);
      }
      continue;
     }
     const dShuf=Math.hypot(c.pose.x-tb.shuffleX,c.pose.y-SHUFFLE_Y);
     if(dShuf<11000&&t>=tb.shuffleReady){
      if(toyRand(match.seed,520,t,c.team)%100<60){
       tb.shuffleSlot=(1-tb.shuffleSlot) as 0|1;
       tb.shuffleReady=t+SHUFFLE_COOLDOWN;
       tb.shuffleNextAuto=t+SHUFFLE_PERIOD;
       tb.uses["stack-shuffle"]++;
       botCooldown.set(c.id,t+180);
       logs.push({tick:t,crew:c.id,call:{basis:"game-rule",text:"Container stack shifted"}});
      }else{
       tb.caught["stack-shuffle"]++;
       botCooldown.set(c.id,t+120);
      }
     }
    }
   }
   return logs;
  },
  obstaclesFor(match:Match,_crew:CrewState):readonly PathObstacle[]{
   const obs:PathObstacle[]=[];
   // Stowed dock leveller blocks the central dock-face shortcut until dropped.
   if(tb.levellerAngle>0.15){
    obs.push({
     id:"toy-dock-leveller/barrier",
     kind:"box",
     x:[-2400,2400],
     y:[200,1900],
     z:[0,1400],
     grade:"exact",
    });
   }
   // Moving shipping container in the southern corridor.
   obs.push({
    id:"toy-stack-shuffle/box",
    kind:"box",
    x:[tb.shuffleX-SHUFFLE_HALF_W,tb.shuffleX+SHUFFLE_HALF_W],
    y:[SHUFFLE_Y-SHUFFLE_HALF_D,SHUFFLE_Y+SHUFFLE_HALF_D],
    z:[0,SHUFFLE_H],
    grade:"exact",
   });
   void match;
   return obs;
  },
  onAction(match:Match,crew:CrewState,button:Button,input:Input){
   if(button!==Button.Use)return {};
   const id=input.action?.elementId;
   const t=match.tick;
   if(id==="toy-dock-leveller"&&Math.hypot(crew.pose.x-LEVELLER_X,crew.pose.y-LEVELLER_Y)<=7500){
    tb.levellerOpenUntil=t+LEVELLER_OPEN_TICKS;
    tb.uses["dock-leveller"]++;
    return {calls:[{basis:"game-rule" as const,text:"Dock Leveller dropped · 8 s"}]};
   }
   if(id==="toy-stack-shuffle"&&t>=tb.shuffleReady&&Math.hypot(crew.pose.x-tb.shuffleX,crew.pose.y-SHUFFLE_Y)<=13000){
    tb.shuffleSlot=(1-tb.shuffleSlot) as 0|1;
    tb.shuffleReady=t+SHUFFLE_COOLDOWN;
    tb.shuffleNextAuto=t+SHUFFLE_PERIOD;
    tb.uses["stack-shuffle"]++;
    return {calls:[{basis:"game-rule" as const,text:"Container stack shifted"}]};
   }
   return {};
  },
 };
}
