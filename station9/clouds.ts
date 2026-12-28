import * as T from "three";

// Presentation is seekable. Six-tick ledger boundaries do not quantize
// the motion of the cloud bank, and a page load needs no fade-in.
export function front(local:number,start:number,duration:number){
 const unit=(n:number)=>Math.max(0,Math.min(1,n));
 const t=local-start,end=t-duration;
 const cover=Math.min(unit(1+t/540),unit(1-end/1320));
 return {cover:cover*cover*(3-2*cover),wet:Math.min(unit(t/360),unit(1-end/960))};
}
export type Front=ReturnType<typeof front>;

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
uniform float overcast;
uniform vec2 drift;
uniform vec3 sunRay;
vec2 cloudUV(vec3 p,vec3 ray){
 return (p.xz+ray.xz*max(0.,185.-p.y)/max(.045,ray.y))/940.+drift;
}
float bankAt(vec2 uv){
 float a=texture2D(cloudMap,uv).r;
 float b=texture2D(cloudMap,uv*3.+drift*.3).r;
 return smoothstep(.49,.69,a*.77+b*.23+overcast*.255);
}
vec3 cloudSky(vec3 base,vec3 p,vec3 ray,vec3 high,vec3 farInk){
 vec2 uv=cloudUV(p,ray);
 float bank=bankAt(uv);
 float rim=clamp(bank-bankAt(uv+sunRay.xz*.035),0.,1.);
 vec3 top=farInk*1.26+high*.24;
 vec3 shade=mix(high*.62,farInk*.55,overcast);
 vec3 colour=mix(top,shade,bank*(.66+.30*overcast))+top*rim*.52;
 return mix(base,colour,bank*smoothstep(.015,.16,ray.y));
}
`;
