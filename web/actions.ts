import {Key,type Race} from "../prix/race";
import {Input,type Driven} from "../royale/driven";
import {rollingToyAction} from "../toybox/rolling";

// Return a stock key, never a new command. Each host still encodes its own tape.
export interface Action { code:string; label:string; actionId?:string }
export const action = (code:string, label:string):Action => ({code,label});
export const isActionKey = (code:string) => code==="Space" || code==="Enter";
export const driveKeys = {KeyW:Key.Gas,KeyS:Key.Brake,KeyA:Key.Inside,KeyD:Key.Wide};
export const raceKeys:Record<string,number> = {...driveKeys,Space:Key.Order,KeyE:Key.Cab,KeyH:Key.H,KeyX:Key.X,KeyO:Key.O,
  KeyF:Key.Miss,KeyP:Key.Box,Digit1:Key.One,Digit2:Key.Two,Digit3:Key.Three,Enter:Key.Leave};
export const rollingKeys:Record<string,number> = {KeyW:Input.Gas,KeyS:Input.Brake,KeyA:Input.Left,KeyD:Input.Right,
  KeyE:Input.Cab,KeyF:Input.Safe};

const signals = [action("KeyH","BRIDGE"),action("KeyX","TRAIN"),action("KeyO","BAY")];
export function raceAction(race:Race, seat:number, room=false, braking=false):Action {
  const r=race.runners[seat], t=race.tick;
  if(r.finish)return action("KeyW","DRIVE");
  if(!room){
    if(r.pit) return action("KeyE","BOARD");
    if(r.service) return action("Enter","RELEASE");
    if(r.gate===3 && !r.swap && r.mm===0) return action("KeyE","SWAP");
    if(r.miss) return action("KeyS","RESET");
    // Deliberate practice only. Never manufacture a miss during normal driving.
    if(braking && !r.retry) return action("KeyF","DRILL");
  }
  const toy=race.toybox?.actionFor(r);
  if(toy)return toy;
  if(r.item>=0 && !(race.signals[r.item]?.ready>t)) return action("Space","ORDER");
  let next=-1;
  race.fit.switches.forEach((gate,j)=>{
    if(gate>=r.gate && race.signals[j].ready<=t && (next<0 || gate<race.fit.switches[next])) next=j;
  });
  if(next>=0)return signals[next];
  const kit=race.items?.kits[seat];
  if(!room&&kit?.laser&&!kit.lock)return action("KeyQ","LASER");
  if(!room && r.gate<(race.fit.bell?3:1))return action("KeyP",r.queued?"CANCEL":"PIT");
  return action("KeyW","DRIVE");
}

// Latch a swipe through the next fork. F has to be down on the crossing
// tick, then S backs up until the race reports that the gate has reset.
export class RaceAssist {
  line=0;
  drill=-1;
  swipe(side:number){this.line=side<0?Key.Inside:Key.Wide}
  sample(race:Race,seat:number,driving:number,tap:number,touch:boolean){
    const r=race.runners[seat];
    if(r.miss||r.gate!==this.drill)this.drill=-1;
    const key=(touch&&r.miss?Key.Brake:driving)|tap|this.line|(this.drill>=0?Key.Miss:0);
    if(r.route<0&&race.fit.gates[r.gate]?.routes.length===2&&r.held<=race.tick&&!r.service&&!r.pit)this.line=0;
    return key;
  }
}

export function rollingAction(m:Driven, seat:number, stockWindow:number):Action {
  const c=m.crews[seat];
  if(c.job)return action("KeyW","DRIVE");
  const toy=rollingToyAction(m,seat);
  if(toy)return toy;
  if(c.renew||c.detour)return action("KeyE","CANCEL");
  if(m.eligible(c))return action("KeyE","KIOSK");
  if(m.t<stockWindow&&!c.checked)return action("KeyE",c.rig<2?"BOARD":"SWAP");
  return c.pick===4||c.done?action("KeyD","POST"):action("KeyF","REFUGE");
}

export type Target = Action & {x:number; y:number; radius:number};
export function yardAction(state:{
  x:number; y:number; boarding:boolean; canBoard:boolean; canExit:boolean;
  pouring:boolean; nearby:readonly Target[];
}):Action {
  if(state.boarding||state.canBoard)return action("KeyE","BOARD");
  if(state.pouring)return action("KeyP","MIXER");
  return nearestAction(state.x,state.y,state.nearby,
    state.canExit?action("KeyE","EXIT"):action("Space","LASER"));
}
export function nearestAction(x:number,y:number,targets:readonly Target[],fallback:Action){
  let best:Action=fallback, distance=Infinity;
  for(const target of targets){
    const d=Math.hypot(x-target.x,y-target.y);
    if(d<distance && d<=target.radius){best=target;distance=d}
  }
  return best;
}

export function bearing(p:{x:number;y:number;h:number},goal:{x:number;y:number}){
  return p.h-Math.atan2(goal.y-p.y,goal.x-p.x)*180/Math.PI;
}

// All three driving hosts use bits 0–3 for W, S, A and D.
export function driveBits(touch:boolean,brake:boolean,side:number,held=0){
  if(!touch)return held;
  return (brake||held&2?2:1) | (held&12) | (side<0?4:side>0?8:0);
}
