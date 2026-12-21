// checks/duet-u21-flip-scope.ts · U21: warning scope when a route flips.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u21-flip-scope   (no browser, no audio device)
// A flip ("Causeway · Blocked → Clear") is logged by prix/race.ts after a pit inspection with the
// runner's gate and the new proof; its route is named only in the text. U01 therefore treats every
// flip Clear as unknown, and any warning retires it. Here the route comes from the flip's own
// proof: the runner's receipt table (set in the same service() call) holds that proof id at one
// panel position. Fixture races shaped like prix/race.ts: standard survey (fork 1, cuts 4/6/8,
// switches 1/8/4) and First Bell (fork 4, cuts 7/8/9, switches 4/9/7). Warning order j holds lane 0
// of gate switches[j]. A clearance is "kept" if its cue is still on air after the warning.
// Also: the U01 fixture shape with no runners (an old tape) stays global; a warning that holds a
// route while a flip Clear for it arrives (observation only). Writes checks/out/duet-u21-flip-scope.json.
import {mkdirSync,writeFileSync} from "node:fs";
import {reporter,player,flush,reset,captions,warning,speech} from "./duet-harness";
import {survey} from "../prix/course";
import {tools,panel,variants} from "../prix/pit";
import * as playerModule from "../voice/player";
const flipRoute=(playerModule as any).flipRoute as ((e:any,fit:any,receipts:any)=>string|undefined)|undefined;

const r=reporter("duet-u21-flip-scope");
const crews=["Amber","Teal","Crew 3","Crew 4"];
const names=(f:{bell?:boolean})=>["Bridge","Causeway",...(f.bell?["Low Bay","Hatch","Rail"]:["Low Bay","Needle","Rack"])];
const STD={fork:1,cuts:[4,6,8],switches:[1,8,4]},BELL={fork:4,cuts:[7,8,9],switches:[4,9,7],bell:true};
type Fit=typeof STD|typeof BELL;
/** A receipt table with a unique proof id per gate and lane, the way pit.inspect() builds one. */
const table=(dupe?:[number,number,number,number])=>{
 const t=Array.from({length:10},(_,g)=>[0,1].map(l=>({state:"clear",id:`p${g}.${l}`})));
 if(dupe){const [g,l,g2,l2]=dupe;t[g2]![l2]={...t[g]![l]!}}
 return t;
};
function gpRace(fit:Fit|null,receipts:boolean,dupe?:[number,number,number,number]){
 return {events:[] as any[],tick:0,done:false,standings:()=>[{i:0}],...(fit?{fit}:{}),
  ...(receipts?{runners:[0,1,2,3].map(()=>({receipts:table(dupe)}))}:{})} as any;
}
/** The flip prix/race.ts logs for panel position k (proof = that position's receipt). */
function flipAt(rc:any,fit:Fit,tick:number,i:number,k:number){
 const [g,l]=k<2?[fit.fork,k]:[fit.cuts[k-2]!,0];
 const id=rc.runners?rc.runners[i].receipts[g][l].id:`p${g}.${l}`;
 return {tick,i,gate:2,kind:"flip",text:names(fit)[k]+" · Blocked → Clear",proof:{state:"clear",id}};
}
function spy(voice:any){
 const cues:{cue:any;a?:any}[]=[];
 const play=voice.play.bind(voice);
 voice.play=(cue:any)=>{const p=play(cue);cues.push({cue,a:voice.active.get(cue.voice)});return p};
 return cues;
}
const live=(voice:any,x:{cue:any;a?:any})=>x.a!==undefined&&voice.active.get(x.cue.voice)===x.a;
const rows:Record<string,unknown>[]=[];

async function main(){
 type Case={name:string;fit:Fit;k:number;j:number|"global";keep:boolean;receipts?:boolean;dupe?:[number,number,number,number];sameFrame?:boolean;fitless?:boolean};
 const cases:Case[]=[
  {name:"Causeway flip (1/1), Raise Bridge (1/0)",fit:STD,k:1,j:0,keep:true},
  {name:"Bridge flip (1/0), Raise Bridge (1/0)",fit:STD,k:0,j:0,keep:false},
  {name:"Low Bay flip (4/0), Close Bay (4/0)",fit:STD,k:2,j:2,keep:false},
  {name:"Low Bay flip (4/0), Call Train (8/0)",fit:STD,k:2,j:1,keep:true},
  {name:"Rack flip (8/0), Call Train (8/0)",fit:STD,k:4,j:1,keep:false},
  {name:"Needle flip (6/0, no signal), Raise Bridge",fit:STD,k:3,j:0,keep:true},
  {name:"Causeway flip, Raise Bridge, same frame",fit:STD,k:1,j:0,keep:true,sameFrame:true},
  {name:"Bridge flip, Raise Bridge, same frame",fit:STD,k:0,j:0,keep:false,sameFrame:true},
  {name:"First Bell: Causeway flip (4/1), Raise Bridge (4/0)",fit:BELL,k:1,j:0,keep:true},
  {name:"First Bell: Rail flip (9/0), Call Train (9/0)",fit:BELL,k:4,j:1,keep:false},
  {name:"First Bell: Hatch flip (8/0, no signal), Call Train (9/0)",fit:BELL,k:3,j:1,keep:true},
  {name:"global warning (no order), Causeway flip",fit:STD,k:1,j:"global",keep:false},
  {name:"ambiguous proof (same id at 1/1 and 4/0), Raise Bridge",fit:STD,k:1,j:0,keep:false,dupe:[1,1,4,0]},
  {name:"no runners (old tape / U01 fixture shape), Causeway flip, Raise Bridge",fit:STD,k:1,j:0,keep:false,receipts:false},
  {name:"no survey fork/cuts (fixture race), Causeway flip, Raise Bridge",fit:STD,k:1,j:0,keep:false,fitless:true},
 ];
 for(const c of cases){
  reset();
  const {voice}=await player();
  const cues=spy(voice);
  const fit=c.fitless?{switches:c.fit.switches} as any:c.fit;
  const rc=gpRace(fit,c.receipts!==false,c.dupe);
  voice.prix(rc,0,crews);await flush();
  const flip=flipAt(rc,c.fit,4000,0,c.k);
  const warn=c.j==="global"?{...warning(4030,3,0),order:undefined}:warning(4030,3,c.j);
  if(!c.sameFrame){rc.events.push(flip);rc.tick=4000;voice.prix(rc,0,crews);await flush()}
  if(c.sameFrame)rc.events.push(flip);
  rc.events.push(warn);rc.tick=4030;voice.prix(rc,0,crews);await flush();
  const clears=cues.filter(x=>x.cue.event==="travel.clear");
  const onAir=clears.filter(x=>live(voice,x));
  const want=c.keep?2:0; // spotter + caster
  const route=clears[0]?.cue.route??"none";
  rows.push({case:c.name,flipRoute:route,selected:clears.map(x=>x.cue.lineId),kept:onAir.length,want,
   captions:captions().filter(x=>/travel\.clear/.test(x.line)).map(x=>x.text)});
  r.check(onAir.length===want,`${c.name}: expected ${c.keep?"both clearance cues kept":"no clearance on air"}, got ${onAir.length} kept of ${clears.length} selected (route ${route})`);
  r.check(captions().filter(x=>/travel\.clear/.test(x.line)).length===want,`${c.name}: on-screen clearance captions should be ${want}`);
  if(c.sameFrame&&!c.keep)r.check(clears.length===0,`${c.name}: a same-frame Clear on the held route is never selected, got ${clears.length}`);
 }
 // Real surveys: every rig variant's real receipt table (prix/pit.ts inspect) and every panel flip it
 // could log. The flip's proof must resolve to exactly its own panel position, or stay unknown.
 if(typeof flipRoute!=="function")rows.push({case:"real survey",note:"flipRoute absent (control run on the predecessor)"});
 else for(const bell of [false,true]){
  const fit=survey(bell) as any;
  let resolved=0,unknown=0,wrong=0;
  for(const type of Object.keys(tools))for(const v of variants(fit,type)){
   const pan=panel(fit,v.table);
   pan.forEach((p:any,k:number)=>{
    const want=k<2?fit.fork+"/"+k:fit.cuts[k-2]+"/0";
    const got=flipRoute!({tick:1,i:0,gate:2,kind:"flip",text:"",proof:p} as any,fit,v.table);
    if(got===undefined)unknown++;else if(got===want)resolved++;else wrong++;
   });
  }
  rows.push({case:`real survey${bell?" (First Bell)":""}: every rig variant's panel`,resolved,unknown,wrong});
  r.check(wrong===0,`real survey${bell?" (First Bell)":""}: ${wrong} flip(s) resolved to the wrong route`);
  r.check(resolved>0,`real survey${bell?" (First Bell)":""}: no flip resolved at all (${unknown} unknown)`);
 }
 // Observation: the signal already holds the Bridge, then a Bridge flip Clear arrives inside the hold.
 {
  reset();
  const {voice}=await player();
  const cues=spy(voice);
  const rc=gpRace(STD,true);
  voice.prix(rc,0,crews);await flush();
  rc.events.push(warning(4000,3,0));rc.tick=4000;voice.prix(rc,0,crews);await flush();
  rc.events.push(flipAt(rc,STD,4120,0,0));rc.tick=4120;voice.prix(rc,0,crews);await flush();
  const spoken=cues.filter(x=>x.cue.event==="travel.clear"&&live(voice,x)).map(x=>x.cue.lineId);
  rows.push({case:"OBSERVED: Raise Bridge held, then a Bridge flip Clear 2 s later",clearsOnAir:spoken,
   note:"A warning only retires clearances already queued or on air; a later Clear on the held route is spoken. Whether to hold it until the signal releases is a design call (race.signals[j].until), left proposed."});
 }
 r.check(speech.length===0,`device speech touched ${speech.length} time(s)`);
 for(const x of rows)console.log(JSON.stringify(x));
 const out=r.done({rows});
 mkdirSync("checks/out",{recursive:true});writeFileSync("checks/out/duet-u21-flip-scope.json",JSON.stringify(out,null,1));
 process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
