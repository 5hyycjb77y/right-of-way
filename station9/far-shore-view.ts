import * as T from "three";
import {worksSun} from "../render/yard-light";
import {dress,ink} from "./ground-look";
import {coast,sea} from "./inlet";
import {evening,lamp} from "./hour";
import {bay,bench,bollards,bridge,circle,climb,corners,edges,height,joint,lamps,land,mouth,places,profile,size,spot,trees} from "./far-shore";
import type {Berth} from "./klitsa/berth";
// Draws the street at Malahat from the tables in far-shore.ts. The ground is the mesh the tyres stand on; the rest is boxes in a handful of batches.
// The house numbers below are looks only. What stops a truck is in the table.
type Kind=0|1|2|3|4|5|6;
const post=spot(74,6.15);
/** The board by the bay. */
const halt=[415.25,-838.6] as const;
const plain=0,siding=1,brick=2,slates=3,glass=4,boards=5,stone=6;
const n3=(k:number)=>k.toFixed(3),v2=(x:number,n:number)=>`vec2(${n3(x)},${n3(n)})`;
/** 1 is gone, 0 is all there. The street comes out of the haze as she draws away from Chester, a pixel at a time, and goes back into it on the way home. */
const veil={value:0};
const thinned="if(veil>0.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<veil)discard;\n";
function wear(material:T.MeshLambertMaterial,key:string,vertex:[string,string],fragment:[string,string]){
 const m=dress(material,key,vertex,["uniform float veil;\n"+fragment[0],thinned+fragment[1]]),was=m.onBeforeCompile;
 m.onBeforeCompile=(shader,r)=>{was.call(m,shader,r);shader.uniforms.veil=veil;shader.uniforms.evening=evening};
 return m;
}
/** Tarmac, the walking strip, the bay, the circle and the hall's forecourt, cut per pixel. Shade falls the way the works sun throws it. */
function groundLook(){
 const run=[worksSun.x/worksSun.y,-worksSun.z/worksSun.y],b=bay,c=circle;
 return wear(new T.MeshLambertMaterial({vertexColors:true}),"far shore ground",["varying vec3 vAt;\n","vAt=(modelMatrix*vec4(position,1.)).xyz;"],[`varying vec3 vAt;
  float box(vec2 p,vec2 a,vec2 b){vec2 d=max(a-p,p-b);return max(d.x,d.y);}
  // How far a sunbeam to this point runs through a block h high.
  float behind(vec2 q,vec2 b,float h){
   vec2 s=${v2(run[0],run[1])},m=(-b-q)/s,n=(b-q)/s,a=min(m,n),c=max(m,n);
   return smoothstep(0.,.4,min(h,min(c.x,c.y))-max(0.,max(a.x,a.y)));
  }
  float under(vec2 p,vec2 at,float r,float rough){return smoothstep(r*1.12,r*.62,distance(p,at)+rough);}
 `,`
  vec2 p=vec2(vAt.x,-vAt.z);
  vec3 fine=texture2D(grain,vAt.xz/2.7).rgb,wide=texture2D(grain,vAt.zx/31.+.37).rgb;
  float ragged=(fine.r-.5)*.5+(wide.r-.5)*.7,aa=max(.012,.7*(fwidth(p.x)+fwidth(p.y)));
  // o is metres to the right of the road's middle on the way in.
  float o=p.y<=-801.5?408.-p.x:p.x>=426.?p.y+783.5:distance(p,vec2(426.,-801.5))-18.,r=distance(p,${v2(c.x,c.n)});
  float street=p.x>${n3(bridge+.6)}?9.:p.y>-853.?max(-3.2-o,o-2.93):9.;
  float tar=min(min(street,max(max(408.-p.x,p.x-${n3(b.x+b.w/2)}),max(${mouth.map(([x,n,c])=>`dot(p,${v2(x,n)})-(${n3(c)})`).join(",")}))),min(r-${n3(c.r)},box(p,vec2(405.07,-853.),vec2(413.4,-843.5))));
  float walk=min(p.y>-849.6&&p.x<${n3(bridge+.6)}?abs(o-3.98)-.95:9.,p.x<405.?abs(r-13.)-.95:9.);
  float court=min(max(box(p,vec2(401.7,-877.3),vec2(419.2,-870.4)),${n3(c.r+.12)}-r),box(p,vec2(401.9,-830.1),vec2(403.09,-803.4)));
  float island=r-${n3(c.island)};
  float dry=smoothstep(.42,.8,texture2D(grain,vAt.xz/143.).g);
  vec3 turf=diffuseColor.rgb*mix(vec3(1.),vec3(1.24,1.06,.8),dry)*(.66+.36*fine.r+.32*wide.g);
  vec3 gravel=${ink(0xa99a7c)}*(.62+.52*fine.r+.24*wide.g)+.14*fine.b;
  // Worn paler where wheels run, darker where it was patched.
  float line=min(abs(abs(o+.1)-.95),abs(abs(r-7.3)-.95));
  vec3 tarmac=${ink(0x4b5253)}*(.7+.38*fine.r+.24*wide.g)*(1.+.13*exp(-pow(line/.36,2.)))*(1.-.16*smoothstep(.6,.66,texture2D(grain,vAt.zx/9.3+.11).g))+.03*fine.b;
  vec3 bound=${ink(0xcbb991)}*(.78+.36*fine.r+.12*wide.g);
  vec2 flag=p/vec2(.9,.6);flag.x+=.5*mod(floor(flag.y),2.);
  vec2 cell=abs(fract(flag)-.5),w=fwidth(p)/vec2(.9,.6);
  float joint=max(smoothstep(.485-w.x,.5,cell.x),smoothstep(.478-w.y,.5,cell.y))*(1.-smoothstep(.1,.5,max(w.x,w.y)));
  vec3 flags=${ink(0xa5a294)}*(.76+.3*fine.r+.2*fract(sin(dot(floor(flag),vec2(12.99,78.23)))*43758.5))*(1.-.4*joint);
  float verge=min(tar,min(walk,court));
  vec3 look=mix(turf,gravel,1.-smoothstep(-.12-aa,.12+aa,verge-.34+ragged*.8));
  look=mix(look,flags,1.-smoothstep(-aa,aa,court));
  look=mix(look,${ink(0x8c7a5c)}*(.7+.5*fine.r),1.-smoothstep(-aa,aa,walk-.07));
  look=mix(look,bound,1.-smoothstep(-aa,aa,walk));
  look=mix(look,${ink(0x8f938d)}*(.75+.4*fine.r),1.-smoothstep(-aa,aa,tar-.13));
  look=mix(look,tarmac,1.-smoothstep(-aa,aa,tar));
  look=mix(look,${ink(0xa3a69e)}*(.75+.4*fine.r),1.-smoothstep(-aa,aa,island-.2));
  look=mix(look,turf*.92,1.-smoothstep(-aa,aa,island));
  // The bay: three sides of paint and a broken line along the road.
  vec2 q=p-${v2(b.x-.1,b.n)},half2=vec2(${n3(b.w/2-.15)},${n3(b.d/2-.35)});
  float edge=abs(max(abs(q.x)-half2.x,abs(q.y)-half2.y));
  if(q.x<-half2.x+.3&&abs(q.y)<half2.y-.2)edge+=step(.5,fract(q.y/1.6))*9.;
  look=mix(look,${ink(0xf1ead6)},(1.-smoothstep(.05,.05+aa,edge))*(.5+.45*smoothstep(.2,.5,fine.r)));
  float dim=0.,near=9.;
  ${places.map(p=>`dim=max(dim,behind(p-${v2(p.x,p.n)},${v2(p.w/2,p.d/2)},${n3(p.h*.84)}));near=min(near,box(p,${v2(p.x-p.w/2,p.n-p.d/2)},${v2(p.x+p.w/2,p.n+p.d/2)}));`).join("\n  ")}
  float rough=(wide.r-.5)*3.+(fine.r-.5)*2.4;
  ${trees.map(t=>`dim=max(dim,.86*under(p,${v2(t.x-run[0]*4.6,t.n-run[1]*4.6)},2.9,rough));near=min(near,distance(p,${v2(t.x,t.n)})-.1);`).join("\n  ")}
  diffuseColor.rgb=look*(1.-.5*dim)*(1.-.3*exp(-2.4*max(near,0.)));`]);
}
/** Timber, brick, boarding, slate, glass and stone for one batch of boxes. The kind rides on each box. */
function builtLook(){
 return wear(new T.MeshLambertMaterial({flatShading:true}),"far shore built",["attribute float kind;varying float vKind,vHome;varying vec3 vAt,vN;\n",
  "vKind=kind;vHome=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.99,78.23,37.72)))*43758.5);vAt=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);"],[`varying float vKind,vHome;varying vec3 vAt,vN;uniform float evening;
  float toss(vec2 k){return fract(sin(dot(k,vec2(12.99,78.23)))*43758.5);}
 `,`
  float grit=texture2D(grain,(vAt.xz+vAt.y*.73)/3.1).r,run=abs(vN.x)>abs(vN.z)?vAt.z:vAt.x,side=1.-step(.5,abs(vN.y));
  int kind=int(vKind+.5);
  if(kind!=${glass})diffuseColor.rgb*=kind==${siding}?.94+.12*grit:.84+.32*grit;
  if(kind==${siding}){
   float b=vAt.y/.17,w=fwidth(b);
   diffuseColor.rgb*=1.-side*.3*(1.-smoothstep(0.,.2+w,fract(b)))*(1.-smoothstep(.35,1.,w));
  }else if(kind==${brick}||kind==${stone}){
   vec2 k=kind==${brick}?vec2(.225,.075):vec2(.62,.26),b=vec2(run,vAt.y)/k,w=fwidth(vec2(run,vAt.y))/k;
   b.x+=.5*mod(floor(b.y),2.)+(kind==${stone}?.37*toss(vec2(floor(b.y),3.)):0.);
   vec2 f=abs(fract(b)-.5);float far=1.-smoothstep(.3,.9,max(w.x,w.y));
   float gap=max(smoothstep(.47-w.x,.5,f.x),smoothstep(.43-w.y,.5,f.y));
   diffuseColor.rgb*=1.+side*far*((kind==${brick}?.26:.34)*(toss(floor(b))-.5));
   diffuseColor.rgb=mix(diffuseColor.rgb,${ink(0xb6ab98)}*(kind==${brick}?.85:.42),side*far*gap*.6);
  }else if(kind==${slates}){
   float b=vAt.y/.13,w=fwidth(b),far=1.-smoothstep(.35,1.1,w);
   float c=run/.34+.5*mod(floor(b),2.);
   diffuseColor.rgb*=1.+far*(.3*(toss(vec2(floor(c),floor(b)))-.5)-.28*(1.-smoothstep(0.,.18+w,fract(b))));
  }else if(kind==${boards}){
   // Across the road under the wheels, along the way for whoever walks.
   float foot=step(-${n3(780.53)},-vAt.z),b=mix(vAt.x/.24,vAt.z/.15,foot),w=fwidth(b),far=1.-smoothstep(.3,1.,w);
   float o=-vAt.z+783.5;
   diffuseColor.rgb*=mix(1.,1.16,foot)*(1.+far*(.34*(toss(vec2(floor(b),foot))-.5)-.45*smoothstep(.45-w,.5,abs(fract(b)-.5))));
   diffuseColor.rgb*=1.-(1.-foot)*.17*exp(-pow((abs(o+.1)-.95)/.34,2.));
   diffuseColor.rgb=mix(diffuseColor.rgb,${ink(0xf1ead6)},step(.5,vN.y)*(1.-smoothstep(.05,.07+fwidth(o),abs(o-2.93)))*.8);
  }else if(kind==${glass}){
   vec3 q=reflect(normalize(vAt-cameraPosition),vN);
   diffuseColor.rgb=mix(diffuseColor.rgb,${ink(0x9fbccb)},.12+.5*smoothstep(-.1,.55,q.y)*(.6+.8*grit));
   // Somebody is in behind most of them after dark.
   if(evening>0.)totalEmissiveRadiance+=evening*step(.3,vHome)*(.55+.45*vHome)*vec3(1.,.62,.27)*(.75+.35*grit);
  }`]);
}
export function mountFarShore(port:T.Group,surface:Pick<Berth,"shift">){
 const group=new T.Group();group.name="Malahat street";group.visible=false;port.add(group);
 let seed=783;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 // The ground: the very triangles height() answers from.
 const [wide,deep]=size,z=corners(),xyz:number[]=[],rgb:number[]=[],idx:number[]=[];
 for(let k=0;k<z.length;k++){
  const x=land.west+2*(k%wide),n=land.north-2*Math.floor(k/wide),c=new T.Color(z[k]<sea+.9?0xa9a499:z[k]<sea+2?0x777d70:0x788557).multiplyScalar(.9+.15*rand());
  xyz.push(x,z[k],-n);rgb.push(c.r,c.g,c.b);
  // Leave out the seabed. The water hides it.
  if(k%wide&&k>=wide&&Math.max(z[k],z[k-1],z[k-wide],z[k-wide-1])>sea-.1)idx.push(k-wide-1,k-1,k-wide,k-wide,k-1,k);
 }
 const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));geo.setIndex(idx);geo.computeVertexNormals();
 const ground=new T.Mesh(geo,groundLook());ground.name="Malahat ground";ground.receiveShadow=true;group.add(ground);
 const batches=new Map<T.BufferGeometry,Array<[T.Matrix4,number,Kind]>>();
 const cube=new T.BoxGeometry(),drum=new T.CylinderGeometry(.5,.5,1,8),fir=new T.ConeGeometry(.5,1,8),far=new T.ConeGeometry(.5,1,8,1,true),leaf=new T.IcosahedronGeometry(.5,1),shrub=new T.DodecahedronGeometry(.5),trunk=new T.CylinderGeometry(.36,.5,1,6,1,true),tent=gable();
 function put(x:number,n:number,z:number,w:number,d:number,h:number,color:number,kind:Kind=plain,geo:T.BufferGeometry=cube,angle=0,tilt=0){
  if(!batches.has(geo))batches.set(geo,[]);
  batches.get(geo)!.push([new T.Matrix4().compose(new T.Vector3(x,z,-n),new T.Quaternion().setFromEuler(new T.Euler(0,angle,tilt,"YZX")),new T.Vector3(w,h,d)),color,kind]);
 }
 /** A straight piece between two points on the ground, lift metres above it. */
 function beam(a:readonly number[],b:readonly number[],lift:number,d:number,h:number,color:number,kind:Kind=plain,more=0){
  const p=height(a[0],a[1]),q=height(b[0],b[1]),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  put((a[0]+b[0])/2,(a[1]+b[1])/2,(p+q)/2+lift,Math.hypot(len,q-p)+more,d,h,color,kind,cube,Math.atan2(b[1]-a[1],b[0]-a[0]),Math.atan2(q-p,len));
 }
 /** Cut a line into pieces no longer than gap. */
 function cut(line:readonly (readonly [number,number])[],gap:number){
  const out:[number,number][]=[[...line[0]]];
  for(let i=1;i<line.length;i++){const [a,b]=line[i-1],[c,d]=line[i],k=Math.max(1,Math.round(Math.hypot(c-a,d-b)/gap));for(let j=1;j<=k;j++)out.push([a+(c-a)*j/k,b+(d-b)*j/k])}
  return out;
 }
 // The causeway: timber on bents that reach the seabed. The pier's own slab carries on to E 474.
 const deckN=[-787.2,-778.25],mid=(deckN[0]+deckN[1])/2,across=deckN[1]-deckN[0];
 for(let i=2;i<profile.length;i++){
  const a=profile[i-1][0],b=Math.min(profile[i][0],joint-bridge);if(a>=b)break;
  const p=climb(a),q=climb(b),tilt=Math.atan2(p-q,b-a);
  put(joint-(a+b)/2,mid,(p+q)/2-.15/Math.cos(tilt),(b-a)/Math.cos(tilt),across,.3,0x93795b,boards,cube,0,tilt);
 }
 for(let x=471;x>bridge+2;x-=5){
  const top=climb(joint-x)-.3;put(x,mid,top-.18,.34,across-.3,.36,0x5b4938);
  for(const n of [deckN[0]+.7,mid,deckN[1]-.7]){const foot=coast(x,n)-.4;put(x,n,(top+foot)/2,.44,.44,top-foot,0x4a3e33,plain,drum)}
 }
 put(bridge+.2,mid,climb(joint-bridge)-1.45,1.1,across+1.6,2.28,0x8a8b84,stone);
 for(const {kind,line} of edges){
  if(kind==="rail"){
   const p=cut(line,2.4);
   p.forEach(([x,n],i)=>{const g=height(x,n);put(x,n,g+.5,.17,.17,1,0x5f4c38);put(x,n,g+1.03,.21,.21,.07,0xd9a32a);
    if(i){beam(p[i-1],p[i],.93,.13,.1,0x8a6f50);beam(p[i-1],p[i],.52,.07,.15,0x8a6f50);beam(p[i-1],p[i],.1,.2,.2,0x6b5849)}});
  }else if(kind==="wall"){
   const p=cut(line,2.1);p.forEach((q,i)=>{if(i){beam(p[i-1],q,.02,.36,1.3,0x8f8d84,stone,.12);beam(p[i-1],q,.71,.46,.1,0xaaa89d,plain,.14)}});
  }else{
   const p=cut(line,2);
   p.forEach(([x,n],i)=>{const g=height(x,n);put(x,n,g+.52,.1,.1,1.04,0xe9e6da);
    if(i){const [a,b]=p[i-1],len=Math.hypot(x-a,n-b),k=Math.round(len/.2);for(const h of [.3,.76])beam(p[i-1],p[i],h,.035,.07,0xe2dfd2);
     for(let j=1;j<k;j++){const u=a+(x-a)*j/k,v=b+(n-b)*j/k;put(u,v,height(u,v)+.5,.075,.022,.86,0xeeebe0,plain,cube,Math.atan2(n-b,x-a))}}});
  }
 }
 for(const {x,n} of lamps){
  const g=height(x,n);lamp(x,n,g+4.6,0xffcf94,16);put(x,n,g+2.2,.11,.11,4.4,0x24383c,plain,drum);put(x,n,g+.25,.24,.24,.5,0x24383c,plain,drum);
  put(x,n,g+4.6,.3,.3,.42,0xffe7ac);put(x,n,g+4.86,.46,.46,.08,0x24383c);put(x,n,g+4.96,.2,.2,.14,0x24383c);
 }
 for(const {x,n} of bollards){const g=height(x,n);put(x,n,g+.42,.18,.18,.84,0x2f4146,plain,drum);put(x,n,g+.87,.21,.21,.08,0xffc367,plain,drum)}
 {// The finger post, behind the bank wall on the bend.
  const [x,n]=post,g=height(x,n);put(x,n,g+1.6,.14,.14,3.2,0x5f4c38);put(x,n,g+3.24,.2,.2,.1,0xd9a32a);
  put(x+.04,n-.85,g+2.95,.07,1.56,.42,0x3b3128);put(x+.85,n-.04,g+2.5,1.56,.07,.42,0x3b3128);
  // And a board on the old slab, for whoever comes back to the boat.
  for(const k of [-.8,.8])put(478.03,-777.3+k,-3.9,.1,.1,1.85,0x5f4c38);put(478.02,-777.3,-3.07,.06,2.08,.43,0x3b3128);
  // One for the bay, behind the wall at its far end, where a driver pulling in is looking.
  {const [u,v]=halt,z=height(u,v);for(const k of [-.8,.8])put(u+k,v,z+.95,.1,.1,1.9,0x5f4c38);put(u,v,z+1.66,2.08,.06,.5,0x3b3128)}
 }
 {// The bench. Its back is to the hall and it looks down the street.
  const {x,n}=bench,g=height(x,n);
  for(const k of [-.14,0,.14])put(x,n+k+.05,g+.46,1.8,.12,.045,0x9a6b43);
  for(const h of [.68,.84])put(x,n-.24,g+h,1.8,.04,.12,0x9a6b43);
  for(const k of [-.78,.78]){put(x+k,n+.02,g+.22,.07,.44,.44,0x30403f);put(x+k,n-.21,g+.64,.06,.05,.6,0x30403f);put(x+k,n+.02,g+.66,.06,.44,.05,0x9a6b43)}
 }
 for(const t of trees){
  const g=height(t.x,t.n),k=.92+rand()*.22;
  put(t.x,t.n,g+1.8,.46,.46,3.8,0x5d4b3b,plain,trunk);
  for(let i=0;i<9;i++){const a=i*2.4+rand(),r=i<8?1.35+.5*rand():0,h=3.9+(i<8?(i%3)*.95:2.9),s=(2.5+rand()*.9)*k;
   put(t.x+r*Math.cos(a)*k,t.n+r*Math.sin(a)*k,g+h*k,s,s,s*.86,[0x5c8439,0x6d9645,0x4f7634][i%3],plain,leaf,rand()*6,rand())}
 }
 // Firs shut the family's hill out: over the roofs, behind the hall and along the shore north of the causeway.
 // The woods hide the hill, so they draw from their own numbers. Nothing else you move can move a tree.
 let ring=519;const grow=()=>((ring=Math.imul(ring,1664525)+1013904223>>>0)/4294967296);
 const wood=(x:number,n:number,h:number,cone=fir)=>{
  const g=x>=land.west&&x<=land.east&&n<=land.north&&n>=land.south?height(x,n):coast(x,n);if(g<sea+.6)return;
  put(x,n,g+h*.2,h*.06,h*.06,h*.5,0x584c3d,plain,trunk);
  const broad=cone===fir&&Math.floor(x*13+n*17)%3===0;
  for(let k=0;k<3;k++){
   const a=grow()*3,w=h*(broad?.49:.46-.09*k);
   put(x+(broad?Math.cos(a)*w*.22:0),n,g+h*(.43+k*.17),w,w,h*.56,
     (broad?[0x325c3c,0x497939,0x728b45]:[0x133f3a,0x1b5048,0x2b6451])[k],plain,broad?leaf:cone,a);
  }
 };
 for(let i=0;i<46;i++)wood(371+grow()*15,-792-i*2.5,11+grow()*6,far);
 for(let i=0;i<36;i++)wood(371+i*1.75+grow()*2,-761+grow()*20,12+grow()*6,far);
 for(let i=0;i<10;i++)wood(374+grow()*11,-788+i*1.5,11+grow()*5);
 for(let i=0;i<9;i++)wood(388+i*1.5+grow(),-786+grow()*12,10+grow()*4);
 for(let i=0;i<26;i++)wood(384+i*1.8+grow()*2,-772+grow()*7.5,11+grow()*6,far);
 for(let i=0;i<24;i++)wood(389+grow()*13,-789.5-grow()*11,6+grow()*6);
 for(let i=0;i<16;i++)wood(384+i*2.4+grow()*2,-903-grow()*14,9+grow()*7,far);
 // Placed by hand on the last sight lines the check found. Keep them after the drawn ones.
 for(const [x,n,h] of [[398,-744.6,14],[390,-741,14],[398.5,-778.4,13.5],[393.5,-775.5,14.5],[401.6,-776.8,14],[404.9,-777.4,13],[374.4,-762,15],[378.5,-762,15],[384.4,-770,15],[391.4,-762,14.5],
  // And seen from the pier.
  [429.5,-744,15],[428,-739.5,15],[413,-738,15],[386,-705,15],[386,-712.5,15],[433,-741,12],[424,-742,13],[418,-740.5,13],[409,-741,13],[390,-709,13]])wood(x,n,h,far);
 for(let i=0;i<34;i++){// Low growth along the walls and gardens.
  const garden=i<20,x=garden?389.5+rand()*2.2:412+rand()*8,n=garden?-803-i*2.6:-846-rand()*30,s=.8+rand()*1.1;
  if(!garden&&Math.hypot(x-circle.x,n-circle.n)<13.4+s*.5)continue;
  if(places.some(p=>Math.abs(x-p.x)<p.w/2+s*.5&&Math.abs(n-p.n)<p.d/2+s*.5))continue;
  put(x,n,height(x,n)+s*.3,s*1.2,s,s*.9,i%2?0x4c6b3a:0x5d7442,plain,shrub,rand()*6);
 }
 // Something in flower on the island, low enough to see the hall over.
 {const g=height(circle.x,circle.n);
  for(let i=0;i<17;i++){const a=i*2.4,r=.66*Math.sqrt(i),s=.5+rand()*.4,x=circle.x+r*Math.cos(a),n=circle.n+r*Math.sin(a);
   put(x,n,g+s*.22,s*1.3,s*1.3,s*.8,i%2?0x5d7442:0x4c6b3a,plain,shrub,a);
   for(let k=0;k<3;k++){const b=a+k*2.1,q=s*.36;put(x+q*Math.cos(b),n+q*Math.sin(b),g+s*.56,.11,.11,.11,[0x8f79c0,0xe3a3b4,0xf1e6c4][i%3],plain,cube,b,.6)}}
 }
 for(const p of places)house(p,put,cube,tent);
 const look=builtLook();
 for(const [shape,list] of batches){
  const own=shape.clone(),mesh=new T.InstancedMesh(own,look,list.length);
  own.setAttribute("kind",new T.InstancedBufferAttribute(Float32Array.from(list,p=>p[2]),1));
  list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))});mesh.receiveShadow=true;mesh.name="Malahat built";group.add(mesh);
 }
 group.add(words());
 let first=true;
 /** Once a frame. While she lies at Chester nothing here is drawn, but for the very first frame: that one gets the shaders ready with every pixel thrown away, so she casts off without a hitch. */
 return {group,draw(){
  const near=Math.min(1,surface.shift/25);group.visible=near>0||first;for(const m of group.children)m.frustumCulled=!first;first=false;veil.value=1-near;return near>0;
 }};
}
/** A unit gable: ridge along north, 1 wide, 1 long, 1 high. */
function gable(){
 const a=[-.5,0],b=[.5,0],c=[0,1],f=(p:number[],z:number)=>[p[0],p[1],z],s=.5,t=-.5;
 const p=[f(a,s),f(b,s),f(c,s),f(b,t),f(a,t),f(c,t),f(b,s),f(b,t),f(c,t),f(b,s),f(c,t),f(c,s),f(a,t),f(a,s),f(c,s),f(a,t),f(c,s),f(c,t)];
 const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p.flat(),3));g.computeVertexNormals();return g;
}
type Put=(x:number,n:number,z:number,w:number,d:number,h:number,color:number,kind?:Kind,geo?:T.BufferGeometry,angle?:number,tilt?:number)=>void;
const paints:Record<string,{wall:number;kind:Kind;roof:number;trim:number;door:number;eave:number}>={
 "Corner shop":{wall:0x8f5343,kind:brick,roof:0x4a5359,trim:0xece5d2,door:0x24564d,eave:4.9},
 "Terrace 1":{wall:0xa8604a,kind:brick,roof:0x525a5e,trim:0xece5d2,door:0x2c4c6b,eave:5.3},
 "Terrace 2":{wall:0xd9ccb2,kind:brick,roof:0x525a5e,trim:0xf4f0e4,door:0xa5402f,eave:5.3},
 "Terrace 3":{wall:0x8d5a48,kind:brick,roof:0x525a5e,trim:0xece5d2,door:0x46683f,eave:5.3},
 "Cottage 1":{wall:0xe3dfd0,kind:siding,roof:0x66504a,trim:0xffffff,door:0x2f6b60,eave:3},
 "Cottage 2":{wall:0xa9bfae,kind:siding,roof:0x4b555a,trim:0xf6f3e8,door:0x8c3b2e,eave:3.1},
 "Cottage 3":{wall:0xe2cd97,kind:siding,roof:0x5b4a45,trim:0xffffff,door:0x355b7a,eave:3},
 "Hall (stand-in)":{wall:0xe8e2d2,kind:siding,roof:0x3f4a50,trim:0xf8f5ea,door:0x6a3a2c,eave:4.7},
};
function house(p:typeof places[number],put:Put,cube:T.BufferGeometry,tent:T.BufferGeometry){
 const east=p.door==="east",F=east?p.w:p.d,G=east?p.d:p.w,g0=height(p.x+(east?p.w/2:0),p.n+(east?0:p.d/2)),{wall,kind,roof,trim,door,eave}=paints[p.id],base=east?0:Math.PI/2;
 // f runs out of the front door, g along the front.
 const part=(f:number,g:number,z:number,df:number,dg:number,h:number,color:number,k:Kind=plain,geo=cube,turn=0,tilt=0)=>put(east?p.x+f:p.x-g,east?p.n+g:p.n+f,g0+z,df,dg,h,color,k,geo,base+turn,tilt);
 // On a wall: 0 front, 1 and 3 the sides, 2 the back.
 const on=(side:number,a:number,z:number,w:number,h:number,out:number,thick:number,color:number,k:Kind=plain)=>{
  const o=(side%2?G:F)/2+out,s=side>1?-1:1;side%2?part(s*a,s*o,z,w,thick,h,color,k):part(s*o,s*a,z,thick,w,h,color,k)};
 const window=(side:number,a:number,z:number,w=1,h=1.35,bars=true)=>{
  on(side,a,z,w+.2,h+.2,.02,.09,trim);on(side,a,z,w,h,.05,.07,0x2b3d46,glass);on(side,a,z-h/2-.12,w+.34,.07,.09,.2,trim);
  if(bars){on(side,a,z,.05,h,.09,.03,trim);on(side,a,z+.06*h,w,.05,.09,.03,trim)}};
 const leaf=(side:number,a:number,w=.95,h=2.1)=>{
  on(side,a,h/2+.05,w+.26,h+.14,.03,.12,trim);on(side,a,h/2,w,h,.07,.08,door);
  for(const [u,v] of [[-.24,.3],[.24,.3],[-.24,.72],[.24,.72]])on(side,a+u*w,h*v,w*.32,h*.3,.115,.02,new T.Color(door).multiplyScalar(1.35).getHex());
  on(side,a+w*.38,1.02,.05,.05,.15,.06,0xc9a45a);on(side,a,.006,w+.5,.03,.32,.6,0xa5a294)};
 const cover=(along:"f"|"g",rise:number,over=.32,ends=.28)=>{
  const S=along==="g"?F:G,L=along==="g"?G:F,pitch=Math.atan2(rise,S/2),half=S/2+over,turn=along==="g"?0:Math.PI/2;
  part(0,0,eave-.01,S,L-.02,rise,wall,kind,tent,turn);
  for(const s of [-1,1]){
   const o=s*half/2,z=eave+rise-Math.tan(pitch)*half/2+.09/Math.cos(pitch);
   along==="g"?part(o,0,z,half/Math.cos(pitch)+.04,L+2*ends,.17,roof,slates,cube,0,-s*pitch):part(0,o,z,half/Math.cos(pitch)+.04,L+2*ends,.17,roof,slates,cube,turn,-s*pitch);
   const e=s*(half-.03),low=eave+rise-Math.tan(pitch)*half+.02;
   along==="g"?part(e,0,low,.1,L+2*ends,.16,trim):part(0,e,low,L+2*ends,.1,.16,trim);
  }
  part(0,0,eave+rise+.17,along==="g"?.24:L+2*ends,along==="g"?L+2*ends:.24,.1,0x3a4347);
 };
 part(0,0,(eave-.8)/2,F,G,eave+.8,wall,kind);part(0,0,.05,F+.1,G+.1,.5,0x8a877c,stone);
 const chimney=(f:number,g:number)=>{part(f,g,p.h+.25,.62,.9,1.7,0x86503f,brick);part(f,g,p.h+1.13,.74,1.02,.1,0xa39a88);for(const k of [-.22,.22])part(f,g+k,p.h+1.32,.2,.2,.3,0xa8573f)};
 if(p.kind==="shop"){
  cover("f",p.h-eave,.35,.3);leaf(0,0,1.05,2.2);
  for(const s of [-1,1]){window(0,s*2.25,1.55,2.5,1.9,false);for(const k of [-.42,.42])on(0,s*2.25+k,1.55,.05,1.9,.09,.03,trim);on(0,s*2.25,.36,2.7,.42,.03,.1,door);
   // What is in the window. No names and no prices.
   for(let i=0;i<5;i++)on(0,s*2.25+(i-2)*.44,.78+.1*(i%2),.24,.24+.16*(i%3),.082,.02,[0xc98f3f,0xb85a42,0x7d9a5a,0xe0cf9b,0x5a7f92][i])}
  on(0,0,2.92,7.4,.46,.06,.14,door);on(0,0,3.18,7.6,.08,.1,.24,trim);
  for(let i=0;i<14;i++)part(F/2+.42,(i-6.5)*.52,2.72,.92,.52,.05,i%2?0xf2ecdc:0x3f7a6c,plain,cube,0,-.34);
  for(const a of [-2,0,2])window(0,a,4.02,.95,1.15);
  window(0,0,5.95,.8,.8);for(const s of [1,3]){window(s,-1.6,1.7);window(s,1.6,4,.95,1.15);window(s,-1.6,4,.95,1.15)}
  chimney(-2.6,1.5);
 }else if(p.kind==="terrace"){
  cover("g",p.h-eave,.3,0);leaf(0,1.7);on(0,1.7,2.42,.95,.3,.06,.07,0x2b3d46,glass);
  window(0,-1,1.5,1.7,1.45);for(const a of [-1.45,1.45])window(0,a,4.05);
  on(0,0,2.78,6,.12,.03,.1,trim);on(0,1.7,2.66,1.4,.08,.24,.46,trim);chimney(0,-2.55);
  if(p.id.endsWith("3"))for(const a of [-1.8,1.8])window(3,a,4.05);
  // Window boxes, out of reach of a shoulder.
  on(0,-1,.62,1.6,.18,.17,.22,0x6a4a35);for(let i=0;i<6;i++)on(0,-1.6+i*.24,.77,.2,.16,.17,.2,[0xc4574b,0x5d7f42,0xe0b04a][i%3]);
 }else if(p.kind==="cottage"){
  const front=p.id.endsWith("2");cover(front?"f":"g",p.h-eave,.42,.34);leaf(0,front?-1.6:0);
  if(front){window(0,1.2,1.6,1.9,1.35);window(0,0,4.1,1,1.1)}else for(const a of [-2.2,2.2])window(0,a,1.55,1.25,1.35);
  // A porch on two posts.
  const a=front?-1.6:0;part(F/2+.72,a,2.55,1.5,2.2,.1,roof,slates,cube,0,-.16);for(const k of [-.95,.95])part(F/2+1.3,a+k,1.2,.1,.1,2.4,trim);
  for(const s of [1,3]){window(s,-1.5,1.55);window(s,1.5,1.55);if(!front)window(s,0,4.05,.9,1)}
  chimney(-1.2,front?1.2:-2.4);
 }else{
  cover("f",p.h-eave,.45,.4);
  // Hall (stand-in): one door, three plain windows a side, no tower. Made up. Not a copy of any building.
  leaf(0,0,1.9,2.6);on(0,0,1.3,.05,2.6,.12,.03,trim);on(0,0,2.98,2.5,.1,.5,1,trim);
  for(const s of [-1,1])for(let i=0;i<2;i++)on(0,s*1.12,2.72-.16*i,.09,.1,.3+.12*i,.5-.2*i,trim);
  for(const s of [1,3])for(const a of [-6.4,0,6.4]){window(s,a,2.35,1.25,2.1)}
  on(0,0,.42,12,.1,.04,.1,trim);for(const s of [-1,1])on(0,s*5.92,2.4,.18,4.7,.02,.12,trim);
 }
}
/** Every word on this shore, painted on the thing it is about. One small sheet, one draw. */
function words(){
 const el=document.createElement("canvas");el.width=1024;el.height=512;
 const c=el.getContext("2d")!,xyz:number[]=[],uv:number[]=[],idx:number[]=[];
 const board=(text:string,u:number,v:number,w:number,h:number,back:string,ink:string,font:string)=>{
  c.fillStyle=back;c.fillRect(u,v,w,h);c.strokeStyle=c.fillStyle=ink;c.lineWidth=4;c.strokeRect(u+7,v+7,w-14,h-14);c.font=font;c.textAlign="center";c.textBaseline="middle";c.fillText(text,u+w/2,v+h/2+3,w-36);
  return [u/1024,v/512,(u+w)/1024,(v+h)/512];
 };
 /** A sheet of paint w by h facing the way out, in radians from east. */
 function plate(b:number[],x:number,n:number,z:number,w:number,h:number,out:number){
  const k=xyz.length/3,s=-Math.sin(out),t=Math.cos(out);
  for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){xyz.push(x+s*i*w/2,z+j*h/2,-(n+t*i*w/2));uv.push(i<0?b[0]:b[2],1-(j<0?b[3]:b[1]))}
  idx.push(k,k+1,k+2,k,k+2,k+3);
 }
 const green="#24483d",cream="#f5efdc",serif=" Georgia,serif";
 const hall=board("HALL",0,0,640,160,green,cream,"bold 112px"+serif),ferry=board("FERRY  →",0,170,400,96,cream,green,"bold 60px"+serif),toHall=board("←  HALL",410,170,400,96,cream,green,"bold 60px"+serif);
 const boat=board("The boat’s waiting",0,276,640,112,green,cream,"bold 62px"+serif),sit=board("Sit a while",0,398,400,72,"#c9a45a","#2e2412","italic 44px"+serif),knock=board("Knock",410,398,220,96,"#c9a45a","#2e2412","bold 52px"+serif);
 const stop=board("Stop here to get out",650,276,364,80,green,cream,"bold 35px"+serif),[a,b]=halt;plate(stop,a,b+.06,height(a,b)+1.66,1.98,.42,Math.PI/2);
 const h=places.find(p=>p.kind==="hall")!,g=height(h.x,h.n+h.d/2);
 plate(hall,h.x,h.n+h.d/2+.14,g+5.15,3.6,.9,Math.PI/2);plate(knock,h.x-.62,h.n+h.d/2+.17,g+1.42,.3,.13,Math.PI/2);
 plate(sit,bench.x,bench.n-.215,height(bench.x,bench.n)+.84,.52,.094,Math.PI/2);
 // The finger post stands behind the bank wall on the bend. Each arm is read by whoever is coming the other way.
 const [x,n]=post,z=height(x,n);
 plate(toHall,x+.09,n-.85,z+2.95,1.5,.36,0);plate(ferry,x+.85,n-.09,z+2.5,1.5,.36,-Math.PI/2);
 plate(boat,477.96,-777.3,-4.82+1.75,2.0,.35,Math.PI);
 const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
 const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map}));mesh.name="Malahat words";return mesh;
}
