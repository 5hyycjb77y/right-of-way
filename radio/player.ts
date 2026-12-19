import {advance,defaultStation,isStation,playlist,tune,type Catalog,type NowPlaying,type Station,type Track} from "./model";
import {assetUrl} from "../web/assets";
import type {YardRadio} from "../sound";

const storage = "row.station.1";
const el = (id:string) => document.getElementById(id)!;
const clock = (s:number) => Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");

export class Player {
  private data?:Catalog;
  private station:Station = defaultStation;
  private track?:Track;
  private media = new Audio();
  private dry?:GainNode;
  private cab?:GainNode;
  private walking = false;
  private wanted = false;
  private codec:"ogg"|"m4a" = "ogg";
  private attempt = 0;
  private stationChanged = false;
  private room?:{tick:()=>number; send?:(msg:NowPlaying)=>void};
  private remote?:NowPlaying;
  private status = el("fmStatus");
  private toggle = el("fmPlay") as HTMLButtonElement;
  private skip = el("fmNext") as HTMLButtonElement;

  constructor(private yard:YardRadio) {
    try {
      const saved = localStorage.getItem(storage);
      if (isStation(saved)) this.station = saved;
    } catch {}
    this.media.preload = "none";
    this.toggle.disabled = true;
    this.media.onended = () => {
      if (this.wanted && this.yard.enabled && this.media.ended) {
        if(this.track)void this.yard.voice?.radio("radio.track-outro",this.track.title);
        this.next();
      }
    };
    this.media.ontimeupdate = () => this.progress();
    this.toggle.onclick = () => this.want(!this.wanted);
    this.skip.onclick = () => this.next();
    for (const id of ["site-radio","chump-fm"] as const) el(id).onclick = () => {
      if (id !== this.station) {
        this.stop();
        this.station = id;
        this.stationChanged = true;
        this.track = undefined;
        this.remote = undefined;
        try { localStorage.setItem(storage,id); } catch {}
      }
      this.want(true);
    };
    this.paint("Finding stations…");
    el("fm").hidden = false;
    void this.load();
  }
  private async load() {
    this.toggle.disabled = true;
    for (const id of ["site-radio","chump-fm"]) (el(id) as HTMLButtonElement).disabled = true;
    try {
      const response = await fetch(assetUrl("radio/tracks.json")!);
      if (!response.ok) throw Error();
      this.data = await response.json();
      this.paint();
    } catch { this.paint("Radio unavailable · retry"); }
    finally {
      this.toggle.disabled = false;
      for (const id of ["site-radio","chump-fm"]) (el(id) as HTMLButtonElement).disabled = false;
    }
  }
  private get list() { return playlist(this.data!,this.station,this.station === "chump-fm"); }
  private paint(note?:string) {
    for (const id of ["site-radio","chump-fm"]) el(id).setAttribute("aria-pressed",String(id === this.station));
    this.toggle.textContent = this.wanted ? "Pause" : "Listen";
    this.skip.disabled = !this.data;
    this.status.textContent = note ?? (this.track
      ? this.track.title + (this.track.explicit ? "  [E]" : "") + " · " + this.track.artist
      : "Choose a station or tap Listen");
    this.progress();
  }
  private progress() {
    const track = this.track;
    el("fmTime").textContent = track ? clock(this.media.currentTime)+" / "+clock(track.durationS) : "";
    if (track && this.wanted && !this.media.paused && navigator.mediaSession?.setPositionState) {
      try { navigator.mediaSession.setPositionState({duration:track.durationS,position:Math.min(this.media.currentTime,track.durationS)}); } catch {}
    }
  }
  private connect() {
    if (this.dry) return true;
    const bus = this.yard.musicBus;
    if (!bus) return false;
    const ctx = bus.node.context as AudioContext;
    const source = ctx.createMediaElementSource(this.media);
    this.dry = ctx.createGain();
    this.cab = ctx.createGain();
    this.dry.gain.value = Number(this.walking);
    this.cab.gain.value = Number(!this.walking);
    const lo = ctx.createBiquadFilter(), hi = ctx.createBiquadFilter();
    lo.type = "highpass"; lo.frequency.value = 155;
    hi.type = "lowpass"; hi.frequency.value = 5200;
    source.connect(this.dry).connect(bus.node);
    source.connect(lo).connect(hi).connect(this.cab).connect(bus.node);
    try {
      const nav = navigator as Navigator & {audioSession?:{type:string}};
      if (nav.audioSession) nav.audioSession.type = "playback";
    } catch {}
    const actions:Partial<Record<MediaSessionAction,()=>void>> = {
      play:()=>this.want(true), pause:()=>this.want(false), stop:()=>this.want(false),
      nexttrack:()=>this.next(), previoustrack:()=>this.next(-1),
    };
    for (const [key,fn] of Object.entries(actions)) {
      try { navigator.mediaSession?.setActionHandler(key as MediaSessionAction,fn); } catch {}
    }
    return true;
  }
  mode(walking:boolean) {
    if (walking === this.walking) return;
    this.walking = walking;
    if (this.cab && this.dry) {
      const at = this.cab.context.currentTime;
      this.cab.gain.setTargetAtTime(Number(!walking),at,.012);
      this.dry.gain.setTargetAtTime(Number(walking),at,.012);
    }
  }
  private stop(release=true) {
    this.attempt++;
    this.media.onerror = null;
    this.media.pause();
    if (navigator.mediaSession && this.dry) navigator.mediaSession.playbackState = "paused";
    if (release) this.yard.score.yieldMusic(false); // the score's music comes back
  }
  sound(on:boolean) {
    if (!on) this.stop();
    else if (this.wanted) this.want(true);
    this.paint(!on ? "Game sound is off" : undefined);
  }
  private want(on:boolean) {
    if (!this.data) { void this.load(); return; }
    this.wanted = on;
    if (!on) { this.stop(); this.paint(); return; }
    if (this.remote && this.follow(this.remote)) return;
    this.play(this.track ?? this.list[0],this.track ? this.media.currentTime : 0);
  }
  private next(step=1) {
    if (!this.data) return;
    this.wanted = true;
    this.remote = undefined;
    this.play(advance(this.list,this.track?.id,step),0);
  }
  private play(track:Track, offset:number, announce=true) {
    if (!this.yard.enabled) { this.wanted = false; this.paint("Game sound is off"); return; }
    this.yard.wake();
    if (!this.connect()) { this.wanted = false; this.paint("Audio unavailable"); return; }
    this.stop(false); // between tracks: keep the score quiet
    this.track = track;
    this.paint("Tuning in…");
    const media = this.media;
    // Use the actual stream and gesture. Unsupported codecs can fail through
    // either play() or the element error event. Ignore stale completions.
    const open = (codec:"ogg"|"m4a") => {
      const n = ++this.attempt;
      const fail = (err?:DOMException) => {
        if (n !== this.attempt) return;
        if (err?.name !== "NotAllowedError" && codec === "ogg") {
          open("m4a");
          return;
        }
        this.stop();
        this.wanted = false;
        this.paint(err?.name === "NotAllowedError" ? "Tap Listen to resume" : "Signal lost · retry or skip");
      };
      media.onerror = () => fail();
      const url = new URL(track[codec],document.baseURI).href;
      if (media.src !== url || media.error) media.src = url;
      media.currentTime = offset;
      void media.play().then(() => {
        if (n !== this.attempt) return;
        this.codec = codec;
        if(this.stationChanged)void this.yard.voice?.radio("radio.station-id."+this.station);
        this.stationChanged=false;
        if(offset===0)void this.yard.voice?.radio("radio.track-intro",track.title);
        this.yard.score.yieldMusic(true); // the radio replaces the score's music
        if (navigator.mediaSession && typeof MediaMetadata !== "undefined") {
          navigator.mediaSession.metadata = new MediaMetadata({title:track.title,artist:track.artist,album:this.data!.stations[this.station].name});
          navigator.mediaSession.playbackState = "playing";
        }
        this.paint();
        if (announce) this.publish();
      },fail);
    };
    open(this.codec);
  }
  join(tick:()=>number,send?: (msg:NowPlaying)=>void) {
    this.room = {tick,send};
    if (send && this.wanted && this.track && tick() === 0) {
      // Set a common zero at the flag, even if the host previewed in the lobby.
      this.media.currentTime = 0;
      this.publish();
    }
  }
  private publish() {
    if (this.track) this.room?.send?.({station:this.station,track:this.track.id,startTick:this.room.tick()});
  }
  follow(msg:NowPlaying) {
    if (!this.room || this.room.send) return false;
    this.remote = msg;
    if (!this.wanted || !this.data) return false;
    const pick = tune(this.data,msg,this.room.tick(),this.station === "chump-fm");
    if (!pick) return false;
    this.play(pick.track,pick.offset,false);
    return true;
  }
}
