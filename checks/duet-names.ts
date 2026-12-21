// checks/duet-names.ts · U06: what happens to names the recording library cannot say.
// Usage: zsh heavy.sh zsh checks/run.sh duet-names [--expect-fixed]
// For each name pair and each name-slotted line it builds the cue with the real director
// (voice/director.ts), computes the real lookup key (voice/clips.ts cueId) and checks it against the
// full recorded catalogue the library must hold (checks/voice-assets.ts). It then plays the same events
// through the real VoicePlayer, the real HUD label (items/calls.ts caster) and the real item sting.
// It asserts that no name is ever swapped to make a recording match, that captions keep the real
// names, and that the sting is still allowed. Default mode pins today's behaviour, including one
// open HUD finding. --expect-fixed requires the HUD to keep every name literally (fails on the
// baseline). Selected and simulated only: nothing is heard or decoded. Writes checks/out/duet-names.json.
import {mkdirSync,writeFileSync} from "node:fs";
import script from "../voice-lines.json";
import {assets} from "./voice-assets";
import {liveDirector,type VoiceLine,type VoiceEvent} from "../voice/director";
import {cueId,type Clip} from "../voice/clips";
import type {Event} from "../prix/race";

const g=globalThis as any;
const expectFixed=process.argv.includes("--expect-fixed");
const failures:string[]=[];let passed=0;
const check=(ok:boolean,what:string)=>{if(ok)passed++;else failures.push(what)};
g.window={setTimeout:()=>0,clearTimeout(){}};
class El{
 id="";textContent="";style={cssText:""};dataset:Record<string,string>={};children:El[]=[];parent?:El;
 constructor(readonly tag:string){}
 setAttribute(){}
 append(...items:El[]){for(const x of items){x.remove();x.parent=this;this.children.push(x)}}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=undefined}}
 canPlayType(){return ""}
}
const body=new El("body"),assetTag=new El("script");
assetTag.textContent=JSON.stringify({"voice-clips/voice.json":"mem:voice.json"});
g.document={createElement:(t:string)=>new El(t),body,getElementById:(id:string)=>id==="row-assets"?assetTag:null};
process.env.ROW_VOICE_FIXTURE="1";
const catalogue=(assets().manifest.clips as Clip[]).map(c=>({...c,ticks:90,durationS:1.5,ogg:c.id+".ogg",m4a:c.id+".m4a"}));
const recorded=new Set(catalogue.map(c=>c.id));
const urls=new WeakMap<ArrayBuffer,string>();
g.fetch=async(url:string)=>url==="mem:voice.json"?{ok:true,json:async()=>({hz:60,clips:structuredClone(catalogue)})}:
 /\.(ogg|m4a)$/.test(url)?{ok:true,arrayBuffer:async()=>{const b=new ArrayBuffer(8);urls.set(b,url);return b}}:{ok:false};
function ctx(started:string[]){
 const node=()=>({connect:(n:unknown)=>n,disconnect(){}});
 const param=()=>({value:1,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(){}});
 const c:any={state:"running",currentTime:0,destination:node(),
  createGain:()=>({...node(),gain:param(),context:c}),createBiquadFilter:()=>({...node(),type:"",frequency:param()}),
  createWaveShaper:()=>({...node(),curve:null}),
  createBufferSource(){let id="";return {...node(),set buffer(b:any){id=b?.url??""},onended:null,start(){started.push(id)},stop(){}}},
  decodeAudioData:async(b:ArrayBuffer)=>({duration:1.5,url:(urls.get(b)??"").replace(/\.(ogg|m4a)$/,"")})};
 return c;
}
const flush=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r))};

const lines=script.lines as VoiceLine[];
type Pair={label:string;a:string;b:string;where:string};
const pairs:Pair[]=[
 {label:"Amber/Teal",a:"Amber",b:"Teal",where:"spine team names (teamName of amber-*/teal-*)"},
 {label:"Teal/Amber (reversed)",a:"Teal",b:"Amber",where:"spine, Teal tags Amber"},
 {label:"Teal/Teal (same team)",a:"Teal",b:"Teal",where:"Yard Tag · Infection, a converted Teal tags a Teal"},
 {label:"amber/teal (lower case)",a:"amber",b:"teal",where:"synthetic"},
 {label:"Amber 1/Teal 2 (lobby seat labels)",a:"Amber 1",b:"Teal 2",where:"net/lobby.ts seat labels"},
 {label:"Crew 1/Crew 2",a:"Crew 1",b:"Crew 2",where:"rooms and Rolling (voice/player.ts roomName)"},
 {label:"Flatbed/Dozer (vehicle labels)",a:"Flatbed",b:"Dozer",where:"live machine labels"},
 {label:"Mika/Ro (live names)",a:"Mika",b:"Ro",where:"GP solo names, hosted display names"},
 {label:"punctuation",a:"Ro$$ O'Neil-Ray",b:"Zoë & Co. (#2)",where:"synthetic display name"},
 {label:"replacement pattern",a:"$&Kit",b:"Ash",where:"synthetic display name"},
 {label:"brace text",a:"{victim}",b:"Ash",where:"synthetic display name"},
 {label:"empty name",a:"",b:"Ro",where:"synthetic, blank label"},
 {label:"161-character name",a:"N".repeat(161),b:"Ro",where:"synthetic, over the 160 limit"},
];
const events:{event:string;vars:(p:Pair)=>Record<string,string|number>}[]=[
 {event:"tag.laser",vars:p=>({by:p.a,victim:p.b})},
 {event:"travel.blocked",vars:p=>({crew:p.a})},
 {event:"gate",vars:p=>({crew:p.a,gate:5})},
 {event:"match.end.win",vars:p=>({crew:p.a})},
];
type Lookup={pair:string;event:string;line:string;pack:string;key:string;recorded:boolean;fallback:string;caption:string};

async function main(){
 const {VoicePlayer}=await import("../voice/player");
 const {caster,itemSound}=await import("../items/calls");
 type Pack="engineer"|"chump";
 const table:Lookup[]=[];
 // ======== 1. Exact lookup key per line, pack and name pair.
 for(const p of pairs)for(const {event,vars} of events)for(const pack of ["engineer","chump"] as Pack[]){
  for(const l of lines.filter(l=>l.voice==="caster"&&l.event===event&&(l.pack===pack||l.pack==="both"))){
   if(l.explicit)continue;                                  // clean variants follow the same key rule
   const e:VoiceEvent={event,tick:600,basis:event==="travel.blocked"?"certified":"game rule",vars:vars(p)};
   const cue=liveDirector([l],{pack,filterExplicit:true})([e])[0];
   const key=cue?cueId(cue):undefined;
   const has=!!key&&recorded.has(key);
   table.push({pair:p.label,event,line:l.id,pack,key:key??"(none)",recorded:has,
    fallback:!cue?"line dropped: the director will not render this name (no caption, no audio)":has?"recording":"caption only, timer max(1.6 s, line length)",
    caption:cue?.caption??""});
   if(cue){
    const used=[...l.caption.matchAll(/\{(\w+)\}/g)].map(m=>String(vars(p)[m[1]!]));
    check(used.every(n=>cue.caption.includes(n)),"caption keeps the real name literally: "+l.id+" · "+p.label);
    if(key&&!["Amber","Teal"].includes(p.a))failures.push("a non-recordable name produced a lookup key: "+key);
   }
  }
 }
 const rows=(label:string)=>table.filter(r=>r.pair===label);
 check(rows("Amber/Teal").every(r=>r.recorded),"Amber/Teal: every name-slotted caster line has a recording key in the catalogue");
 check(rows("Teal/Amber (reversed)").every(r=>r.recorded),"Teal/Amber: every line has a recording key");
 const usesA=(id:string)=>/\{(by|crew)\}/.test(lines.find(l=>l.id===id)!.text);
 check(rows("Teal/Amber (reversed)").filter(r=>r.event==="tag.laser").every(r=>r.key.endsWith(usesA(r.line)?".teal-amber":".amber")),"reversed tag key names the tagger first (teal-amber), victim-only lines key on the victim");
 check(rows("Teal/Teal (same team)").filter(r=>r.event==="tag.laser").every(r=>usesA(r.line)?r.key.endsWith(".teal-teal")&&!r.recorded:r.key.endsWith(".teal")&&r.recorded),"same-team tag: teal-teal is looked up and missing; the victim-only line (.teal) is recorded and truthful");
 check(rows("Teal/Teal (same team)").filter(r=>r.event!=="tag.laser").every(r=>r.recorded),"same-team: single-name lines still record (crew Teal)");
 for(const label of ["amber/teal (lower case)","Amber 1/Teal 2 (lobby seat labels)","Crew 1/Crew 2","Flatbed/Dozer (vehicle labels)","Mika/Ro (live names)","punctuation","replacement pattern","brace text"])
  check(rows(label).every(r=>r.key==="(none)"&&r.fallback.startsWith("caption only")),label+": no lookup key, caption only");
 check(rows("empty name").every(r=>usesA(r.line)?r.fallback.startsWith("line dropped"):r.fallback.startsWith("caption only")),"empty name: the director drops the line (no voice caption)");
 check(rows("161-character name").every(r=>usesA(r.line)?r.fallback.startsWith("line dropped"):r.fallback.startsWith("caption only")),"161-character name: the director drops the line");

 // ======== 2. End to end through the player: no substitution, truthful caption, permitted sting.
 const played:{pair:string;pack:string;caption:string;clip:string;hud:string;hudLiteral:boolean;sting:string}[]=[];
 for(const pack of ["engineer","chump"] as Pack[])for(const p of pairs){
  body.children=[];
  const started:string[]=[];const v=new VoicePlayer();
  v.configure({voices:true,voicePack:pack,cleanFilter:true});v.connect(ctx(started));
  const names=[p.a,p.b,"Sol","June"];
  const race:any={events:[],tick:0,done:false,standings:()=>[{i:0}]};
  v.prix(race,-1,names);await flush();
  const mark=started.length;
  const tag:Event={tick:2400,i:0,target:1,kind:"tag",text:"Survey hold · 20 km/h",gate:2,beam:{} as any};
  race.events.push(tag);race.tick=2400;v.prix(race,-1,names);await flush();
  const shown=(body.children.find(c=>c.id==="voiceCaptions")?.children??[]).filter(c=>/tag\.laser/.test(c.dataset.line??""));
  const clip=started.slice(mark).join(" | ");
  const stings:string[]=[];
  itemSound({signal(){},score:{fire:(e:string)=>stings.push(e)}} as any,tag,0,names);
  const hud=caster(tag,names,pack,true);
  const template=lines.find(l=>l.id==="caster.tag.laser."+pack+".01")!.caption;
  const literal=template.replace(/\{(by|victim)\}/g,(_,k)=>k==="by"?p.a:p.b);
  played.push({pair:p.label,pack,caption:shown.map(c=>c.textContent).join(" | ")||"(none)",clip:clip||"none",hud,hudLiteral:hud===literal,sting:stings.join()});
  const recordable=(p.a==="Amber"||p.a==="Teal")&&(p.b==="Amber"||p.b==="Teal")&&p.a!==p.b;
  if(recordable)check(/\.(amber-teal|teal-amber)$/.test(clip)&&clip.endsWith("."+p.a.toLowerCase()+"-"+p.b.toLowerCase()),"player "+pack+" "+p.label+": recording for exactly these names");
  else check(clip==="","player "+pack+" "+p.label+": no recording is played (no substitute name)");
  if(shown.length)check(shown.every(c=>!c.dataset.clip||recordable),"player "+pack+" "+p.label+": caption is not tied to another name's clip");
  check(stings.join()==="tag.laser","player "+pack+" "+p.label+": the item sting is still allowed");
  if(["replacement pattern","punctuation","brace text"].includes(p.label)){
   if(expectFixed)check(hud===literal,"HUD "+pack+" "+p.label+" (expect fixed): want \""+literal+"\", got \""+hud+"\"");
   else check(p.label==="punctuation"?hud!==literal:hud!==literal,"HUD "+pack+" "+p.label+" (pins open finding): \""+hud+"\" differs from \""+literal+"\"");
  }else if(p.label!=="empty name")check(hud===literal,"HUD "+pack+" "+p.label+": label keeps the names");
 }

  // ======== 2b. Rooms: room() calls prix() with no names, so the voice uses "Crew N" (voice/player.ts roomName).
 const rooms:{pack:string;seat:number;caption:string;clip:string;key:string}[]=[];
 for(const pack of ["engineer","chump"] as Pack[])for(const seat of [0,-1]){
  body.children=[];
  const started:string[]=[];const v=new VoicePlayer();
  v.configure({voices:true,voicePack:pack,cleanFilter:true});v.connect(ctx(started));
  const game:any={events:[],tick:0,done:false,plan:{limit:36000},standings:()=>[{i:0}]};
  v.room(game,seat,true);await flush();
  const mark=started.length;
  game.events.push({tick:2400,i:1,target:0,kind:"tag",text:"Survey hold · 20 km/h",gate:2,beam:{}});game.tick=2400;
  v.room(game,seat);await flush();
  const c=(body.children.find(c=>c.id==="voiceCaptions")?.children??[]).filter(c=>/tag\.laser/.test(c.dataset.line??""));
  const l=lines.find(x=>x.id===c[0]?.dataset.line);
  const cue=l?liveDirector([l],{pack,filterExplicit:true})([{event:"tag.laser",tick:1,basis:"game rule",vars:{by:"Crew 2",victim:"Crew 1"}}])[0]:undefined;
  rooms.push({pack,seat,caption:c.map(x=>x.textContent).join(" | ")||"(none)",clip:started.slice(mark).join(" | ")||"none",key:cue?cueId(cue)??"(none)":"(no cue)"});
  check(c.length===1&&/Crew 2/.test(c[0]!.textContent)&&/Crew 1/.test(c[0]!.textContent),"room "+pack+" seat "+seat+": tag caption names Crew 2 and Crew 1");
  check(started.length===mark,"room "+pack+" seat "+seat+": no recording (Crew N is not a recorded name, nothing substituted)");
 }

  // ======== 3. Rotation today: a name-free line already plays among name-slotted siblings.
 const rotation:{tick:number;crew:string;line:string;caption:string;clip:string}[]=[];
 {
  body.children=[];
  const started:string[]=[];const v=new VoicePlayer();
  v.configure({voices:true,voicePack:"chump",cleanFilter:true});v.connect(ctx(started));
  const names=["Mika","Ro","Sol","June"];
  const race:any={events:[],tick:0,done:false,standings:()=>[{i:0}]};
  v.prix(race,-1,names);await flush();
  for(const [tick,i] of [[3000,0],[3900,1],[4800,2]] as const){
   const mark=started.length;
   race.events.push({tick,i,kind:"flip",text:"Bridge · clear",gate:3,proof:{id:"rot-"+tick,state:"clear"}});race.tick=tick;
   v.prix(race,-1,names);await flush();
   const c=(body.children.find(c=>c.id==="voiceCaptions")?.children??[]).find(c=>/^caster\.travel\.clear/.test(c.dataset.line??""));
   rotation.push({tick,crew:names[i]!,line:c?.dataset.line??"(none)",caption:c?.textContent??"",clip:started.slice(mark).join(" | ")||"none"});
  }
  check(rotation.some(r=>r.line==="caster.travel.clear.chump.02"&&r.clip==="caster.travel.clear.chump.02"),"rotation: the name-free CHUMP clear plays as a recording on its turn with live names");
  check(rotation.some(r=>r.line==="caster.travel.clear.chump.01"&&r.clip==="none"),"rotation: its name-slotted sibling stays caption only");
 }

 mkdirSync("checks/out",{recursive:true});
 writeFileSync("checks/out/duet-names.json",JSON.stringify({selected:true,heard:false,decoded:false,lookup:table,played,rooms,rotation},null,1));
 const short=(s:string)=>s.length>48?s.slice(0,45)+"…":s;
 console.log("Lookup keys (tag.laser, Engineer first line shown per pair; full table in checks/out/duet-names.json):");
 for(const p of pairs){const r=rows(p.label).find(r=>r.event==="tag.laser"&&r.pack==="engineer")!;
  console.log("  "+p.label.padEnd(36)+" key "+r.key.padEnd(46)+" "+(r.recorded?"recorded":r.fallback.split(":")[0]));}
 console.log("Player and HUD (spectator, first tag):");
 for(const r of played)console.log("  "+r.pack.padEnd(8)+" "+r.pair.padEnd(36)+" clip "+short(r.clip).padEnd(48)+" HUD "+JSON.stringify(short(r.hud))+(r.hudLiteral?"":"  ← HUD differs from the names"));
  console.log("Rooms (voice names come from roomName):");
 for(const r of rooms)console.log("  "+r.pack.padEnd(8)+" seat "+String(r.seat).padEnd(3)+" key "+r.key.padEnd(8)+" clip "+r.clip+" · "+JSON.stringify(r.caption));
 console.log("Rotation today (CHUMP spectator, certified clears, live names):");
 for(const r of rotation)console.log("  tick "+r.tick+" "+r.crew.padEnd(5)+" "+r.line.padEnd(30)+" clip "+r.clip+" · "+JSON.stringify(r.caption));
 for(const f of failures)console.log("FAIL "+f);
 console.log("duet-names: "+(failures.length?"FAIL":"PASS")+" · "+passed+" checks passed, "+failures.length+" failed"+(expectFixed?" · mode expect-fixed":" · mode pin-current"));
 if(failures.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1});
