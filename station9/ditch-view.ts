// SPDX-License-Identifier: Apache-2.0
import * as T from "three";
import {dress,ink} from "./ground-look";
import {X} from "./creek-grade";
import {survey,smooth,type Ditch} from "./ditch-grade";
import {wetPaths} from "./wet-paths";
import {retainedGrade} from "./retained-grade";
import type {Retention} from "./ditch-retention";
import {evening} from "./hour";

// Heights in the grain tile are optical relief only. The same world-space
// sample controls visible gravel and how far water covers a stone.
const relief=`
 vec2 pebbleUV(vec3 p){
  vec2 uv=p.xz/2.15;
  vec3 eye=normalize(cameraPosition-p);
  float h=texture2D(grain,uv).b;
  return uv+.004*eye.xz*(h-.35)*(1.-smoothstep(5.,19.,distance(cameraPosition,p)));
 }
`;
function soil(stage:{value:number}){
 const material=dress(new T.MeshLambertMaterial({side:T.DoubleSide}),"North Road alluvium",[
  "attribute vec4 sectionData; attribute float stain; varying float vStain; varying vec3 vBank;varying vec4 vSection;\n",
  "vBank=position; vSection=sectionData;vStain=stain;"
 ],["varying vec3 vBank;varying vec4 vSection; varying float vStain;uniform float ditchStage;\n"+relief,`
   vec2 uv=pebbleUV(vBank);
   vec3 rock=texture2D(grain,uv).rgb;
   vec3 loam=texture2D(grain,vBank.zx/7.4).rgb;
   float cover=smoothstep(.51,.93,vSection.y+.27*(loam.g-.5)+.15*(rock.r-.5));
   float stones=smoothstep(.12,.65,rock.b+.22*(loam.g-.5)-.16*cover);
   float contact=texture2D(grain,uv+vec2(-.005,.004)).b*(1.-stones);
   vec3 earth=mix(${ink(0x867057)},${ink(0xb39a70)},loam.g)*(.62+.69*rock.r);
   vec3 gravel=mix(${ink(0x756d5f)},${ink(0xdbcca8)},loam.r)*(.7+.48*rock.r);
   vec3 turf=mix(${ink(0x67753e)},${ink(0x9caa67)},loam.g)*(.68+.56*rock.r);
   float waterline=ditchStage*abs(vSection.w)-vSection.x-.008*rock.b+.005*(loam.r-.5);
   float damp=smoothstep(-.028,.003,waterline)*smoothstep(0.,.012,ditchStage);
   damp=max(damp,smoothstep(.07,.74,vStain+.23*(rock.r-.5)+.28*(loam.g-.5))*step(.01,vStain));
   vec3 bed=mix(mix(earth,gravel,stones),turf,cover);
   bed*=1.-.31*contact;
   bed*=mix(vec3(1.),vec3(.44,.51,.55),damp);
   vec3 verge=vSection.w<0.? ${ink(0x96a982)}*(.66+.36*rock.r+.32*loam.g):${ink(0x81915e)};
   float fringe=smoothstep(.12,.91,vSection.z+.4*(loam.g-.5)+.18*(rock.r-.5));
   diffuseColor.rgb=mix(verge,bed,vSection.w<0.?vSection.z:fringe);
   if(vSection.w>=0.){
    float edge=abs(abs(vBank.z+10.)-5.);
    float fines=1.-smoothstep(.04,.45,edge+.25*(loam.g-.5)+.11*(rock.r-.5));
    diffuseColor.rgb=mix(diffuseColor.rgb,gravel*(.76+.28*rock.g),fines*.88);
   }
  `]);
 const setup=material.onBeforeCompile;
 material.onBeforeCompile=(shader,renderer)=>{setup.call(material,shader,renderer);shader.uniforms.ditchStage=stage};
 return material;
}

function waterMaterial(time:{value:number}){
 const m=dress(new T.MeshLambertMaterial({transparent:true,depthWrite:false,side:T.DoubleSide}),"North Road shallows",[
  "attribute float head; varying float vHead; varying vec3 vPool;\n",
  "vPool=position;vHead=head;"
 ],["varying float vHead;varying vec3 vPool;uniform float ditchTime,dusk;\n"+relief,`
  vec2 uv=pebbleUV(vPool);
  vec3 fine=texture2D(grain,uv).rgb;
  float h=vHead-.008*fine.b;
  if(h<=0.)discard;
  float nearView=1.-smoothstep(15.,60.,distance(cameraPosition,vPool));
  vec2 p=vPool.xz;
  vec2 eddy=texture2D(grain,p/15.+.008*ditchTime).gr-.5;
  vec2 drift=p+vec2(.39,.16)*eddy;
  float ripple=texture2D(grain,drift*vec2(.32,.68)+vec2(.042,-.014)*ditchTime).g;
  vec2 crossWave=mat2(.84,.54,-.54,.84)*p;
  float small=texture2D(grain,crossWave*vec2(.67,1.72)-vec2(.02,.054)*ditchTime).r;
  float glint=texture2D(grain,drift*vec2(.57,2.6)+.08*ripple-vec2(0.,.053)*ditchTime).g*small;
  float fresnel=pow(1.-abs(normalize(cameraPosition-vPool).y),3.);
  float deep=smoothstep(0.,.084,h);
  float sky=clamp(.13+.46*fresnel+.19*ripple+.16*glint+.24*eddy.x,0.,.9);
  vec3 pool=mix(vec3(.087,.16,.123),vec3(.013,.080,.082),deep);
  vec3 light=mix(vec3(.43,.62,.71),vec3(.14,.22,.32),dusk);
  diffuseColor.rgb=mix(pool,light,sky*sky)+nearView*.16*smoothstep(.58,.87,glint);
  diffuseColor.a=smoothstep(0.,.010,h)*(.34+.43*deep+.19*fresnel);
 `]);
 const setup=m.onBeforeCompile;
 m.onBeforeCompile=(shader,renderer)=>{
  setup.call(m,shader,renderer);shader.uniforms.ditchTime=time;shader.uniforms.dusk=evening;
 };
 m.forceSinglePass=true;
 return m;
}

// A second, sparse sheet only where Civil found storage. Per-face vertices
// keep adjacent pools at their own elevations. Gravel affects reflections,
// never the boundary of a puddle shallower than a stone.
function standing(root:T.Group,g:ReturnType<typeof retainedGrade>,xyz:number[],time:{value:number},stain:T.BufferAttribute,ref:number[],rate:number[],stage:{value:number}){
 const geom=new T.BufferGeometry();
 const pos=new T.Float32BufferAttribute(g.index.flatMap(i=>[xyz[3*i],0,xyz[3*i+2]]),3);
 const depth=new T.Float32BufferAttribute(new Float32Array(g.index.length),1);
 geom.setAttribute("position",pos);geom.setAttribute("poolDepth",depth);
 geom.setAttribute("runoff",new T.Float32BufferAttribute(g.index.flatMap(i=>[ref[i],rate[i]]),2));
 const mat=new T.ShaderMaterial({uniforms:{clock:time,dusk:evening,stage},side:T.DoubleSide,
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  vertexShader:`
   attribute float poolDepth;attribute vec2 runoff;uniform float stage;
   varying float h,cover; varying vec3 world;
   void main(){h=poolDepth;world=position;cover=runoff.x+stage*runoff.y-position.y;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,fragmentShader:`
   varying float h,cover; varying vec3 world; uniform float clock,dusk,stage;
   void main(){
    if(h<=0.||(stage>.0001&&cover>0.))discard;
    vec2 p=world.xz;
    vec3 eye=normalize(cameraPosition-world);
    float grazing=pow(1.-abs(eye.y),2.);
    float wave=sin(p.x*13.+sin(p.y*17.)+.45*clock)*sin(p.y*39.-.36*clock);
    float cloud=.5+.5*sin(p.x*2.6+p.y*3.7+sin(p.y*5.)+.15*wave);
    float sheen=smoothstep(.00002,.0012,h+.00017*wave);
    vec3 sky=mix(vec3(.47,.66,.76),vec3(.042,.075,.12),dusk);
    float glint=smoothstep(.84,.98,wave);
    vec3 blue=mix(vec3(.018,.047,.04),sky,.12+.39*grazing+.29*cloud+.09*wave);
    gl_FragColor=vec4(blue+sky*.34*glint,.11+sheen*(.44+.25*grazing+.13*glint));
    #include <colorspace_fragment>
   }
  `});
 mat.forceSinglePass=true;
 const mesh=new T.Mesh(geom,mat);mesh.name=root.name+" retained water";
 mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=-1;root.add(mesh);
 return ()=>{
  if(g.refresh((j,h,head)=>{pos.setY(j,h);depth.setX(j,head)})){
   for(const i of g.index)stain.setX(i,g.damp[i]);
   pos.needsUpdate=depth.needsUpdate=stain.needsUpdate=true;
  }
  mesh.visible=g.total()>0;
 };
}

export function mountDitch(parent:T.Object3D,d:Ditch,store?:Retention["banks"][number]){
 const {points,faces,floor,datum}=survey(d),stage={value:0},time={value:0};
 const {west,east,north,half,endOffset}=d;
 const root=new T.Group();root.name=d.id+" grade";parent.add(root);
 const bed=new T.BufferGeometry(),sheet=new T.BufferGeometry();
 const section:number[]=[],xyz:number[]=[],ref:number[]=[],rate:number[]=[];
 for(const {easting:x,northing:n} of points){
  const z=floor(x,n),r=Math.abs(x-X),a=Math.abs(n-north),edge=Math.min(x-west,east-x);
  // Below the creek lip a short thinning film follows the existing slope.
  // Outside the containment ridge the surrounding lawn is not a second pool.
  const toe=endOffset?smooth(7.4,8,r)*(.10+.90*smooth(8,11.5,r)):1;
  const base=endOffset&&r<8?z-.035*a:datum(x);
  const within=endOffset?r<=endOffset:a<=1.875&&edge>=.7;
  const cover=endOffset?Math.max(a/half,1-smooth(0,5,endOffset-r)):Math.max(a/2.65,1-smooth(0,5,east-x));
  const blend=endOffset?smooth(0,1.3,endOffset-r)*smooth(0,.46,half-a):smooth(0,1.65,edge)*smooth(0,1.55,half-a);
  xyz.push(x,z,-n);ref.push(base);rate.push(within?toe:0);
  section.push(within?z-base:1,cover,blend,endOffset?toe:-1);
 }
 const index=faces.flatMap(f=>[f.a,f.b,f.c]);
 const kept=store&&retainedGrade(d,store,xyz,faces);
 const stain=new T.Float32BufferAttribute(new Float32Array(points.length),1);
 bed.setAttribute("stain",stain);
 const pools=kept&&standing(root,kept,xyz,time,stain,ref,rate,stage);
 bed.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
 bed.setAttribute("sectionData",new T.Float32BufferAttribute(section,4));
 bed.setIndex(index);bed.computeVertexNormals();
 const bank=new T.Mesh(bed,soil(stage));bank.name=d.id+" gravel";bank.receiveShadow=true;root.add(bank);
 const position=new T.Float32BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage);
 const head=new T.Float32BufferAttribute(new Float32Array(points.length),1).setUsage(T.DynamicDrawUsage);
 sheet.setAttribute("position",position);sheet.setAttribute("head",head);
 sheet.setAttribute("normal",bed.getAttribute("normal"));
 sheet.setIndex(index);sheet.computeBoundingSphere();sheet.boundingSphere!.radius+=.14;
 const water=new T.Mesh(sheet,waterMaterial(time));
 water.name=d.id;water.visible=false;water.receiveShadow=true;root.add(water);
 dressBanks(root,d,floor);
 const still=typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
 // The creek-side cross section is 8 m from the channel centre. A path
 // to it is measurable on this TIN. Passage through a pipe is a separate question.
 let paths:ReturnType<typeof wetPaths>|undefined;
 let heads:Float64Array|undefined;
 function inspect(trial?:number){
  if(!endOffset)throw Error("No creek section on this reach");
  if(!paths){
   const ports:number[]=[];
   points.forEach((p,i)=>{if(Math.abs(Math.abs(p.easting-X)-8)<1e-7)ports.push(i)});
   if(!ports.length)throw Error("No creek section samples");
   paths=wetPaths(points.length,faces,ports);heads=new Float64Array(points.length);
  }
  const level=trial??stage.value,values=heads!;
  for(let i=0;i<points.length;i++){
   const moving=level>.0001?clearance(i,level):-.04;
   values[i]=trial===undefined&&kept?Math.max(moving,kept.mask[i]):moving;
  }
  return {level,points,faces,values,held:trial===undefined?kept?.total()??0:0,...paths(values)};
 }
 function clearance(i:number,level:number){
  return rate[i]?ref[i]+level*rate[i]-xyz[i*3+1]:-.04;
 }
 function update(depth:number,tick:number){
  time.value=still?0:tick/60;
  const level=Math.min(endOffset?.105:.069,depth);
  pools?.();
  if(level===stage.value)return;
  stage.value=level;water.visible=level>.0001;
  if(!water.visible)return;
  for(let i=0;i<points.length;i++){
   const z=ref[i]+level*(endOffset?rate[i]:1);
   position.setY(i,z);
   head.setX(i,clearance(i,level));
  }
  position.needsUpdate=head.needsUpdate=true;
 }
 return {water,bank,update,root,inspect};
}

// Overflow has an occupied footprint, not a depth grid. Feather inwards
// only. The existing closure and tail-volume rules own visibility and extent.
export function spillSheet(root:T.Object3D,p:{x:number;y:number;w:number;d:number},height:number){
 const material=dress(new T.MeshLambertMaterial({transparent:true,depthWrite:false}),"North Road overflow",[
  "varying vec2 vEdge,vSpill;\n",
  "vEdge=position.xy*2.;vSpill=(modelMatrix*vec4(position,1.)).xz;"
 ],["varying vec2 vEdge,vSpill;\n",`
  vec3 noise=texture2D(grain,vSpill/4.6).rgb;
  vec2 a=abs(vEdge);
  float edge=1.-length(a*a)+.18*(noise.g-.53);
  if(edge<=0.)discard;
  float rim=smoothstep(.0,.44,edge);
  float glitter=texture2D(grain,vSpill*vec2(.29,1.27)+.14*noise.g).r;
  diffuseColor.rgb=mix(vec3(.073,.133,.133),vec3(.31,.51,.58),.42*noise.g+.41*glitter);
  diffuseColor.a=rim*(.56+.21*noise.r);
 `]);
 const g=new T.PlaneGeometry(1,1);
 const sheet=new T.Mesh(g,material);
 sheet.rotation.x=-Math.PI/2;sheet.scale.set(p.w,p.d,1);
 sheet.position.set(p.x,height,-p.y);sheet.visible=false;sheet.receiveShadow=true;
 root.add(sheet);return sheet;
}

// One batch of low bank details. Plant roots, ironwork and stone skirts
// sample the very same civil surface. No collision solids or new supports.
function dressBanks(root:T.Group,d:Ditch,floor:(x:number,n:number)=>number){
 const {west,east,north,endOffset}=d;
 const verts:number[]=[],colors:number[]=[],index:number[]=[];
 let seed=1537+Math.round(west*100)+north;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function point(x:number,n:number,h:number,ink:number,value:number){
  const c=new T.Color(ink).multiplyScalar(value);
  colors.push(c.r,c.g,c.b);verts.push(x,h,-n);return verts.length/3-1;
 }
 const quad=(a:number,b:number,c:number,e:number)=>index.push(a,b,c,c,b,e);
 if(!endOffset)for(let j=0;j<13;j++){
  const x=west+.08+j*.105;
  const bar=(x:number,n:number)=>point(x,n,.076,0x47545b,j%2?.68:1);
  quad(bar(x,-1.76),bar(x+.067,-1.76),bar(x,1.76),bar(x+.067,1.76));
 }
 for(let i=0;i<(east-west)*5;i++){
  const x=west+1.6+rand()*(east-west-3.2),r=Math.abs(x-X);
  if(endOffset&&r>endOffset-.75||!endOffset&&x<25&&x>18)continue;
  const s=rand()<.5?-1:1;
  if(i%3){
   const n=north+s*(1.43+rand()*1.27),h=floor(x,n),size=.045+.15*rand();
   const straw=rand()<.22?0xc8a568:rand()<.55?0x899043:0x617239;
   for(let k=0;k<10;k++){
    const a=rand()*6.283,u=Math.cos(a),v=Math.sin(a),t=.04+rand()*.12;
    const e=x+u*t,y=n+v*t,w=.012+rand()*.012;
    const p=point(e-v*w,y+u*w,h-.013,straw,.45);
    point(e+v*w,y-u*w,h-.013,straw,.54);
    point(e+.45*size*u,y+.45*size*v,h+size*(.41+rand()),straw,1.5);
    index.push(p,p+1,p+2);
   }
  }else{
   const n=north+s*(.24+rand()*1.78),h=floor(x,n),size=.043+.095*rand();
   const ink=rand()<.6?0x948674:0x706961;
   const peak=point(x,n,h+size*.55,ink,1.37);
   for(let k=0;k<6;k++){
    const a=k*Math.PI/3,u=Math.cos(a)*size,v=Math.sin(a)*size*.78;
    point(x+.77*u,n+.77*v,h+size*(.16+rand()*.18),ink,.79+rand()*.31);
    point(x+u,n+v,h-.015,ink,.34);
   }
   for(let k=0;k<6;k++){
    const a=peak+1+k*2,b=peak+1+(k+1)%6*2;
    index.push(peak,a,b);quad(a,a+1,b,b+1);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute("position",new T.Float32BufferAttribute(verts,3));
 g.setAttribute("color",new T.Float32BufferAttribute(colors,3));g.setIndex(index);g.computeVertexNormals();
 const m=new T.Mesh(g,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
 m.name=d.id+" sedge and cobbles";m.receiveShadow=true;root.add(m);
}
