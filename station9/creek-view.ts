// The render mesh samples the same cross sections as the routing grid.
// World coordinates are east, north, metres up. Three uses Y up.
import * as T from "three";
import {bridge,edges,spans,X,boards,mouth,roads,radius,grade,invert,crown} from "./creek-grade";
export const cutWidth=36;
export function creekEnabled(){
 if(typeof location==="undefined")return false;
 const q=new URLSearchParams(location.search);
 return q.get("map")==="works-xl"&&q.get("mode")==="solo"&&q.get("shift")==="free"&&q.get("weather")==="1"&&q.get("creek")==="1";
}
type P=[number,number,number];
const span=[470,...roads,mouth],w=cutWidth;
const section=[-w,-34,-8,-7.4,-6,-4,-2,0,2,4,6,7.4,8,34,w];
const palette=[0x91a17a,0x81915e,0xc2b591,0x988667,0x877557,0x776856,0x695e50];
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
function ground(){
 const g=solid(),rows=[470,-290,-300,-390,-400,boards,boards-.04,mouth];
 for(const y of roads)for(const s of [-1,1])for(const t of [0,3,6])rows.push(y+s*(radius(y)+t));
 rows.sort((a,b)=>b-a);
 for(let j=1;j<rows.length;j++){
  const a=rows[j-1],b=rows[j];
  if(roads.some(y=>a>y&&b<y))continue;
  for(let k=1;k<section.length;k++){
   const l=section[k-1],r=section[k];
   g.quad(bank(l,a),bank(l,b),bank(r,a),bank(r,b),palette[Math.min(k-1,section.length-1-k)]);
  }
 }
 for(const y of roads){
  const R=radius(y);
  for(const s of [-1,1]){
   const edge=y+s*R;
   const top=(x:number,n:number):P=>[x,n,.035+crown(n)*Math.max(0,1-Math.max(0,Math.abs(x)-8)/26)];
   for(const [a,b] of [[-34,-8],[-8,8],[8,34]]){
    g.quad(top(a,y),top(a,edge),top(b,y),top(b,edge),0x47545b);
    g.quad([a,edge,.039],[a,edge-s*.18,.044],[b,edge,.039],[b,edge-s*.18,.044],0xfff8d9);
   }
   // Concrete abutment visible around the pipe. The central dark recess
   // is inset behind the model's bore. Keep every post outside the deck.
   for(let i=1;i<section.length;i++){
    const l=section[i-1],r=section[i];if(l< -8||r>8||y===245&&s>0&&l>=-4&&r<=4)continue;
    g.quad([l,edge,.035],bank(l,edge),[r,edge,.035],bank(r,edge),0x958f80);
   }
  }
  for(let i=-2;i<=2;i++)g.quad([i*6-1,y-.08,.12],[i*6-1,y+.08,.12],[i*6+1,y-.08,.12],[i*6+1,y+.08,.12],0xefe4a3);
 }
 for(let i=1;i<section.length;i++){
  const l=section[i-1],r=section[i];
  g.quad(bank(l,470),[l,470,0],bank(r,470),[r,470,0],0x796e58);
 }
 return g.mesh("Banks, swales and crowned crossings");
}

export function mountCreek(scene:T.Scene){
 const root=new T.Group();root.name="The creek";scene.add(root);
 root.add(ground());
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
 const water=new T.MeshBasicMaterial({color:0x338990,side:T.DoubleSide});
 const pool=box(root,X,10,.137,7,10,.028,water);
 const works=new T.Group();root.add(works);
 const soil=new T.MeshLambertMaterial({color:0x533928});
 box(works,X,10,.15,7,10,.08,soil);
 for(const sign of [-1,1]){
  box(works,X+sign*3.1,10,.38,.65,9,.5,timber);
  for(let i=-4;i<=4;i+=2)box(works,X+sign*3.1,10+i,.65,.7,1,.08,metal);
 }
 works.visible=false;
 pool.name="Overflow";pool.visible=false;
 // Reuse one dynamic surface buffer. Hidden dry reaches cost no triangles.
 const positions=new T.BufferAttribute(new Float32Array(3*6*180),3).setUsage(T.DynamicDrawUsage);
 const sheet=new T.BufferGeometry();sheet.setAttribute("position",positions);sheet.setDrawRange(0,0);
 // A small two-tone ripple in world space, with no normal map or reflection pass.
 const surface=new T.ShaderMaterial({
  side:T.DoubleSide,
  vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 p; void main(){
   float ripple=sin(p.z*5.7+sin(p.x*3.2))+sin(p.x*1.9+p.z*6.2);
   float far=smoothstep(25.,110.,distance(cameraPosition,p));
   vec3 tint=mix(vec3(.016,.16,.18),vec3(.065,.34,.32),.45+.16*ripple*(1.-far));
   tint+=vec3(.21,.35,.35)*smoothstep(1.85,2.,ripple)*(1.-far);
   gl_FragColor=vec4(tint,1.);
   #include <colorspace_fragment>
  }`
 });
 const stream=new T.Mesh(sheet,surface);stream.frustumCulled=false;stream.name="Water surface";root.add(stream);
 function update(depth:number[],ditch:number[],diameters:number[],blocked:boolean,boardsIn:boolean,flood:boolean,sea:number,excavated=false){
  works.visible=excavated;
  jam.visible=blocked;jam.position.y=Math.max(0,depth[3]-.67);
  planks.position.y=boardsIn?0:1.33;pool.visible=flood;
  scene.userData.creekSea=sea;
  let resize=false;
  ends.forEach((g,i)=>{
   const k=diameters[i>>1]/.9;
   if(k!==g.scale.x){resize=true;g.scale.set(k,k,1)}
  });
  if(resize)fit();
  let count=0;
  function patch(a:P,b:P,c:P,d:P){
   for(const [x,y,z] of [a,b,c,c,b,d])positions.setXYZ(count++,X+x,z,-y);
  }
  for(let i=0;i<9;i++){
   const a=i===0?470:span[i]-radius(span[i]),b=i===8?mouth:span[i+1]+radius(span[i+1]);
   const rows=[a,b];
   if(a>boards&&b<boards)rows.push(boards,boards-.04);
   if(i===7)rows.push(-290,-300,-390,-400);
   if(i===8)rows.push(-470,-490);
   rows.sort((x,y)=>y-x);
   const h=depth[i];
   if(h>.0001)for(let j=1;j<rows.length;j++){
    const side=(s:number,y:number):P=>{
     const z=invert(y)+h;
     // Intersect water with the actual sloped bank, including the tidal shelf.
     let left=0,right=8;
     for(let k=0;k<12;k++){
      const r=(left+right)/2;
      if(grade(X+s*r,y)>z)right=r;else left=r;
     }
     return [s*right,y,z];
    };
    const n=rows[j-1],m=rows[j];
    patch(side(-1,n),side(-1,m),side(1,n),side(1,m));
   }
   for(const sign of [-1,1]){
    if(i===0&&sign<0||i===8&&sign>0)continue;
    const n=sign<0?a-3:b+3,fill=Math.min(.105,ditch[i]);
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


  sheet.setDrawRange(0,count);positions.needsUpdate=true;
 }
 return {update,dispose(){dead=true;delete scene.userData.creekSea;root.removeFromParent();free(root);lamp.dispose()}};
}
