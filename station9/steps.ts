// What a boot sounds like on what it lands on. The sound is worked out, never loaded or sent anywhere.
// The recipe is Dot's, from Mutiny's walk-footsteps.ts (Apache-2.0), with gravel, grass and road added for this map.
import {edges,segment} from "../works-xl/track";
import {aloft,blocks,box,gravel} from "./props";
export type Under="concrete"|"steel"|"wood"|"road"|"gravel"|"grass";
/** Length, how fast the noise dies, two ringing notes, then how much noise and how much ring. */
const recipe:Record<Under,readonly number[]>={
 concrete:[.14,.045,180,570,.35,.18],steel:[.31,.025,980,2137,.22,.5],wood:[.21,.035,123,316,.21,.5],
 road:[.13,.04,150,410,.25,.2],gravel:[.17,.06,140,360,.62,.05],grass:[.12,.05,90,210,.2,.05],
};
const roads=Object.keys(edges).map(id=>segment(id,edges[id].a));
export function under(p:{x:number;y:number;z:number}):Under{
 const {x,y}=p;
 if(aloft(p)){
  const b=blocks.find(b=>b.top&&Math.abs(b.hi-p.z)<.01&&x>b.l-.2&&x<b.r+.2&&y>b.b-.2&&y<b.t+.2)!;
  return b.id==="Open container"&&p.z!==box.floor?"steel":"wood";
 }
 if(y< -505)return "steel";
 if(x>49&&x<92&&y>43&&y<73)return p.z>.3?"steel":"concrete";
 for(const r of roads){
  const along=Math.max(0,Math.min(r.len,(x-r.x)*r.dx+(y-r.y)*r.dy));
  if(Math.hypot(x-r.x-r.dx*along,y-r.y-r.dy*along)<r.width/2+.6)return "road";
 }
 if(x>gravel[0]+8&&x<gravel[2]-8&&y>gravel[1]+5&&y<gravel[3])return "gravel";
 return x>34&&x<128&&y>5&&y<88?"concrete":"grass";
}
export function footfall(on:Under,heavy:boolean,rate:number,seed:number){
 const [length,noise,f1,f2,hiss,sing]=recipe[on],out=new Float32Array(Math.ceil(rate*(length+(heavy?.07:0))));
 let n=seed>>>0||1,last=0,low=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate;n^=n<<13;n^=n>>>17;n^=n<<5;
  const white=(n>>>0)/2147483648-1;low+=(white-low)*Math.min(1,(on==="wood"||on==="grass"?1200:2400)/rate);
  const grit=on==="steel"||on==="gravel"?white-last*.66:low*1.8+white*.2;last=white;
  // Gravel gives way in three or four small slips, not all at once.
  const slip=on==="gravel"?.55+.45*Math.sin(t*2*Math.PI*31+seed):1;
  const ring=(Math.sin(2*Math.PI*f1*t)+.45*Math.sin(2*Math.PI*f2*t))*Math.exp(-t/(length/4.2)),knock=Math.sin(2*Math.PI*(heavy?75:115)*t)*Math.exp(-t/.028);
  const rim=Math.max(0,Math.min(1,t/.002,(out.length-1-i)/(rate*.012)));
  out[i]=Math.tanh((hiss*grit*slip*Math.exp(-t/noise)+sing*ring+.3*knock)*(heavy?1.5:.8))*rim*.76;
 }
 return out;
}
/** Waits for somebody to touch a key or the screen, as browsers ask. Without sound the walk is the same. */
let shared:((on:Under,heavy:boolean,loud:number)=>void)|undefined;
export function mixSteps(play:NonNullable<typeof shared>){shared=play}
export function steps(){
 let a:AudioContext|undefined,bus:GainNode|undefined,n=0;const kept=new Map<string,AudioBuffer>();
 return {
  wake(){if(shared)return;try{if(!a&&window.AudioContext){a=new AudioContext();bus=a.createGain();bus.gain.value=.2;bus.connect(a.destination)}void a?.resume().catch(()=>{})}catch{/* No sound here. */}},
  play(on:Under,heavy:boolean,loud=1){
   if(shared)return shared(on,heavy,loud);
   if(!a||!bus||a.state!=="running")return;
   const seed=1+n++%4,key=on+heavy+seed;let b=kept.get(key);
   if(!b){const s=footfall(on,heavy,a.sampleRate,seed);b=a.createBuffer(1,s.length,a.sampleRate);b.getChannelData(0).set(s);kept.set(key,b)}
   const from=a.createBufferSource(),level=a.createGain();from.buffer=b;level.gain.value=loud;
   from.connect(level).connect(bus);from.onended=()=>{from.disconnect();level.disconnect()};from.start();
  },
 };
}
