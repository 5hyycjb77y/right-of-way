// checks/duet-u18-captions-matrix.ts · U18: voice captions follow the Captions setting, audio
// follows Sound and Voices, and a tag is never on screen twice when there is no audio.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u18-captions-matrix   (no browser, no audio device)
// All eight Sound × Voices × Captions combinations, for four listeners: solo Grand Prix shooter
// (the HUD labels its own tag), solo Grand Prix tagged seat (its HUD shows SURVEY HOLD instead),
// a room seat (rooms draw no laser HUD label) and a spectator. Plus a muted launch with no
// AudioContext, and Captions switched off while a line is on air.
// Counted separately: fake source starts ("started", stands in for audible), caption nodes the
// player made, clip requests, the HUD text (caster(), the exact call at items/visual.ts:138), and
// device speech. Nothing is heard. Writes checks/out/duet-u18-captions-matrix.json.
import {mkdirSync,writeFileSync} from "node:fs";
import {reporter,player,playerModule,flush,reset,race,tag,net,issued,captions,speech,body} from "./duet-harness";
import {caster} from "../items/calls";

const r=reporter("duet-u18-captions-matrix");
const names=["Amber","Teal","Crew 3","Crew 4"];
type Role={name:string;seat:number;names?:string[];shooter:number;target:number;hudLabelsTag:boolean;recorded:boolean};
const roles:Role[]=[
 // recorded: the fixture library has a take for these two names (Amber/Teal); rooms say "Crew N",
 // which no take covers, so a room tag is caption-only even with Sound on (U06).
 {name:"solo GP shooter",seat:0,names,shooter:0,target:1,hudLabelsTag:true,recorded:true},
 {name:"solo GP tagged seat",seat:0,names,shooter:1,target:0,hudLabelsTag:false,recorded:true},
 {name:"room seat",seat:0,shooter:0,target:1,hudLabelsTag:false,recorded:false},
 {name:"spectator",seat:-1,names,shooter:0,target:1,hudLabelsTag:false,recorded:true},
];
const clipRequests=()=>net.fetched.filter(u=>/\.(ogg|m4a)$/.test(u)).length;
const rows:Record<string,unknown>[]=[];

async function main(){
 for(const S of [true,false])for(const V of [true,false])for(const C of [true,false])for(const role of roles){
  reset();
  const {voice,ctx}=await player({voices:V});
  // U16 has no captions() setter: there the Captions setting is simply ignored.
  (voice as any).captions?.(C);voice.setSound(S);
  const rc=race();voice.prix(rc,role.seat,role.names);await flush();
  const req0=clipRequests();
  const e=tag(4000,role.shooter,role.target);rc.events.push(e);rc.tick=4000;voice.prix(rc,role.seat,role.names);await flush();
  const starts=ctx.sources.filter((s:any)=>s.started&&/^caster\.tag\.laser\./.test(s.clip)).length;
  // Caption nodes actually on screen (the player builds an element per cue; with Captions off it is
  // never put in the stack).
  const nodes=issued("caster.tag.laser.").filter(el=>!!el.parent);
  const hudNames=role.names??names.map((_,i)=>"Crew "+(i+1));
  const hud=caster(e,hudNames);
  const req=clipRequests()-req0;
  const wantStarts=S&&V&&role.recorded?1:0;
  const wantNodes=V&&C?(S||!role.hudLabelsTag?1:0):0;
  const where=`S${+S} V${+V} C${+C} · ${role.name}`;
  // Audio: only with Sound and Voices on.
  r.check(starts===wantStarts,`${where}: starts ${starts}, want ${wantStarts}`);
  // Text: Captions and Voices on; without audio, the HUD-labelled shooter tag gets no second copy.
  r.check(nodes.length===wantNodes,`${where}: tag caption nodes ${nodes.length}, want ${wantNodes}`);
  // Muted means no fetch at all.
  if(!S||!V)r.check(req===0,`${where}: clip requests ${req} while there is no audio`);
  // The caption shown is the same take the HUD draws (the player's take, read without a second pick).
  if(nodes.length)r.check(nodes[0]!.textContent===hud,`${where}: caption "${nodes[0]!.textContent}" vs HUD "${hud}"`);
  // A caption without audio has no clip and a timer.
  if(nodes.length&&!S)r.check(!nodes[0]!.dataset.clip,`${where}: a caption-only node must not name a clip`);
  const duplicate=role.hudLabelsTag&&nodes.length>0;
  rows.push({case:where,starts,captionNodes:nodes.length,clipRequests:req,hud,caption:nodes[0]?.textContent??"",hudAndCaptionBoth:duplicate});
  if(!S)r.check(!duplicate,`${where}: without audio the HUD label and a voice caption must not both show the tag`);
 }
 // Muted launch: Sound off before any AudioContext (sound.ts never creates one while muted).
 {
  reset();
  const {VoicePlayer}=await playerModule();
  const voice=new VoicePlayer();
  voice.configure({voices:true,voicePack:"engineer",cleanFilter:true});voice.setSound(false);
  const rc=race();voice.prix(rc,0,undefined);await flush();          // a room seat
  rc.events.push(tag(4000,1,0));rc.tick=4000;voice.prix(rc,0,undefined);await flush();
  const shown=captions().filter(c=>c.line.startsWith("caster.tag.laser."));
  const inPage=body.children.some(c=>c.id==="voiceCaptions");
  rows.push({case:"muted launch, no AudioContext, room seat tagged",captionStackInPage:inPage,tagCaptions:shown.length,text:shown[0]?.text??"",requests:net.fetched.length});
  r.check(inPage&&shown.length===1,`muted launch: the caption stack joins the page and shows the tag once, got ${inPage} / ${shown.length}`);
  r.check(net.fetched.length===0,`muted launch: no request at all, got ${net.fetched.length}`);
 }
 // Captions switched off while a line is on air: the words go, the audio keeps playing.
 {
  reset();
  const {voice,ctx}=await player();
  const rc=race();voice.prix(rc,0,names);await flush();
  rc.events.push(tag(4000,1,0));rc.tick=4000;voice.prix(rc,0,names);await flush();   // seat 0 tagged
  const before=captions().filter(c=>c.line.startsWith("caster.tag.laser.")).length;
  (voice as any).captions?.(false);
  const after=captions().filter(c=>c.line.startsWith("caster.tag.laser.")).length;
  const playing=ctx.sources.filter((s:any)=>s.started&&!s.stopped&&/^caster\.tag\./.test(s.clip)).length;
  rows.push({case:"Captions off mid-line",captionsBefore:before,captionsAfter:after,stillPlaying:playing});
  r.check(before===1&&after===0&&playing===1,`Captions off mid-line: caption ${before}→${after}, audio playing ${playing}`);
  (voice as any).captions?.(true);
  rc.events.push(tag(9000,1,0));rc.tick=9000;voice.prix(rc,0,names);await flush();
  r.check(captions().filter(c=>c.line.startsWith("caster.tag.laser.")).length===1,"Captions back on: the next tag is captioned");
 }
 r.check(speech.length===0,`device speech touched ${speech.length} time(s)`);
 for(const row of rows)console.log(JSON.stringify(row));
 const out=r.done({rows});
 mkdirSync("checks/out",{recursive:true});writeFileSync("checks/out/duet-u18-captions-matrix.json",JSON.stringify(out,null,1));
 process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
