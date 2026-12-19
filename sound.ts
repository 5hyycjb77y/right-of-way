import {Score} from "./prix/score";
import {voice} from "./voice/runtime";
import {SafetyBus} from "./radio/model";
import {Player} from "./radio/player";
import {assetUrl} from "./web/assets";
import type { Signal } from "./access/cues";
// A little three-note dispatch call. All sound is generated locally after a gesture.
export class YardRadio {
  readonly voice=voice;
  musicBus?: SafetyBus;
  player?: Player;
  settings() {
    if (assetUrl("radio/tracks.json")) this.player ??= new Player(this);
    return this.player;
  }
  safety(seconds=.3) {
    this.score.safety();
    this.musicBus?.duck(seconds);
    this.voice?.safety(seconds);
  }
  score=new Score();
  private ctx?: AudioContext;
  private harmonics:OscillatorNode[]=[];
  private filter?:BiquadFilterNode;
  private gain?: GainNode;
  private master?: GainNode;
  private seen = 0;
  private seconds = -1;
  enabled = true;
  wake() {
    if (!this.enabled || !window.AudioContext) return;
    if (!this.ctx) {
      const a = this.ctx = new AudioContext();
      const mix = this.master = a.createGain();
      mix.gain.value = .26;
      mix.connect(a.destination);
      // Monitor only. Safety notes and reel capture stay on master.
      this.musicBus = new SafetyBus(a.createGain());
      const music=this.voice?.connect(a)??a.destination;
      this.musicBus.node.connect(music);
      this.score.connect(a,music);
      const gain=this.gain=a.createGain();
      gain.gain.value=0;gain.connect(mix);
      const air=a.createBuffer(1,a.sampleRate*2,a.sampleRate);
      const samples=air.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      const noise=a.createBufferSource(),filter=this.filter=a.createBiquadFilter();
      filter.type="bandpass";filter.Q.value=.65;
      noise.buffer=air;noise.loop=true;noise.connect(filter).connect(gain);noise.start();
      for(const level of [.20,.085,.045]){
        const shaft=a.createOscillator(),trim=a.createGain();trim.gain.value=level;
        shaft.connect(trim).connect(gain);shaft.start();this.harmonics.push(shaft);
      }
    }
    this.score.wake();
    void this.ctx.resume().then(()=>this.score.wake()).catch(() => {});
  }
  async recording() {
    this.wake();
    const ctx=this.ctx,master=this.master;
    if(!this.enabled||!ctx||!master||!ctx.createMediaStreamDestination)return;
    await ctx.resume();
    if(ctx.state!=="running")return;
    const host=window as Window & {reelMasters?:Record<string,string>};
    if(!host.reelMasters)await new Promise<void>((ok,no)=>{
      const s=document.createElement("script");s.src=assetUrl("audio/export.js")??"audio/export.js";
      s.onload=()=>ok();s.onerror=()=>no(Error("Replay masters unavailable"));document.head.append(s);
    });
    if(!host.reelMasters)return;
    const dest=ctx.createMediaStreamDestination(),bus=ctx.createGain();
    // Export-only gain. Keep the local monitor at the player's existing level.
    const send=ctx.createGain(),limit=ctx.createDynamicsCompressor(),ceiling=ctx.createWaveShaper();
    send.gain.value=10**(3.8/20);
    limit.threshold.value=-5;limit.knee.value=2;limit.ratio.value=20;
    limit.attack.value=.001;limit.release.value=.09;
    // Oversample the safety ceiling, leaving room for Opus reconstruction.
    ceiling.curve=Float32Array.from({length:4097},(_,i)=>Math.max(-.55,Math.min(.55,i/2048-1)));
    ceiling.oversample="4x";
    bus.connect(ctx.destination);bus.connect(send);master.connect(send);
    send.connect(limit).connect(ceiling).connect(dest);
    this.score.capture={ctx,bus,data:host.reelMasters};
    try{await this.score.prepareReel()}catch(error){
      this.score.capture=undefined;master.disconnect(send);bus.disconnect();
      dest.stream.getTracks().forEach(t=>t.stop());throw error;
    }
    return {track:dest.stream.getAudioTracks()[0],close:()=>{
      this.quiet();this.score.stop();this.score.capture=undefined;
      master.disconnect(send);send.disconnect();limit.disconnect();ceiling.disconnect();bus.disconnect();dest.stream.getTracks().forEach(t=>t.stop());
    }};
  }
  setEnabled(enabled: boolean) {
    if (this.enabled === enabled) return;
    this.enabled = enabled;this.score.set(enabled);
    this.voice?.setSound(enabled);
    if (this.enabled) this.wake();
    this.player?.sound(enabled);
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? .26 : 0, this.ctx!.currentTime, .015);
  }
  get unlocked(){return this.ctx?.state==="running"}
  confirmRoom(){
    if(!this.enabled)return;
    this.wake();
    void this.ctx?.resume().then(()=>this.note(520,780,.11,0,.15)).catch(()=>{});
  }
  introTone(hz:number,end:number,duration:number,volume=.12){this.note(hz,end,duration,0,volume)}
  private note(hz:number, end:number, duration:number, delay=0,volume=.34) {
    const a=this.ctx;
    if (!a || !this.enabled || a.state!=="running") return;
    const t=a.currentTime+delay, osc=a.createOscillator(), g=a.createGain();
    osc.frequency.setValueAtTime(hz,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+duration);
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(volume,t+.01);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(g).connect(this.master!);
    osc.start(t);osc.stop(t+duration+.02);
  }
  wrench(){this.note(160,65,.22);for(let n=0;n<9;n++)this.note(550,135,.07,.16+.106*n);this.note(280,72,.23,1.14)}
  quiet() { if (this.gain) this.gain.gain.setTargetAtTime(0,this.ctx!.currentTime,.04); }
  signal(cue: Signal) {
    if(cue.kind==="alarm"||cue.kind==="bell"||/\bhorn\b|\bhold!/i.test(cue.label))this.safety();
    if (cue.kind === "verdict") {
      if (cue.verdict === "clear") { this.note(659, 784, .12); this.note(988, 988, .22, .12); }
      else if (cue.verdict === "blocked") { this.note(180, 83, .2); this.note(130, 72, .16, .16); }
      else { this.note(363, 363, .12); this.note(309, 309, .23, .14); }
    } else if (cue.kind === "alarm") { this.note(780, 650, .12); this.note(780, 650, .12, .18); }
  }
  reset() { this.seen = 0; this.seconds = -1; }
  update(speed:number,countdown:number,events:readonly {crew?:string;call?:{text:string};shot?:unknown}[],ids:string[],machine="flatbed") {
    this.player?.mode(machine==="walker" || machine==="chair");
    const a=this.ctx;
    if (a && this.enabled) {
      const road=Math.min(1,Math.abs(speed)/9000);
      const heavy=/dozer|excavator|spreader|reach|mixer/.test(machine);
      const base=heavy?37:/fork|tele|broom/.test(machine)?63:49;
      const hz=base*(1+road*.86);
      this.harmonics.forEach((osc,i)=>osc.frequency.setTargetAtTime(hz*(i+1),a.currentTime,.13));
      this.filter!.frequency.setTargetAtTime(hz*(heavy?4:7),a.currentTime,.14);
      this.gain!.gain.setTargetAtTime(/walker|chair/.test(machine)?0:.052*road,a.currentTime,.09);
      const s=Math.ceil(countdown);
      if(this.seconds!==s && (s || this.seconds>0)) this.note(s?440:880,s?440:880,s?.12:.43);
      this.seconds=s;
      for(let i=this.seen;i<events.length;i++){
        const e=events[i], text=e.call?.text??"";
        if(text.startsWith("Warning")){this.safety(.71);this.note(740,490,.3);this.note(740,490,.3,.41);continue}
        if(/delivered|delivery verified/i.test(text)){[523,659,784].forEach((f,j)=>this.note(f,f,.44,j*.11));continue}
        if(!e.crew||!ids.includes(e.crew))continue;
        if(e.shot)this.note(1380,310,.21);
        else if(/Beacon|ping/.test(text)){this.note(660,660,.15);this.note(880,880,.24,.08)}
        else if(/Foam deployed/.test(text))this.note(130,52,.28);
      }
    }
    this.seen=events.length;
  }
}
