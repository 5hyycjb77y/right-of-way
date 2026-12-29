// Draws the hills, the stream, the trail, the gate and the lookout.
import * as T from "three";
import {west,south,step,nx,ny,land,height,stream,trail,gate,end,wet,headwaters,toStream,toTrail,cut} from "./headwaters";
import {hillPlants} from "./headwaters-trees";
import {lightWoods,species} from "./tree-solids";
export function mountHeadwaters(scene:T.Scene,lowDetail=false){
 if(!headwaters())return;
 const root=new T.Group();root.name="Headwaters";scene.add(root);
 // Hills. Squares the stream or the trail passes through are cut finer, and their outer edges still match the big ones.
 const xyz:number[]=[],rgb:number[]=[],idx:number[]=[],tint=new T.Color(),low=new T.Color(0x93a578),wood=new T.Color(0x567246),rock=new T.Color(0x8b8b78),gravel=new T.Color(0x9b8c70),damp=new T.Color(0x6d6a4c);
 const point=(x:number,y:number,z:number)=>{
  const s=toStream(x,y).d,slope=Math.hypot(land(x+6,y)-land(x-6,y),land(x,y+6)-land(x,y-6))/12;
  const n=.5+.5*Math.sin(x*.071+Math.sin(y*.053)*2)*Math.cos(y*.067);
  tint.copy(low).lerp(wood,Math.min(1,Math.max(0,z/9))*(.72+.28*n)).lerp(rock,Math.min(.7,Math.max(0,slope-.34)*2.2)).multiplyScalar(.93+.13*n);
  if(s<7)tint.lerp(s<wet+.7?gravel:damp,Math.min(1,(7-s)/3));
  xyz.push(x,z,-y);rgb.push(tint.r,tint.g,tint.b);
  return xyz.length/3-1;
 };
 const seen=new Map<string,number>(),at=(x:number,y:number)=>{const k=x+","+y;let i=seen.get(k);if(i===undefined)seen.set(k,i=point(x,y,height(x,y)));return i};
 for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const x=west+i*step,y=south+j*step,c=step/2,fine=toStream(x+c,y+c).d<cut+9||toTrail(x+c,y+c).d<cut?12:1,q=step/fine;
  for(let b=0;b<fine;b++)for(let a=0;a<fine;a++){
   const A=at(x+a*q,y+b*q),B=at(x+a*q+q,y+b*q),C=at(x+a*q,y+b*q+q),D=at(x+a*q+q,y+b*q+q);
   idx.push(A,B,C,B,D,C);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));g.setIndex(idx);g.computeVertexNormals();
 const hills=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}));hills.name="Headwaters ground";hills.receiveShadow=true;root.add(hills);
 // A ribbon along a line, draped or level across.
 function ribbon(line:number[][],half:number,lift:number,level:boolean,mat:T.Material,name:string){
  const p:number[]=[],uv:number[]=[],t:number[]=[],sub=level?1:4;let run=0;
  const pts=line.flatMap((a,i)=>i===line.length-1?[a]:Array.from({length:sub},(_,k)=>a.map((v,m)=>v+(line[i+1][m]-v)*k/sub)));
  pts.forEach(([x,y,z],i)=>{
   const [a,b]=pts[Math.max(0,i-(level?1:4))],[c,d]=pts[Math.min(pts.length-1,i+(level?1:4))],L=Math.hypot(c-a,d-b);if(i)run+=Math.hypot(x-pts[i-1][0],y-pts[i-1][1]);
   for(const s of [-1,-.33,.33,1]){const X=x+s*half*(d-b)/L,Y=y-s*half*(c-a)/L;p.push(X,(level?z:height(X,Math.max(Y,south)))+lift,-Y);uv.push(s,run)}
   if(i)for(let k=0;k<3;k++){const q=4*i+k,r=q-4;t.push(r,r+1,q,q,r+1,q+1)}
  });
  const r=new T.BufferGeometry();r.setAttribute("position",new T.Float32BufferAttribute(p,3));r.setAttribute("uv",new T.Float32BufferAttribute(uv,2));r.setIndex(t);r.computeVertexNormals();
  const m=new T.Mesh(r,mat);m.name=name;m.receiveShadow=true;root.add(m);return m;
 }
 {
  const path=new T.MeshLambertMaterial({color:0xc6b48e,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  ribbon([[gate.x,470,0],...trail.slice(1)],1.45,.02,false,path,"Headwaters trail");
 }
 const discharge={value:0},clock={value:0},still=typeof matchMedia!=="undefined"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
 const water=new T.MeshLambertMaterial({color:0x4b8f93,transparent:true,opacity:.86,side:T.DoubleSide,depthWrite:false});
 water.onBeforeCompile=s=>{
  s.uniforms.discharge=discharge;s.uniforms.t=clock;s.vertexShader="varying vec2 run;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n run=uv;");
  s.fragmentShader="uniform float t,discharge;varying vec2 run;\n"+s.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
   float a=sin(run.x*7.+sin(run.y*1.9+t*2.1)*1.3),b=sin(run.y*5.3+t*4.2+run.x*3.);
   diffuseColor.rgb+=smoothstep(.55,1.,a*b)*.34*vec3(.8,.95,1.);
   // The gauge measures flow at the fence only. Colour the outlet riffles,
   // leaving unsurveyed upstream water levels and the banks unchanged.
   float surge=discharge*(1.-smoothstep(4.,90.,run.y));
   float foam=sin(3.8*run.y+4.5*t+3.*sin(6.*run.x+run.y*.28));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.18,.10),.68*surge);
   diffuseColor.rgb+=surge*smoothstep(.56,.99,foam+.28*a)*.58;
   diffuseColor.rgb*=.86+.22*abs(run.x);`);
 };
 water.defines={USE_UV:""};
 const flow=ribbon(stream,wet-.25,.1,true,water,"Headwaters stream");flow.onBeforeRender=()=>{
  const gauge=scene.userData.hillOutlet;
  if(!still)clock.value=gauge?gauge.tick/60:performance.now()*.001;
  discharge.value=Math.min(1,(gauge?.rate??0)/1e9);
 };
 // Timber: the gate, the lookout deck rail and two benches.
 const parts:[number,number,number,number,number,number,number,number][]=[],box=(x:number,y:number,z:number,w:number,d:number,h:number,c:number,a=0)=>{parts.push([x,y,z,w,d,h,c,a])};
 for(const s of [-1,1]){box(gate.x+s*2.55,470,1.5,.28,.28,3,0x6b4a2f);box(gate.x+s*2.55,470,.12,.6,.6,.24,0x9a958a)}
 box(gate.x,470,3.05,6.1,.3,.3,0x6b4a2f);
 const [ex,ey]=end,[bx,by]=trail[trail.length-4],a=Math.atan2(ey-by,ex-bx);
 for(const k of [-1,1]){const q=a+k*1.35,X=ex+3.1*Math.cos(q),Y=ey+3.1*Math.sin(q);{box(X,Y,height(X,Y)+.46,.45,1.8,.08,0x8d6239,q);box(X,Y,height(X,Y)+.2,.3,1.3,.42,0x54585a,q)}}
 const cube=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length),m=new T.Matrix4(),e=new T.Euler();
 parts.forEach(([x,y,z,w,d,h,c,q],i)=>{cube.setMatrixAt(i,m.makeRotationFromEuler(e.set(0,q,0)).scale(new T.Vector3(w,h,d)).setPosition(x,z,-y));cube.setColorAt(i,tint.set(c))});
 cube.name="Headwaters timber";cube.castShadow=cube.receiveShadow=true;cube.frustumCulled=false;root.add(cube);
 if(typeof document!=="undefined"){
  const sign=(text:string,small:string,x:number,y:number,z:number,w:number,h:number,q:number)=>{
   const c=document.createElement("canvas");c.width=1024;c.height=Math.round(1024*h/w);const p=c.getContext("2d")!;
   p.fillStyle="#213f35";p.fillRect(0,0,c.width,c.height);p.fillStyle="#fff7dd";p.textAlign="center";p.textBaseline="middle";
   p.font="700 "+Math.round(c.height*.4)+"px system-ui";p.fillText(text,512,c.height*.38,940);p.font="500 "+Math.round(c.height*.2)+"px system-ui";p.fillText(small,512,c.height*.76,940);
   const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
   const f=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t}));f.position.set(x,z,-y);f.rotation.y=q;root.add(f);
  };
  const long=Math.round(trail.length*.6)*10;
  sign("The Headwaters","Trail to the lookout, "+long+" m. Step-free.",gate.x,469.8,2.5,4.4,.75,0);
  sign("The streets","The creek runs from here to the sea",gate.x,470.2,2.5,4.4,.75,Math.PI);
 }
 // Keep the same collision map on every device. Where mountWoods omits a
 // collidable tree, keep its crown close up and put a stem under it.
 const sparse=lowDetail||lightWoods,drawn=new Set(hillPlants(sparse));
 const tall=hillPlants().filter(p=>species[p.model].kind==="trunk"),cone=new T.InstancedMesh(new T.ConeGeometry(.5,1,6).translate(0,.5,0),new T.MeshLambertMaterial(),tall.length);
 const cutoff=new Float32Array(tall.length),missing=tall.filter(p=>!drawn.has(p));
 const stem=(h:number)=>Math.min(3.5,h*.32);
 if(missing.length){
  const trunks=new T.InstancedMesh(new T.CylinderGeometry(.8,1,1,6,1,true),new T.MeshLambertMaterial({color:0x654630}),missing.length);
  missing.forEach((p,i)=>{
   const {height,radius}=species[p.model],h=stem(height)+.3;
   trunks.setMatrixAt(i,m.makeScale(radius,h,radius).setPosition(p.x,p.bottom+h/2-.15,-p.y));
  });
  trunks.name="Headwaters proxy trunks";root.add(trunks);
 }
 cone.geometry.setAttribute("treeCutoff",new T.InstancedBufferAttribute(cutoff,1));
 cone.material.onBeforeCompile=s=>{s.vertexShader="attribute float treeCutoff;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n if(distance(cameraPosition,(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz)<treeCutoff)transformed*=0.;")};
 tall.forEach((p,i)=>{
  const h=species[p.model].height,base=drawn.has(p)?0:stem(h);
  // The atlas batch stops at 190 or 345 m. Overlap it by five metres.
  cutoff[i]=base?0:sparse?185:340;
  cone.setMatrixAt(i,m.makeScale(h*.5,h-base,h*.5).setPosition(p.x,p.bottom+base,-p.y));
  cone.setColorAt(i,tint.set([0x35553a,0x2f4d3f,0x456140][i%3]));
 });
 cone.name="Headwaters far trees";cone.frustumCulled=false;root.add(cone);
 root.userData.triangles=idx.length/3;return root;
}
