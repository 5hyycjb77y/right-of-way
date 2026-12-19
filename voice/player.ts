import script from "../voice-lines.json";
import {assetUrl} from "../web/assets";
import {SafetyBus} from "../radio/model";
import type {Match} from "../spine/contract";
import type {ModeResult} from "../modes/contract";
import type {Race} from "../prix/race";
import type {createGame} from "../net/game";
import {liveDirector,type Cue,type Pack,type VoiceEvent,type VoiceLine} from "./director";
import {cueId,measuredDurations,type Clip} from "./clips";
import {matchClock,prixEvents,resultEvent,rule,spineEvents} from "./events";

const lines=script.lines as VoiceLine[];
const tutorials=lines.filter(l=>l.voice==="narrator");
export type VoiceSettings={voices:boolean;voicePack:Pack;cleanFilter:boolean};
type Active={caption:HTMLElement;source?:AudioBufferSourceNode;timer?:number};
const roomName=(i:number)=>"Crew "+(i+1);
const samples:Record<string,string[]>={
  prix:["travel.clear","travel.blocked","travel.not-proven","path-verified"],
  "certified-time-trial":["travel.clear","travel.blocked","path-verified","mast-scan.parked"],
  "capture-the-beacon":["beacon.drop","beacon.deliver","call.held-at-door"],
  "yard-tag":["tag.laser","call.survey-hold","call.boxed-in"],
  commissioning:["call.photo-eye","challenge.hand-crank","call.door-stopped"],
  "the-pour":["pour","call.drive-blocked","call.no-ground"],
  rolling:["match.final-30","match.end.lose","match.end.draw"],
};

export class VoicePlayer {
  private ctx?:AudioContext;
  private dialogue?:SafetyBus;
  private music?:SafetyBus;
  private spotter?:AudioNode;
  private clips=new Map<string,Clip>();
  private lengths={};
  private ready?:Promise<void>;
  private cache=new Map<string,Promise<AudioBuffer>>();
  private active=new Map<string,Active>();
  private display=document.createElement("div");
  private settings:VoiceSettings={voices:true,voicePack:"engineer",cleanFilter:true};
  private sound=true;
  private session?:object;
  private listener?:string;
  private spectator=false;
  private seen=0;
  private tick=-1;
  private lesson=0;
  private generation=0;
  private direct?:ReturnType<typeof liveDirector>;
  private dj?:ReturnType<typeof liveDirector>;
  private garageOpen=false;

  menu(saved:Partial<VoiceSettings>,save:(settings:VoiceSettings)=>void){
    this.configure({voices:saved.voices!==false,voicePack:saved.voicePack==="chump"?"chump":"engineer",
      cleanFilter:saved.cleanFilter!==false});
    const section=document.createElement("section");
    section.className="sheet-group";
    section.innerHTML='<span class="sheet-label">Sound</span>';
    const row=(label:string,id:string,options:string[],index:number,change:(index:number)=>void)=>{
      const el=document.createElement("label"),select=document.createElement("select");
      el.className="sheet-row";el.textContent=label;select.id=id;
      select.style.cssText="min-height:44px;max-width:62%;margin-left:auto";
      for(const option of options)select.add(new Option(option));
      select.selectedIndex=index;
      select.onchange=()=>{
        change(select.selectedIndex);this.stop();this.garageOpen=true;save(this.settings);
      };
      el.append(select);section.append(el);
    };
    row("Voices","voices",["Off","On"],+this.settings.voices,i=>this.settings.voices=!!i);
    row("Voice pack","voicePack",["Engineer","CHUMP (explicit)"],+(this.settings.voicePack==="chump"),
      i=>this.settings.voicePack=i?"chump":"engineer");
    row("Clean filter","cleanFilter",["Off","On"],+this.settings.cleanFilter,i=>this.settings.cleanFilter=!!i);
    document.getElementById("toysToggle")!.parentElement!.after(section);
  }
  guide(show:boolean){
    document.getElementById("voiceLesson")?.remove();
    if(!show||!this.enabled){void this.tutorial(-1);return}
    const button=document.createElement("button");
    button.id="voiceLesson";button.type="button";
    let step=0;
    const read=()=>{
      void this.tutorial(step);
      button.textContent=step===tutorials.length-1?"Replay tutorial":"Next tip · "+(step+1)+" / "+tutorials.length;
      step=(step+1)%tutorials.length;
    };
    document.getElementById("controls")!.before(button);
    button.onclick=read;read();
  }

  connect(ctx:AudioContext){
    this.ctx=ctx;
    this.dialogue=new SafetyBus(ctx.createGain(),10**(-12/20));
    this.dialogue.node.connect(ctx.destination);
    this.music=new SafetyBus(ctx.createGain(),10**(-8/20),.1,.2,.7);
    this.music.node.connect(ctx.destination);
    const low=ctx.createBiquadFilter(),high=ctx.createBiquadFilter(),drive=ctx.createWaveShaper();
    low.type="highpass";low.frequency.value=300;
    high.type="lowpass";high.frequency.value=3400;
    drive.curve=Float32Array.from({length:513},(_,i)=>Math.tanh(1.3*(i/256-1))/1.3);
    low.connect(high).connect(drive).connect(this.dialogue.node);
    this.spotter=low;
    this.display.id="voiceCaptions";
    this.display.setAttribute("aria-live","polite");
    this.display.style.cssText="position:fixed;z-index:85;pointer-events:none;left:50%;transform:translateX(-50%);top:22%;width:max-content;max-width:88vw;text-align:center;font:600 clamp(14px,1.6vw,19px)/1.32 system-ui;color:white";
    document.body.append(this.display);
    if(this.enabled)void this.load();
    return this.music.node;
  }
  private get enabled(){return this.sound&&this.settings.voices}
  configure(settings:VoiceSettings){
    this.stop();this.settings=settings;
  }
  setSound(on:boolean){this.sound=on;if(!on)this.stop()}
  safety(seconds:number){this.dialogue?.duck(seconds)}
  private clear(voice:string){
    const a=this.active.get(voice);
    if(!a)return;
    this.active.delete(voice);a.caption.remove();clearTimeout(a.timer);
    if(a.source){a.source.onended=null;a.source.stop();a.source.disconnect()}
  }
  stop(){
    this.generation++;
    for(const v of this.active.keys())this.clear(v);
    this.direct=this.dj=undefined;
    this.garageOpen=false;
  }
  private load(){
    return this.ready??=fetch(assetUrl("voice-clips/voice.json")!).then(async r=>{
      if(!r.ok)throw Error("Voice manifest unavailable");
      const {clips}:{clips:Clip[]}=await r.json();
      this.lengths=measuredDurations(clips);
      for(const c of clips)this.clips.set(c.id,c);
    }).catch(()=>{
      // Keep captions using modeled lengths. Avoid retrying a broken URL on every tick.
      window.setTimeout(()=>{this.ready=undefined;this.direct=this.dj=undefined},30000);
    });
  }
  private buffer(c:Clip){
    let task=this.cache.get(c.id);
    if(task)this.cache.delete(c.id);
    else {
      const decode=async(url:string)=>{
        const response=await fetch(url);
        if(!response.ok)throw Error("Missing clip "+c.id);
        return this.ctx!.decodeAudioData(await response.arrayBuffer());
      };
      task=document.createElement("audio").canPlayType('audio/ogg; codecs="opus"')
        ?decode(c.ogg).catch(()=>decode(c.m4a)):decode(c.m4a);
      task.catch(()=>{if(this.cache.get(c.id)===task)this.cache.delete(c.id)});
    }
    this.cache.set(c.id,task);
    if(this.cache.size>40)this.cache.delete(this.cache.keys().next().value!);
    return task;
  }
  private warm(mode:string){
    const events=new Set(["match.start",...samples[mode]??[]]);
    const warmed=new Set<string>();
    for(const c of this.clips.values()){
      const l=lines.find(l=>l.id===c.line)!;
      if(!events.has(l.event)||!this.allowed(l)||c.variant!==(l.explicit&&this.settings.cleanFilter?"clean":"original"))continue;
      const key=l.event+"/"+l.voice;
      if(warmed.has(key)||c.value&&!["amber","amber-teal","gate5"].includes(c.value))continue;
      warmed.add(key);void this.buffer(c).catch(()=>{});
    }
  }
  private allowed(l:VoiceLine){
    return (!this.spectator||l.voice==="caster")&&(l.pack==="both"||l.pack===this.settings.voicePack);
  }
  private director(){
    return liveDirector(lines.filter(l=>this.allowed(l)),{pack:this.settings.voicePack,
      filterExplicit:this.settings.cleanFilter,listenerCrew:this.listener},this.lengths);
  }
  private async play(cue:Cue){
    const ctx=this.ctx!;
    this.clear(cue.voice);
    const id=cueId(cue),clip=id?this.clips.get(id):undefined;
    const caption=document.createElement("div"),a:Active={caption};
    this.active.set(cue.voice,a);
    caption.dataset.line=cue.lineId;caption.dataset.variant=cue.variant;
    caption.dataset.voice=cue.voice;caption.textContent=cue.caption;
    caption.style.cssText="background:#07131eef;padding:.38em .75em;border-radius:7px;margin:3px auto;width:fit-content";
    const finish=()=>{if(this.active.get(cue.voice)===a)this.clear(cue.voice)};
    const buffer=clip?await this.buffer(clip).catch(()=>undefined):undefined;
    if(this.active.get(cue.voice)!==a)return;
    this.display.append(caption);
    if(!buffer||ctx.state!=="running"){
      a.timer=window.setTimeout(finish,Math.max(1600,(cue.endTick-cue.tick)*1000/60));
      return;
    }
    const source=a.source=ctx.createBufferSource();
    source.buffer=buffer;
    source.connect(cue.voice==="spotter"?this.spotter!:this.dialogue!.node);
    source.onended=finish;
    caption.dataset.clip=clip!.id;
    this.music!.duck(buffer.duration);
    source.start();
  }
  private async batch(events:VoiceEvent[],mode?:string){
    if(!this.enabled||!this.ctx||(!events.length&&!mode))return;
    const generation=this.generation;
    await this.load();
    if(generation!==this.generation)return;
    const directVoice=this.direct??=this.director();
    for(const cue of directVoice(events))void this.play(cue);
    if(mode)this.warm(mode);
  }
  private begin(session:object,listener?:string){
    this.stop();this.session=session;this.listener=listener;this.spectator=listener===undefined;
    this.seen=0;this.tick=-1;
  }
  spine(m:Match,result:ModeResult,listener?:string){
    const fresh=this.session!==m;
    if(fresh)this.begin(m,listener);
    const events=matchClock(m,result,listener);
    events.push(...spineEvents(m.log.slice(this.seen),m.tick));
    this.seen=m.log.length;
    void this.batch(events,fresh?m.modeState.mode:undefined);
  }
  prix(race:Race,seat:number,names?:readonly string[],limit?:number){
    const fresh=this.session!==race;
    if(fresh)this.begin(race,seat<0?undefined:String(seat));
    const name=(i:number)=>names?.[i]??roomName(i);
    const events=prixEvents(race.events.slice(this.seen),name);
    this.seen=race.events.length;
    if(this.tick<0)events.unshift(rule("match.start",0));
    if(limit&&this.tick<limit-1800&&race.tick>=limit-1800)events.push(rule("match.final-30",limit-1800));
    if((race.done||race.tick===limit)&&this.tick<race.tick){
      const winner=race.standings()[0]!.i;
      events.push(resultEvent(race.tick,seat<0||winner===seat,name(winner)));
    }
    this.tick=race.tick;
    void this.batch(events,fresh?"prix":undefined);
  }
  rolling(m:{t:number;frame?:number;winner:number;finished:boolean},seats:readonly number[],end:number){
    const fresh=this.session!==m;
    if(fresh)this.begin(m,seats[0]?.toString());
    const tick=m.frame??Math.round(m.t*60),events:VoiceEvent[]=[];
    if(this.tick<0)events.push(rule("match.start",0));
    if(this.tick<(end-30)*60&&tick>=(end-30)*60)events.push(rule("match.final-30",tick));
    if(m.finished&&tick>this.tick)events.push(resultEvent(tick,!seats.length||seats.includes(m.winner),m.winner<0?undefined:roomName(m.winner)));
    this.tick=tick;
    void this.batch(events,fresh?"rolling":undefined);
  }
  room(game:ReturnType<typeof createGame>,seat:number,reset=false){
   if("heat" in game)return; // XL uses the district and crossing captions.
    if(reset){
      this.begin("match" in game?game.match:game,seat<0?undefined:String(seat));
      this.seen="events" in game?game.events.length:0;this.tick=game.tick||-1;
      void this.batch([],"match" in game?"rolling":"prix");
    }else if("match" in game)this.rolling(game.match,seat<0?[]:[seat],game.plan.limit/60);
    else this.prix(game,seat,undefined,game.plan.limit);
  }
  garage(){
    if(this.garageOpen||!this.enabled||!this.ctx)return;
    this.begin({}, "garage");this.garageOpen=true;
    void this.batch([rule("garage.enter",0)]);
  }
  async radio(event:string,title?:string){
    if(!this.enabled||!this.ctx||this.spectator)return;
    const generation=this.generation;
    await this.load();
    if(generation!==this.generation)return;
    // Each station has IDs in only one style. Keep the listener's pack for track
    // lines, and never admit an explicit station ID outside the CHUMP pack.
    const pack=this.settings.voicePack;
    const directVoice=this.dj??=liveDirector(lines.filter(l=>l.voice==="dj")
      .map(l=>l.event.startsWith("radio.station-id.")?{...l,pack:"both" as const}:l),
      {pack,filterExplicit:this.settings.cleanFilter},this.lengths);
    for(const cue of directVoice([rule(event,Math.round(this.ctx.currentTime*60),title?{title}:undefined)]))void this.play(cue);
  }
  async tutorial(step:number){
    const lesson=++this.lesson;
    this.clear("narrator");
    if(step<0||!this.enabled||!this.ctx)return;
    const generation=this.generation;
    await this.load();
    if(generation!==this.generation||lesson!==this.lesson)return;
    const line=tutorials[step%tutorials.length]!;
    for(const cue of this.director()([rule(line.event,0)]))void this.play(cue);
  }
}
export const voice=new VoicePlayer();
