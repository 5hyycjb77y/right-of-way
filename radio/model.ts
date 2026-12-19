export type Station = "site-radio" | "chump-fm";
export type Track = {
  id:string; title:string; artist:string; explicit:boolean; durationS:number; ogg:string; m4a:string;
};
export type Catalog = {
  stations:Record<Station,{name:string; tracks:string[]}>;
  tracks:Track[];
};
export type NowPlaying = {station:Station; track:string; startTick:number};
export const defaultStation:Station = "site-radio";

export function isStation(value:unknown):value is Station {
  return value === defaultStation || value === "chump-fm";
}

// Both station membership and the listener's local opt-in must agree.
// Never trust a remote title, URL or explicit flag.
export function playlist(data:Catalog, station:Station, explicit:boolean) {
  return data.stations[station].tracks.flatMap(id => {
    const t = data.tracks.find(t => t.id === id);
    return t && (t.explicit === false || (station === "chump-fm" && explicit && t.explicit === true)) ? [t] : [];
  });
}

export function advance(list:Track[], id?:string, step=1) {
  const index = list.findIndex(t => t.id === id);
  return list[index < 0 ? 0 : (index + step + list.length) % list.length];
}

export function tune(data:Catalog, msg:NowPlaying, tick:number, explicit:boolean) {
  if (!isStation(msg.station) || !Number.isSafeInteger(msg.startTick) || msg.startTick < 0 || msg.startTick > tick) return;
  const list = playlist(data,msg.station,explicit);
  let track = list.find(t => t.id === msg.track);
  if (!track) return;
  let offset = ((tick - msg.startTick) / 60) % list.reduce((s,t) => s+t.durationS,0);
  while (offset >= track.durationS) {
    offset -= track.durationS;
    track = advance(list,track.id);
  }
  return {track,offset};
}

export const dip = 10 ** (-16/20);
export function envelope(now:number, cueSeconds:number, previousEnd=0) {
  const hold = Math.max(previousEnd,now + cueSeconds + .4);
  return {attack:now + .03, hold, release:hold + .8};
}

// Track the scheduled gain as well as the AudioParam. Some browsers lack
// cancelAndHoldAtTime, and reading .value alone loses an in-flight ramp.
export class SafetyBus {
  private last?:ReturnType<typeof envelope> & {from:number; start:number};
  constructor(readonly node:GainNode) {}
  level(t:number) {
    const e = this.last;
    if (!e || t >= e.release) return 1;
    if (t < e.attack) return e.from + (dip-e.from)*(t-e.start)/(e.attack-e.start);
    if (t <= e.hold) return dip;
    return dip + (1-dip)*(t-e.hold)/.8;
  }
  duck(seconds:number) {
    const g = this.node.gain, start = this.node.context.currentTime, from = this.level(start);
    const e = envelope(start,seconds,this.last?.hold);
    if (this.last && start < this.last.attack) e.attack = this.last.attack;
    this.last = {...e,start,from};
    g.cancelScheduledValues(start);
    g.setValueAtTime(from,start);
    g.linearRampToValueAtTime(dip,e.attack);
    g.setValueAtTime(dip,e.hold);
    g.linearRampToValueAtTime(1,e.release);
  }
}
