import * as T from "three";
import type {Plan} from "./ternwater";

// Presentation is seekable. Six-tick ledger boundaries do not quantize
// the motion of the cloud bank, and a page load needs no fade-in.
export function front(local:number,start:number,duration:number){
 const unit=(n:number)=>Math.max(0,Math.min(1,n));
 const t=local-start,end=t-duration;
 // Give the bank time to cross the hills before the watershed rain starts.
 // Onset and wet film still use the exact original water boundaries.
 const cover=Math.min(unit(1+t/1080),unit(1-end/1320));
 return {cover:cover*cover*(3-2*cover),wet:Math.min(unit(t/360),unit(1-end/960))};
}
export type Front=ReturnType<typeof front>&{clearing?:boolean;age?:number};

// Play ticks, not model seconds. Include tomorrow's leading edge on
// today's forecast, even when the approach straddles the cycle boundary.
export function stormPhase(tick:number,plan:Plan){
 const period=7200,cycle=Math.floor(tick/period),local=tick%period;
 const a=plan(cycle),b=plan(cycle+1);
 const on=a.start-local,off=on+a.duration,next=period-local+b.start;
 const wet=on<=0&&off>0;
 const change=wet?off:on>0?on:next;
 const sky=next<=1080?front(-next,0,b.duration):front(local,a.start,a.duration);
 return {wet,change,sky:{...sky,clearing:off<=0&&next>1080},windows:[[on,off],[next,next+b.duration]].map(([l,r])=>
  [Math.max(0,Math.min(period,l))/period,Math.max(0,Math.min(period,r))/period])};
}

// Tileable value noise. One small, filtered height field shared by the
// sky, the sunlight footprint and the image in the road surface.
export function cloudField(){
 const n=256,pixels=new Uint8Array(n*n);
 const field=new Float32Array(n*n);
 let seed=91;
 for(let size=4,gain=.43;size<=128;size*=2,gain*=.61){
  const grid=Float32Array.from({length:size*size},()=>{
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   return seed/4294967296;
  });
  const at=(x:number,y:number)=>grid[(y%size)*size+(x%size)];
  const smooth=(x:number)=>x*x*(3-2*x);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const a=x*size/n,b=y*size/n,i=Math.floor(a),j=Math.floor(b);
   const u=smooth(a-i),v=smooth(b-j);
   const row=(r:number)=>at(i,r)*(1-u)+at(i+1,r)*u;
   field[y*n+x]+=gain*(row(j)*(1-v)+row(j+1)*v);
  }
 }
 field.forEach((v,i)=>pixels[i]=Math.min(255,Math.round(255*v)));
 const tex=new T.DataTexture(pixels,n,n,T.RedFormat);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
 return tex;
}

export const cloudShader=`
uniform sampler2D cloudMap;
uniform float overcast,bankDirection;
uniform vec2 rainBand;
// Three's +Z points south. Project the same two edges onto sky and ground.
float rainAge(float z){return rainBand.x-(z+10.)*.1;}
uniform vec2 drift;
uniform vec3 sunRay;
vec2 cloudUV(vec3 p,vec3 ray){
 return (p.xz+ray.xz*max(0.,185.-p.y)/max(.045,ray.y))/940.+drift;
}
float bankAt(vec2 uv){
 float a=texture2D(cloudMap,uv).r;
 float b=texture2D(cloudMap,uv*3.+drift*.3).r;
 if(rainBand.y>.5){
  float age=rainAge((uv.y-drift.y)*940.)+32.*(b-.5);
  float belt=smoothstep(-172.,-15.,age)*(1.-smoothstep(615.,840.,age));
  return smoothstep(.49,.69,a*.77+b*.23+belt*.28);
 }
 // A pre-upgrade shower finishes on its original uniform schedule.
 float across=bankDirection*dot(uv-drift,vec2(.83,.32))+.34*(b-.5);
 float edge=mix(-1.45,1.45,overcast);
 float band=1.-smoothstep(edge-.33,edge+.24,across);
 float storm=mix(overcast,band,.82)*smoothstep(0.,.12,overcast);
 storm=mix(storm,1.,smoothstep(.88,1.,overcast));
 return smoothstep(.49,.69,a*.77+b*.23+storm*.26);
}
vec3 cloudSky(vec3 base,vec3 p,vec3 ray,vec3 high,vec3 farInk){
 vec2 uv=cloudUV(p,ray);
 float bank=bankAt(uv);
 float rim=clamp(bank-bankAt(uv+sunRay.xz*.035),0.,1.);
 vec3 top=farInk*1.26+high*.24;
 vec3 shade=mix(high*.62,farInk*vec3(.33,.40,.47),overcast);
 vec3 colour=mix(top,shade,bank*(.66+.30*overcast))+top*rim*.62;
 // Lower, broken streaks beneath a rain-bearing bank. Use the same
 // projection in the road reflection, fading out into the horizon fog.
 float curtain=texture2D(cloudMap,vec2(uv.x*4.+uv.y*1.8,ray.y*.72)+drift*.4).r;
 float veil=smoothstep(.01,.08,ray.y)*(1.-smoothstep(.08,.26,ray.y));
 colour=mix(colour,shade*.74,veil*overcast*smoothstep(.32,.72,curtain));
 return mix(base,colour,bank*smoothstep(.012,.125,ray.y));
}
`;
