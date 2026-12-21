import type {LogEntry,Match} from "../spine/contract";
import type {ModeResult} from "../modes/contract";
import type {Event} from "../prix/race";
import {caption} from "../prix/score";
import type {Vars,VoiceEvent} from "./director";

/** Map one log entry to the voice event ids it would play, with the basis the referee gave it. */
export function classify(e:LogEntry):{event?:string;basis:string;family?:string;text?:string}{
 const v=e.modeEvent;
 if(v){
  const b=v.basis;
  switch(v.kind){
   case "travel":return {event:"travel."+v.verdict,basis:b};
   case "mast-scan":return {event:v.parked?"mast-scan.parked":"mast-scan.raised",basis:b};
   case "gate":return {event:"gate",basis:b};
   case "path-verified":return {event:"path-verified",basis:b};
   case "beacon-drop":return {event:"beacon.drop",basis:b};
   case "tag":return {event:"tag."+v.method,basis:b};
   case "pour":return {event:"pour",basis:b};
   case "commission":return {event:"commission."+v.item,basis:b};
   default:return {basis:b,family:"mode:"+v.kind,text:""};
  }
 }
 const call=e.call,b=call?.basis==="game-rule"?"game rule":call?.basis??"none",t=call?.text??"";
 if(e.tagOut)return {event:"tag-out",basis:b};
 if(e.stallDrop)return {event:"stall-drop",basis:b};
 if(e.challenge&&e.challenge.item==="hand-crank")return {event:"challenge.hand-crank",basis:b};
 if(e.challenge)return {event:"challenge.photo-eye",basis:b}; // the same entry is also call.photo-eye: see census
 if(call){
  if(/^door stopped by\b/.test(t))return {event:"call.door-stopped",basis:b};
  if(/^Trench ahead\b/.test(t))return {event:"call.no-ground",basis:b};
  if(/^Proven boxed in\b/.test(t))return {event:"call.boxed-in",basis:b};
  if(/^Trap not proven\b/.test(t))return {event:"call.trap-not-proven",basis:b};
  if(/^Photo-eye interrupted\b/.test(t))return {event:"call.photo-eye",basis:b};
  if(/^Safety reverse ·/.test(t))return {event:"call.safety-reverse",basis:b};
  if(/ delivered the Beacon$/.test(t))return {event:"beacon.deliver",basis:b};
  if(/^Blocked · /.test(t))return {event:"call.drive-blocked",basis:b};
  if(/^Not proven · /.test(t))return {event:"call.drive-not-proven",basis:b};
  if(/^Held at the door\b/.test(t))return {event:"call.held-at-door",basis:b};
  if(/^\d+ mm buffer · /.test(t))return {event:"call.buffer-hold",basis:b};
  if(/^Survey hold · /.test(t))return {event:"call.survey-hold",basis:b};
  return {basis:b,family:"call",text:t};
 }
 if(e.shot)return {basis:"game rule",family:"shot",text:e.shot.tagged?"tagged":"miss"};
 return {basis:"none"};
}

export const rule=(event:string,tick:number,vars?:Vars):VoiceEvent=>({event,tick,basis:"game rule",vars});
function teamName(id:string){
 return /^teal-/.test(id)?"Teal":/^amber-/.test(id)?"Amber":id;
}
export function spineEvents(entries:readonly LogEntry[],tick:number){
 const events:VoiceEvent[]=[];
 for(const e of entries){
  const {event,basis}=classify(e);
  if(!event||(basis!=="certified"&&basis!=="game rule"))continue;
  const v=e.modeEvent;
  const tag=v?.kind==="tag"?v:e.tagOut;
  const crew=v&&"crew" in v?v.crew:e.crew??e.stallDrop;
  const vars:Record<string,string|number>={};
  if(crew)vars.crew=teamName(crew);
  if(tag){vars.by=teamName(tag.by);vars.victim=teamName(tag.victim)}
  if(v&&"gate" in v)vars.gate=v.gate;
  events.push({event,tick,basis,crew,vars});
  if(e.challenge?.item==="photo-eye"&&basis==="certified")events.push({event:"call.photo-eye",tick,basis,crew});
 }
 return events;
}

export function prixEvents(entries:readonly Event[],name:(i:number)=>string,sources?:Map<string,Event>,flipRoute?:(e:Event)=>string|undefined){
 const events:VoiceEvent[]=[];
 for(const e of entries){
  const call=caption(e);
  if(!call)continue;
  // A handle on the race event, so a HUD can read the take a voice chose for it (never spoken).
  const key=sources?"call"+sources.size:undefined;
  if(key)sources!.set(key,e);
  const vars={crew:name(e.i),gate:e.gate+1};
  const basis=call.basis==="certified"?"certified":"game rule";
  // Route identity only where the race event itself names it (prix/race.ts): a fork choice logs
  // its gate and lane by kind; a gate receipt or turntable logs the gate it closes, lane unknown.
  // A flip logs the runner's gate, not the route's, and names the route only in text: never read
  // from the text. The caller may resolve it from the flip's own proof (flipRoute), else none.
  const route=e.kind==="shortcut"?e.gate+"/0":e.kind==="outside"?e.gate+"/1":
   e.kind==="gate"||e.kind==="pad"?e.gate+"/*":e.kind==="flip"?flipRoute?.(e):undefined;
  events.push({event:call.event,tick:e.tick,crew:String(e.i),vars,basis,...(route===undefined?{}:{route}),...(key?{key}:{})});
  if(call.event==="path-verified")events.push({event:"gate",tick:e.tick,crew:String(e.i),vars,basis});
 }
 return events;
}

export function resultEvent(tick:number,won:boolean,winner?:string){
 return winner===undefined?rule("match.end.draw",tick):
  won?rule("match.end.win",tick,{crew:winner}):rule("match.end.lose",tick);
}
export function matchClock(m:Match,result:ModeResult,listener?:string){
 const {mode,state}=m.modeState,tick=m.tick;
 const events:VoiceEvent[]=[];
 const end=mode==="the-pour"?21600:mode==="yard-tag"?14400:mode==="certified-time-trial"?10800:18000;
 if(tick===1)events.push(rule("match.start",tick));
 if(tick===end-1800)events.push(rule("match.final-30",tick));
 if(!result.over&&tick===end&&(mode==="the-pour"||mode==="yard-tag"&&state.overtime))
  events.push(rule("match.overtime",tick));
 if(result.over){
  if(result.draw)events.push(resultEvent(tick,false));
  else if(result.winner!==undefined){
   const local=m.crews.find(c=>c.id===listener);
   const won=!listener||mode==="commissioning"||String(local?.team)===result.winner||
    (result.winner==="surveyors"&&state.seekers.includes(listener));
   const name=result.winner==="0"?"Amber":result.winner==="1"?"Teal":result.winner;
   events.push(resultEvent(tick,won,name));
  }
 }
 return events;
}
