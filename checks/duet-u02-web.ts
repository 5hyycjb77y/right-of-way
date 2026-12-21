// checks/duet-u02-web.ts · U02 body, bundled by duet-u02-caption-sync.ts with the web voice swap.
// The live player singleton is the one items/calls.ts sees. HUD text = caster(tag, names), the
// exact call at items/visual.ts:138. Player caption = the caster caption node the player shows.
import {reporter,flush,captions,reset,race,tag,speech,audioContext,net,line} from "./duet-harness";
import {mkdirSync,writeFileSync} from "node:fs";
import {voice} from "../voice/runtime";
import {caster} from "../items/calls";
import type {VoicePlayer} from "../voice/player";
import type {Event} from "../prix/race";

const r=reporter("duet-u02-caption-sync");
const v=voice as unknown as VoicePlayer;
type Pack="engineer"|"chump";
type Row={case:string;tick:number;tag:string;hudAtOnce:string;hud:string;player:string;variant:string;clip:string;match:boolean};
const rows:Row[]=[];
const drivers=["Mika","Ro","Sol","Tam"];    // synthetic live names: caption only, no clip can match
const crews=["Amber","Teal","Crew 3","Crew 4"]; // recorded slot values: fixture clips exist
const hud=(e:Event,names:readonly string[])=>caster(e,names);
const said=()=>captions().filter(c=>c.voice==="caster"&&c.line.startsWith("caster.tag.laser."));
function setup(pack:Pack,cleanFilter:boolean,voices=true){
 reset();(v as any).cache.clear();v.configure({voices,voicePack:pack,cleanFilter});v.connect(audioContext());
}
async function fireTag(rc:any,e:Event,seat:number,names:readonly string[],where:string){
 rc.events.push(e);rc.tick=e.tick;
 v.prix(rc,seat,names);
 const atOnce=hud(e,names);
 await flush();
 const s=said().at(-1);
 const row={case:where,tick:e.tick,tag:names[e.i]+" → "+names[e.target!],hudAtOnce:atOnce,hud:hud(e,names),player:s?.text??"",variant:s?.variant??"",clip:s?.clip??"",match:false};
 row.match=row.hud===row.player;
 rows.push(row);
 return row;
}

async function main(){
// ======== 1. Three separated eligible tags per pack and filter, a repeated shooter, solo GP seat 0.
for(const pack of ["engineer","chump"] as Pack[])for(const clean of [true,false])for(const names of [drivers,crews]){
 setup(pack,clean);
 const rc=race();v.prix(rc,0,names);await flush();
 const where=`${pack} · clean ${clean} · ${names===crews?"Amber/Teal":"live names"}`;
 for(const t of [4000,8000,12000]){
  const row=await fireTag(rc,tag(t,0,1),0,names,where);
  r.check(row.player!=="",`${where} · tag @${t}: the caster should caption this tag`);
  r.check(row.match,`${where} · tag @${t}: HUD "${row.hud}" differs from the caster's "${row.player}" (${row.variant})`);
  r.check(row.hudAtOnce!=="","immediate HUD text");
  if(names===crews)r.check(row.clip!=="",`${where} · tag @${t}: fixture clip expected`);
 }
 r.check(speech.length===0,where+": device speech touched");
}

// ======== 2. Two tags on one tick (shooter 0 tags 1 then 2): one caster cue; each HUD label is its own event's.
{
 setup("engineer",true);
 const rc=race();v.prix(rc,-1,drivers);await flush();
 const a=tag(4000,0,1),b=tag(4000,0,2);
 rc.events.push(a,b);rc.tick=4000;v.prix(rc,-1,drivers);await flush();
 const s=said();
 r.check(s.length===1,`same tick: one caster caption expected, got ${s.length}`);
 r.check(hud(a,drivers)===s[0]?.text,`same tick: HUD for the voiced tag should match the caster, got "${hud(a,drivers)}" vs "${s[0]?.text}"`);
 r.check(hud(b,drivers).includes("Sol")&&!hud(b,drivers).includes("Ro"),`same tick: the unvoiced tag keeps its own names, got "${hud(b,drivers)}"`);
 rows.push({case:"two tags on one tick, spectator",tick:4000,tag:"Mika → Ro (voiced)",hudAtOnce:"",hud:hud(a,drivers),player:s[0]?.text??"",variant:s[0]?.variant??"",clip:s[0]?.clip??"",match:hud(a,drivers)===s[0]?.text});
 rows.push({case:"two tags on one tick, spectator",tick:4000,tag:"Mika → Sol (paced out)",hudAtOnce:"",hud:hud(b,drivers),player:"(none: one caster cue per tick)",variant:"",clip:"",match:false});
}

// ======== 3. A late decode never replaces the next tag's text.
{
 setup("engineer",true);
 const rc=race();v.prix(rc,0,crews);await flush();
 net.decode.set("caster.tag.laser.engineer.01.amber-teal","hold");
 const a=tag(4000,0,1);rc.events.push(a);rc.tick=4000;v.prix(rc,0,crews);await flush();
 r.check(said().length===0,"late decode: the first tag's caption waits for its decode");
 const b=tag(8000,0,1);rc.events.push(b);rc.tick=8000;v.prix(rc,0,crews);await flush();
 const before=said().map(c=>c.text).join("|");
 const {release}=await import("./duet-harness");
 release("decode:mem:caster.tag.laser.engineer.01.amber-teal.ogg");release("decode:mem:caster.tag.laser.engineer.01.amber-teal.m4a");await flush();
 const after=said();
 r.check(after.length===1&&after[0]!.text===hud(b,crews)&&after[0]!.line==="caster.tag.laser.engineer.02",`late decode: the second tag's caption should stay, got ${JSON.stringify(after)}`);
 r.check(hud(a,crews)===line("caster.tag.laser.engineer.01").caption.replace("{by}","Amber").replace("{victim}","Teal"),"late decode: the first tag's HUD keeps its own take");
 r.check(before===after.map(c=>c.text).join("|"),"late decode: on-screen caption unchanged by the late decode");
 rows.push({case:"late decode of tag 1 after tag 2",tick:8000,tag:"Amber → Teal",hudAtOnce:"",hud:hud(b,crews),player:after[0]?.text??"",variant:after[0]?.variant??"",clip:after[0]?.clip??"",match:hud(b,crews)===after[0]?.text});
}

// ======== 4. A new race reusing tick zero, and a replay of the same event objects.
{
 setup("engineer",true);
 const one=race();v.prix(one,0,drivers);await flush();
 const a1=tag(4000,0,1),a2=tag(8000,0,1);
 await fireTag(one,a1,0,drivers,"race A");await fireTag(one,a2,0,drivers,"race A");
 const two=race();two.tick=0;v.prix(two,0,drivers);await flush();
 r.check(hud(a2,drivers)===line("caster.tag.laser.engineer.01").caption.replace("{by}","Mika").replace("{victim}","Ro"),
  "new race: an old race's event falls back to the pack default, never its old take");
 const b1=await fireTag(two,tag(8000,0,1),0,drivers,"race B, same ticks");
 r.check(b1.match&&b1.player.startsWith("Mika tags Ro"),`new race: rotation restarts and HUD matches, got "${b1.hud}" vs "${b1.player}"`);
 const replay=race(one.events.slice());replay.tick=8000;
 v.prix(replay,-1,drivers);await flush();
 const s=said().at(-1);
 r.check(!!s&&hud(one.events.at(-1)!,drivers)===s.text,`replay: HUD for the replayed event should match the replay's caster, got "${hud(one.events.at(-1)!,drivers)}" vs "${s?.text}"`);
 rows.push({case:"replay of race A (same event objects)",tick:8000,tag:"Mika → Ro",hudAtOnce:"",hud:hud(one.events.at(-1)!,drivers),player:s?.text??"",variant:s?.variant??"",clip:s?.clip??"",match:hud(one.events.at(-1)!,drivers)===s?.text});
}

// ======== 5. Audio absent: Voices off gives immediate HUD text; a pack switch drops old takes.
{
 setup("engineer",true,false);
 const rc=race();v.prix(rc,0,drivers);await flush();
 const e=tag(4000,0,1);rc.events.push(e);rc.tick=4000;v.prix(rc,0,drivers);
 const now=hud(e,drivers);await flush();
 r.check(now===line("caster.tag.laser.engineer.01").caption.replace("{by}","Mika").replace("{victim}","Ro")&&said().length===0,`Voices off: HUD shows the default at once with no caster, got "${now}"`);
 setup("engineer",true);
 const rp=race();v.prix(rp,0,drivers);await flush();
 const t1=tag(4000,0,1),t2=tag(8000,0,1);
 await fireTag(rp,t1,0,drivers,"before pack switch");await fireTag(rp,t2,0,drivers,"before pack switch");
 v.configure({voices:true,voicePack:"chump",cleanFilter:true});
 r.check(hud(t2,drivers)===line("caster.tag.laser.chump.01").caption.replace("{by}","Mika").replace("{victim}","Ro"),`pack switch: an Engineer take must not survive into CHUMP, got "${hud(t2,drivers)}"`);
}

mkdirSync("checks/out",{recursive:true});
writeFileSync("checks/out/duet-u02-caption-sync.json",JSON.stringify(r.done({rows}),null,1)+"\n");
process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
