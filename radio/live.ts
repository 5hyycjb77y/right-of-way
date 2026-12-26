// SPDX-License-Identifier: Apache-2.0
// CHUMP FM as a station: the clock picks the song, so everybody who tunes in hears the same one at the same second.
// The Build Day site plays this same file, so a song carries on from the yard to the site.
export type Station="site-radio"|"chump-fm";
export type Song={readonly id:string;readonly title:string;readonly artist:string;readonly explicit:boolean;readonly durationS:number;readonly ogg:string;readonly m4a:string};
export type Catalog={readonly stations:Readonly<Record<Station,{readonly name:string;readonly tracks:readonly string[]}>>;readonly tracks:readonly Song[]};

/** Only CHUMP FM plays the explicit songs, whatever the list says. */
export const songs=(all:Catalog,station:Station)=>all.stations[station].tracks.flatMap(id=>{
 const song=all.tracks.find(t=>t.id===id);return song&&(station==="chump-fm"||!song.explicit)?[song]:[];
});
/** What is playing at a moment, how far into it, and what comes after. */
export function onAir(list:readonly Song[],seconds:number){
 const total=list.reduce((n,t)=>n+t.durationS,0),first=list[0],last=list.at(-1);
 if(!(total>0)||!first||!last)throw Error("Nothing to play");
 let at=(seconds%total+total)%total;
 for(const [i,song] of list.entries()){
  if(at<song.durationS)return {song,at,next:list[i+1]??first};
  at-=song.durationS;
 }
 return {song:last,at:last.durationS,next:first};
}

// A tenth of a second of nothing. An iPhone only lets a tap start sound, so the tap plays this and the song follows in the same player.
const hush="data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACA"+"gICA".repeat(266)+"gIA=";

export class LiveRadio{
 station?:Station;song?:Song;state:"off"|"tuning"|"on"|"lost"="off";
 private readonly media=new Audio();
 private catalog?:Promise<Catalog>;
 private files=new Map<string,Promise<string>>();
 private turn=0;private soon=0;
 private volume=1;
 level(v:number){
  this.volume=v;this.media.muted=v===0;
  if(this.sound)this.sound.master.gain.value=v;else this.media.volume=.7*v;
 }
 private sound?:{master:GainNode;context:AudioContext;dry:GainNode;cab:GainNode};private driving=true;
 /** list fetches the song list, and the songs' own addresses start from base. small gives the radio the thin sound of a cab. */
 constructor(private list:()=>Promise<Catalog>,private base:string,private changed:()=>void,private small=false){
  this.media.volume=.7;
  this.media.onended=()=>{if(this.station&&this.state==="on")void this.play(this.turn,1.5)};
 }
 /** Call this from a tap or a key. No station turns it off. */
 tune(station?:Station){
  const turn=++this.turn;this.station=station;clearTimeout(this.soon);
  if(!station){this.media.pause();this.song=undefined;this.show("off");return}
  this.media.src=hush;void this.media.play().catch(()=>{});
  if(this.small)this.wire();
  void this.play(turn);
 }
 /** In the cab, or out on foot. */
 cab(driving:boolean){
  if(this.driving===driving)return;
  this.driving=driving;if(!this.sound)return;
  const {context,dry,cab}=this.sound;
  dry.gain.setTargetAtTime(Number(!driving),context.currentTime,.05);cab.gain.setTargetAtTime(Number(driving),context.currentTime,.05);
 }
 private show(state:LiveRadio["state"]){this.state=state;this.changed()}
 private wire(){
  if(this.sound){void this.sound.context.resume();return}
  if(typeof AudioContext==="undefined")return;
  const context=new AudioContext(),source=context.createMediaElementSource(this.media),dry=context.createGain(),cab=context.createGain();
  const low=context.createBiquadFilter(),high=context.createBiquadFilter();
  low.type="highpass";low.frequency.value=155;high.type="lowpass";high.frequency.value=5200;
  dry.gain.value=Number(!this.driving);cab.gain.value=Number(this.driving);
  const master=context.createGain();master.gain.value=this.volume;this.media.volume=.7;
  source.connect(dry).connect(master);source.connect(low).connect(high).connect(cab).connect(master);
  master.connect(context.destination);
  this.sound={context,dry,cab,master};void context.resume();
 }
 private async play(turn:number,lead=0){
  const station=this.station;if(!station)return;
  this.show("tuning");
  try{
   this.catalog??=this.list();
   const list=songs(await this.catalog,station);
   let now=onAir(list,Date.now()/1000+lead),url="";
   // A slow download can outlast the song, so look at the clock again when it lands.
   for(let tries=0;tries<3;tries++){
    if(turn!==this.turn)return;
    this.song=now.song;this.changed();
    url=await this.file(now.song);
    const then=now;now=onAir(list,Date.now()/1000+lead);
    if(now.song===then.song)break;
   }
   if(turn!==this.turn)return;
   this.song=now.song;
   await new Promise<void>((done,fail)=>{this.media.onloadedmetadata=()=>done();this.media.onerror=()=>fail(Error("Can't play"));this.media.src=url});
   if(turn!==this.turn)return;
   if(now.at>3)this.media.currentTime=now.at;
   await this.media.play();
   if(turn!==this.turn)return;
   this.show("on");
   // Have the next one ready, and let go of the ones that are done.
   const keep=new Set([now.song.id,now.next.id]);
   for(const [id,file] of this.files)if(!keep.has(id)){this.files.delete(id);void file.then(URL.revokeObjectURL,()=>{})}
   this.soon=window.setTimeout(()=>void this.file(now.next).catch(()=>{}),Math.max(0,now.song.durationS-now.at-30)*1000);
  }catch{if(turn===this.turn){this.catalog=undefined;this.show("lost")}}
 }
 /** The whole song, fetched once. Playing it straight from the address can't start partway, and an iPhone may not play it at all. */
 private file(song:Song){
  let file=this.files.get(song.id);
  if(!file){
   const name=this.media.canPlayType('audio/mp4; codecs="mp4a.40.2"')?song.m4a:song.ogg;
   file=fetch(new URL(name,new URL(this.base,location.href))).then(async r=>{if(!r.ok)throw Error("No song");return URL.createObjectURL(await r.blob())});
   file.catch(()=>this.files.delete(song.id));
   this.files.set(song.id,file);
  }
  return file;
 }
}
