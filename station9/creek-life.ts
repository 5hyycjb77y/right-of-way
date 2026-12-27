// All new stems and timber lie inside the existing solid bank envelope.
// The vehicle and walking boundaries share its 8 m half-width.
import * as T from "three";
import {bridge,boards,X,roads,radius,grade,invert,channel,reach} from "./creek-grade";
import type {Plant} from "./tree-solids";
function random(seed:number){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
}
function clear(n:number,extra:number){
 return !roads.some(r=>Math.abs(n-r)<radius(r)+extra)&&Math.abs(n-boards)>extra&&Math.abs(n-bridge.north)>bridge.half+extra;
}
export function bankPlants(catalog:readonly {art:string}[],low:boolean){
 const rand=random(317),out:Plant[]=[],index=new Map(catalog.map((a,i)=>[a.art,i]));
 function plant(art:string,x:number,n:number,angle=rand()*6.28){
  const model=index.get(art);
  if(model===undefined)throw Error("Missing woods model "+art);
  out.push({art,model,id:"creek-"+out.length,x:X+x,y:n,yaw:angle,bottom:grade(X+x,n)-.04});
 }
 for(const side of [-1,1]){
  for(let y=-465+rand()*8;y<465;y+=6+rand()*9){
   if(!clear(y,6)||y< -297&&y> -393)continue;
   plant(rand()<.54?"red-alder":"western-red-cedar",side*(6.6+rand()*.55),y);
  }
  for(let y=-464+rand()*5;y<465;y+=1.35+rand()*3.6){
   if(!clear(y,3.8))continue;
   const {centre,width}=channel(y);
   const fringe=centre+side*(width+.11);
   for(let i=0;i<(low?2:4);i++){
    const n=y+rand()*1.5-.75;
    plant(rand()<.2?"bulrush":"sedge-2",fringe+side*rand()*.37,n);
   }
   if(rand()<.21&&clear(y,5))plant("willow",side*(4.7+rand()),y);
   else plant(rand()<.6?"salmonberry-2":"salal",side*(4.3+rand()*1.4),y);
   plant("sword-fern-2",side*(5.8+rand()*1.15),y+.8);
   if(!low)plant("sword-fern",side*(4.7+rand()*1.3),y-.95);
  }
 }
 // Frame the holding pool upstream of the walk.
 plant("willow",5,190.5);plant("red-alder",6.85,202.3);
 plant("western-red-cedar",6.9,187.7);plant("willow",-5.7,203.2);
 for(const side of [-1,1])for(let j=0;j<42;j++){
  const n=185.6+rand()*29,{centre,width}=channel(n);
  plant(j%3?"sedge-3":"bulrush-2",centre+side*(width+rand()*.84),n);
  if(j%2)plant("salmonberry-2",side*(3.9+rand()*2.4),n);
 }
 for(const y of [165,201,266,344,56,-37,-104,-200,-287,-407]){
  const {centre,width}=channel(y);
  if(clear(y,5))plant("driftwood",centre+width+.35,y,1.31);
 }
 return out;
}

// A single local detail batch follows the camera. Banks beyond it keep
// their coloured gravel mesh, plant atlas and larger embedded boulders.
export function stones(root:T.Group,low:boolean){
 const rand=random(2027),m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();
 const shades=[0x807665,0x555e59,0xa79c85,0x9a7962,0x69615c,0x8b9287,0xb3a687];
 const material=new T.MeshLambertMaterial({flatShading:true});
 const clusters:{y:number;mat:T.Matrix4;color:T.Color}[]=[];
 const big=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),material,1100);
 let n=0;
 for(let y=-468;y<466;y++){
  if(!clear(y,1.4))continue;
  const count=low?9:17;
  for(let k=0;k<count;k++){
   const a=y+rand()-.5,{centre,width}=channel(a),side=rand()<.5?-1:1;
   const rock=k===0&&rand()<.42;
   const dx=side*(rock?.58+rand()*.85:rand()*1.36);
   const x=X+centre+width*dx;
   const r=rock?.19+rand()**2*.59:.027+rand()**3*.145;
   const height=r*(.48+rand()*.48);
   p.set(x,grade(x,a)-height*.17,-a);
   q.setFromEuler(new T.Euler(rand()*.3,rand()*6.28,(rand()-.5)*.6));
   m.compose(p,q,s.set(r,height,r*(.64+rand()*.72)));
   const color=new T.Color(shades[Math.floor(rand()*shades.length)]).multiplyScalar(Math.abs(dx)<1?.67:1);
   if(rock){big.setMatrixAt(n,m);big.setColorAt(n++,color)}
   else clusters.push({y:a,mat:m.clone(),color});
  }
 }
 big.count=n;big.name="Glacial cobbles";big.receiveShadow=true;root.add(big);
 const gravel=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),material,low?1050:2100);
 gravel.name="Gravel bars";gravel.frustumCulled=false;gravel.receiveShadow=true;
 gravel.setColorAt(0,new T.Color());gravel.count=0;root.add(gravel);
 let last=Infinity;
 gravel.onBeforeRender=(_renderer,_scene,camera)=>{
  const y=-camera.position.z;
  if(Math.abs(last-y)<4)return;
  last=y;let k=0;
  for(const b of clusters)if(Math.abs(b.y-y)<47){
   gravel.setMatrixAt(k,b.mat);gravel.setColorAt(k++,b.color);
  }
  gravel.count=k;gravel.instanceMatrix.needsUpdate=gravel.instanceColor!.needsUpdate=true;
 };
}

// Salmon silhouettes, silver bellies, dark backs and forked tails.
// Nose is local -Z (upstream). Body sections taper toward the tail wrist.
export function salmon(root:T.Group){
 const xyz:number[]=[],rgb:number[]=[],idx:number[]=[];
 function point(x:number,y:number,z:number,col:number){
  const c=new T.Color(col);xyz.push(x,y,z);rgb.push(c.r,c.g,c.b);return xyz.length/3-1;
 }
 const sections=[[-.51,.013,.019],[-.4,.055,.071],[-.28,.084,.109],[-.1,.092,.133],[.09,.074,.106],[.26,.033,.051],[.335,.022,.033]];
 for(const [i,[z,w,h]] of sections.entries())for(let k=0;k<10;k++){
  const a=k*Math.PI/5,t=Math.cos(a);
  const j=point(Math.sin(a)*w,h*t,z,t>.76?0x284444:t>.1?0x607969:t>-.4?0xbb7855:0xe2c39b);
  if(i){const b=k===9?j-9:j+1;idx.push(j-10,b-10,j,j,b-10,b)}
 }
 function fin(a:number[],b:number[],c:number[],col=0x765341){
  idx.push(...[a,b,c].map(v=>point(v[0],v[1],v[2],col)));
 }
 fin([0,.025,.30],[0,.129,.51],[0,0,.455]);
 fin([0,-.025,.30],[0,-.115,.51],[0,0,.455]);
 fin([0,.03,.30],[0,-.03,.30],[0,0,.455]);
 fin([0,.09,-.15],[0,.192,.015],[0,.092,.08],0x344846);
 for(const d of [-1,1]){
  fin([d*.063,0,-.30],[d*.16,-.06,-.115],[d*.071,-.04,-.14]);
  fin([d*.056,.032,-.40],[d*.062,.008,-.394],[d*.067,.026,-.374],0x101a18);
 }
 const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
 g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));g.setIndex(idx);g.computeVertexNormals();
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const beat={value:0};
 mat.onBeforeCompile=shader=>{
  shader.uniforms.beat=beat;
  shader.vertexShader="uniform float beat;\n"+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
    transformed.x+=.115*smoothstep(-.14,.52,position.z)*sin(beat+instanceMatrix[3].z*3.-position.z*5.);
  `);
 };
 const fish=new T.InstancedMesh(g,mat,108);fish.frustumCulled=false;fish.name="Holding salmon and fry";root.add(fish);
 const shoal:{x:number;y:number;size:number;phase:number;fry:boolean}[]=[],rand=random(75);
 for(const y of [194,162,226,322,98,-30,-94,-190,-286]){
  for(let i=0;i<11;i++){
   const fry=i>=3;
   shoal.push({x:fry?.62+rand()*.23:(i-1)*.255,y:y+(fry?rand()*2.4-1.2:(i-1)*.93),size:fry?.105+rand()*.074:.55+rand()*.26,phase:rand()*6.28,fry});
  }
 }
 const matrix=new T.Matrix4();
 return (tick:number,depth:number[],flow:number[])=>{
  beat.value=tick*.19;
  let i=0;
  for(const a of shoal){
   const t=tick/60,k=reach(a.y),speed=Math.min(1,Math.abs(flow[k]??0)*.34);
   const n=a.y+.18*Math.sin(t*1.9+a.phase),{centre,width,scour}=channel(n);
   const dx=a.x+.046*Math.cos(t*2+a.phase),x=X+centre+width*dx;
   const z=invert(n)+(depth[k]??0)-Math.min((depth[k]??0)+.12,scour*(1-dx*dx)*.46);
   matrix.makeRotationY(.14*Math.sin(a.phase+t*(4+speed*5))+(flow[k]<0?Math.PI:0));
   matrix.scale(new T.Vector3(a.size,a.size,a.size)).setPosition(x,z,-n);
   fish.setMatrixAt(i++,matrix);
  }
  fish.count=i;fish.instanceMatrix.needsUpdate=true;
 };
}
