// checks/voice.ts · VOICE-COVER gate. Sound never says more than the referee.
// Usage: zsh checks/run.sh voice [lines.json]   (default: voice-lines.json; read only, never written)
// Fails on:
//   1. a line whose event id is not in the file's events table;
//   2. an events-table id the game does not know (not in GAME below, and not a UI, radio or tutorial id);
//   3. a line that requires "certified" on an event the game does not emit as certified;
//   4. a line (or its clean alternate) that uses a checked-result word on such an event
//      ("clear", "certified", "proven", "verified", "checked", "it fits", "contact", "from the model");
//      "not proven" is the referee's own word for an unchecked call and is allowed; glossary lines are exempt;
//   5. "clear" on any event other than a certified Clear (notes/SOUND.md).
// Reports, never fails: events with no lines per pack, file events the game never emits, ids the game
// fires that the file lacks, and certifiable flags that disagree with the game.
// classify() is shared with checks/voice-census.ts, which runs the seeded matches behind the census.
import {readFileSync} from "node:fs";
import {tagBasis} from "../modes/tag";
import {NO_GROUND} from "../mech/dig";
export {classify} from "../voice/events";

type Truth="certified"|"game rule"|"ui";
const gameRule=(b:string):Truth=>b==="certified"?"certified":"game rule";
/** What the game emits for each voice event id: its basis, and where it is emitted (repo-relative). */
export const GAME:Record<string,{basis:Truth;emitted:boolean;site:string}>={
 "travel.clear":{basis:"certified",emitted:true,site:"mode-host.ts recordWorksTrialStep (Works time trial only)"},
 "travel.blocked":{basis:"certified",emitted:true,site:"mode-host.ts recordWorksTrialStep (Works time trial only)"},
 "travel.not-proven":{basis:"certified",emitted:true,site:"mode-host.ts recordWorksTrialStep, verdict from the checker"},
 "call.drive-blocked":{basis:"certified",emitted:true,site:"spine/referee.ts drive call 'Blocked · …'"},
 "call.drive-not-proven":{basis:"game rule",emitted:true,site:"spine/referee.ts drive call 'Not proven · …'"},
 "call.held-at-door":{basis:"game rule",emitted:true,site:"mech/door.ts heldAtDoor via spine/referee.ts drive"},
 "call.buffer-hold":{basis:"game rule",emitted:true,site:"spine/referee.ts drive, a clear move inside the 60 mm buffer"},
 "call.survey-hold":{basis:"game rule",emitted:true,site:"referee call 'Survey hold · <crew>' after a laser tag"},
 "path-verified":{basis:"certified",emitted:true,site:"mode-host.ts recordWorksTrialStep, gate 10 after the whole-run recheck"},
 "mast-scan.parked":{basis:"certified",emitted:true,site:"mode-host.ts recordWorksTrialStep, parked:true"},
 "mast-scan.raised":{basis:"certified",emitted:false,site:"no emit site: mast-scan is only emitted with parked:true"},
 "gate":{basis:"certified",emitted:true,site:"mode-host.ts emitTrialGate"},
 "call.door-stopped":{basis:"certified",emitted:true,site:"mech/door.ts 'door stopped by …'"},
 "call.no-ground":{basis:gameRule(NO_GROUND.basis),emitted:true,site:"mech/dig.ts NO_GROUND"},
 "call.boxed-in":{basis:"certified",emitted:true,site:"mech/boxedin.ts 'Proven boxed in …'"},
 "call.trap-not-proven":{basis:"game rule",emitted:true,site:"mech/boxedin.ts 'Trap not proven · no tag-out'"},
 "call.photo-eye":{basis:"certified",emitted:true,site:"mech/safety.ts 'Photo-eye interrupted'"},
 "call.safety-reverse":{basis:"game rule",emitted:true,site:"mech/safety.ts 'Safety reverse · <door>' (why: beam or reversing edge)"},
 "beacon.drop":{basis:"game rule",emitted:true,site:"mode-host.ts forceDrop (tag-out or stall, not a delivery)"},
 "beacon.deliver":{basis:"game rule",emitted:true,site:"mode-host.ts beaconFrame call '<crew> delivered the Beacon'"},
 "tag.laser":{basis:gameRule(tagBasis.laser),emitted:true,site:"spine/match.ts, basis modes/tag.ts tagBasis.laser"},
 "tag.confinement":{basis:gameRule(tagBasis.confinement),emitted:true,site:"spine/match.ts, basis modes/tag.ts tagBasis.confinement"},
 "tag-out":{basis:"game rule",emitted:true,site:"mech/boxedin.ts tagOut"},
 "stall-drop":{basis:"game rule",emitted:true,site:"mech/boxedin.ts stallDrop"},
 "pour":{basis:"certified",emitted:true,site:"works-yard.ts D14 discharge receipt"},
 "challenge.hand-crank":{basis:"game rule",emitted:true,site:"mech/safety.ts 'Manual chain moved the door'"},
 "challenge.photo-eye":{basis:"certified",emitted:true,site:"mech/safety.ts, same entry as call.photo-eye"},
 "match.start":{basis:"game rule",emitted:true,site:"voice/events.ts match clock"},
 "match.final-30":{basis:"game rule",emitted:true,site:"voice/events.ts match clock"},
 "match.overtime":{basis:"game rule",emitted:true,site:"voice/events.ts Yard Tag and The Pour"},
 "match.end.win":{basis:"game rule",emitted:true,site:"ModeResult winner"},
 "match.end.lose":{basis:"game rule",emitted:true,site:"score.fire in match-screen.ts, prix and royale screens"},
 "match.end.draw":{basis:"game rule",emitted:true,site:"ModeResult draw"},
 "advisory.reversing":{basis:"game rule",emitted:false,site:"no emitter in the referee or modes"},
 "advisory.proximity":{basis:"game rule",emitted:false,site:"no emitter in the referee or modes"},
 "advisory.crossing-bell":{basis:"game rule",emitted:false,site:"no voice emitter; Works D13 crossing calls reach access/cues.ts as an alarm"},
 ...Object.fromEntries((["hand-crank","breakers","low-bridge","crane-pick","step-free","photo-eye","emergency-lighting","cut-door"] as const)
  .map(i=>["commission."+i,{basis:"game rule" as Truth,emitted:true,site:"spine/match.ts commissioning, basis \"game rule\""}])),
};
const uiId=(id:string)=>/^(garage\.|radio\.|tutorial\.)/.test(id);


const CLAIM=/\b(clear|cleared|certified|proven|verified|checked|it fits|contact)\b|\bfrom the model\b/i;
const claims=(s:string)=>CLAIM.test(s.replace(/\bnot proven\b/gi,""));
type Line={id:string;event:string;pack:string;text:string;caption:string;requires?:string;glossary?:boolean;clean?:{text:string;caption:string}};
type Lines={events:Record<string,{certifiable:boolean}>;lines:Line[]};
export function gate(file:Lines){
 const fails:string[]=[],notes:string[]=[];
 for(const l of file.lines){
  const truth=GAME[l.event]?.basis??(uiId(l.event)?"ui":undefined);
  const words=[l.text,l.caption,l.clean?.text??"",l.clean?.caption??""];
  if(!file.events[l.event])fails.push(`${l.id}: event "${l.event}" is not in the events table`);
  if(truth===undefined)continue;
  if(l.requires==="certified"&&truth!=="certified")fails.push(`${l.id}: requires certified, but the game emits ${l.event} as ${truth} (${GAME[l.event]!.site})`);
  if(!l.glossary&&truth!=="certified"&&words.some(claims))fails.push(`${l.id}: claims a checked result on ${l.event}, which the game emits as ${truth}: "${l.text}"`);
  if(!l.glossary&&l.event!=="travel.clear"&&words.some(w=>/\bclear\b/i.test(w)))fails.push(`${l.id}: says "clear" on ${l.event}, which is not a certified Clear`);
 }
 for(const [id,ev] of Object.entries(file.events)){
  const g=GAME[id];
  if(!g&&!uiId(id))fails.push(`events.${id}: the game has no such event`);
  if(g&&ev.certifiable!==(g.basis==="certified"))notes.push(`flag: events.${id}.certifiable is ${ev.certifiable}, the game emits it as ${g.basis} (${g.site})`);
  if(g&&!g.emitted)notes.push(`never fires: ${id} · ${g.site}`);
  for(const pack of ["engineer","chump"])if(!file.lines.some(l=>l.event===id&&(l.pack===pack||l.pack==="both")))notes.push(`no ${pack} line: ${id}`);
 }
 for(const id of Object.keys(GAME))if(!file.events[id])notes.push(`missing: the game fires ${id} (${GAME[id]!.site}) and the file has no event for it`);
 return {fails,notes};
}

if(/voice\.cjs$/.test(process.argv[1]??"")){
 const path=process.argv[2]??"voice-lines.json";
 const {fails,notes}=gate(JSON.parse(readFileSync(path,"utf8")));
 for(const n of notes)console.log("report ",n);
 for(const f of fails)console.log("FAIL   ",f);
 console.log(fails.length?`voice gate: FAIL (${fails.length})`:"voice gate: PASS");
 if(fails.length)process.exitCode=1;
}
