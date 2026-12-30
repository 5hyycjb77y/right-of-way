// The render mesh samples the same cross sections as the routing grid.
// World coordinates are east, north, metres up. Three uses Y up.
import * as T from "three";
import {bridge,edges,spans,X,boards,mouth,roads,radius,grade,invert,crown,channel} from "./creek-grade";
import {stones,salmon} from "./creek-life";
import {approaches} from "./ditch-grade";
import {carriageway} from "./north-ground";
import {mountDitch,spillSheet} from "./ditch-view";
import {retention} from "./ditch-retention";
import {plantEnabled} from "./plant";
import {mountRoofDrain} from "./roof-view";
import {culvertWake,mountCulvert} from "./culvert-view";
export const cutWidth=36;
export {creekEnabled} from "./creek-grade";
type P=[number,number,number];
const span=[470,...roads,mouth],w=cutWidth;
const section=[-w,-34,-8,-7.4,-6,-4,-2,0,2,4,6,7.4,8,34,w];
// Split at each portal, lip, control structure and end of the tidal shelf.
const runs=span.slice(1).map((n,i)=>{
 const a=i?span[i]-radius(span[i]):470,b=n===mouth?n:n+radius(n);
 const rows=new Set([a,b]);
 for(let y=a;y>b;y--)rows.add(y);
 for(const y of [boards,boards-.04,-299.96,-390.04])if(y<a&&y>b)rows.add(y);
 return Array.from(rows).sort((l,r)=>r-l);
});
function profile(y:number){
 const {centre:c,width:r}=channel(y);
 return [-w,-34,-8,-7.4,-6,-5,-4,(-4+c-r)/2,c-r,c-.72*r,c-.4*r,c,c+.4*r,c+.72*r,c+r,(4+c+r)/2,4,5,6,7.4,8,34,w];
}
function solid(){
 const xyz:number[]=[],rgb:number[]=[],tri:number[]=[];
 function quad(a:P,b:P,c:P,d:P,tint:number){
  const i=xyz.length/3,col=new T.Color(tint);
  for(const [x,y,z] of [a,b,c,d]){xyz.push(X+x,z,-y);rgb.push(col.r,col.g,col.b)}
  tri.push(i,i+1,i+2,i+2,i+1,i+3);
 }
 function mesh(name:string){
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  g.setIndex(tri);g.computeVertexNormals();
  const m=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  m.name=name;m.receiveShadow=true;return m;
 }
 return {quad,mesh};
}
function bank(x:number,y:number):P{return [x,y,Math.abs(x)===w?-.01:grade(X+x,y)]}
// Deterministic world-space noise. Interpolation keeps larger patches soft.
const noiseGLSL=`
 float hashBed(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 float field(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hashBed(i),hashBed(i+vec2(1,0)),f.x),
             mix(hashBed(i+vec2(0,1)),hashBed(i+1.),f.x),f.y);
 }`;
export function ground(crossing=false){
 const g=solid();
 const colors=[0x91a17a,0x81915e,0x71834b,0x76834c,0x87834e,0x908350,0xb69f78,0xa79172,0x856e51,0x686255,0x59594e];
 for(const rows of runs)for(let j=1;j<rows.length;j++){
  const a=rows[j-1],b=rows[j];
  const u=profile(a),v=profile(b);
  for(let k=1;k<u.length;k++){
   const band=Math.min(k-1,u.length-1-k);
   // The four North Road approaches have their own Civil surface, tied
   // to this profile at 7.4 m and to the turf at the outer cut.
   if(band<=2&&((a<=5&&b>=-1)||(a<=21&&b>=15)))continue;
   const tone=band<2?1:.96+.08*Math.sin(a*.83+k)+.11*Math.cos(a*7.71+k*32.3);
   const tint=new T.Color(colors[band]).multiplyScalar(tone).getHex();
   g.quad(bank(u[k-1],a),bank(v[k-1],b),bank(u[k],a),bank(v[k],b),tint);
  }
 }
 for(const y of roads){
  const R=radius(y);
  if(y===10){
   // Same diagonal as Civil. The arch replaces only the middle strip.
   const {points,faces}=carriageway;
   const p=(i:number):P=>[points[i].easting-X,points[i].northing,points[i].elevation];
   for(let i=0;i<faces.length;i+=2){
    const {a,b,c}=faces[i],d=faces[i+1].c;
    if(crossing&&p(a)[0]===-3.5)continue;
    g.quad(p(a),p(b),p(c),p(d),0x47545b);
   }
  }
  for(const s of [-1,1]){
   const edge=y+s*R;
   const top=(x:number,n:number):P=>[x,n,.035+crown(n)*Math.max(0,1-Math.max(0,Math.abs(x)-8)/26)];
   const cut=crossing&&y===10;
   if(y!==10)for(const [a,b] of [[-34,-8],[-8,8],[8,34]]){
    g.quad(top(a,y),top(a,edge),top(b,y),top(b,edge),0x47545b);
    g.quad([a,edge,.039],[a,edge-s*.18,.044],[b,edge,.039],[b,edge-s*.18,.044],0xfff8d9);
   }
   // Concrete abutment visible around the pipe. The central dark recess
   // is inset behind the model's bore. Keep every post outside the deck.
   for(let i=1;i<section.length;i++){
    const l=section[i-1],r=section[i];if(l< -8||r>8||(y===245&&s>0||cut)&&l>=-4&&r<=4)continue;
    g.quad([l,edge,.035],bank(l,edge),[r,edge,.035],bank(r,edge),0x958f80);
   }
  }
  if(y!==10)for(let i=-2;i<=2;i++)g.quad([i*6-1,y-.08,.12],[i*6-1,y+.08,.12],[i*6+1,y-.08,.12],[i*6+1,y+.08,.12],0xefe4a3);
 }
 const mesh=g.mesh("Banks, swales and crowned crossings");
 mesh.material.onBeforeCompile=shader=>{
  shader.vertexShader="varying vec3 bed;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n bed=position;");
  shader.fragmentShader=noiseGLSL+"\nvarying vec3 bed;\n"+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
    vec2 uvBed=bed.xz+bed.y*vec2(.26,.37);
    float grit=hashBed(floor(uvBed*vec2(18.,23.)));
    float closeUp=1.-smoothstep(12.,40.,distance(cameraPosition,bed));
    float offset=abs(bed.x-(${X.toFixed(1)}));
    // Aggregate, two wheel paths per lane and worn paint on the actual
    // crowned triangles. No floating stripes or extra contact planes.
    float lane=abs(bed.z+10.);
    if(lane>10.99 && lane<34. && offset>7.99 && bed.y<.0349){
     float local=(1.-smoothstep(18.,34.,lane))*smoothstep(11.,11.8,lane)*smoothstep(0.,2.,36.-offset);
     float meadow=field(uvBed*.4)*.47+field(uvBed*1.53)*.31+field(uvBed*5.8)*.22;
     float straw=smoothstep(.48,.76,meadow+.07*(grit-.5));
     vec3 blades=mix(vec3(.12,.175,.066),vec3(.38,.335,.126),straw);
     diffuseColor.rgb=mix(diffuseColor.rgb,blades*(.67+.5*meadow+.25*(grit-.5)*closeUp),.67*local);
    }
    if(lane<=5. && offset<=34. && bed.y>=.0349){
     float blend=field(uvBed*.74),fleck=field(uvBed*3.7);
     float wheel=abs(abs(lane-2.5)-.89);
     float worn=(1.-smoothstep(.12,.48,wheel+.09*(blend-.5)))*.18;
     float shoulder=smoothstep(4.1,5.,lane+.24*(fleck-.5));
     vec3 binder=mix(vec3(.049,.062,.068),vec3(.115,.133,.137),.68*blend+.32*fleck);
     binder=mix(binder,vec3(.24,.195,.135),shoulder*.64);
     float aa=clamp(fwidth(lane),.004,.22);
     float edge=1.-smoothstep(.073-aa,.073+aa,abs(lane-4.88));
     float dash=(1.-smoothstep(.079-aa,.079+aa,lane))*(1.-smoothstep(.98-aa,1.+aa,abs(mod(offset+3.,6.)-3.)));
     float chalk=clamp(.87+.34*(fleck-.5)+.44*(grit-.5)*closeUp,0.,1.);
     diffuseColor.rgb=mix(binder*(1.-worn+.38*(grit-.5)*closeUp),mix(vec3(.87,.82,.67),vec3(.95,.65,.18),dash),chalk*max(edge,dash));
    }
    if(offset<8. && bed.y<-.06){
     float patches=field(uvBed*.65)*.62+field(uvBed*2.24)*.27+field(uvBed*7.)*.11;
     float moss=smoothstep(3.25,5.75,offset+4.9*(patches-.5));
     vec3 soil=mix(vec3(.203,.155,.098),vec3(.47,.374,.225),patches);
     vec3 cover=mix(vec3(.055,.105,.035),vec3(.238,.287,.084),patches);
     vec3 bankColor=mix(soil,cover,moss);
     float dry=smoothstep(1.45,3.35,offset+patches-.5);
     diffuseColor.rgb=mix(diffuseColor.rgb,bankColor,.91*dry);
     diffuseColor.rgb*=.78+.42*patches+closeUp*(grit-.5)*.33;
    }
  `);
 };
 return mesh;
}

export function mountCreek(scene:T.Scene,jobs=false){
 const root=new T.Group();root.name="The creek";scene.add(root);
 let opening=false,land=ground();root.add(land);
 const pools=retention(jobs);
 const roof=plantEnabled()?mountRoofDrain(root):undefined;
 const swales=approaches(jobs).map((d,i)=>({reach:d.north===18?3:4,...mountDitch(root,d,pools.banks[i])}));
 stones(root,typeof location!=="undefined"&&new URLSearchParams(location.search).get("tier")==="low");
 const swim=salmon(root);
 const planks=new T.Group(),jam=new T.Group();
 planks.name="Lift boards";jam.name="Branches";root.add(planks,jam);
 const timber=new T.MeshLambertMaterial({color:0xab632c}),metal=new T.MeshLambertMaterial({color:0x394955});
 const lamp=new T.MeshStandardMaterial(),cube=new T.BoxGeometry();
 function box(parent:T.Group,x:number,y:number,z:number,a:number,b:number,c:number,mat:T.Material){
  const m=new T.Mesh(cube,mat);m.scale.set(a,c,b);m.position.set(x,z,-y);parent.add(m);return m;
 }
 // Stepped liner, soffit, invert and progressively darker returns inside both bores.
 for(let i=0;i<4;i++){
  const mat=new T.MeshBasicMaterial({color:[0x485151,0x30383d,0x1d262c,0x10181d][i]});
  const y=247-i*2;
  for(const dx of [-3,0,3])box(root,X+dx,y,-1.52,dx?.74:.4,2,2.98,mat);
  for(const z of [-.18,-2.95])box(root,X,y,z,6.5,2,.24,mat);
 }
 box(root,X,240,-1.5,6.6,.08,3,new T.MeshBasicMaterial({color:0x090f14}));
 const {north,half,offset,rise}=bridge;
 box(root,X,north,rise-.11,2*(offset+half),2*half,.22,timber);
 for(const a of [-1,1]){
  const x=X+a*offset;
  for(const s of spans){
   const angle=Math.atan2(s.drop,s.length),len=Math.hypot(s.drop,s.length);
   box(root,x,s.y+s.length/2,s.z-s.drop/2-.08/Math.cos(angle),2*half,len,.16,timber).rotation.x=-angle;
   if(s.drop)for(const side of [-1,1])box(root,x+side*1.36,s.y,s.z/2,.24,.24,s.z,metal);
  }
  for(const u of [6.8,11.9])for(const side of [-1,1])box(root,X+a*u,north+side*1.42,.55,.36,.36,2.1,metal);
 }
 for(const e of edges()){
  const angle=Math.atan2(e.drop,e.d);
  for(const h of [.11,.58,1.1])box(root,e.x,e.y,e.z+h,e.w,Math.hypot(e.d,e.drop),.1,metal).rotation.x=-angle;
  const n=Math.ceil(Math.max(e.d,e.w)/1.8);
  for(let i=0;i<=n;i++){
   const f=i/n-.5;
   box(root,e.x+(e.w>.1?e.w*f:0),e.y+(e.d>.1?e.d*f:0),e.z-e.drop*f+.53,.105,.105,1.16,metal);
  }
 }
 for(const s of [-1,1]){
  box(root,X+s*3.25,boards,invert(boards)+.46,.22,.52,3.1,metal);
  box(root,X+s*3.25,boards,invert(boards)+2,.33,.6,.15,timber);
 }
 for(let i=0;i<5;i++)box(planks,X,boards,invert(boards)+i*.22+.1,6.4,.29,.212,timber);
 const face=new T.CircleGeometry(.5,16),dark=new T.MeshBasicMaterial({color:0x112224});
 const front=new T.InstancedMesh(face,dark,roads.length*2);
 const concrete=new T.InstancedMesh(cube,new T.MeshLambertMaterial({color:0xc0b59f}),roads.length*2);
 const batches:{mesh:T.InstancedMesh;offset:T.Matrix4}[]=[];
 function addBatch(mesh:T.InstancedMesh,offset:T.Matrix4){
  mesh.frustumCulled=false;root.add(mesh);batches.push({mesh,offset});
 }
 addBatch(front,new T.Matrix4().makeTranslation(0,.45,.332));
 addBatch(concrete,new T.Matrix4().makeScale(2.55,1.54,.65).setPosition(0,.57,0));
 const ends=roads.map(y=>[-1,1].map(s=>{
  const g=new T.Group(),edge=y+s*radius(y);
  g.position.set(X,invert(edge),-edge-s*.62);
  g.rotation.y=s>0?Math.PI:0;
  return g;
 })).flat();
 const scratch=new T.Matrix4();
 function fit(){
  ends.forEach((g,i)=>{
   g.updateMatrix();
   if(roads[i>>1]===245&&i%2)g.matrix.makeTranslation(X,-12,-250); // Twin outlet replaces this portal.
   if(opening&&roads[i>>1]===10)g.matrix.makeTranslation(X,-12,-10);
   for(const {mesh,offset} of batches)mesh.setMatrixAt(i,scratch.multiplyMatrices(g.matrix,offset));
  });
  for(const {mesh} of batches)mesh.instanceMatrix.needsUpdate=true;
 }
 fit();
 const jamFallback=box(jam,X,16.3,invert(16)+.7,5.8,.45,.46,timber);jamFallback.rotation.y=.19;
 let dead=false;
 const free=(o:T.Object3D)=>{
  const geometry=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
  o.traverse(m=>{if(m instanceof T.Mesh){
   geometry.add(m.geometry);
   for(const a of Array.isArray(m.material)?m.material:[m.material])materials.add(a);
   if(m instanceof T.InstancedMesh)m.dispose();
  }});
  geometry.forEach(g=>g.dispose());materials.forEach(m=>{if(m!==lamp){if("map" in m&&m.map instanceof T.Texture)m.map.dispose();m.dispose()}});
 };
 // One fetch per far model. Batch all static placements, including the
 // trunks in the jam, so the bank dressing costs only three draw calls.
 const ready=import("../render/scenery").then(async({readPainted})=>{
  await Promise.all(["headwall","rock","bush","log"].map(async name=>{
   const art=await readPainted(name+"-far",lamp,0xec9d32);
   if(dead){free(art);return}
   if(name==="headwall"){
    // GLB aperture is .9 m across, with its sill .2 m above the base.
    concrete.visible=false;batches[0].offset.makeTranslation(0,.45,-.57);
    art.traverse((o:T.Object3D)=>{
     if(!(o instanceof T.Mesh))return;
     const mesh=new T.InstancedMesh(o.geometry,o.material,ends.length);
     mesh.name="Culvert portals";mesh.receiveShadow=true;
     addBatch(mesh,new T.Matrix4().makeTranslation(0,-.2,0).multiply(o.matrixWorld));
    });
    fit();return;
   }
   const poses:T.Matrix4[]=[];
   const add=(x:number,n:number,z:number,size:number,angle:number)=>{
    poses.push(new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(size,size,size)).setPosition(X+x,z,-n));
   };
   if(name==="log"){
    jamFallback.visible=false;
    for(let i=0;i<4;i++)add(.2*Math.sin(i),16.6+i*.31,invert(16)+i*.26,.75+i*.08,(i%2?1:-1)*(.12+i*.074));
   }else for(let i=0;i<63;i++){
    const y=465-i*15-(i%4)*.85;
    if(roads.some(q=>Math.abs(q-y)<radius(q)+3)||Math.abs(y-boards)<3)continue;
    const k=name==="rock",x=(i%2?1:-1)*(k?3.5+i%3:6.85),n=y+(k?0:1);
    add(x,n,grade(X+x,n)-(k?.14:.11),.5+(i*7%13)*.027,i*2.4);
   }
   art.traverse((o:T.Object3D)=>{
    if(!(o instanceof T.Mesh))return;
    const batch=new T.InstancedMesh(o.geometry,o.material,poses.length);
    poses.forEach((p,i)=>batch.setMatrixAt(i,new T.Matrix4().multiplyMatrices(p,o.matrixWorld)));
    batch.name=name;batch.receiveShadow=true;(name==="log"?jam:root).add(batch);
   });
  }));
 }).catch(()=>{}); // Offline builds retain the shaped bank and simplified walls.
 root.userData.ready=ready;
 // Keep independently moving assemblies separate. Bake fixed railings,
 // stringers and pipe liners into a single draw per lighting model.
 function pack(parent:T.Group){
  for(const unlit of [false,true]){
   const parts=parent.children.filter((o):o is T.Mesh<T.BoxGeometry,T.MeshBasicMaterial|T.MeshLambertMaterial>=>
    o instanceof T.Mesh&&!(o instanceof T.InstancedMesh)&&o.geometry===cube&&
    (o.material instanceof T.MeshBasicMaterial)===unlit);
   if(!parts.length)continue;
   const batch=new T.InstancedMesh(cube,unlit?new T.MeshBasicMaterial():new T.MeshLambertMaterial(),parts.length);
   parts.forEach((m,i)=>{
    m.updateMatrix();batch.setMatrixAt(i,m.matrix);batch.setColorAt(i,m.material.color);
    parent.remove(m);
   });
   parent.add(batch);
  }
 }
 pack(root);pack(planks);
 const pool=spillSheet(root,{x:X,y:10,w:7,d:10},.151);
 const works=new T.Group();root.add(works);
 const soil=new T.MeshLambertMaterial({color:0x533928});
 box(works,X,10,.15,7,10,.08,soil);
 for(const sign of [-1,1]){
  box(works,X+sign*3.1,10,.38,.65,9,.5,timber);
  for(let i=-4;i<=4;i+=2)box(works,X+sign*3.1,10+i,.65,.7,1,.08,metal);
 }
 pack(works);works.visible=false;
 pool.name="Overflow";pool.visible=false;
 // A single indexed ribbon. Only the shoreline and water attributes
 // change on the simulation clock. One row per modelled bed section.
 const capacity=runs.reduce((n,r)=>n+5*r.length,160);
 const positions=new T.BufferAttribute(new Float32Array(3*capacity),3).setUsage(T.DynamicDrawUsage);
 const detail=new T.BufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage);
 const indices=new T.BufferAttribute(new Uint16Array(6*capacity),1);
 const sheet=new T.BufferGeometry();sheet.setAttribute("position",positions);sheet.setAttribute("sampleData",detail);
 sheet.setIndex(indices);sheet.setDrawRange(0,0);
 const clock={value:0};
 const surface=new T.ShaderMaterial({
  side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{clock},
  vertexShader:`attribute vec4 sampleData;
   varying vec3 p; varying vec4 river;
   void main(){p=position;river=sampleData;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:noiseGLSL+`uniform float clock;
   uniform vec2 culvertFlow;
   varying vec3 p; varying vec4 river;
   void main(){
    float depth=river.x, speed=river.y, silt=river.z;
    float z=p.z-clock*speed;
    float x=p.x+.14*sin(z*1.63+p.x*.83);
    vec2 drift=vec2(x,z);
    float swell=field(drift*vec2(2.,3.));
    float fine=field(drift*vec2(5.,12.)+swell*2.);
    float wave=sin(13.*z+swell*8.+x*1.75)+sin(19.4*z-3.7*x+fine*3.);
    float nearEye=1.-smoothstep(25.,95.,distance(cameraPosition,p));
    float shine=smoothstep(1.59,2.,wave)*nearEye*(.16+fine*.84);
    float foam=river.w*smoothstep(.35,1.55,wave+.49*sin(z*31.+x*22.));
    ${culvertWake}
    vec3 jade=mix(vec3(.165,.46,.39),vec3(.008,.124,.142),smoothstep(.0,.84,depth));
    vec3 mud=mix(vec3(.46,.277,.118),vec3(.178,.078,.032),smoothstep(.1,1.55,depth));
    vec3 water=mix(jade,mud,silt);
    float sky=pow(1.-abs(normalize(cameraPosition-p).y),3.);
    water=mix(water,vec3(.55,.75,.81),sky*(.19+.24*swell));
    water*=.76+.36*swell;
    water+=nearEye*(.012*wave+shine*vec3(.32,.41,.46));
    water=mix(water,vec3(.84,.94,.91),foam);
    float a=.32+.38*smoothstep(.0,1.05,depth)+.19*sky+.15*shine+.52*silt+.45*foam;
    gl_FragColor=vec4(water,min(.97,a));
    #include <colorspace_fragment>
   }`
 });
 surface.forceSinglePass=true;
 const service=mountCulvert(root,jam,surface);
 const stream=new T.Mesh(sheet,surface);stream.frustumCulled=false;stream.name="Water surface";root.add(stream);
 function update(depth:number[],ditch:number[],diameters:number[],blocked:boolean,boardsIn:boolean,flood:boolean,sea:number,excavated=false,flow:number[]=[],tick=0,serviced=false){
  clock.value=tick/60;swim(tick,depth,flow);
  for(const s of swales)s.update(ditch[s.reach],tick);
  works.visible=excavated;
  jam.visible=blocked;jam.position.y=Math.max(0,depth[3]-.67);
  service.update(blocked,flow[3]??0,opening||excavated||diameters[3]>1.8,tick,serviced);
  planks.position.y=boardsIn?0:1.33;pool.visible=flood;
  scene.userData.creekSea=sea;
  let resize=false;
  ends.forEach((g,i)=>{
   const k=diameters[i>>1]/.9;
   if(k!==g.scale.x){resize=true;g.scale.set(k,k,1)}
  });
  if(resize)fit();
  let count=0,used=0;
  function quad(a:number,b:number,c:number,d:number){
   indices.setX(used++,a);indices.setX(used++,b);indices.setX(used++,c);
   indices.setX(used++,c);indices.setX(used++,b);indices.setX(used++,d);
  }
  function patch(a:P,b:P,c:P,d:P){
   quad(count,count+1,count+2,count+3);
   for(const [x,y,z] of [a,b,c,d]){
    detail.setXYZW(count,.18,.24,0,0);positions.setXYZ(count++,X+x,z,-y);
   }
  }
  for(let i=0;i<runs.length;i++){
   const rows=runs[i],a=rows[0],b=rows[rows.length-1],h=depth[i],q=flow[i]??0;
   const speed=Math.sign(q||1)*(.27+Math.min(2.4,Math.abs(q)*.5));
   const silt=Math.min(1,Math.max(0,(Math.abs(q)-.15)*.66,(h-.3)*1.6));
   for(let j=0;j<rows.length;j++){
    const y=rows[j],z=invert(y)+h,{centre}=channel(y);
    function side(s:number){
     let left=0,right=8-s*centre;
     for(let k=0;k<12;k++){
      const r=(left+right)/2;
      if(grade(X+centre+s*r,y)>z)right=r;else left=r;
     }
     return s*right;
    }
    const l=side(-1),r=side(1);
    const drop=invert(y+1)-invert(y-1);
    const foam=q>0&&drop>.03?Math.min(1,.28+drop*4+q*.13):0;
    for(let k=-2;k<=2;k++){
     const x=centre+(k<0?l:r)*Math.abs(k)*.5;
     positions.setXYZ(count,X+x,z+.006,-y);
     detail.setXYZW(count,Math.max(0,z-grade(X+x,y)),speed,silt,foam*(1-.24*Math.abs(k)));
     if(j&&k>-2)quad(count-6,count-1,count-5,count);
     count++;
    }
   }
   for(const sign of [-1,1]){
    if(i===0&&sign<0||i===8&&sign>0)continue;
    const n=sign<0?a-3:b+3,fill=Math.min(.105,ditch[i]);
    if(n===18||n===2)continue;
    if(fill<.0001)continue;
    for(const k of [-1,1]){
     const side=(x:number,j:number):P=>[x,n+j*fill/.035,-.104+fill+(Math.abs(x)-8)*.0004];
     patch(side(8*k,-1),side(8*k,1),side(34*k,-1),side(34*k,1));
    }
   }
  }
  // Tidal outlet blends to the original sea level before the ferry route.
  const edge=(s:number,n:number,z:number,r:number):P=>[s*r,n,z];
  const top=invert(mouth)+depth[8],r=Math.min(8,2+6*depth[8]/-invert(mouth));
  patch(edge(-1,mouth,top,r),edge(-1,mouth-3,sea,8),edge(1,mouth,top,r),edge(1,mouth-3,sea,8));


  sheet.setDrawRange(0,used);positions.needsUpdate=detail.needsUpdate=indices.needsUpdate=true;
 }
 function openSpan(){
  service.hide();
  opening=true;land.removeFromParent();land.geometry.dispose();land.material.dispose();
  land=ground(true);root.add(land);fit();
 }
 return {update,openSpan,pools,roof,ditches:swales.map(s=>s.inspect),animate(tick:number){clock.value=tick/60;service.animate(tick)},dispose(){dead=true;service.hide();delete scene.userData.creekSea;root.removeFromParent();free(root);lamp.dispose()}};
}
