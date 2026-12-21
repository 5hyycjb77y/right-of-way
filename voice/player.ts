import script from "../voice-lines.json";
import {assetUrl} from "../web/assets";
import {SafetyBus,envelope} from "../radio/model";
import {readOptions,storageKey} from "../access/settings";
import type {Match} from "../spine/contract";
import type {ModeResult} from "../modes/contract";
import type {Event,Race} from "../prix/race";
import type {createGame} from "../net/game";
import {liveDirector,onRoute,type Cue,type Pack,type Variant,type VoiceEvent,type VoiceLine} from "./director";
import {cueId,measuredDurations,type Clip} from "./clips";
import {matchClock,prixEvents,resultEvent,rule,spineEvents} from "./events";

const lines=script.lines as VoiceLine[];
const tutorials=lines.filter(l=>l.voice==="narrator");
export type VoiceSettings={voices:boolean;voicePack:Pack;cleanFilter:boolean};
type Active={caption:HTMLElement;event:string;route?:string;source?:AudioBufferSourceNode;end?:number;timer?:number};
/** A signal warning's tick and the route it holds, when the race names one. */
export type Warning={tick:number;route?:string};
const roomName=(i:number)=>"Crew "+(i+1);
/** The saved Captions access setting (default on), read the way render/race-feedback.ts reads
 * reduceMotion. ui.ts can push live changes with VoicePlayer.captions(). */
function savedCaptions(){try{return readOptions(JSON.parse(localStorage.getItem(storageKey)??"null")).captions}catch{return true}}
const clearance=(event:string)=>event==="travel.clear"||event==="path-verified";
/** A Grand Prix signal holds lane 0 of its switch gate for every crew (prix/race.ts route and
 * step). Scope a warning to that route only when the event's order and the survey both say so;
 * otherwise the warning is global and retires every clearance. Never read from the text. */
export function signalRoute(e:Event,switches?:readonly number[]):string|undefined{
  const j=e.order,gate=j===undefined?undefined:switches?.[j];
  return e.kind==="warning"&&Number.isInteger(j)&&j!>=0&&j!<3&&Number.isInteger(gate)?gate+"/0":undefined;
}
/** The route a Grand Prix flip is about, from the flip's own proof: the inspected runner's receipt
 * table holds that proof at exactly one panel position (prix/pit.ts panel(): fork lane 0, fork
 * lane 1, then lane 0 of each cut). No match, or more than one, leaves the route unknown, so any
 * warning retires the flip's Clear as before (old tapes and fixture races included). */
export function flipRoute(e:Event,fit?:{fork?:number;cuts?:readonly number[]},receipts?:readonly(readonly({id?:string}|undefined)[]|undefined)[]):string|undefined{
  const id=e.proof?.id;
  if(e.kind!=="flip"||!id||!receipts||fit?.fork===undefined||!fit.cuts)return;
  const spots:[number,number][]=[[fit.fork,0],[fit.fork,1],...fit.cuts.map(g=>[g,0] as [number,number])];
  const hits=spots.filter(([g,l])=>receipts[g]?.[l]?.id===id);
  return hits.length===1?hits[0]![0]+"/"+hits[0]![1]:undefined;
}
/** Grand Prix item laser tags as caster events, in the speaker's own names. A seated
 * listener hears the tags they fired or took, the same rule as the item sting; a
 * spectator or replay viewer hears every tag. The director picks the selected pack,
 * clean mode and pacing; a tag with no matching recording keeps its caption. */
export function laserTags(entries:readonly Event[],name:(i:number)=>string,seat:number,sources?:Map<string,Event>){
  const events:VoiceEvent[]=[];
  for(const e of entries){
    if(e.kind!=="tag"||!e.beam||e.target===undefined)continue;
    if(seat>=0&&e.i!==seat&&e.target!==seat)continue;
    const key=sources?"tag"+sources.size:undefined;
    if(key)sources!.set(key,e);
    events.push({event:"tag.laser",tick:e.tick,basis:"game rule",crew:String(e.i),vars:{by:name(e.i),victim:name(e.target)},...(key?{key}:{})});
  }
  return events;
}
/** The caster take the director chose for one race event, for the HUD to draw with its own names. */
export type Take={lineId:string;variant:Variant};
const samples:Record<string,string[]>={
  prix:["travel.clear","travel.blocked","travel.not-proven","path-verified"],
  "certified-time-trial":["travel.clear","travel.blocked","path-verified","mast-scan.parked"],
  "capture-the-beacon":["beacon.drop","beacon.deliver","call.held-at-door"],
  "yard-tag":["tag.laser","call.survey-hold","call.boxed-in"],
  commissioning:["call.photo-eye","challenge.hand-crank","call.door-stopped"],
  "the-pour":["pour","call.drive-blocked","call.no-ground"],
  rolling:["match.final-30","match.end.lose","match.end.draw"],
};

/** The music duck: SafetyBus's schedule and model, plus release(), so a line that stops early hands
 * back the hold it set. Only the voice player ducks this bus. */
class MusicDuck {
  private last?:{start:number;from:number;attack:number;hold:number;release:number};
  constructor(readonly node:GainNode,private floor:number,private attack:number,private hold:number,private release:number){}
  level(t:number){
    const e=this.last;
    if(!e||t>=e.release)return 1;
    if(t<e.attack)return e.from+(this.floor-e.from)*(t-e.start)/(e.attack-e.start);
    if(t<=e.hold)return this.floor;
    return this.floor+(1-this.floor)*(t-e.hold)/this.release;
  }
  duck(seconds:number){
    const g=this.node.gain,start=this.node.context.currentTime,from=this.level(start);
    const e=envelope(start,seconds,this.last?.hold,this.attack,this.hold,this.release);
    if(this.last&&start<this.last.attack)e.attack=this.last.attack;
    this.last={...e,start,from};
    g.cancelScheduledValues(start);g.setValueAtTime(from,start);
    g.linearRampToValueAtTime(this.floor,e.attack);g.setValueAtTime(this.floor,e.hold);g.linearRampToValueAtTime(1,e.release);
  }
  /** Shorten the hold to `until` (the latest end of a line still on air) or to now. It never
   * lengthens a hold, never cuts a line still playing, and leaves a fade already under way alone. */
  unduck(until:number){
    const e=this.last,g=this.node.gain,t=this.node.context.currentTime;
    if(!e||t>=e.hold)return;
    const hold=Math.max(t,until+this.hold);
    if(hold>=e.hold)return;
    if(hold>t){
      // A line is still on air: keep the floor until it ends, then the usual fade.
      this.last={...e,hold,release:hold+this.release};
      g.cancelScheduledValues(Math.max(t,e.attack));
      if(t<e.attack)g.linearRampToValueAtTime(this.floor,e.attack);
      else g.setValueAtTime(this.floor,t);
      g.setValueAtTime(this.floor,hold);g.linearRampToValueAtTime(1,hold+this.release);
      return;
    }
    // Nothing left on air: fade up from where the gain is now, at the usual rate.
    const from=this.level(t),start=t-this.release*(from-this.floor)/(1-this.floor);
    this.last={start,from:this.floor,attack:start,hold:start,release:start+this.release};
    g.cancelScheduledValues(t);g.setValueAtTime(from,t);g.linearRampToValueAtTime(1,start+this.release);
  }
}

export class VoicePlayer {
  private ctx?:AudioContext;
  private dialogue?:SafetyBus;
  private music?:MusicDuck;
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
  private takes=new WeakMap<object,Record<string,Take&{generation:number;caption:string}>>();
  private captionSetting?:boolean;
  private savedCaption=savedCaptions();
  private attached=false;
  /** The seat whose own laser tags the HUD labels itself (solo Grand Prix passes names; rooms don't). */
  private hudSeat?:number;
  /** Caption-only cues the HUD already labels: no second copy on screen. */
  private quiet=new WeakSet<Cue>();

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
    if(!show||!this.voicing){void this.tutorial(-1);return}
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
    this.music=new MusicDuck(ctx.createGain(),10**(-8/20),.1,.2,.7);
    this.music.node.connect(ctx.destination);
    const low=ctx.createBiquadFilter(),high=ctx.createBiquadFilter(),drive=ctx.createWaveShaper();
    low.type="highpass";low.frequency.value=300;
    high.type="lowpass";high.frequency.value=3400;
    drive.curve=Float32Array.from({length:513},(_,i)=>Math.tanh(1.3*(i/256-1))/1.3);
    low.connect(high).connect(drive).connect(this.dialogue.node);
    this.spotter=low;
    this.attached=false;this.attach();
    if(this.enabled)void this.load();
    return this.music.node;
  }
  /** The caption stack joins the page on first use, so captions work before any AudioContext. */
  private attach(){
    if(this.attached)return;
    this.attached=true;
    this.display.id="voiceCaptions";
    this.display.setAttribute("aria-live","polite");
    this.display.style.cssText="position:fixed;z-index:85;pointer-events:none;left:50%;transform:translateX(-50%);top:22%;width:max-content;max-width:88vw;text-align:center;font:600 clamp(14px,1.6vw,19px)/1.32 system-ui;color:white";
    document.body.append(this.display);
  }
  /** Voice audio: Sound and Voices on, with an AudioContext. */
  private get enabled(){return this.sound&&this.settings.voices&&!!this.ctx}
  /** Voice captions: Voices and the Captions setting on, whatever Sound is. */
  private get captioned(){return this.settings.voices&&(this.captionSetting??this.savedCaption)}
  private get voicing(){return this.enabled||this.captioned}
  /** The Captions access setting, live. Off hides voice captions and keeps the audio. */
  captions(on:boolean){
    this.captionSetting=on;
    // Words go at once. A caption-only line (on its timer) ends; a line playing or still decoding
    // keeps its audio.
    if(!on)for(const [voice,a] of [...this.active]){if(a.timer===undefined)a.caption.remove();else this.clear(voice)}
  }
  /** The selected caster persona and clean filter, for captions drawn outside the player. */
  get pack(){return this.settings.voicePack}
  get clean(){return this.settings.cleanFilter}
  /** The line and variant a voice (default the caster) chose for this race event in the current session and settings,
   * or undefined when none was chosen (Voices off, paced out, another seat's tag, or not yet
   * resolved). Reading it never calls the director or advances its rotation. */
  take(e:object,voice="caster"):Take|undefined{
    const t=this.takes.get(e)?.[voice];
    return t&&t.generation===this.generation?{lineId:t.lineId,variant:t.variant}:undefined;
  }
  /** The words a voice chose for this race event (its caption), for a HUD tile that should say
   * the same thing; undefined when that voice chose nothing for it. */
  said(e:object,voice="spotter"):string|undefined{
    const t=this.takes.get(e)?.[voice];
    return t&&t.generation===this.generation?t.caption:undefined;
  }
  configure(settings:VoiceSettings){
    this.stop();this.settings=settings;
  }
  setSound(on:boolean){if(on!==this.sound){this.sound=on;this.stop()}}
  safety(seconds:number){this.dialogue?.duck(seconds)}
  private clear(voice:string,ended=false){
    const a=this.active.get(voice);
    if(!a)return;
    this.active.delete(voice);a.caption.remove();clearTimeout(a.timer);
    if(a.source){
      a.source.onended=null;a.source.stop();a.source.disconnect();
      // A line cut early hands back its music duck; others still on air keep theirs.
      if(!ended)this.music?.unduck(Math.max(-Infinity,...[...this.active.values()].map(x=>x.end??-Infinity)));
    }
  }
  /** Silence what is on air or decoding (a pause panel opened) without ending the session: the
   * director's pacing and rotation, the takes the HUD reads and the event cursor are kept, so
   * nothing replays on resume. A line cut here hands back its music duck. */
  hush(){
    for(const v of [...this.active.keys()])this.clear(v);
  }
  stop(){
    this.generation++;
    for(const v of this.active.keys())this.clear(v);
    this.direct=this.dj=undefined;
    this.garageOpen=false;
  }
  private load(){
    return this.ready??=(async()=>{
      const embedded=document.getElementById?.("row-voice-bank");
      if(embedded?.textContent)return JSON.parse(embedded.textContent) as {clips:Clip[]};
      const r=await fetch(assetUrl("voice-clips/voice.json")!);
      if(!r.ok)throw Error("Voice manifest unavailable");
      return await r.json() as {clips:Clip[]};
    })().then(({clips})=>{
      this.lengths=measuredDurations(clips);
      for(const c of clips)this.clips.set(c.id,c);
    }).catch(()=>{
      // Keep captions using modeled lengths. Avoid retrying a broken URL on every tick. The retry
      // only re-arms the fetch: it never resets a director, which may belong to a later session
      // (pacing, rotation and Clear reminders would start over). New sessions pick up any
      // measured lengths when their director is built.
      window.setTimeout(()=>{this.ready=undefined},30000);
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
      // The second codec is a new request: skip it once the session that asked has been cancelled.
      const generation=this.generation;
      task=document.createElement("audio").canPlayType('audio/ogg; codecs="opus"')
        ?decode(c.ogg).catch(e=>{if(generation!==this.generation)throw e;return decode(c.m4a)}):decode(c.m4a);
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
    const ctx=this.ctx,audio=this.enabled,show=this.captioned&&!this.quiet.has(cue);
    this.clear(cue.voice);
    if(!audio&&!show)return;
    const id=cueId(cue),clip=audio&&id?this.clips.get(id):undefined;
    const caption=document.createElement("div"),a:Active={caption,event:cue.event,...(cue.route===undefined?{}:{route:cue.route})};
    this.active.set(cue.voice,a);
    caption.dataset.line=cue.lineId;caption.dataset.variant=cue.variant;
    caption.dataset.voice=cue.voice;caption.textContent=cue.caption;
    caption.style.cssText="background:#07131eef;padding:.38em .75em;border-radius:7px;margin:3px auto;width:fit-content";
    const finish=()=>{if(this.active.get(cue.voice)===a)this.clear(cue.voice,true)};
    const buffer=clip?await this.buffer(clip).catch(()=>undefined):undefined;
    if(this.active.get(cue.voice)!==a)return;
    if(show&&this.captioned){this.attach();this.display.append(caption)}
    if(!buffer||!ctx||ctx.state!=="running"){
      a.timer=window.setTimeout(finish,Math.max(1600,(cue.endTick-cue.tick)*1000/60));
      return;
    }
    const source=a.source=ctx.createBufferSource();
    source.buffer=buffer;
    source.connect(cue.voice==="spotter"?this.spotter!:this.dialogue!.node);
    source.onended=finish;
    caption.dataset.clip=clip!.id;
    this.music!.duck(buffer.duration);
    a.end=ctx.currentTime+buffer.duration;
    source.start();
  }
  private async batch(events:VoiceEvent[],mode?:string,warnings:readonly Warning[]=[],sources?:Map<string,Event>){
    if(!this.voicing||(!events.length&&!mode&&!warnings.length))return;
    const generation=this.generation;
    // Captions alone (Sound off, or no AudioContext yet) fetch nothing and use modeled lengths.
    if(this.enabled)await this.load();
    if(generation!==this.generation)return;
    const director=this.direct??=this.director();
    const directVoice=(stream:readonly VoiceEvent[])=>{
      const cues=director(stream);
      for(const c of cues){
        const e=c.key===undefined?undefined:sources?.get(c.key);
        if(e){const t=this.takes.get(e)??{};t[c.voice]={lineId:c.lineId,variant:c.variant,generation,caption:c.caption};this.takes.set(e,t)}
        // Without audio, a tag the HUD labels for this seat needs no second caption.
        if(e&&!this.enabled&&e.i===this.hudSeat)this.quiet.add(c);
      }
      return cues;
    };
    if(!warnings.length){for(const cue of directVoice(events))void this.play(cue)}
    else{
      // A signal warning supersedes a clearance on its route that is still on air, decoding or
      // queued up to its tick. A route-scoped warning keeps a clearance that names another route;
      // a global warning, or a clearance with no route, is retired as before. Batches resolve in
      // order, so an earlier batch's clearance is already active here.
      const cues:Cue[]=[];let from=-Infinity;
      for(const w of [...warnings].sort((a,b)=>a.tick-b.tick)){
        const hit=(event:string,route?:string)=>clearance(event)&&onRoute(route,w.route);
        const segment=directVoice(events.filter(e=>e.tick>from&&e.tick<=w.tick));
        for(let k=cues.length;k--;)if(hit(cues[k]!.event,cues[k]!.route))cues.splice(k,1);
        cues.push(...segment.filter(c=>!hit(c.event,c.route)));
        for(const [voice,a] of [...this.active])if(hit(a.event,a.route))this.clear(voice);
        director.retire(w.route);
        from=w.tick;
      }
      for(const cue of [...cues,...directVoice(events.filter(e=>e.tick>from))])void this.play(cue);
    }
    if(mode&&this.enabled)this.warm(mode);
  }
  private begin(session:object,listener?:string){
    this.stop();this.session=session;this.listener=listener;this.spectator=listener===undefined;
    this.savedCaption=savedCaptions();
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
    const session=this.session!==race;
    if(session)this.begin(race,seat<0?undefined:String(seat));
    else if(race.events.length<this.seen||race.tick<this.tick){
      // Scrubbed back without a reset: treat it as the reset path does (room(game, seat, true)).
      // Lines on air belong to a later moment, the director's clocks are ahead of the race, history
      // up to here stays silent, and anything crossed from here on is new.
      this.begin(race,seat<0?undefined:String(seat));this.seen=race.events.length;this.tick=race.tick;return;
    }
    const name=(i:number)=>names?.[i]??roomName(i);
    this.hudSeat=names&&seat>=0?seat:undefined;
    const fresh=race.events.slice(this.seen);
    const fit=race.fit as {fork?:number;cuts?:readonly number[]}|undefined;
    const sources=new Map<string,Event>(),events=prixEvents(fresh,name,sources,e=>flipRoute(e,fit,race.runners?.[e.i]?.receipts));
    events.push(...laserTags(fresh,name,seat,sources));
    const switches=race.fit?.switches; // absent on fixture races: warnings stay global
    const warnings=fresh.filter(e=>e.kind==="warning").map(e=>({tick:e.tick,route:signalRoute(e,switches)}));
    this.seen=race.events.length;
    if(this.tick<0)events.unshift(rule("match.start",0));
    if(limit&&this.tick<limit-1800&&race.tick>=limit-1800)events.push(rule("match.final-30",limit-1800));
    if((race.done||race.tick===limit)&&this.tick<race.tick){
      const winner=race.standings()[0]!.i;
      events.push(resultEvent(race.tick,seat<0||winner===seat,name(winner)));
    }
    this.tick=race.tick;
    void this.batch(events,session?"prix":undefined,warnings,sources);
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
    if(this.garageOpen||!this.voicing)return;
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
    if(step<0||!this.voicing)return;
    const generation=this.generation;
    if(this.enabled)await this.load();
    if(generation!==this.generation||lesson!==this.lesson)return;
    const line=tutorials[step%tutorials.length]!;
    for(const cue of this.director()([rule(line.event,0)]))void this.play(cue);
  }
}
export const voice=new VoicePlayer();
