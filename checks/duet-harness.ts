// checks/duet-harness.ts · shared fake browser for the duet-* voice checks (no browser, no audio).
// A fake DOM, controllable timers, a fake fetch whose manifest, clip requests and decodes can be
// held, rejected or released by hand, and a fake AudioContext that records every buffer source.
// Every clip URL is rewritten to mem:<clip id>.<codec>, so each request names its clip.
// Labels used in the reports: "selected" = the director chose a cue; "decoded" = the fake decode
// resolved; "started" = a fake source.start() ran (stands in for audible). Nothing is heard.
import script from "../voice-lines.json";
import {assets} from "./voice-assets";
import type {Clip} from "../voice/clips";
import type {VoicePlayer,VoiceSettings} from "../voice/player";
import type {Event} from "../prix/race";

const g=globalThis as any;
export type Pack="engineer"|"chump";
export const lines=script.lines as {id:string;event:string;voice:string;pack:string;caption:string;text:string;explicit?:boolean;clean?:{caption:string;text:string}}[];
export const line=(id:string)=>lines.find(l=>l.id===id)!;

// ---- Results.
export function reporter(name:string){
 const failures:string[]=[];let passed=0;
 return {
  check(ok:boolean,what:string){if(ok)passed++;else failures.push(what)},
  get passed(){return passed},failures,
  done(extra:Record<string,unknown>={}){
   for(const f of failures)console.log("FAIL  "+f);
   console.log(`${name}: ${failures.length?"FAIL":"PASS"} · ${passed} checks passed, ${failures.length} failed`);
   return {passed,failed:failures.length,failures,...extra};
  },
 };
}

// ---- Speech spy: any touch of the speech API is recorded.
export const speech:string[]=[];
delete g.speechSynthesis;
g.SpeechSynthesisUtterance=class{constructor(t:string){speech.push("utterance "+t)}};
g.speechSynthesis=new Proxy({},{get(_t,k){speech.push("speechSynthesis."+String(k));return ()=>{}}});

// ---- Timers: recorded, never fired unless a check fires them.
export type Timer={id:number;fn:()=>void;ms:number;cleared:boolean;fired:boolean};
export const timers:Timer[]=[];
let nextTimer=1e6;
const realClear=g.clearTimeout;
g.window={setTimeout(fn:()=>void,ms:number){const t={id:nextTimer++,fn,ms,cleared:false,fired:false};timers.push(t);return t.id},speechSynthesis:g.speechSynthesis};
g.clearTimeout=(id:unknown)=>{const t=timers.find(x=>x.id===id);if(t)t.cleared=true;else realClear(id)};
export const pendingTimers=()=>timers.filter(t=>!t.cleared&&!t.fired);
export function fire(t:Timer){if(!t.cleared&&!t.fired){t.fired=true;t.fn()}}

// ---- DOM.
export class El{
 id="";textContent="";style={cssText:""};dataset:Record<string,string>={};children:El[]=[];parent?:El;
 constructor(readonly tag:string){}
 setAttribute(){}
 append(...items:El[]){for(const x of items){x.remove();x.parent=this;this.children.push(x)}}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=undefined}}
 canPlayType(){return browser.ogg?"probably":""}
}
export const browser={ogg:false};
export const body=new El("body");
const assetTag=new El("script");
assetTag.textContent=JSON.stringify({"voice-clips/voice.json":"mem:voice.json"});
export const made:El[]=[];
g.document={createElement:(tag:string)=>{const el=new El(tag);made.push(el);return el},body,getElementById:(id:string)=>id==="row-assets"?assetTag:null};

// ---- Catalogue and fetch.
process.env.ROW_VOICE_FIXTURE="1";
export const catalogue:Clip[]=(assets().manifest.clips as Clip[]).map(c=>({...c,ogg:"mem:"+c.id+".ogg",m4a:"mem:"+c.id+".m4a"}));
type Gate={promise:Promise<void>;release():void;reject(e?:unknown):void};
function gate():Gate{let release!:()=>void,reject!:(e?:unknown)=>void;const promise=new Promise<void>((a,b)=>{release=a;reject=b});return {promise,release,reject}}
export const net={
 manifest:"ok" as "ok"|"404"|"reject"|"hold",
 clips:catalogue as Clip[],
 /** Per-URL behaviour; default ok. "hold" waits for release(url). */
 url:new Map<string,"ok"|"404"|"reject"|"hold">(),
 /** Per clip-id decode behaviour; default ok. */
 decode:new Map<string,"ok"|"reject"|"hold">(),
 held:new Map<string,Gate>(),
 fetched:[] as string[],
 decoded:[] as string[],
 decodeFailed:[] as string[],
};
export function release(key:string,ok=true){const h=net.held.get(key);if(h){net.held.delete(key);ok?h.release():h.reject(Error("held "+key+" rejected"))}}
async function waitFor(key:string){const h=gate();net.held.set(key,h);await h.promise}
g.fetch=async(url:string)=>{
 net.fetched.push(url);
 if(url==="mem:voice.json"){
  const m=net.manifest;
  if(m==="reject")throw Error("network");
  if(m==="hold")await waitFor(url);
  if(m==="404")return {ok:false,status:404};
  return {ok:true,json:async()=>({hz:60,clips:structuredClone(net.clips)})};
 }
 const m=net.url.get(url)??"ok";
 if(m==="reject")throw Error("network "+url);
 if(m==="hold")await waitFor(url);
 if(m==="404")return {ok:false,status:404};
 return {ok:true,arrayBuffer:async()=>{const b=new ArrayBuffer(16);(b as any).url=url;return b}};
};

// ---- AudioContext.
export type Source={clip:string;url:string;started:boolean;stopped:boolean;ended:boolean;to:string;onended:null|(()=>void)};
export type Duck={bus:string;at:number;seconds:number};
export function audioContext(){
 const sources:Source[]=[],ducks:{at:number;to:number;by:number}[]=[]; // every music-bus ramp: to<1 ducks, to=1 releases
 const node=(name="node")=>({name,connect:(n:unknown)=>n,disconnect(){}});
 const param=(owner:string)=>({value:1,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(v:number,t:number){if(owner)ducks.push({at:ctx.currentTime,to:v,by:t})},setTargetAtTime(){}});
 let gains=0;
 const ctx:any={state:"running",currentTime:0,destination:node("destination"),sources,ducks,
  createGain(){const n=gains++;return {...node("gain"+n),gain:param(n===1?"music":""),context:ctx}},
  createBiquadFilter:()=>({...node("filter"),type:"",frequency:{value:0}}),
  createWaveShaper:()=>({...node("shaper"),curve:null}),
  createBufferSource(){
   const row:Source={clip:"",url:"",started:false,stopped:false,ended:false,to:"",onended:null};
   sources.push(row);
   const src:any={...node("source"),
    set buffer(b:any){row.url=b?.url??"";row.clip=row.url.replace(/^mem:/,"").replace(/\.(ogg|m4a)$/,"")},get buffer(){return null},
    set onended(f:any){row.onended=f},get onended(){return row.onended},
    connect(n:any){row.to=n?.name??"";return n},
    start(){row.started=true},stop(){row.stopped=true}};
   return src;
  },
  async decodeAudioData(b:ArrayBuffer){
   const url=(b as any).url as string,id=url.replace(/^mem:/,"").replace(/\.(ogg|m4a)$/,"");
   const m=net.decode.get(id)??net.decode.get(url)??"ok";
   if(m==="hold")await waitFor("decode:"+url);
   if(m==="reject"){net.decodeFailed.push(url);throw Error("corrupt "+url)}
   net.decoded.push(url);
   return {duration:6,url};
  },
 };
 return ctx;
}
export const flush=async(n=16)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};

// ---- Player and captions.
export async function playerModule(){return await import("../voice/player")}
export async function player(settings:Partial<VoiceSettings>={}){
 const {VoicePlayer}=await playerModule();
 const voice:VoicePlayer=new VoicePlayer();
 voice.configure({voices:true,voicePack:"engineer",cleanFilter:true,...settings});
 const ctx=audioContext();
 voice.connect(ctx);
 return {voice,ctx};
}
export type Caption={line:string;variant:string;voice:string;clip:string;text:string};
export function captions():Caption[]{
 const shown=body.children.find(c=>c.id==="voiceCaptions")?.children??[];
 return shown.map(c=>({line:c.dataset.line??"",variant:c.dataset.variant??"",voice:c.dataset.voice??"",clip:c.dataset.clip??"",text:c.textContent}));
}
/** Every caption element the player has made so far (shown or since removed). */
export const issued=(prefix="")=>made.filter(el=>el.dataset.line?.startsWith(prefix));
export function reset(){
 body.children=[];timers.length=0;made.length=0;speech.length=0;
 net.manifest="ok";net.clips=catalogue;net.url.clear();net.decode.clear();net.held.clear();
 net.fetched.length=0;net.decoded.length=0;net.decodeFailed.length=0;browser.ogg=false;
}

// ---- Grand Prix fixtures, shaped like prix/race.ts log() output.
export const tag=(tick:number,i:number,target:number,beam=true):Event=>({tick,i,target,kind:"tag",text:"Tag",gate:0,...(beam?{beam:{} as any}:{})} as Event);
export const fork=(tick:number,i:number,gate:number,lane:0|1,id="fixture"):Event=>({tick,i,gate,kind:lane?"outside":"shortcut",text:lane?"Bridge · bypass":"Bridge · inside",proof:{id:id+"-"+tick+"-"+i,state:"clear"}} as Event);
export const gateDone=(tick:number,i:number,gate:number):Event=>({tick,i,gate,kind:"gate",text:"Gate "+(gate+1)+" · verified",proof:{id:"gate-"+tick+"-"+i,state:"clear"}} as Event);
export const flip=(tick:number,i:number,gate=1):Event=>({tick,i,gate,kind:"flip",text:"Bridge · Blocked → Clear",proof:{id:"flip-"+tick+"-"+i,state:"clear"}} as Event);
export const warning=(tick:number,i:number,order:number,gate=1):Event=>({tick,i,gate,kind:"warning",order,use:i+"/"+gate+"/0",text:["Raise Bridge","Call Train","Close Bay"][order]+" · 5 s warning"} as Event);
export function race(events:Event[]=[],switches:number[]|null=[1,8,4]){
 return {events,tick:0,done:false,standings:()=>[{i:0}],...(switches?{fit:{switches}}:{})} as any;
}
