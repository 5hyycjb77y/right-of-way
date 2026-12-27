import hollow from "../repair/civil-patch.json";
import {guide} from "./detour";
import {centreOf,width,rows} from "./crawler";
import {makeWater} from "../wet/play/water";
import * as T from "three";
import {radius,mountFill} from "./hollow-fill";
import {Bowl,grade,depth,cell,type Truck} from "./bowl";
import {machines} from "./earth-arm";
import {drawing} from "./living-drawing";
import {dome} from "./dome";
export function breakGround(scene:T.Scene,deck:T.Group,job:Bowl,clay:CanvasImageSource){
 const iron=0x263239,shadow=0x17262b,paint=0xed991b,cream=0xffe1a0,soil=0x88502e,red=0xcf4423,mint=0x66ffca;
 const geo=new T.BoxGeometry(),materials=new Map<number,T.MeshStandardMaterial>();
 function group(o:T.Object3D,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);o.add(g);return g}
 function box(o:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,color:number){
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.84}));
  const b=new T.Mesh(geo,materials.get(color));b.position.set(x,y,z);b.scale.set(w,h,d);o.add(b);return b;
 }
 const field=group(scene,dome.x,0,-dome.y),base=group(field,0,-depth,0);
 const tex=document.createElement("canvas");tex.width=tex.height=2048;
 const g=tex.getContext("2d")!;if(job.crawler){
  g.scale(2048/320,2048/365);g.translate(180,265);
  for(const x of [-300,-100,100])for(const y of [-300,-100])g.drawImage(clay,x,y,200,200);
 }else{g.translate(1024,1024);g.scale(10.24,10.24)}
 g.drawImage(clay,-100,-100,200,200);
 for(const y of [-5.5,5.5]){
  g.fillStyle="#f3c684";g.fillRect(1,y,100,.14);
 }
 for(let i=12;i<100;i+=13){
  g.strokeStyle="#ffdf93";g.lineWidth=.26;g.beginPath();g.moveTo(i,-1.5);g.lineTo(i+1.5,0);g.lineTo(i,1.5);g.stroke();
 }
 g.save();g.translate(6,8.5);g.rotate(Math.PI/4);
 for(const y of [-5.8,5.8]){
  g.fillStyle="#8ee8ff";g.fillRect(0,y,116,.18);
 }
 for(let i=3;i<115;i+=11){
  g.strokeStyle="#9ceeff";g.lineWidth=.32;g.beginPath();g.moveTo(i,-1.5);g.lineTo(i+1.5,0);g.lineTo(i,1.5);g.stroke();
 }
 g.restore();
 if(job.tooth){
  g.save();g.strokeStyle="#f9ce74";g.lineWidth=.16;g.setLineDash([1.5,.65]);g.beginPath();
  const a=61.8*Math.PI/180;
  hollow.contour.forEach(({east,north},i)=>{
   const e=(east+354.7)*.3048,n=(north+177.9)*.3048;
   const x=e*Math.cos(a)-n*Math.sin(a),y=-6-e*Math.sin(a)-n*Math.cos(a);
   if(i)g.lineTo(x,y);else g.moveTo(x,y);
  });
  g.closePath();g.stroke();g.restore();
 }
 // Paint the return path without changing player steering.
 for(let x=8;x<=42;x+=2){
  const a=(x-8)/34;
  g.fillStyle="#93ffe0";g.beginPath();g.arc(x,(x+2.5)*a*a*(3-2*a),.22,0,Math.PI*2);g.fill();
 }
 // Fixed track contact shadows sit beneath the excavator, independent of boom yaw.
 if(!job.crawler)for(const n of [-7.12,-4.88]){
  g.save();g.translate(0,n);g.scale(3.6,.95);
  const shade=g.createRadialGradient(0,0,.25,0,0,1);
  shade.addColorStop(0,"#301d11cb");shade.addColorStop(.64,"#301d1177");shade.addColorStop(1,"#301d1100");
  g.fillStyle=shade;g.fillRect(-1,-1,2,2);g.restore();
 }
 if(job.historic){
  g.strokeStyle="#ffd477";g.lineWidth=.13;g.setLineDash([1.2,.65]);
  if(job.crawler){
   // Trace actual cut limits, including holes in the plan, on the clay texture.
   const ok=job.layers.map((_,i)=>job.crawler!.depth(i)>=.3);
   g.beginPath();
   ok.forEach((v,i)=>{
    if(!v)return;
    const col=i%width,row=Math.floor(i/width),x=col-175,y=40-row;
    if(col===0||!ok[i-1]){g.moveTo(x,y);g.lineTo(x,y-1)}
    if(col===width-1||!ok[i+1]){g.moveTo(x+1,y);g.lineTo(x+1,y-1)}
    if(row===0||!ok[i-width]){g.moveTo(x,y);g.lineTo(x+1,y)}
    if(row===rows-1||!ok[i+width]){g.moveTo(x,y-1);g.lineTo(x+1,y-1)}
   });
   g.setLineDash([.65,.35]);g.stroke();
  }else g.strokeRect(-25,-49,50,62);
  g.setLineDash([]);
  g.font="bold 1.6px sans-serif";g.fillStyle="#ffdf91";
  g.fillText("SW-1   /   1962",-7,-18);
  if(!job.crawler)for(const x of [-2.4,2.4])for(const n of [9.55,14.1]){
   const stake=group(field,x,grade(x,n),-n);
   box(stake,0,.6,0,.07,1.2,.07,cream);
   for(let k=0;k<5;k++)box(stake,0,k*.25+.06,0,.08,.12,.08,red);
   box(stake,Math.sign(x)*.18,1.1,0,.36,.21,.04,paint);
  }
 }
 const map=new T.CanvasTexture(tex);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const xs=[...Array.from({length:201},(_,i)=>i-100),-1.8,1.8].sort((a,b)=>a-b);
 const ns=[...Array.from({length:201},(_,i)=>i-100),cell(0).y-2/3,cell(11).y+2/3].sort((a,b)=>a-b);
 if(job.crawler){
  xs.splice(0,xs.length,...Array.from({length:321},(_,i)=>i-180));
  ns.splice(0,ns.length,...Array.from({length:366},(_,i)=>i-100));

 }
 const pts:number[]=[],uv:number[]=[],idx:number[]=[];
 ns.forEach((n,j)=>xs.forEach((x,i)=>{
  pts.push(x,grade(x,n),-n);if(job.crawler)uv.push((x+180)/320,(n+100)/365);else uv.push(.5+x/200,.5+n/200);
  if(!i||!j||!job.crawler&&x> -1.8&&x<=1.8&&n>cell(0).y-2/3&&n<=cell(11).y+2/3)return;
  const a=j*xs.length+i,b=a-xs.length;idx.push(b-1,b,a,b-1,a,a-1);
 }));
 const surface=new T.BufferGeometry();surface.setAttribute("position",new T.Float32BufferAttribute(pts,3));surface.setAttribute("uv",new T.Float32BufferAttribute(uv,2));surface.setIndex(idx);surface.computeVertexNormals();
 const mesh=new T.Mesh(surface,new T.MeshStandardMaterial({map}));mesh.receiveShadow=true;field.add(mesh);
 const cuts=job.crawler?[]:Array.from({length:12},(_,i)=>{const p=cell(i);const b=box(base,p.x,-.25,-p.y,.9,.5,4/3,i%2?0xb17a43:0xb9814d);
  if(job.historic){
   b.geometry=new T.BoxGeometry(.9,.5,4/3);b.scale.setScalar(1);
   const v=b.geometry.attributes.position;
   for(let j=0;j<v.count;j++)v.setY(j,v.getY(j)+grade(p.x+v.getX(j),p.y-v.getZ(j)));
   b.geometry.computeVertexNormals();
  }
  return b});
 if(!job.historic)box(base,0,-.55,-cell(4).y,3.61,.1,4.01,0x73462d);
 if(!job.crawler)for(const x of [-1.85,1.85])box(base,x,-.26,-cell(4).y,.1,.53,4.1,soil);
 if(!job.crawler)for(const y of [cell(0).y-2/3,cell(11).y+2/3])box(base,0,-.26,-y,3.65,.53,.1,soil);
 for(const s of [-1,1]){
  box(base,0,.035,s*1.84,6,.05,.13,mint);
  box(field,111,.035,s*5.2,22,.05,.24,paint);
  for(let x=8;x<=120;x+=8){
   const post=group(field,x,grade(x,s*5.7),5.7*s);
   box(post,0,.48,0,.12,.96,.12,red);box(post,0,.72,0,.14,.2,.14,cream);
  }
 }
 box(field,111,.005,0,22,.02,10,0xb48b61);
 const blue=group(field,6,0,8.5);blue.rotation.y=-Math.PI/4;
 box(blue,127.5,.013,0,23,.025,11,0x45697b);
 for(const side of [-1,1]){
  box(blue,127.5,.04,5.2*side,23,.05,.24,0x75dcff);
  for(let s=8;s<139;s+=9){
   const d=side*6,x=6+(s-d)*Math.SQRT1_2,n=-8.5-(s+d)*Math.SQRT1_2;
   const post=group(blue,s,grade(x,n),d);
   box(post,0,.45,0,.15,.9,.15,0x247aaf);box(post,0,.85,0,.17,.26,.17,0x9defff);
  }
 }
 for(let i=0;i<72;i++){
  const a=i*Math.PI/36,x=91*Math.cos(a),n=91*Math.sin(a);
  if(x>0&&(Math.abs(n)<9||Math.abs(n+x+2.5)<12))continue;
  box(field,x,grade(x,n)+1,-n,.16,2,.16,i%6?cream:red);
 }
 const machine=machines(base,deck,job);
 const cursor=group(base);
 for(const s of [-1,1]){
  box(cursor,s*.43,.03,0,.05,.04,1.25,mint);
  box(cursor,0,.03,s*.62,.88,.04,.05,mint);
 }
 const crumbs=Array.from({length:22},()=>box(base,0,0,0,.12,.12,.12,soil));
 const piles:{x:number;y:number;litres:number;mesh:T.Mesh}[]=[];
 let piled=0,lastRehandle=0;
 const dug=new Map<number,T.Group>();
 let lastCut=0;
 // Sample actual 20 mm floor centres. Border vertices meet the adjoining patch.
 const fine=new Map<number,T.Mesh>();
 function redraw(i:number){
  const p=centreOf(i),x=p.x-.5,n=p.y-.5;
  const off=((n-ns[0])*(xs.length-1)+x-xs[0])*6;
  for(let k=0;k<6;k++)surface.index!.setX(off+k,0);
  surface.index!.needsUpdate=true;
  const pos=[],uv=[],indices=[],colors=[];
  for(let z=0;z<52;z++)for(let a=0;a<52;a++){
   const u=x+Math.max(0,Math.min(1,(a-.5)/50)),v=n+Math.max(0,Math.min(1,(z-.5)/50));
   const h=grade(u,v),edge=a===0||a===51||z===0||z===51;
   const rim=edge&&(!job.layers[i+(a===0?-1:a===51?1:0)]||!job.layers[i+(z===0?-width:z===51?width:0)]);
   const y=rim?h:job.ground(u,v),shade=1-Math.min(.65,Math.max(0,h-y)*2);
   pos.push(u,y,-v);colors.push(shade,shade*shade,shade*shade);uv.push((u+180)/320,(v+100)/365);
   const q=z*52+a;if(z&&a)indices.push(q-53,q-52,q,q-53,q,q-1);
  }
  const g=new T.BufferGeometry();
  for(const [name,arr,size] of [["position",pos,3],["color",colors,3],["uv",uv,2]] as const)g.setAttribute(name,new T.Float32BufferAttribute(arr,size));
  g.setIndex(indices);g.computeVertexNormals();
  const old=fine.get(i);
  if(old){old.geometry.dispose();old.geometry=g}
  else {const part=new T.Mesh(g,new T.MeshStandardMaterial({map,vertexColors:true}));part.receiveShadow=true;field.add(part);fine.set(i,part)}
 }
 function excavate(i:number){
  if(job.tooth)return redraw(i);
  const p=centreOf(i),x=p.x-.5,n=p.y-.5;
  if(!dug.has(i)){
   const index=surface.index!,off=((n-ns[0])*(xs.length-1)+x-xs[0])*6;
   for(let k=0;k<6;k++)index.setX(off+k,0);
   index.needsUpdate=true;
   const pit=group(field,x+.5,0,-n-.5);
   const bottom=box(pit,0,-.02,0,1,.04,1,0x70432b);
   bottom.geometry=new T.BoxGeometry(1,.04,1);bottom.scale.setScalar(1);
   const v=bottom.geometry.attributes.position;
   for(let j=0;j<v.count;j++)v.setY(j,v.getY(j)+grade(x+.5+v.getX(j),n+.5-v.getZ(j)));
   bottom.geometry.computeVertexNormals();
   dug.set(i,pit);
  }
  const pit=dug.get(i)!;pit.children[0].position.y=-.02-job.layers[i]*.3;
  for(const k of [i-width,i+width,i-1,i+1,i]){
   const o=dug.get(k);if(!o)continue;
   for(const [j,d] of [-width,width,-1,1].entries()){
    const h=.3*(job.layers[k]-(job.layers[k+d]??0)),sgn=j%2?1:-1;
    const b=o.children[j+1]??box(o,j<2?0:sgn*.497,0,j<2?-sgn*.497:0,j<2?1:.009,1,j<2?.009:1,j<2?0x89512f:0x9f6136);
    b.visible=h>0;b.scale.y=Math.max(.001,h+.012);b.position.y=grade(o.position.x,-o.position.z)-job.layers[k]*.3+h/2;
   }
  }
 }
 if(job.crawler&&job.cut){
  job.layers.forEach((count,i)=>{if(count)excavate(i)});
  lastCut=job.cut;
 }
 const time={value:0},resources:any[]=[];
 const keep=(v:any)=>{resources.push(v);return v};
 const inspect=job.tooth?drawing(base,job,keep):null;
 const water=job.tooth?makeWater(keep,{patch:m=>m,uniforms:{uTime:time}}):null;
 // The metre grid averages the trench into the surrounding bank. Its
 // water sheet can dip under the uncut lip. Continue the rain sheen on
 // the actual surface triangles without laying a lid over the hole.
 const skin=water?new T.Mesh(keep(new T.BufferGeometry()),water.mesh.material):null;
 let skinCut=-1,wetness=-1;
 const weights=new Map<number,number>();
 const edge=water?.mesh.material.clone();
 if(edge&&water&&skin){
  edge.onBeforeCompile=water.mesh.material.onBeforeCompile;
  edge.customProgramCacheKey=water.mesh.material.customProgramCacheKey;
  edge.color.setHex(0x148aae);
  edge.depthFunc=T.EqualDepth;
  skin.material=keep(edge);
 }
 function wetLip(){
  if(!skin||!water||!job.tooth)return;
  const storm=job.tooth.shower;
  skin.visible=water.mesh.visible&&fine.size>0&&storm.litres>0;
  if(!skin.visible)return;
  const sheen=Math.min(.0078,storm.elapsed*.000059);
  function damp(){
   if(wetness===sheen)return;
   wetness=sheen;
   const g=skin!.geometry,a=g.attributes.deep;
   for(let i=0;i<a.count;i++)a.setX(i,g.attributes.rim.getX(i)*sheen);
   a.needsUpdate=true;
  }
  // Match opacity on both sides where the pool crosses the bank.
  function match(){
   const d=water!.mesh.geometry.attributes.deep;
   for(const [i,w] of weights)d.setX(i,Math.max(d.getX(i),w*sheen));
   d.needsUpdate=true;
  }
  if(skinCut===job.cut){damp();match();return}
  skinCut=job.cut;
  const points:number[]=[],film:number[]=[],indices:number[]=[],up:number[]=[];
  const cells=new Map<number,number>();
  for(const i of fine.keys())for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){
   const k=i+x+y*width,r=Math.hypot(x,y);
   cells.set(k,Math.max(cells.get(k)??0,Math.min(1,(4-r)/3)));
  }
  weights.clear();
  const p=storm.pool;
  for(const i of cells.keys()){
   const {x,y}=centreOf(i),part=fine.get(i)?.geometry;
   const offset=film.length;
   function add(u:number,h:number,v:number,weight=1){
    points.push(u,h,-v);up.push(0,1,0);
    film.push(grade(u,v)-h>.004?0:weight);
   }
   if(part){
    const pos=part.attributes.position;
    for(let k=0;k<pos.count;k++)add(pos.getX(k),pos.getY(k),-pos.getZ(k));
    const a=part.index!;
    for(let k=0;k<a.count;k++)indices.push(offset+a.getX(k));
   }else{
    // Share the radial falloff across neighbouring corners.
    for(const dy of [-1,1])for(const dx of [-1,1]){
     const u=x+dx*.5,v=y+dy*.5;
     const w=Math.max(...[i,i+dx,i+dy*width,i+dx+dy*width].map(k=>cells.get(k)??0));
     add(u,grade(u,v),v,w);
     if(u>=p.x0&&u<=p.x0+p.nx&&v>=p.n0&&v<=p.n0+p.ny)
      weights.set(u-p.x0+(v-p.n0)*(p.nx+1),w);
    }
    indices.push(offset,offset+1,offset+3,offset,offset+3,offset+2);
   }
  }
  const g=skin.geometry;g.dispose();
  g.setAttribute("position",new T.Float32BufferAttribute(points,3));
  g.setAttribute("normal",new T.Float32BufferAttribute(up,3));
  g.setAttribute("deep",new T.Float32BufferAttribute(film,1));
  g.setAttribute("rim",new T.Float32BufferAttribute(film,1));
  g.setIndex(indices);g.computeBoundingSphere();wetness=-1;damp();match();
 }
 if(skin&&water){
  // Original water writes depth first. No double tint where it covers the bank.
  water.mesh.material.depthWrite=true;
  skin.renderOrder=7;skin.visible=false;skin.name="Damp rim";field.add(skin);
 }
 const streaks=new Float32Array(6*780);
 // Separate the three axes so the drops don't form bands when seen from the cab.
 let seed=76543;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const drops=Float32Array.from({length:780*3},random);
 const rain=new T.LineSegments(keep(new T.BufferGeometry()),keep(new T.LineBasicMaterial({color:0xbce7ff,transparent:true,opacity:.48,depthWrite:false})));
 if(water){
  water.mesh.material.color.setHex(0x148aae);
  rain.geometry.setAttribute("position",new T.BufferAttribute(streaks,3));
  rain.frustumCulled=false;rain.visible=false;base.add(water.mesh,rain);
 }
 // Optional paint only. Never contribute to contacts or terrain.
 const marks=guide.filter((_,i)=>i%10===0);
 const arrows=keep(new T.InstancedMesh(keep(new T.BoxGeometry(.71,.035,.145)),keep(new T.MeshBasicMaterial({color:mint})),marks.length*2));
 arrows.visible=false;field.add(arrows);
 let lastRevision=-1;
 // The footprint follows the rear axle and the loose volume in the bed.
 const ring=new T.Mesh(keep(new T.RingGeometry(.91,1,40)),keep(new T.MeshBasicMaterial({color:mint,side:T.DoubleSide})));
 ring.rotation.x=-Math.PI/2;ring.name="Local tip footprint";ring.visible=false;field.add(ring);
 const draw=(truck?:Truck)=>{
  const mark=truck&&job.localTip(truck);
  ring.visible=!!mark&&!job.busy;
  if(mark){ring.position.set(mark.x,job.ground(mark.x,mark.y)+.085,-mark.y);ring.scale.setScalar(mark.r)}
  arrows.visible=!!job.tooth&&job.bed>0&&!job.excavating;
  if(arrows.visible&&lastRevision!==job.tooth!.removedML){
   lastRevision=job.tooth!.removedML;
   marks.forEach(({x,y,h},i)=>{
    for(const side of [-1,1]){
     const a=h+side*.68,px=x-.29*Math.cos(a),py=y-.29*Math.sin(a);
     arrows.setMatrixAt(2*i+(side+1)/2,new T.Matrix4().makeRotationY(a).setPosition(px,job.ground(px,py)+.055,-py));
    }
   });
   arrows.instanceMatrix.needsUpdate=true;arrows.computeBoundingSphere();
  }
  if(water){
   const storm=job.tooth!.shower,p=storm.pool;
   time.value=performance.now()/1000;
   water.update(p,storm.active);
   rain.visible=storm.active;
   if(rain.visible&&p){
    for(let k=0;k<780;k++){
     const i=6*k,u=drops[k*3],v=drops[k*3+1];
     const c=Math.floor(v*p.ny)*p.nx+Math.floor(u*p.nx);
     const h=Number.isFinite(p.floor[c])?p.floor[c]+p.depth[c]:-100;
     const y=(drops[k*3+2]*9+time.value*(11+u*2))%9;
     streaks[i]=p.x0+u*p.nx*p.cell+(9-y)*.09;streaks[i+1]=h+9-y;streaks[i+2]=-p.n0-v*p.ny*p.cell;
     streaks[i+3]=streaks[i]+.026;streaks[i+4]=streaks[i+1]+.29;streaks[i+5]=streaks[i+2];
    }
    rain.geometry.attributes.position.needsUpdate=true;
   }
  }
  const lip=machine.draw();
  cuts.forEach((b,i)=>{if(job.historic)b.position.y=-.25*(1+job.layers[i]);else b.visible=!job.removed.has(i)});
  if(job.crawler){
   if(lastCut!==job.cut){
    if(job.tooth){
     const refresh=new Set<number>();
     for(const id of job.tooth.changed)for(const d of [0,1,-1,width,-width])if(job.layers[id+d])refresh.add(id+d);
     refresh.forEach(redraw);
    }else excavate(job.bite);
    lastCut=job.cut;
    for(const heap of piles)heap.mesh.position.y=heap.mesh.scale.y*.25+job.ground(heap.x,heap.y);
   }
   wetLip();
   const aim=job.crawler.aim,{x,y}=centreOf(aim);
   const canDeepen=job.tooth?job.crawler.depth(aim)>0:job.layers[aim]<2&&job.crawler.depth(aim)>=(job.layers[aim]+1)*.3;
   for(const piece of cursor.children)(piece as T.Mesh).material=materials.get(canDeepen?mint:red)!;
   cursor.visible=job.excavating&&!job.bucket&&!job.busy;
   cursor.position.set(x,job.ground(x,y)+.025,-y);cursor.scale.set(1.09,1,.76);
  }else{
  cursor.visible=job.excavating&&!job.bucket&&!job.busy&&job.next!==undefined&&job.bed<job.capacity;
  if(cursor.visible){const c=cell(job.next!);cursor.position.set(c.x,job.historic?job.ground(c.x,c.y):0,-c.y)}
  }
  const progress=job.busy?job.time/job.duration:0;
  crumbs.forEach((b,i)=>{
   const u=(progress-.43)*8-i*.033;
   if(job.phase==="Tipping"&&truck){
    const t=(progress-.32)*5-i*.024;
    b.visible=t>=0&&t<=1;
    if(b.visible){
     const f=2.18+2.07*t,l=Math.sin(i*5)*.45,c=Math.cos(truck.h),s=Math.sin(truck.h);
     const x=truck.x-f*c-l*s,y=truck.y-f*s+l*c;
     b.position.set(x,job.ground(x,y)+1.24*(1-t*t),-y);b.rotation.z=t*7;
    }
    return;
   }
   b.visible=job.phase==="Loading"&&u>=0&&u<=1;
   if(b.visible){b.position.set(lip[0]+Math.sin(i*17)*.3,lip[1]+((job.crawler?job.ground(job.target.x,job.target.y):0)+(job.side ? .12 : 1.53)-lip[1])*u*u,lip[2]-6+Math.cos(i*13)*.26);b.rotation.z=u*5+i}
  });
  if(job.tooth&&job.tooth.loader.revision!==lastRehandle){
   lastRehandle=job.tooth.loader.revision;
   for(const h of piles){field.remove(h.mesh);h.mesh.geometry.dispose()}
   piles.length=0;piled=0;
  }
  while(piled<job.piles.length){
   const p=job.piles[piled++];
   let heap=piles.find(a=>Math.hypot(p.x-a.x,p.y-a.y)<(job.tooth?0.05:1.5));
   if(!heap){
    heap={x:p.x,y:p.y,litres:0,mesh:new T.Mesh(new T.ConeGeometry(1,.5,16),materials.get(soil))};
    piles.push(heap);field.add(heap.mesh);
   }
   heap.litres+=p.litres*job.swell;
   const r=radius(heap.litres,1);
   heap.mesh.scale.setScalar(r);heap.mesh.position.set(heap.x,r*.25+(job.crawler?job.ground(heap.x,heap.y):0),-heap.y);
  }
 };
 return Object.assign(draw,{mountFill,house:machine.house,inspect,dispose(){inspect?.dispose();machine.dispose();for(const r of resources)r.dispose()}});
}
