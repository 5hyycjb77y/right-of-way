import * as T from "three";
// Close-up detail for the inlet. One 256 px tile, no image files and no extra draws.
// Red is grit, green is broad mottling, blue is scattered stones.
function tile(){
 const size=256,data=new Uint8Array(4*size*size);
 let seed=519;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const lattice=(n:number)=>{
  const g=Array.from({length:n*n},rand),s=(k:number)=>k*k*(3-2*k);
  return (x:number,y:number)=>{
   const a=x/size*n,b=y/size*n,i=Math.floor(a),j=Math.floor(b),u=s(a-i),v=s(b-j),at=(i:number,j:number)=>g[j%n*n+i%n];
   return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
  };
 };
 const grit=[128,64,32].map(lattice),broad=[4,8,16,32].map(lattice),stone=lattice(80);
 for(let y=0,k=0;y<size;y++)for(let x=0;x<size;x++,k+=4){
  const sum=(list:typeof grit,fade:number)=>{let a=0,w=1,t=0;for(const f of list){a+=w*f(x,y);t+=w;w*=fade}return a/t};
  const put=(i:number,v:number)=>{data[k+i]=Math.max(0,Math.min(255,Math.round(255*v)))};
  put(0,.5+1.5*(sum(grit,.7)-.5)+.22*(rand()-.5));put(1,.5+1.7*(sum(broad,.6)-.5));put(2,(stone(x,y)-.72)*5);put(3,1);
 }
 const t=new T.DataTexture(data,size,size,T.RGBAFormat);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
 t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
 return t;
}
let shared:T.Texture|undefined;
export const ink=(hex:number)=>{const c=new T.Color(hex);return `vec3(${[c.r,c.g,c.b].map(v=>v.toFixed(4)).join()})`};
export function dress(material:T.MeshLambertMaterial,key:string,vertex:[string,string],fragment:[string,string]){
 material.onBeforeCompile=shader=>{
  shader.uniforms.grain={value:shared??=tile()};
  shader.vertexShader=vertex[0]+shader.vertexShader.replace("#include <project_vertex>","#include <project_vertex>\n"+vertex[1]);
  shader.fragmentShader="uniform sampler2D grain;\n"+fragment[0]+shader.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\n"+fragment[1]);
 };
 material.customProgramCacheKey=()=>key;
 return material;
}
/** lane holds hill distance, lot margin, coast offset + 10 (zero off road), tree shade. */
export function soil(material:T.MeshLambertMaterial){
 return dress(material,"inlet soil",[
  "attribute vec4 lane;varying vec4 vLane;varying vec2 vAt;\n",
  "vLane=lane;vAt=position.xz;"],[
  "varying vec4 vLane;varying vec2 vAt;\n",`
  vec3 fine=texture2D(grain,vAt/2.7).rgb,wide=texture2D(grain,vAt.yx/31.+.37).rgb;
  float ragged=(fine.r-.5)*.5+(wide.r-.5)*.7;
  float edge=max(.02,fwidth(vLane.x)),rim=max(.03,fwidth(vLane.y));
  float tar=1.-smoothstep(3.6-edge,3.6+edge,vLane.x);
  float ribbon=step(.5,vLane.z),lot=1.-smoothstep(-rim,rim,vLane.y+ragged*.7);
  float berm=1.-smoothstep(-.12-edge,.12+edge,vLane.x-4.75+ragged);
  // Drier, yellower patches keep a big slope from reading as one flat green.
  float dry=smoothstep(.42,.8,texture2D(grain,vAt/143.).g);
  vec3 turf=diffuseColor.rgb*mix(vec3(1.),vec3(1.24,1.06,.8),dry)*(.66+.36*fine.r+.32*wide.g);
  vec3 gravel=mix(${ink(0xab9b7a)},${ink(0xb6a47e)},lot)*(.62+.52*fine.r+.24*wide.g)+.16*fine.b;
  vec3 tarmac=${ink(0x414c51)}*(.72+.36*fine.r+.2*wide.g)+.03*fine.b;
  vec3 land=mix(turf,gravel,max(lot,berm));
  land=mix(land,tarmac,tar);
  float line=1.-smoothstep(.06,.06+edge,abs(vLane.x-3.28));
  land=mix(land,${ink(0xfff1c9)},line*(1.-lot)*(.45+.5*smoothstep(.2,.5,fine.r)));
  // Worn edge paint, compacted aggregate and a darker band of loose stone at the toe.
  float crossRoad=abs(vLane.z-10.),aa=max(.012,fwidth(vLane.z));
  float lip=smoothstep(5.97-aa,6.03+aa,crossRoad+ragged*.25);
  float toe=smoothstep(6.55,7.55,crossRoad+ragged);
  vec3 stone=mix(${ink(0xb0a187)},${ink(0x716f5f)},toe)*(.48+.7*fine.r+.33*wide.g)+.2*fine.b;
  float wear=1.-smoothstep(.04,.52,abs(abs(crossRoad-2.85)-.86));
  vec3 paint=mix(tarmac*(1.-.13*wear),stone,lip);
  float stripe=1.-smoothstep(.08-aa,.08+aa,abs(crossRoad-5.6));
  paint=mix(paint,${ink(0xfff1c9)},stripe*(.48+.46*smoothstep(.23,.54,fine.r)));
  diffuseColor.rgb=mix(land,paint,ribbon)*vLane.w;`]);
}
/** Rocks, timber, trees and the quay slab, which also gets its 6 m saw cuts. */
export function built(material:T.MeshLambertMaterial){
 return dress(material,"inlet built",[
  "varying vec3 vAt;varying float vUp;\n",
  "vAt=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;vUp=abs(normal.y);"],[
  "varying vec3 vAt;varying float vUp;\n",`
  float coarse=texture2D(grain,(vAt.xz+vAt.y*.73)/3.1).r;
  diffuseColor.rgb*=.8+.4*coarse;
  if(vUp>.9&&abs(vAt.x-500.)<34.&&abs(vAt.z-531.)<18.&&vAt.y<-4.3&&vAt.y>-4.75){
   vec2 cell=abs(mod(vec2(vAt.x-500.,vAt.z-513.),6.)-3.),w=max(vec2(.012),fwidth(vAt.xz));
   vec2 cut=smoothstep(3.-.02-w,vec2(3.),cell)*min(vec2(1.),.03/w);
   diffuseColor.rgb*=(.86+.28*texture2D(grain,vAt.xz/37.).g)*(1.-.55*max(cut.x,cut.y));
  }`]);
}

const near=(hex:number)=>`(1.-step(.012,distance(instanceColor.rgb,${ink(hex)})))`;
/** The Works' own ground in free drive: grass, asphalt, shoulders and concrete, told apart by the colour each block was laid in. pave is Station 9's own asphalt. */
export function works(material:T.MeshLambertMaterial,pave:T.Texture|null){
 dress(material,"works ground",[
  "varying vec3 vAt;varying vec4 vKind;varying vec2 vWay;\n",
  `vec4 laid=modelMatrix*instanceMatrix*vec4(position,1.);vAt=laid.xyz;
  vWay=vec2(position.z,.5)*length(instanceMatrix[2].xyz);
  vKind=step(.9,normal.y)*vec4(${near(0x96a982)},${near(0x47545b)},${near(0x858a85)},${near(0xb8b8a8)});`],[
  "uniform sampler2D pave;varying vec3 vAt;varying vec4 vKind;varying vec2 vWay;\n",`
  vec2 at=vec2(vAt.x,-vAt.z);
  vec3 fine=texture2D(grain,vAt.xz/2.7).rgb,wide=texture2D(grain,vAt.zx/31.+.37).rgb,real=texture2D(pave,at/4.).rgb;
  float dry=smoothstep(.42,.8,texture2D(grain,vAt.xz/143.).g),worn=texture2D(grain,vAt.zx/9.3+.11).g;
  // Grass runs into the hill's own grass at N -430.
  vec3 turf=mix(diffuseColor.rgb,${ink(0x788557)},.35+.65*smoothstep(150.,430.,vAt.z))*mix(vec3(1.),vec3(1.24,1.06,.8),dry)*(.66+.36*fine.r+.32*wide.g);
  // Two lines of tyres each way, dust at the edge, and the odd darker patch.
  float side=abs(vWay.x),lane=vWay.y*.5,wheel=exp(-pow((abs(side-lane)-.95)/.34,2.));
  vec3 road=mix(${ink(0x414c51)},real,.55)*(.92+.2*wide.g)*(1.-.1*wheel)*(1.-.1*smoothstep(.55,.8,worn));
  road=mix(road,${ink(0x858a85)}*.7,.16*smoothstep(vWay.y-.9,vWay.y,side+.5*(fine.r-.5)));
  vec3 gritty=diffuseColor.rgb*(.66+.46*fine.r+.22*wide.g)+.05*fine.b;
  diffuseColor.rgb=mix(diffuseColor.rgb,turf,vKind.x);diffuseColor.rgb=mix(diffuseColor.rgb,road,vKind.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,gritty,max(vKind.z,vKind.w));`]);
 const grit=material.onBeforeCompile;
 material.onBeforeCompile=(shader,renderer)=>{grit(shader,renderer);shader.uniforms.pave={value:pave??shared}};
}
