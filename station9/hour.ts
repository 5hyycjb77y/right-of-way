import * as T from "three";
import {worksSun} from "../render/yard-light";
import {cloudField,cloudShader,type Front} from "./clouds";
import {quay,rails,sea} from "./inlet";
import doors from "./doors.json";
// Day, dusk or night on the trip, rain in any of them, and every lamp that comes on after dark.
// Outside the XL weather system a dry day uses the original scenery unchanged.
export type Hour="day"|"dusk"|"night";
/** size is the glow's width in metres. reach 0 glows without lighting anything. */
export type Lamp={at:T.Vector3;color:T.Color;reach:number;size:number;lit:boolean};
export const lamps:Lamp[]=[];
/** Read by anything that has lamps to carry about, so it can rest on a dry day. */
export const clock:{hour:Hour;rain:boolean}={hour:"day",rain:false};
/** A shader uniform for windows with somebody in: 0 on a dry day, up to 1 at night. */
export const evening={value:0};
/** How strongly the sun or moon casts just now: 1 on a dry day, .3 in the rain. For shadows that are painted on the ground. */
export const casting={value:1};
/**
 * Hang a lamp. East, north and up in world metres: the Works is at 0, the lot at 17.4, the quay top at -4.5.
 * It comes on at dusk and at night and is not drawn by day. The few nearest the camera light the ground
 * out to `reach` metres. All of them glow. Draw your own post or lantern; this is only the light.
 * Keep what it returns if the lamp moves (`at`, in three.js axes) or goes out (`lit`).
 */
export function lamp(east:number,north:number,height:number,colour=0xffcf94,reach=18):Lamp{
 const l={at:new T.Vector3(east,height,-north),color:new T.Color(colour),reach,size:.5+reach*.05,lit:true};
 lamps.push(l);return l;
}
/** up says whether it is still standing, for a roof that can come down. */
export type Roof={at:T.Vector3;half:T.Vector2;up?:()=>boolean};
import {stadium} from "./rain-dome/state";
const roofs:Roof[]=[],covers=6;
/** Keep the rain off what is under a roof. West, south, east and north edges, then the height of the ceiling. */
export function underRoof(x:number,y:number,z:number){
 // Conservative dry core beneath the roof. Do not cover the outside ring.
 if(stadium&&z<32&&Math.hypot(x+472.5,y+155)<104)return true;
 return roofs.some(({at,half,up})=>z<at.y&&Math.abs(x-at.x)<half.x&&Math.abs(y+at.z)<half.y&&(!up||up()));
}
export function roof(west:number,south:number,east:number,north:number,ceiling:number):Roof{
 const r={at:new T.Vector3((west+east)/2,ceiling,-(south+north)/2),half:new T.Vector2((east-west)/2,(north-south)/2)};
 roofs.push(r);return r;
}

// Two dipped headlights. x right, y up, z ahead of the lamps, in metres. Signs ask in TypeScript, everything else in GLSL.
const track=.92,smooth=(a:number,b:number,k:number)=>{k=Math.max(0,Math.min(1,(k-a)/(b-a)));return k*k*(3-2*k)};
export function headlights(x:number,y:number,z:number){
 if(z<.2)return 0;
 const l=(x-track)/z,r=(x+track)/z;
 return .5*(Math.exp(-9*l*l)+Math.exp(-9*r*r))*(1-smooth(-.02,.16,y/z))*smooth(0,12,z)/(1+z*z/900)*(1-smooth(100,150,z));
}
export const beam=`
float headlights(vec3 q){
 if(q.z<.2)return 0.;
 vec2 a=(q.x+vec2(-${track},${track}))/q.z;
 return dot(exp(-9.*a*a),vec2(.5))*(1.-smoothstep(-.02,.16,q.y/q.z))*smoothstep(0.,12.,q.z)/(1.+q.z*q.z/900.)*(1.-smoothstep(100.,150.,q.z));
}`;
const found=beam+`
uniform vec3 truck,ahead;
float seen(vec3 p){vec3 l=p-truck,r=normalize(cross(ahead,vec3(0.,1.,0.)));return headlights(vec3(dot(l,r),dot(l,cross(r,ahead)),dot(l,ahead)));}
`;
// The only spot light in Free Drive is the truck's pair. Give it a dipped beam, and lift its rays so flat asphalt answers as real, rough asphalt does.
// Day has no spot light, so this text never reaches its shaders.
function dip(){
 const chunk=T.ShaderChunk as Record<string,string>,from="void getSpotLightInfo(";
 if(chunk.lights_pars_begin.includes("headlights"))return;
 const [a,b]=chunk.lights_pars_begin.split(from),end=b.indexOf("#endif");
 chunk.lights_pars_begin=a+beam+`
 void getSpotLightInfo(const in SpotLight spotLight,const in vec3 geometryPosition,out IncidentLight light){
  vec3 l=geometryPosition-spotLight.position,f=-spotLight.direction,up=viewMatrix[1].xyz,r=normalize(cross(f,up));
  light.color=spotLight.color*headlights(vec3(dot(l,r),dot(l,cross(r,f)),dot(l,f)));
  light.direction=normalize(up*.62-normalize(l));
  light.visible=light.color.g>.001;
 }
`+b.slice(end);
 // After dark most of the picture is out of reach of most lamps. Skip the surface maths there: it would add nothing.
 const all=chunk.lights_fragment_begin,after=all.search(/#if \( NUM_(SUN|DIR)_LIGHTS > 0 \) && defined/);
 chunk.lights_fragment_begin=all.slice(0,after).replaceAll("RE_Direct( directLight,",`
 #if NUM_SPOT_LIGHTS > 0
 if(directLight.visible)
 #endif
 RE_Direct( directLight,`)+all.slice(after);
}

const colours=["zenith","horizon","ember","fog","sun","above","below","fill","water","haze","glint"] as const;
const amounts=["stars","thick","sunlight","shade","skylight","filling","unlit","window"] as const;
type Look=Record<typeof colours[number],T.Color>&Record<typeof amounts[number],number>;
const look=(...v:number[])=>Object.fromEntries([...colours.map((k,i)=>[k,new T.Color(v[i])]),...amounts.map((k,i)=>[k,v[colours.length+i]])]) as Look;
const blend=(a:Look,b:Look,k:number)=>{
 const c:any={};for(const n of colours)c[n]=a[n].clone().lerp(b[n],k);for(const n of amounts)c[n]=a[n]+(b[n]-a[n])*k;return c as Look;
};
const west=new T.Vector3(-.93,.27,-.25).normalize();
/** Dry, then raining. The moon stands where the day's sun does, so every shadow already on the ground still agrees with it. */
export const looks:Record<Hour,[Look,Look]>={
 //     zenith   horizon  ember    fog      sun      above    below    fill     water    haze     glint    stars thick sunlight shade skylight filling unlit window
 day:[
  look(0x4f94c5,0xffeaca,0x000000,0xc9d6da,0xffebca,0xe5f2ff,0xa1b0ba,0xfff8e9,0xffffff,0xc6d9dd,0x000000,0,  .0031,2.72,1,  1.74,.42,1,  0),
  look(0x7f8c95,0xb3bcbf,0x000000,0xa3aeb2,0xeaf1f4,0xe3ebf0,0x9aa3a6,0xf4f7f8,0xb4babb,0x9faaae,0x000000,0,  .0068,.75, .3, 1.75,.4, .84,.22)],
 // The sun has just gone behind the hill. You drive home towards it.
 dusk:[
  look(0x2d5487,0xc7a794,0xff9040,0x9a9299,0xffb27c,0x9db4dc,0x7d6f66,0xffe0c4,0x8c919c,0x9c959b,0xe48a52,.2, .0031,1.05,.5, 1.12,.24,.55,.6),
  look(0x39465a,0x83838b,0x7a4a2c,0x73777f,0xe0b594,0x93a5c2,0x6b6a6c,0xe8dccf,0x6f767f,0x70747c,0x000000,0,  .0068,.35, .25,1,   .2, .5, .65)],
 night:[
  look(0x060c1c,0x1b2946,0x24324e,0x131d33,0xa9c1f2,0x6483c9,0x232a3c,0x8ea6dc,0x18223a,0x141e34,0x7082a7,1,  .0031,.42, .8, .4,  .07,.13,1),
  look(0x0b1019,0x1e2633,0x111824,0x161e2b,0xa4b6dc,0x6c83b8,0x2a313c,0x8ca0c8,0x141d2c,0x161e2b,0x000000,0,  .0068,.22, .3, .56, .1, .14,1)],
};
const skyFragment=`
${cloudShader}
varying vec3 way;uniform vec3 zenith,horizon,ember,toward;uniform vec2 rise;uniform float stars;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
void main(){
 vec3 d=normalize(way);
 vec3 c=mix(horizon,zenith,smoothstep(rise.x,rise.y,d.y));
 float side=max(0.,dot(normalize(d.xz+1e-5),normalize(toward.xz)));
 c+=ember*pow(side,3.)*exp(-6.*max(d.y,0.))*.8;
 vec3 q=d*95.;float s=hash(floor(q));
 c+=stars*step(.988,s)*smoothstep(.27,.04,length(fract(q)-.5))*(.25+.75*fract(s*911.))*smoothstep(.02,.3,d.y)*vec3(.8,.88,1.);
 float m=dot(d,toward);
 c+=smoothstep(.5,1.,stars)*(smoothstep(.99988,.99993,m)*vec3(.95,.97,1.)+.09*pow(max(m,0.),420.)*vec3(.6,.75,1.));
 // Half a step of noise, so a dark sky does not band.
 gl_FragColor=vec4(overcast<0.?c:cloudSky(c,cameraPosition,d,zenith,horizon),1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(hash(vec3(gl_FragCoord.xy,1.))-.5)/255.;
}`;
const glowVertex=(answers:boolean)=>`
attribute vec3 tint;attribute float size;varying vec3 vTint;uniform float tall,thick;
${answers?found:""}
void main(){
 vec4 p=modelViewMatrix*vec4(position,1.);float d=length(p.xyz);
 vTint=tint*exp(-pow(thick*.6*d,2.));float k=size;
 ${answers?"float hit=min(1.,seen(position)*9.);vTint*=hit;k*=.55+.45*hit;":""}
 // Sit just in front of the glass, so a lamp's own housing does not hide it.
 p.xyz*=max(.5,1.-.3/max(d,.3));
 gl_Position=projectionMatrix*p;
 gl_PointSize=max(vTint.r+vTint.g+vTint.b>.01?2.4:0.,min(260.,k*tall*.5*projectionMatrix[1][1]/max(d,.5)));
}`;
const glowFragment=`
varying vec3 vTint;
void main(){
 float r=2.*length(gl_PointCoord-.5);if(r>1.)discard;
 gl_FragColor=vec4(vTint*(.85*smoothstep(.34,.1,r)+.36*(1.-r)*(1.-r)),1.);
 #include <colorspace_fragment>
}`;
const near=8,cover=`uniform bool stadiumRoof;uniform vec3 roofAt[${covers}];uniform vec2 roofHalf[${covers}];
bool under(vec3 p){if(stadiumRoof&&p.y<32.&&distance(p.xz,vec2(-472.5,155.))<104.)return true;for(int i=0;i<${covers};i++)if(p.y<roofAt[i].y&&all(lessThan(abs(p.xz-roofAt[i].xz),roofHalf[i])))return true;return false;}
`;
// Rain fills a box that goes where the camera goes, but each drop falls through the world, not along with you.
const rainVertex=`
attribute float end;uniform float t,wetness,dark;varying float vInk;
${found}${cover}
void main(){
 vec3 box=vec3(22.,13.,22.),fall=vec3(-1.3,-8.-2.5*position.z,.8);
 vec3 drop=cameraPosition+box*(fract(position+(fall*t-cameraPosition)/box)-.5),p=drop-fall*.034*end;
 float d=distance(p,cameraPosition);
 // Both ends go by the lower one, so no streak pokes down through a ceiling.
 vInk=under(drop)?0.:wetness*smoothstep(1.4,2.6,d)*(1.-smoothstep(6.5,10.5,d))*mix(.26,.07+1.5*seen(p),dark);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const rainFragment=`
varying float vInk;uniform vec3 ink;
void main(){gl_FragColor=vec4(ink,min(vInk,.55));
 #include <colorspace_fragment>
}`;
/** What rain does to anything that faces up: darker, and on hard ground a skin of water that shows the sky and the lamps. */
const wetPars=`uniform float wetness;uniform vec3 wetSky,wetFar;uniform vec4 lampAt[${near}];uniform vec3 lampInk[${near}];
${cloudShader}
${cover}
float mottle(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1.,0.),vec2(127.1,311.7)),dot(i+vec2(0.,1.),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.55);
 return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
`;
const wetMain=`{
 mat3 back=transpose(mat3(viewMatrix));vec3 way=back*vViewPosition,at=cameraPosition-way,eye=normalize(way),up=back*normal;
 float age=rainAge(at.z);
 float film=rainBand.y>.5?smoothstep(0.,90.,age)*(1.-smoothstep(600.,925.,age)):wetness;
 float soaked=film*smoothstep(.55,.9,up.y);
 if(overcast>=0.){
  float shade=bankAt(cloudUV(at,sunRay));
  outgoingLight-=reflectedLight.directDiffuse*(.62*shade);
 }
 if(soaked>.01&&!under(at)){
  // Grass and bare earth drink it. Asphalt, concrete and steel do not.
  vec3 k=diffuseColor.rgb;float hard=1.;
  #ifdef LAMBERT
   hard=(1.-smoothstep(.0,.03,k.g-max(k.r,k.b)))*(1.-.75*smoothstep(.03,.14,k.r-k.b));
  #endif
  float low=hard>.01?smoothstep(.42,.72,
  #ifdef PLAIN
   mottle(at.xz*.31)
  #else
   .65*mottle(at.xz*.31)+.35*mottle(at.xz*1.7)
  #endif
  ):0.;
  outgoingLight*=1.-soaked*mix(.22,.34+.12*low,hard);
  float face=max(dot(eye,up),0.),skin=soaked*hard*(.4+.6*low);
  // Grass has no skin of water, and is most of the picture.
  if(skin>.004){
  vec3 ray=reflect(-eye,up);
  vec3 shine=mix(wetFar,wetSky,smoothstep(.02,.5,ray.y));
  if(overcast>=0.)shine=cloudSky(shine,at,ray,wetSky,wetFar);
  // GGX single-scatter sky weight, Schlick F0 .0204. The T4 bake fits
  // rough pavement (.36) and calmer low spots (.22) at 257 cosines each.
  // This estimates integrated reflectance, not local standing water depth.
  float u=clamp(face,.001,1.);
  float road=.3015637+u*(-.2345877+u*(-2.9007962+u*(8.2027875+u*(-8.8653473+u*(4.0253031+u*(-.3300753-u*.1787473))))));
  float pool=.5194825+u*(.1709905+u*(-13.2522804+u*(47.809203+u*(-79.3320616+u*(70.3345682+u*(-32.1310593+u*5.9007769))))));
  shine*=clamp(mix(road,pool,low),0.,1.);
  vec2 along=normalize(way.xz);
  #ifdef PLAIN
   #define SHOWN 3
  #else
   #define SHOWN ${near}
  #endif
  for(int i=0;i<SHOWN;i++){
   if(lampAt[i].w<.5)break;
   vec3 l=lampAt[i].xyz-at;float d=length(l);vec3 h=normalize(eye+l/d);vec2 q=h.xz/max(h.y,.05);
   // A lamp on a wet road is long towards you and narrow across.
   float a=dot(q,along),c=dot(q,vec2(-along.y,along.x));
   shine+=lampInk[i]*exp(-a*a*16.-c*c*240.)*lampAt[i].w*.035/(1.+d*d*.003);
  }
  outgoingLight+=skin*shine;
  }
 }
}
#include <opaque_fragment>`;

/** The lamps and roofs the scenery already has. Nothing here adds an object you could see by day. */
function fittings(){
 const warm=0xffd9a0;
 // Station 9: the strip over each door, and the hall behind it.
 for(const {x} of doors)lamp(x,44.7,4.2,warm,13);
 for(const {x} of [doors[0],doors[2],doors[4]])lamp(x,54,3.9,0xffe6bd,15);
 roof(49.5,45,91,72,8);
 // Loop hall's corner stands over the turn to 519 Chester.
 lamp(490.6,-456.8,5.4,warm,18);
 // Quay: a bollard light in every fourth rail post cap.
 for(const [a,b,c,d] of [...rails.slice(0,-1),[466,-550,497.2,-549],[502.8,-550,534,-549]]){
  const steps=Math.ceil(Math.max(c-a,d-b)/3);
  for(let i=1;i<steps;i+=4){
   const x=c-a>d-b?a+(i+.5)*(c-a)/steps:(a+c)/2,n=c-a>d-b?(b+d)/2:b+(i+.5)*(d-b)/steps;
   if(x>450&&x<545)lamp(x,n,quay(n)+1.27,0xffc26a,6);
  }
 }
 const light=lamp(553,-633,sea+16.9,0xffca5b,30),buoys=[[514,-603,0xf1ac42],[543,-582,0xef593b],[532,-659,0xefefe2]].map(([x,n,c])=>lamp(x,n,sea+2.7,c,0));
 light.size=5;lamp(528,-574,sea+2.6,warm,5);
 return {light,buoys,full:[light,...buoys].map(l=>l.color.clone())};
}
/** Caps and posts painted in one of these answer the headlights: the hill road's, the quay's and the Works'. */
export const ambers=[0xffc367,0xffb440,0xff8433];
/** A block in one of these, 0.28 to 0.6 m across, is a lantern. It lights after dark unless somebody has already hung a lamp in it. */
export const lanterns=[0xffe7ac,0xffc367];
function reflectors(scene:T.Scene){
 const inks=[...new Set([...ambers,...lanterns])].map(c=>new T.Color(c)),got:[T.Vector3,T.Color][]=[],m=new T.Matrix4(),q=new T.Quaternion(),s=new T.Vector3(),c=new T.Color();
 scene.traverse((o:any)=>{
  if(!o.isInstancedMesh||!o.instanceColor)return;
  for(let i=0;i<o.count;i++){
   o.getColorAt(i,c);const k=inks.findIndex(k=>Math.abs(k.r-c.r)+Math.abs(k.g-c.g)+Math.abs(k.b-c.b)<.002);if(k<0)continue;
   const p=new T.Vector3(),hex=inks[k].getHex();o.getMatrixAt(i,m);m.premultiply(o.matrixWorld).decompose(p,q,s);
   if(lanterns.includes(hex)&&s.x>.28&&s.x<.6&&!lamps.some(l=>l.at.distanceTo(p)<1))lamp(p.x,-p.z,p.y,0xffb95a,16);
   p.y+=.35*s.y;if(ambers.includes(hex))got.push([p,inks[k]]);
  }
 });
 return got;
}

export function mountHour(renderer:T.WebGLRenderer,scene:T.Scene,sky:T.Mesh,sun:T.DirectionalLight,low=false){
 dip();
 const known=fittings(),still=matchMedia("(prefers-reduced-motion: reduce)").matches;
 clock.hour="day";clock.rain=false;
 let now:Hour="day",wet=0,asked=false,storming=false,tick=0,calm=true,air=looks.day[0];
 const fog=scene.fog as T.FogExp2,fogDay=fog.color.clone(),thin=fog.density,daySky=sky.material;
 // The day is whatever the scenery files say it is. Rain has to start from there without a jump.
 const fair=looks.day[0],high=(daySky as T.ShaderMaterial).uniforms;fair.fog.copy(fogDay);fair.thick=thin;
 if(high?.zenith&&high.horizon){fair.zenith.copy(high.zenith.value);fair.horizon.copy(high.horizon.value)}
 const V=()=>new T.Vector3(),C=()=>new T.Color(0),many=<A>(n:number,f:()=>A)=>({value:Array.from({length:n},f)});
 // One set of values, shared by every shader that needs to know the hour.
 const u={zenith:{value:C()},horizon:{value:C()},ember:{value:C()},toward:{value:V()},rise:{value:new T.Vector2()},stars:{value:0},
  cloudMap:{value:null as T.DataTexture|null},overcast:{value:-1},bankDirection:{value:1},rainBand:{value:new T.Vector2()},drift:{value:new T.Vector2()},sunRay:{value:V()},
  tall:{value:900},thick:{value:thin},truck:{value:V()},ahead:{value:new T.Vector3(1,0,0)},t:{value:0},wetness:{value:0},dark:{value:0},ink:{value:C()},
  stadiumRoof:{value:!!stadium},roofAt:many(covers,()=>new T.Vector3(0,-1e3,0)),roofHalf:many(covers,()=>new T.Vector2()),wetSky:{value:C()},wetFar:{value:C()},lampAt:many(near,()=>new T.Vector4()),lampInk:many(near,C)};
 const dark=new T.ShaderMaterial({uniforms:u,vertexShader:"varying vec3 way;void main(){way=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader:skyFragment,side:T.BackSide,depthWrite:false});
 // Real lights. A fixed number, moved to whichever lamps are nearest, so no shader is rebuilt on the road. None by day.
 const rig=new T.Group(),bulbs=new T.Group();rig.name="Hour";rig.visible=false;rig.add(bulbs);scene.add(rig);
 const pool=Array.from({length:low?2:5},()=>new T.PointLight(0xffffff,0,1,1)),head=new T.SpotLight(0xfff0d6,15,150,1.2,.5,0);
 bulbs.add(...pool,head,head.target);
 const tail=lamp(0,0,0,0xff2413,4),ends=[-1,1].map(()=>lamp(0,0,0,0xff2a18,0)),eyes=[-1,1].map(()=>lamp(0,0,0,0xfff0d2,0));
 for(const l of eyes)l.size=1.5;for(const l of ends)l.size=.62;tail.size=0;
 const own=new Set([tail,...ends,...eyes]);for(const l of own)l.lit=false;
 // The truck's lamps are on whenever it is dark or wet. The rest wait for dusk.
 const on=(l:Lamp)=>l.lit&&(now!=="day"||own.has(l));
 function points(count:number,answers:boolean){
  const g=new T.BufferGeometry();
  for(const [k,n] of [["position",3],["tint",3],["size",1]] as const)g.setAttribute(k,new T.BufferAttribute(new Float32Array(count*n),n));
  const p=new T.Points(g,new T.ShaderMaterial({uniforms:u,vertexShader:glowVertex(answers),fragmentShader:glowFragment,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  p.frustumCulled=false;p.renderOrder=4;rig.add(p);return p;
 }
 let glows:ReturnType<typeof points>|undefined,answers:typeof glows,streaks:T.LineSegments|undefined;
 function rain(){
  let seed=1712;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const drops=low?420:1150,g=new T.BufferGeometry(),at=new Float32Array(drops*6),end=Float32Array.from({length:drops*2},(_,i)=>i%2);
  for(let i=0;i<drops;i++){const d=[rand(),rand(),rand()];at.set([...d,...d],i*6)}
  g.setAttribute("position",new T.BufferAttribute(at,3));g.setAttribute("end",new T.BufferAttribute(end,1));
  streaks=new T.LineSegments(g,new T.ShaderMaterial({uniforms:u,vertexShader:rainVertex,fragmentShader:rainFragment,transparent:true,depthWrite:false}));
  streaks.frustumCulled=false;streaks.renderOrder=5;streaks.name="Rain";rig.add(streaks);
 }
 // A broken sheet of distant rain at the leading edge. Its lower edge
 // intersects the land, with ordinary depth testing behind trees and roofs.
 let curtain:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>|undefined;
 function sheet(){
  const m=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,
   vertexShader:`varying vec3 point;
   void main(){vec4 p=modelMatrix*vec4(position,1.);point=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
   fragmentShader:`uniform sampler2D cloudMap;uniform vec3 horizon;uniform vec2 drift;varying vec3 point;
   void main(){
    float d=distance(point,cameraPosition);
    vec2 uv=vec2(point.x+.12*point.y,point.y)*vec2(.002,.00045)+drift*.55;
    float density=texture2D(cloudMap,uv).r+.32*texture2D(cloudMap,uv*vec2(9.,2.)).r;
    float fade=smoothstep(12.,90.,d)*(1.-smoothstep(500.,1650.,d))*(1.-smoothstep(105.,198.,point.y));
    fade*=1.-smoothstep(1500.,2070.,abs(point.z));
    gl_FragColor=vec4(horizon*.64,fade*smoothstep(.38,.89,density)*.73);
    #include <colorspace_fragment>
   }`});
  const plane=new T.Mesh(new T.PlaneGeometry(4400,242),m);
  plane.name="Northern rain edge";scene.add(plane);return plane;
 }
 // Unlit paint, signs and windows. Whatever is meant to shine already says toneMapped:false.
 const unlit=new Map<T.MeshBasicMaterial,T.Color>(),signs:{mesh:T.Mesh;at:T.Vector3;m:T.MeshBasicMaterial}[]=[],glass=new Map<T.MeshStandardMaterial,T.Color>();
 const base=new Map<T.Light,{color:T.Color;ground?:T.Color;power:number}>(),ground=new Set<T.Material>();
 function survey(){
  scene.updateMatrixWorld();
  const ship=scene.getObjectByName("Klitsa"),aboard=new Set<T.Object3D>();ship?.traverse(o=>aboard.add(o));
  scene.traverse((o:any)=>{
   if(o===sky||o===rig||rig.children.includes(o)||bulbs.children.includes(o))return;
   if((o.isHemisphereLight||o.isAmbientLight||o===sun)&&!base.has(o))base.set(o,{color:o.color.clone(),ground:o.groundColor?.clone(),power:o.intensity});
   // Ground takes a shadow and casts none. The Works lays its roads and kerbs in one batch that does both.
   const open=o.receiveShadow&&(!o.castShadow||o.isInstancedMesh&&o.parent===scene)||aboard.has(o);
   for(const m of [o.material].flat() as any[]){
    if((m?.isMeshBasicMaterial||m?.isLineBasicMaterial)&&m.toneMapped&&!unlit.has(m)){
     unlit.set(m,m.color.clone());
     if(m.map&&m.depthWrite&&o.geometry.type==="PlaneGeometry")signs.push({mesh:o,m,at:o.getWorldPosition(V())});
    }
    if(m?.name==="glass"&&m.emissive&&!glass.has(m))glass.set(m,m.emissive.clone());
    if(open&&!m?.transparent&&(m?.isMeshLambertMaterial||m?.isMeshStandardMaterial))ground.add(m);
   }
  });
 }
 let main:T.Light|undefined;
 // Rain writes itself into the ground's own shaders, and takes itself out again when it stops.
 const soaked=new Set<T.Material>(),due:T.Material[]=[];
 // A new shader can cost a frame. The menu changes them all at once. A storm changes one a tick, while the rain is still too light to see.
 const refit=(n=due.length)=>{for(const m of due.splice(0,n))m.needsUpdate=true};
 let coated=false;
 function soak(m:T.Material){
  const make=m.onBeforeCompile,key=m.customProgramCacheKey,tag=key===T.Material.prototype.customProgramCacheKey?make.toString():key.call(m);
  m.onBeforeCompile=(shader,r)=>{
   make.call(m,shader,r);if(!coated)return;
   for(const k of ["cloudMap","overcast","bankDirection","rainBand","drift","sunRay"] as const)shader.uniforms[k]=u[k];
   for(const k of ["wetness","wetSky","wetFar","lampAt","lampInk","stadiumRoof","roofAt","roofHalf"] as const)shader.uniforms[k]=u[k];
   shader.fragmentShader=(low?"#define PLAIN\n":"")+wetPars+shader.fragmentShader.replace("#include <opaque_fragment>",wetMain);
  };
  m.customProgramCacheKey=()=>tag+(coated?" wet":"");soaked.add(m);
 }
 const water=scene.getObjectByName("Chester water") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>|undefined;
 const waves=water&&{fragment:water.material.fragmentShader,...nightWater(water.material.fragmentShader)};
 if(waves?.haze)fair.haze.setRGB(...waves.haze);
 const after={night:{value:C()},haze:{value:C()},moon:{value:V()},moonlight:{value:C()},thick:u.thick,lampAt:u.lampAt,lampInk:u.lampInk};
 const candle=new T.Color(0xffc47c).multiplyScalar(.8);
 function apply(){
  const day=now==="day",was=calm,poured=coated;
  const cloud=u.overcast.value;
  coated=wet>0||cloud>=0;
  calm=day&&!coated;clock.hour=now;clock.rain=wet>0;air=blend(...looks[now],cloud<0?wet:cloud);
  evening.value=air.window**2;casting.value=air.shade;
  main??=[...base.keys()].filter(l=>(l as any).isHemisphereLight).sort((a,b)=>base.get(b)!.power-base.get(a)!.power)[0];
  rig.visible=!day||wet>0;bulbs.visible=!day;sky.material=calm?daySky:dark;sun.shadow.intensity=air.shade;
  for(const [m,c] of unlit)m.color.copy(c).multiplyScalar(air.unlit);
  // Squared, or half-lit glass on a grey day comes out flat tan, like boards.
  for(const [m,c] of glass)m.emissive.copy(c).lerp(candle,air.window**2);
  for(const [l,d] of base){
   const h=l as T.HemisphereLight;l.color.copy(d.color);l.intensity=d.power;if(d.ground)h.groundColor.copy(d.ground);
   if(calm)continue;
   if(l===sun){l.color.copy(air.sun);l.intensity=air.sunlight}
   else if(l===main){l.color.copy(air.above);h.groundColor.copy(air.below);l.intensity=air.skylight}
   else if((l as any).isAmbientLight){l.color.copy(air.fill);l.intensity=air.filling}
   // Whatever small fill a person or a tool carries.
   else l.intensity=d.power*air.skylight/looks.day[0].skylight;
  }
  fog.color.copy(calm?fogDay:air.fog);fog.density=calm?thin:air.thick;
  for(const k of ["zenith","horizon","ember"] as const)u[k].value.copy(air[k]);
  const toward=now==="dusk"?west:worksSun;
  u.sunRay.value.copy(toward).normalize();
  u.toward.value.copy(toward);u.rise.value.set(...(day?[-.085,.29]:[-.05,.4]) as [number,number]);u.stars.value=air.stars;u.thick.value=fog.density;
  u.wetness.value=wet;u.dark.value=day?0:now==="dusk"?.5:1;u.ink.value.copy(air.horizon).lerp(new T.Color(0xf4f6ff),day?.45:.6);u.wetSky.value.copy(air.zenith);u.wetFar.value.copy(air.horizon);
  after.night.value.copy(air.water);after.haze.value.copy(air.haze);after.moon.value.copy(toward);after.moonlight.value.copy(air.glint);
  if(water&&waves&&was!==calm){
   water.material.fragmentShader=calm?waves.fragment:waves.patched;
   if(!calm)Object.assign(water.material.uniforms,after);
   water.material.needsUpdate=true;
  }
  if(coated!==poured){
   if(coated)for(const m of ground)if(!soaked.has(m))soak(m);
   due.splice(0,due.length,...soaked);
  }
  if(clock.rain&&!streaks&&!still)rain();
  if(streaks)streaks.visible=clock.rain&&(storming||asked);
  if(!calm&&!answers){
   const posts=reflectors(scene),g=(answers=points(posts.length,true)).geometry.attributes as Record<string,T.BufferAttribute>;
   posts.forEach(([p,c],i)=>{g.position.setXYZ(i,p.x,p.y,p.z);g.tint.setXYZ(i,c.r,c.g,c.b);g.size.setX(i,.55)});
  }
 }
 /** Choose the hour and the weather. It takes effect at once. */
 function set(next:Hour,rainy=asked){
  asked=rainy;const to=asked||storming?1:0;
  if(next===now&&to===wet)return;
  now=next;wet=to;survey();apply();refit();
 }
 /** Look round again, for whatever has been added to the scene since. */
 const refresh=()=>{if(!calm){survey();for(const m of ground)if(coated&&!soaked.has(m)){soak(m);due.push(m)}apply();refit()}};
 /** Once a frame. A storm somebody started takes eight seconds to come over, and as long to clear. */
 function pass(t:number,storm=false,front?:Front){
  const changed=storming!==storm;
  const ticks=Math.max(0,t-tick),gone=ticks/480,to=asked||storm?1:0;tick=t;storming=storm;
  if(due.length)refit(ticks);
  if(front&&!asked){
   const first=u.overcast.value<0;
   if(first){survey();u.cloudMap.value??=cloudField()}
   u.rainBand.value.set(front.age??0,front.age===undefined?0:1);
   if(front.age!==undefined){
    curtain??=sheet();
    curtain.position.set(0,80,front.age*10-10);
    curtain.visible=front.age>=-235&&front.age<=210;
   }else if(curtain)curtain.visible=false;
   u.bankDirection.value=front.clearing?-1:1;
   if(!still)u.drift.value.set(-(t%112800)/11280,-(t%112800)/37600);
   if(front.age!==undefined){
    // Camera northing is available just before rendering, including on foot
    // and in a service vehicle. Never use the parked truck as the rain gauge.
    if(first){u.overcast.value=front.cover;apply()}
    return;
   }
   if(first||changed||wet!==front.wet||u.overcast.value!==front.cover){
    u.overcast.value=front.cover;wet=front.wet;apply();
   }
   return;
  }
  u.rainBand.value.y=0;if(curtain)curtain.visible=false;
  if(u.overcast.value>=0){u.overcast.value=-1;apply()}
  if(wet===to)return;
  if(!wet&&gone)survey();
  wet=to>wet?Math.min(1,wet+gone):Math.max(0,wet-gone);apply();
 }
 const spot=V(),to=V(),forward=V(),right=V(),upward=V();
 function truck(group:T.Object3D,unit:{t:string;c:{v:number;def:{layers:readonly {x:readonly number[];y:readonly number[]}[]}}}){
  if(calm)return;
  group.updateMatrixWorld();
  const xs=unit.c.def.layers.flatMap(l=>l.x),front=Math.max(...xs)/1000,back=Math.min(...xs)/1000,m=group.matrixWorld;
  const put=(l:Lamp,x:number,y:number,z:number)=>{l.at.set(x,y,z).applyMatrix4(m);l.lit=true};
  put(tail,back-.9,.5,0);ends.forEach((l,i)=>put(l,back-.04,.72,i?1:-1));eyes.forEach((l,i)=>put(l,front+.03,.95,i?track:-track));
  // A little brighter while she slows.
  const slowing=Math.abs(unit.c.v)<Math.abs(last)-1;last=unit.c.v;
  tail.color.setHex(0xff2413).multiplyScalar(slowing?.8:.3);for(const l of ends)l.color.setHex(0xff2a18).multiplyScalar(slowing?1.6:.85);
  head.position.set(front,.95,0).applyMatrix4(m);head.target.position.set(front+10,.95,0).applyMatrix4(m);
 }
 let last=0;
 const rank:{l:Lamp;d:number}[]=[],size=new T.Vector2();
 const beforeRender=scene.onBeforeRender;
 scene.onBeforeRender=function(_r,_s,camera,...rest){
  beforeRender.call(scene,_r,_s,camera,...rest);
  if(u.rainBand.value.y){
   const age=u.rainBand.value.x-(camera.position.z+10)/10;
   const rain=age>=0&&age<600,cloud=smooth(-210,0,age)*(1-smooth(600,930,age));
   const film=(rain?.26+.74*smooth(0,90,age):age>=600?1-smooth(600,925,age):0);
   if(wet!==film||storming!==rain||u.overcast.value!==cloud){
    wet=film;storming=rain;u.overcast.value=cloud;apply();
   }
   if(streaks)streaks.visible=rain&&!still;
  }
  if(calm)return;
  forward.subVectors(head.target.position,head.position).normalize();right.crossVectors(forward,T.Object3D.DEFAULT_UP).normalize();upward.crossVectors(right,forward);
  // Out on the water every few seconds, as lights at sea do. Steady for anyone who asked for less motion.
  if(!still){
   const beat=(period:number,length:number,shift=0)=>{const k=((tick/60+shift)%period)/period;return smooth(0,.06,k)*(1-smooth(length,length+.08,k))};
   known.light.color.copy(known.full[0]).multiplyScalar(.25+.75*beat(8,.45));
   known.buoys.forEach((b,i)=>b.color.copy(known.full[i+1]).multiplyScalar(beat(5+i,.2,i*1.7)));
  }
  camera.getWorldDirection(spot).multiplyScalar(9).add(camera.position);
  rank.length=0;
  for(const l of lamps)if(on(l)&&l.reach)rank.push({l,d:l.at.distanceTo(spot)-l.reach*.4});
  rank.sort((a,b)=>a.d-b.d);
  // The last one in fades out before the next takes its place.
  const edge=Math.min(95,rank[pool.length]?.d??95);
  pool.forEach((p,i)=>{
   const e=rank[i],k=e?1-smooth(edge*.75,edge,e.d):0;
   p.intensity=k?1.2*e.l.reach*k:0;if(!k)return;
   p.position.copy(e.l.at);p.color.copy(e.l.color);p.distance=e.l.reach*1.7;
  });
  rig.updateMatrixWorld(true);
  // The tail light stands for a pair. Water and wet road show both.
  const shown=rank.slice(0,near).filter(e=>e.d<150).flatMap(e=>e.l===tail?ends:[e.l]);
  u.lampAt.value.forEach((v,i)=>{const l=shown[i];if(l){v.set(l.at.x,l.at.y,l.at.z,l.reach||2);u.lampInk.value[i].copy(l.color)}else v.w=0});
  if(wet||u.rainBand.value.y){
   const close=roofs.filter(r=>!r.up||r.up()).sort((a,b)=>a.at.distanceToSquared(spot)-b.at.distanceToSquared(spot));
   u.roofAt.value.forEach((v,i)=>{const r=close[i];if(r){v.copy(r.at);u.roofHalf.value[i].copy(r.half)}else v.y=-1e3});
  }
  if(!glows||glows.geometry.attributes.position.count<lamps.length){if(glows){rig.remove(glows);glows.geometry.dispose();glows.material.dispose()}glows=points(lamps.length+24,false)}
  const g=glows.geometry.attributes as Record<string,T.BufferAttribute>;
  lamps.forEach((l,i)=>{const k=on(l)&&l.size?1:0;g.position.setXYZ(i,l.at.x,l.at.y,l.at.z);g.tint.setXYZ(i,l.color.r*k,l.color.g*k,l.color.b*k);g.size.setX(i,l.size*k)});
  glows.geometry.setDrawRange(0,lamps.length);for(const k of ["position","tint","size"])g[k].needsUpdate=true;
  u.tall.value=renderer.getDrawingBufferSize(size).y;u.t.value=tick/60;u.truck.value.copy(head.position);u.ahead.value.copy(forward);
  // A sign answers the headlights across its whole face, and only from the front.
  for(const s of signs){
   to.subVectors(s.at,head.position);
   s.m.color.copy(unlit.get(s.m)!).multiplyScalar(Math.max(air.unlit,Math.min(1,now==="day"?0:headlights(to.dot(right),to.dot(upward),to.dot(forward))*9)));
  }
 };
 return {set,refresh,truck,tick:pass,get drops(){return !!(rig.visible&&streaks?.visible)},get now(){return now},get rain(){return wet},get sun(){return now==="dusk"?west:worksSun}};
}
/** The sea when it is dark or wet: the day's waves in the hour's colour, with each near lamp and the moon drawn out along them. */
function nightWater(day:string){
 const mist=/c=mix\(c,vec3\(([\d.,]+)\),1\.-exp\(-\.0000096\*d\*d\)\);/.exec(day),last="gl_FragColor=vec4(c,1.);";
 const glitter=`
   c=c*night;
   vec3 eye=(cameraPosition-p)/d;vec2 chop=.16*slope+.02*vec2(w,-w);
   for(int i=0;i<${near};i++){
    if(lampAt[i].w<.5)break;
    vec3 l=lampAt[i].xyz-p;float far=length(l);vec3 h=normalize(eye+l/far);
    vec2 tilt=h.xz/max(h.y,.05)-chop;
    c+=lampInk[i]*exp(-dot(tilt,tilt)*70.)*lampAt[i].w*.05/(1.+far*far*.0009);
   }
   vec3 h=normalize(eye+moon);vec2 tilt=h.xz/max(h.y,.05)-chop*1.6;
   c+=moonlight*exp(-dot(tilt,tilt)*34.);
   c=mix(c,haze,1.-exp(-thick*thick*d*d));`;
 if(!mist)return {patched:day.replace("varying vec3 p;","varying vec3 p;uniform vec3 night;").replace(last,"gl_FragColor=vec4(c*night,1.);")};
 return {haze:mist[1].split(",").map(Number) as [number,number,number],
  patched:day.replace("varying vec3 p;",`varying vec3 p;uniform vec3 night,haze,moon,moonlight,lampInk[${near}];uniform vec4 lampAt[${near}];uniform float thick;`).replace(mist[0],glitter)};
}
