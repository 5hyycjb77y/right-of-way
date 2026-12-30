import {batchApron} from "./batch-apron";
import {hoist} from "../station9/climb-routes";
import {salvageSite} from "../station9/salvage-site";
import * as T from "three";
import {creekEnabled,cutWidth} from "../station9/creek-view";
import {X as creekX} from "../station9/creek-grade";
import {draped,turf as hillTurf,low as hillStart} from "../station9/hill-road";
import {Heat,xl,edges,segment,type Segment} from "./track";
import {Contraction,closed} from "./contraction";
import {FilledHeat,FilledContraction} from "./filled";
import {tourHeading} from "./tour";
import type {Box} from "./machine";
export type Game=Heat|Contraction;
export const colors=[0xffad32,0x6ae2c0,0xd95d3a,0x9dbafa,0xbc9ef3,0xffdf72,0x9faeb7,0xbb4341];
const steel=0x1d3544,white=0xfff4d8,gold=0xffb529;

// One palette per mesh. Switching a signal or advancing a hinge only changes
// instance data. Size is learned on the first draw and can grow on overflow.
function batch(world:T.Scene,material:T.Material,geometry:T.BufferGeometry){
 let count=0,mesh:T.InstancedMesh|undefined;
 const m=new T.Matrix4(),palette=new Map<number,T.Color>();
 const put:Box=(x,y,z,w,d,h,col,yaw=0,pitch=0)=>{
  if(!mesh||count>=mesh.instanceMatrix.count){
   const previous=mesh;
   mesh=new T.InstancedMesh(geometry,material,previous?count*2:128);
   mesh.setColorAt(0,new T.Color());mesh.frustumCulled=false;
   mesh.castShadow=mesh.receiveShadow=true;
   if(previous){
    mesh.instanceMatrix.array.set(previous.instanceMatrix.array);
    mesh.instanceColor!.array.set(previous.instanceColor!.array);
    world.remove(previous);previous.dispose();
   }
   world.add(mesh);
  }
  // Yaw about world up, pitch about local -Y in Works. Three's Y is up.
  const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(pitch),v=Math.sin(pitch);
  m.set(w*c*u,-h*c*v,d*s,x, w*v,h*u,0,z, -w*s*u,h*s*v,d*c,-y, 0,0,0,1);
  if(!palette.has(col))palette.set(col,new T.Color(col));
  mesh.setMatrixAt(count,m);mesh.setColorAt(count++,palette.get(col)!);
 };
 function flush(){
  if(!mesh)return;
  mesh.count=count;mesh.visible=count>0;
  mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=true;
  count=0;
 }
 /** Boxes already laid, folded away out of sight. The rest keep their places. */
 function drop(at:number[]){
  m.makeScale(0,0,0).setPosition(0,-500,0);
  for(const i of at)mesh!.setMatrixAt(i,m);
  mesh!.instanceMatrix.needsUpdate=true;
 }
 return {put,flush,drop,laid:()=>count};
}
 function stripe(box:Box,p:Segment,at:number,side:number,len:number,w:number,c:number,z=.055){
  box(p.x+p.dx*at-p.dy*side,p.y+p.dy*at+p.dx*side,z,len,w,.022,c,Math.atan2(p.dy,p.dx));
 }
export function xlGround(b:Box,low:boolean,yard:Pick<import("./filled").Yard,"machines">|undefined,station=false,bowl=false){
  const filled=!!yard;
  if(station){
   // Leave the Station 9 earthwork open all the way down to the trench.
   const creek=creekEnabled();
   const turf=(x:number,y:number,r:number,t:number)=>{
    // The hills bring their own ground.
    if(creek)t=Math.min(t,hillStart);
    if(y>=t)return;
    const tile=(l:number,s:number,e:number,n:number)=>b((l+e)/2,(s+n)/2,-.26,e-l,n-s,.5,0x96a982);
    if(!creek||r<=creekX-cutWidth||x>=creekX+cutWidth)return tile(x,y,r,t);
    tile(x,y,creekX-cutWidth,t);tile(creekX+cutWidth,y,r,t);
   };
   const north=bowl&&(globalThis as any).ROW_ROAM;
   if(north){
    // Same world extents as the expanded dig mesh. Keep the Station 9 opening.
    turf(-800,-430,800,-255);
    turf(-800,-255,-652.5,110);turf(-332.5,-255,800,5);
    turf(-332.5,5,21,88);turf(128,5,800,88);
    turf(-332.5,88,800,110);turf(-800,110,800,620);
   }else if(bowl){
    turf(-800,-430,800,-255);turf(-800,-55,800,5);
    turf(-800,-255,-572.5,-55);turf(-372.5,-255,800,-55);
   }else turf(-800,-430,800,5);
   if(!north){turf(-800,88,800,620);turf(-800,5,21,88);turf(128,5,800,88)}
  }else b(0,0,-.36,1600,1240,.5,0x9aa88e);
  // A distant port skyline. Only outside the playable fence.
  for(const s of [-1,1])for(let i=0;i<38;i++){
   if(station&&(s<0||creekEnabled()))continue;
   const h=7+(i*37%23);
   b(-740+i*40,s*532,h/2,31,38,h,i%3?0x889ba4:0x72868e);
   b(-740+i*40,s*532,h+.2,32,39,.62,0xe6e3d2);
  }
  for(const {boundsM:{x:[l,r],y:[bot,top]},zoneId} of xl.districts){
   const x=(r+l)/2,y=(top+bot)/2;
   if(!filled){
    for(let j=0;j<3;j++)b(x+6*j-6,y,3+j,5,13,6+j*2,0xbfc8ca);
   }else{
    b(x,y,-.078,r-l,top-bot,.05,zoneId==="zone-dig"?0xbe9668:0xb8b8a8);
    for(let i=l+8;i<r;i+=8)b(i,y,-.049,.06,top-bot,.01,0x828a86);
    for(let j=bot+8;j<top;j+=8)b(x,j,-.049,r-l,.06,.01,0x828a86);
   }
  }
  if(filled){
   b(-6,0,-.024,20,222,.02,0x34858d);
   for(const x of [-16.6,4.6])b(x,0,-.03,1.15,220,.05,0x728287);
   for(let j=0;j<52;j++)b(-14+j*11%16,j*4-103,-.011,1.9,.15,.005,0x70b2af);
   // Keep the gallery approach visible along the original step-free route.
   b(243,19.25,-.016,1.5,25.5,.02,white);
   for(let j=8;j<32;j+=2)b(243,j,.004,1.38,.24,.018,0x328984);
  }
  for(const id in edges){
   const p=segment(id,edges[id].a),r=p.width/2;
   if(station&&bowl&&p.x===-600&&p.dx===0&&p.y===-420){
    for(const [from,to] of [[-420,-201],[-103,10]]){
     const len=to-from,mid=(from+to)/2;
     b(-600,mid,.015,p.width,len,.03,0x47545b);
     for(const sign of [-1,1])b(-600+sign*(r-.24),mid,.05,.13,len,.022,white);
     for(let n=from+4;n<to-3;n+=8)b(-600,n,.05,.13,3,.022,0xd6cdae);
     for(const sign of [-1,1])b(-600+sign*r,from===-420?to:from,.45,.25,.25,.9,0xff8433);
    }
    continue;
   }
   if(station&&p.lane==="lane-north-bridge"){
    // The TIN supplies the road surface across the approach.
    const west=Math.min(p.x,p.x+p.dx*p.len),east=Math.max(p.x,p.x+p.dx*p.len);
    // The removable deck at North Road must have a real opening beneath it.
    const work=creekEnabled()&&new URLSearchParams(location.search).get("start")==="crossing";
    for(const [from,to] of work?[[west,creekX-3.5],[creekX+3.5,15],[140,east]]:[[west,15],[140,east]])
     if(to>from)b((from+to)/2,10,-.01,to-from,10,.02,0x47545b);
    continue;
   }
   // Free Drive replaces only the two freight crests. Keep the coast junction and the recorded race intact.
   if(station&&p.x===0&&p.y===-420&&p.dx===1&&p.len===600){
    for(const [a,z] of [[-6,60],[420,606]]){
     stripe(b,p,(a+z)/2,0,z-a,p.width+1.25,0x858a85,-.009);
     stripe(b,p,(a+z)/2,0,z-a,p.width,0x47545b,.015);
    }
    for(const side of [-1,1])for(const [a,z] of [[5,60],[420,492.5],[507.5,596.5]])
     stripe(b,p,(a+z)/2,side*(r-.24),z-a,.13,white);
    for(let i=5;i<p.len-3;i+=8)if((i<58||i>422)&&Math.abs(i-500)>=9&&Math.abs(i-24)>3)stripe(b,p,i,0,3,.13,0xd6cdae);
    continue;
   }
   stripe(b,p,p.len/2,0,p.len+p.width+.55,p.width+1.25,0x858a85,-.009);
   stripe(b,p,p.len/2,0,p.len+p.width,p.width,0x47545b,.015);
   // Leave a 15 m opening for the coast road across the south loop.
   const coast=station&&p.y===-420&&p.dy===0&&p.x<492.5&&p.x+p.dx*p.len>507.5;
   // At North Transfer stop the raised paint outside the rotating plate.
   // Keep the actual asphalt and the separate competition map unchanged.
   const atDeck=station&&p.x===0&&p.y===245;
   const toDeck=station&&p.x+p.dx*p.len===0&&p.y+p.dy*p.len===245;
   for(const sign of [-1,1]){
    if(coast){
     for(const [a,z] of [[3.5,492.5-p.x],[507.5-p.x,p.len-3.5]])stripe(b,p,(a+z)/2,sign*(r-.24),z-a,.13,white);
    }else if(station&&p.y===-245&&p.dy===0&&p.x+p.len===345){
     // End the perimeter stripe before the first flared shoulder.
     stripe(b,p,p.len/2-2,sign*(r-.24),p.len-11,.13,white);
    }else if(atDeck||toDeck){
     const a=atDeck?6.6:3.5,z=p.len-(toDeck?6.6:3.5);
     if(z>a)stripe(b,p,(a+z)/2,sign*(r-.24),z-a,.13,white);
    }else stripe(b,p,p.len/2,sign*(r-.24),Math.max(1,p.len-7),.13,white);
    for(let i=9;i<p.len-6;i+=low?44:22){
     const x=p.x+p.dx*i-p.dy*sign*(r+.45),y=p.y+p.dy*i+p.dx*sign*(r+.45);
     if(station&&Math.abs(x-500)<10&&Math.abs(y+420)<15)continue;
     b(x,y,.52,.16,.16,1,white);b(x,y,.9,.18,.18,.25,0xff8433);
    }
   }
   for(let i=5;i<p.len-3;i+=8){
    if(atDeck&&i<8.1||toDeck&&p.len-i<8.1)continue;
    if(!coast||Math.abs(p.x+i-500)>=9)stripe(b,p,i,0,3,.13,0xd6cdae);
   }
  }
  for(const pad of xl.reloadPads){
   const p=segment(pad.edgeId,edges[pad.edgeId].a);
   for(let i=-2;i<=2;i++)stripe(b,p,pad.progressFromA*p.len+i,pad.offsetM,.6,2.4,0x48e2b8,.095);
  }
  if(yard)for(const m of yard.machines){
   // Ground contacts and short, directional shadows. No shadow-map pass.
   for(const [x,y,u,v] of m.solids??[]){
    b((x+u)/2+.7,(y+v)/2+.6,-.018,u-x+1.7,v-y+1.4,.01,0x6c786f);
   }
   m.build?.(b);
  }
}
/** Lays the whole map once. The answer folds a machine's boxes away when a model takes their place. */
export function staticXL(world:T.Scene,yard:import("./filled").Yard,bowl=false,live=false,stadium=false){
 const mat=new T.MeshLambertMaterial(),blocks=batch(world,mat,new T.BoxGeometry()),poles=batch(world,mat,new T.CylinderGeometry(.5,.5,1,10));
 const laid=new Map<string,[typeof blocks,number][]>();
 let owner:[typeof blocks,number][]|undefined;
 const box:Box=(x,y,z,w,d,h,c,yaw,pitch,shape)=>{
  // Remove the flat ground, paint and road over the sunken field and
  // service ramp. Preserve all portions of each rectangle outside the cuts.
  if(stadium&&!pitch&&!shape&&z<.12&&z>-.5&&(!yaw||Math.abs(Math.sin(2*yaw))<1e-8)){
   if(yaw&&Math.abs(Math.sin(yaw))>.99)[w,d]=[d,w];
   yaw=0;
   const L=x-w/2,R=x+w/2,B=y-d/2,T=y+d/2;
   for(const [l,b,r,t] of [[-582.5,-265,-362.5,-45],[-362.5,-161.7,-331.75,-148.3]]){
    if(L>=r-1e-7||R<=l+1e-7||B>=t-1e-7||T<=b+1e-7)continue;
    const strip=(a:number,s:number,e:number,n:number)=>{
     if(e-a>.00001&&n-s>.00001)box((a+e)/2,(s+n)/2,z,e-a,n-s,h,c);
    };
    strip(L,B,l,T);strip(r,B,R,T);strip(Math.max(l,L),B,Math.min(r,R),b);strip(Math.max(l,L),t,Math.min(r,R),T);
    return;
   }
  }
  // The salvage pad already fills this rectangle. Keep the long grass
  // triangles out from under its asphalt, including across the N 88 seam.
  if(c===0x96a982&&!yaw&&!pitch&&!shape){
   const [l,b,r,t]=salvageSite.pad,L=x-w/2,R=x+w/2,B=y-d/2,T=y+d/2;
   if(L<r&&R>l&&B<t&&T>b){
    const strip=(a:number,s:number,e:number,n:number)=>{
     if(a<e&&s<n)blocks.put((a+e)/2,(s+n)/2,z,e-a,n-s,h,c);
    };
    strip(L,B,l,T);strip(r,B,R,T);
    strip(Math.max(l,L),B,Math.min(r,R),b);
    strip(Math.max(l,L),t,Math.min(r,R),T);
    return;
   }
  }
  const to=shape==="cylinder"?poles:blocks;
  owner?.push([to,to.laid()]);to.put(x,y,z,w,d,h,c,yaw,pitch);
 };
 const owned=(id:string,draw:()=>void)=>{
  if(!laid.has(id))laid.set(id,[]);
  owner=laid.get(id);draw();owner=undefined;
 };
 const machines=yard.machines.map(m=>({...m,build:(b:Box)=>owned(m.id,()=>m.build?.(b))}));
 xlGround(draped(box),false,{machines},true,bowl);
 for(const m of yard.machines)if(!live||!/^T\d\d$/.test(m.id))owned(m.id,()=>m.move?.(box,0));
 if(live)batchApron(box);
 // T23 rotary bender in the free-drive yard. Keep the rollers, service
 // panels and pendant on the original plinth. The live draw head stays clear.
 if(yard.machines.some(m=>m.id==="T23")){
  const ink=0x203847,alloy=0xb1c7c8,amber=0xf6ab27;
  for(const s of [-1,1]){
   const face=32+3.04*s;
   for(const x of [201.61,204.61,207.61,210.61,213.63]){
    box(x,face,.85,2.71,.108,.948,ink);
    box(x,face+s*.068,.85,2.59,.048,.832,0x177880);
    for(const a of [-1,1])box(x+a*1.096,face+s*.105,1.08,.163,.04,.09,alloy);
    for(let j=0;j<4;j++)box(x,face+s*.105,.575+j*.089,1.31,.061,.047,ink);
   }
   box(207.5,face,1.402,15,.135,.086,amber);
   box(210.56,face+s*.194,1.616,1.479,.347,.802,ink);
   box(210.32,face+s*.382,1.71,.706,.047,.298,0x44dcbe);
   for(let j=0;j<3;j++)box(210.836,face+s*.382,1.39+j*.171,.264,.06,.088,[0xff4326,amber,alloy][j]);
  }
  for(const x of [202.5,205.5,208.5]){
   box(x,31.16,1.682,.613,1.179,.47,ink);
   for(const s of [-1,1]){
    const y=31.16+s*.313;
    box(x,y,1.982,.46,.46,.5,alloy,0,0,"cylinder");
    box(x,y,2.236,.293,.293,.06,ink,0,0,"cylinder");
   }
  }
  box(209.5,32,2.311,1.017,1.017,.06,alloy,0,0,"cylinder");
  box(209.5,32,2.385,.388,.388,.089,ink,0,0,"cylinder");
 }
 // Follow the crane base to the ring. These paint strips share the
 // static map batch so looking down never wakes the vertical ladder mesh.
 const hx=hoist.x,hy=hoist.y,orange=0xff6520,amber=0xffb727;
 for(const s of [-1,1]){
  const x=s<0?-1.521:2.18;
  box(hx+x,hy-.56,.04,.207,3,.021,amber);
  box(hx+s*(s<0?1.27:1.67),hy-2.04,.04,s<0?.638:1.25,.23,.021,amber);
  for(const q of [-1,1])box(hx+s*1.18,hy-2.04+q*.143,.045,.586,.17,.026,amber,s*q*.697);
  for(let j=0;j<8;j++)box(hx+s*(j+.5)*.114,hy-3.32-j*.052,.051,.118,.49-j*.049,.02,orange);
 }
 box(hx,hy-3.38,.063,.055,.71,.022,0xfff5dc);
 blocks.flush();poles.flush();
 if(creekEnabled()){
  // The rolling grass wears the same material as the flat, so the seam does not show.
  const {xyz,idx}=hillTurf([creekX-cutWidth,creekX+cutWidth]),g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));g.setIndex(idx);g.computeVertexNormals();
  const hills=new T.InstancedMesh(g,mat,1);hills.setMatrixAt(0,new T.Matrix4());hills.setColorAt(0,new T.Color(0x96a982));
  hills.name="Rolling grass";hills.frustumCulled=false;hills.receiveShadow=true;world.add(hills);
 }
 return (id:string,keep:(i:number,count:number)=>boolean)=>{
  const mine=laid.get(id)??[];
  for(const to of [blocks,poles]){
   const at=mine.flatMap(([b,i],k)=>b===to&&!keep(k,mine.length)?[i]:[]);
   if(at.length)to.drop(at);
  }
 };
}
export function scene(canvas:HTMLCanvasElement,low=false){
 const renderer=new T.WebGLRenderer({canvas,antialias:!low,preserveDrawingBuffer:!low});
 renderer.setSize(low?640:1280,low?400:800,false);
 const world=new T.Scene(),camera=new T.PerspectiveCamera(62,1.6,.5,2300);
 const haze=new T.FogExp2(0xd2e4ea,.00112);
 world.background=haze.color;world.fog=haze;
 const sun=new T.DirectionalLight(0xffebcb,2.18);sun.position.set(-150,270,140);
 if(!low){
  const sky=new T.SphereGeometry(1860,24,32),pos=sky.getAttribute("position");
  const colors:number[]=[],tint=new T.Color(),blue=new T.Color(0x68aece);
  for(let i=0;i<pos.count;i++){
   tint.copy(haze.color).lerp(blue,Math.min(1,Math.max(0,pos.getY(i)/720)));
   colors.push(tint.r,tint.g,tint.b);
  }
  sky.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const dome=new T.Mesh(sky,new T.MeshBasicMaterial({side:T.BackSide,vertexColors:true,fog:false,depthWrite:false}));
  dome.onBeforeRender=()=>dome.position.copy(camera.position);
  world.add(dome,sun.target);
  renderer.shadowMap.enabled=true;sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.035;sun.shadow.bias=-.00012;
  Object.assign(sun.shadow.camera,{left:-102,right:102,top:102,bottom:-102,far:650});
  sun.shadow.camera.updateProjectionMatrix();
 }
 world.add(sun,new T.HemisphereLight(0xe4f5ff,0x9fa5a9,1.81));
 const material=new T.MeshLambertMaterial(),cube=new T.BoxGeometry();
 const cylinder=new T.CylinderGeometry(.5,.5,1,low?8:16);
 function layer(){
  const blocks=batch(world,material,cube),round=batch(world,material,cylinder);
  const box:Box=(x,y,z,w,d,h,col,yaw,pitch,shape)=>
   (shape==="cylinder"?round:blocks).put(x,y,z,w,d,h,col,yaw,pitch);
  return {box,flush(){blocks.flush();round.flush()}};
 }
 const base=layer(),live=layer(),path=layer();
 // Batch stationary parts in a padded viewing cone. A turn or 20 m of
 // travel refreshes it before anything on the visible verge can disappear.
 const terrain:{args:Parameters<Box>;size:number}[]=[];
 const retain:Box=(...args)=>terrain.push({args,size:Math.max(args[3],args[4],args[5])});
 const last=new T.Vector3(Infinity,0,0),dir=new T.Vector3(),heading=new T.Vector3();
 function visible(x:number,y:number,r:number){
  const u=x-camera.position.x,v=-y-camera.position.z,ahead=u*heading.x+v*heading.z;
  return ahead+r>=0&&Math.abs(u*heading.z-v*heading.x)<Math.max(.65,camera.aspect*.91)*ahead+2*r;
 }
 function refresh(overview:boolean){
  camera.getWorldDirection(dir);
  if(!overview&&last.distanceToSquared(camera.position)<400&&heading.dot(dir)>.98)return;
  last.copy(camera.position);heading.copy(dir);
  if(overview)last.x=Infinity;
  for(const {args,size} of terrain){
   const [x,y,z]=args,dx=x-camera.position.x,dy=y+camera.position.z;
   if(!overview&&(!visible(x,y,35+size)||z<26&&
     dx*dx+dy*dy>(size<1.5?125:size<6?210:size<15?365:810)**2))continue;
   base.box(...args);
  }
  base.flush();
 }
 let current:Game|undefined,built=false,groundCount=0;
 function ground(game:Game){
  const b=low?retain:base.box,filled=game instanceof FilledHeat||game instanceof FilledContraction;
  xlGround(b,low,filled?game.yard:undefined);
  if(!low)base.flush();
 }
 function route(game:Game){
  if(!built){ground(game);built=true;groundCount=terrain.length}
  // On the low tier cull the route arrows and distant gantries with the
  // static yard. Retain the ground when starting another course.
  if(low){terrain.length=groundCount;last.x=Infinity}
  const b=low?retain:path.box;
  if(game instanceof Heat)for(const p of game.track.path){
   stripe(b,p,p.len/2,-p.width/2+.46,p.len,.24,0x32dabb,.09);
   for(let i=7;i<p.len;i+=22)for(const sign of [-1,1]){
    const u=p.x+p.dx*i-p.dy*sign*.36,v=p.y+p.dy*i+p.dx*sign*.36;
    b(u,v,.104,1,.19,.025,0x60efc3,Math.atan2(p.dy,p.dx)-sign*.66);
   }
   if(p.start===0||p.name!==game.track.path[game.track.path.indexOf(p)-1]?.name){
    const at=Math.min(10,p.len/2),x=p.x+p.dx*at,y=p.y+p.dy*at;
    for(const s of [-1,1])b(x-p.dy*s*(p.width/2+1.1),y+p.dx*s*(p.width/2+1.1),3.1,.32,.32,6.2,steel);
    b(x,y,6.12,.54,p.width+2.45,.85,gold,Math.atan2(p.dy,p.dx));
   }
  }else for(const id of closed){const p=segment(id,edges[id].a);stripe(b,p,p.len/2,0,p.len,.55,0xee7249,.1)}
  if(!low)path.flush();
  current=game;
 }
 function truck(i:number,x:number,y:number,dx:number,dy:number){
  const paint=colors[i],a=Math.atan2(dy,dx);
  const b=(u:number,v:number,z:number,w:number,d:number,h:number,c:number)=>
   live.box(x+dx*u-dy*v,y+dy*u+dx*v,z,w,d,h,c,a);
  b(0,0,.127,5,2.45,.018,0x263239);
  b(0,0,.78,4.74,2.12,.68,steel);b(1.18,0,1.46,2.25,2.14,1.6,paint);
  b(1.15,0,1.83,2.28,2.17,.65,0x22455b);b(1.18,0,2.36,2.39,2.26,.17,paint);
  b(1.2,0,2.53,.37,.78,.18,0xff7b13);b(-1.14,0,1.14,2.42,2.25,.2,paint);
  for(const s of [-1,1]){
   b(-1.15,s*1.04,1.41,2.44,.18,.62,paint);
   b(1.16,s*.96,1.99,.24,.12,.74,paint);
   for(const u of [-1.48,1.39]){
    live.box(x+dx*u-dy*s,y+dy*u+dx*s,.56,.98,.98,.37,0x18242a,a+Math.PI/2,Math.PI/2,"cylinder");
   }
   b(-2.4,s*.8,.88,.09,.42,.22,0xff4236);
  }
  b(-2.25,0,1.4,.13,2.16,.59,paint);b(-2.33,0,1.4,.04,1.66,.1,white);
 }
 const nearby:number[]=[];
 function paint(game:Game,focus?:{x:number;y:number;dx:number;dy:number},overview=false,seat?:number){
  nearby.length=0;
  if(low)refresh(overview);
  else{
   sun.target.position.set(camera.position.x,0,camera.position.z);
   sun.position.copy(sun.target.position).add(new T.Vector3(-150,270,140));
   sun.castShadow=!overview;
  }
  if(game instanceof FilledHeat||game instanceof FilledContraction){
   for(const m of game.yard.machines)if(m.move){
    const [l,b,r,t]=m.area;
    if(low&&!overview&&!visible((l+r)/2,(b+t)/2,Math.max(12,r-l,t-b)))continue;
    if(!overview&&m.id!=="T07"&&m.id!=="T22"&&
     (camera.position.x<l-270||camera.position.x>r+270||-camera.position.z<b-270||-camera.position.z>t+270))continue;
    m.move(live.box,game.yard.clock(m.id));
   }
  }
  if(focus)truck(0,focus.x,focus.y,focus.dx,focus.dy);
  else if(game instanceof Heat){
   // Always submit released trucks at their authoritative poses. The cue is
   // a visibility aid, independent of contact or right of way.
   const followed=seat===undefined?undefined:game.pos(game.drivers[seat]);
   const drivers=seat===undefined?game.drivers:[game.drivers[seat],...game.drivers.filter(c=>c.i!==seat)];
   for(const c of drivers){
    if((seat===undefined?!!c.i:c.i!==seat)&&game.tick<game.slot(c.i)*54)continue;
    const p=game.pos(c),dir=game.index===4?tourHeading(game.track.path,c)??p:p;
    if(followed&&c.i!==seat){
     const x=p.x-followed.x,y=p.y-followed.y;
     // Check both headings so the same pair gets a cue in both chase views.
     const close=(a:{dx:number;dy:number})=>Math.abs(x*a.dx+y*a.dy)<5&&Math.abs(x*a.dy-y*a.dx)<2.45;
     if(close(p)||close(followed))nearby.push(c.i);
    }
    truck(c.i,p.x,p.y,dir.dx,dir.dy);
   }
  }
  live.flush();renderer.render(world,camera);
 }
 function chase(x:number,y:number,dx:number,dy:number){
  if(!current)return;
  const n=Math.hypot(dx,dy);
  dx/=n;dy/=n;
  camera.position.set(x-16.5*dx,7.75,-y+16.5*dy);
  camera.lookAt(x+16*dx,1.8,-y-16*dy);
  paint(current,{x,y,dx,dy});
 }
 function shot(x:number,y:number,z:number,u:number,v:number,w:number){
  if(!current)return;
  camera.position.set(x,z,-y);camera.lookAt(u,w,-v);
  haze.density=.00042;paint(current,undefined,true);haze.density=.00112;
 }
 // Fit the chase camera to the room or reel without stretching the scene.
 // Keep the low-tier pixel budget across phone rotations.
 let pixels=low?256000:1024000,previous=0,samples=0,slow=0;
 function resize(force=false){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h||!force&&Math.abs(camera.aspect-w/h)<.001)return;
  camera.aspect=w/h;camera.fov=w<h?73:62;camera.updateProjectionMatrix();
  last.x=Infinity;
  const scale=Math.min(1.5,Math.sqrt(pixels/(w*h)));
  renderer.setSize(Math.round(w*scale),Math.round(h*scale),false);
 }
 // A sustained miss on the low tier scales the 3D layer once per session.
 // A map break, loading pause or hidden tab is not a slow frame.
 function pace(){
  const now=performance.now(),ms=now-previous;previous=now;
  if(ms<5||ms>100)return;
  if(ms>21)slow++;
  if(++samples===48){
   if(slow>=10){pixels=144000;resize(true)}
   samples=slow=0;
  }
 }
 function render(game:Game,follow?:number){
  if(low&&pixels===256000)pace();
  const seat=follow??0;
  if(current!==game)route(game);
  const p=game instanceof Heat?game.pos(game.drivers[seat]):game.pos(game.crews[seat]);
  const turn=game instanceof Heat&&game.index===4?tourHeading(game.track.path,game.drivers[seat]):undefined;
  const ahead=turn?{x:p.x+16*turn.dx,y:p.y+16*turn.dy}:game instanceof Heat?game.pos(game.drivers[seat],16):{x:p.x+p.dx*16,y:p.y+p.dy*16};
  const a=Math.atan2(ahead.y-p.y,ahead.x-p.x);
  camera.position.set(p.x-16.5*Math.cos(a),7.75,-p.y+16.5*Math.sin(a));camera.lookAt(ahead.x,1.8,-ahead.y);
  paint(game,undefined,false,follow);
 }
 function dispose(){
  world.traverse(obj=>{
   if(obj instanceof T.InstancedMesh)obj.dispose();
   if(obj instanceof T.Mesh&&obj.geometry!==cube&&obj.geometry!==cylinder){obj.geometry.dispose();obj.material.dispose()}
  });
  sun.shadow.dispose();cube.dispose();cylinder.dispose();material.dispose();renderer.dispose();
 }
 return Object.assign(render,{chase,shot,resize,dispose,nearbyRivals:()=>nearby.slice(),stats:()=>({...renderer.info.render})});
}

// Share one slot of geometry between the rendered machines and the referee.
// Install a detailed replacement only once its whole group loaded.
export function yardView(scene:T.Scene,drive:import("../station9/live-yard").LiveYard){
 const material=new T.MeshLambertMaterial();
 const boxes=batch(scene,material,new T.BoxGeometry()),round=batch(scene,material,new T.CylinderGeometry(.5,.5,1,16));
 const overrides=new Map<string,{keep:(i:number,n:number)=>boolean;models:T.LOD[]}[]>();
 const lengths=new Map<string,number>();
 for(const {m} of drive.stations){
  let n=0;m.build?.(()=>n++);lengths.set(m.id,n);
 }
 const axis=new T.Vector3(1,-.107,0).normalize();
 function draw(){
  for(const {m,now} of drive.stations){
   const {shapes,t}=now,n=shapes.length,skip=lengths.get(m.id)!;
   const details=overrides.get(m.id);
   let cargo:T.Object3D|undefined;
   if(details)for(const {models} of details)for(const lod of models){
    if(m.id==="T07"){
     cargo=lod.getObjectByName("Suspended pallet");
     if(cargo){
      const [x,y,z]=shapes[n-3];
      cargo.position.set(x+224,z-.14,160-y);
      cargo.rotation.y=shapes[0][7]??0;
     }
    }
    if(m.id==="T05")lod.position.x=lod.userData.originX+now.offset;
    else for(const {object} of lod.levels){
     if(m.id==="T07"){
      const jib=object.getObjectByName("jib"),hook=object.getObjectByName("hook"),truck=object.getObjectByName("trolley");
      if(!jib||!hook||!truck)continue;
      const [x,y,z]=shapes[n-4];
      jib.rotation.y=truck.rotation.y=hook.rotation.y=shapes[0][7]??0;
      truck.position.set(x+224,59,160-y);hook.position.set(x+224,z+.5,160-y);
     }else if(m.id==="T02"){
      const drum=object.getObjectByName("drum");
      if(!drum)continue;
      drum.quaternion.setFromAxisAngle(axis,t%480*Math.PI/240);
      // The XL carrier below replaces the folded road chute.
      for(const name of ["gutter","fold"]){const node=object.getObjectByName(name);if(node)node.visible=false}
     }
    }
   }
   for(let i=0;i<n;i++){
    if(details){
     // Replace just the drum on the mixer. Keep the slung load below
     // the detailed hook as well as both reeving lines on the crane.
     const replaced=m.id==="T02"?i>=3&&i<=5:
      m.id==="T07"?i<n-6||i===n-4||!!cargo&&i>=n-3:details.some(s=>!s.keep(skip+i,skip+n));
     if(replaced)continue;
    }
    const [x,y,z,w,d,h,c,a,p,kind]=shapes[i];
    (kind==="cylinder"?round:boxes).put(x,y,z,w,d,h,c,a,p);
   }
  }
  boxes.flush();round.flush();
 }
 draw();
 return {draw,bind(id:string,keep:(i:number,n:number)=>boolean,models:T.LOD[]){
  if(!lengths.has(id))return;
  for(const lod of models)lod.userData.originX=lod.position.x;
  const list=overrides.get(id)??[];list.push({keep,models});overrides.set(id,list);
  draw();
 }};
}
