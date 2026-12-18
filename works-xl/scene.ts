import * as T from "three";
import {Heat,xl,points,edges,segment,type Segment} from "./track";
import {Contraction,closed} from "./contraction";
export type Game=Heat|Contraction;
const colors=[0xffad32,0x6ae2c0,0xd95d3a,0x9dbafa,0xbc9ef3,0xffdf72,0x9faeb7,0xbb4341];
export function scene(canvas:HTMLCanvasElement){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(1280,800,false);
 const world=new T.Scene(),camera=new T.PerspectiveCamera(56,1.6,.15,1250);
 world.background=new T.Color(0xcce4e8);world.fog=new T.FogExp2(0xcce4e8,.0026);
 const sun=new T.DirectionalLight(0xffebcd,2.3);sun.position.set(160,270,105);
 world.add(sun,new T.HemisphereLight(0xe2f3ff,0xadb2a6,1.7));
 const cube=new T.BoxGeometry(),materials=new Map<number,T.MeshLambertMaterial>();
 function material(c:number){if(!materials.has(c))materials.set(c,new T.MeshLambertMaterial({color:c}));return materials.get(c)!}
 const boxes=new Map<number,T.Matrix4[]>(),obj=new T.Object3D();
 function box(x:number,y:number,z:number,w:number,d:number,h:number,c:number,rot=0){
  if(!boxes.has(c))boxes.set(c,[]);obj.position.set(x,z,-y);obj.scale.set(w,h,d);obj.rotation.y=rot;obj.updateMatrix();
  boxes.get(c)!.push(obj.matrix.clone());
 }
 const flush=(g:T.Group|T.Scene)=>{
  for(const [c,list] of boxes){const mesh=new T.InstancedMesh(cube,material(c),list.length);
   list.forEach((m,i)=>mesh.setMatrixAt(i,m));g.add(mesh)}
  boxes.clear();
 };
 box(0,0,-.3,1300,1000,.5,0xa4afa4);
 function stripe(p:Segment,at:number,side:number,len:number,w:number,c:number,z=.055){
  box(p.x+p.dx*at-p.dy*side,p.y+p.dy*at+p.dx*side,z,len,w,.025,c,Math.atan2(p.dy,p.dx));
 }
 for(const id in edges){
  const p=segment(id,edges[id].a),r=p.width/2;
  stripe(p,p.len/2,0,p.len+p.width,p.width,0x53616b,.005);
  for(const sign of [-1,1]){
   stripe(p,p.len/2,sign*(r-.24),Math.max(1,p.len-7),.13,0xf5ecda);
   for(let i=9;i<p.len-6;i+=22){
    box(p.x+p.dx*i-p.dy*sign*(r+.45),p.y+p.dy*i+p.dx*sign*(r+.45),.53,.16,.16,1,0xe9dfc9);
    box(p.x+p.dx*i-p.dy*sign*(r+.45),p.y+p.dy*i+p.dx*sign*(r+.45),.9,.18,.18,.26,0xff8433);
   }
  }
  for(let i=5;i<p.len-3;i+=8)stripe(p,i,0,3,.13,0xd6cdae);
 }
 for(const pad of xl.reloadPads){
  const p=segment(pad.edgeId,edges[pad.edgeId].a);
  for(let i=-2;i<=2;i++)stripe(p,pad.progressFromA*p.len+i,pad.offsetM,.6,2.4,0x48e2b8,.1);
 }
 for(const {boundsM:b} of xl.districts){
  const x=(b.x[1]+b.x[0])/2,y=(b.y[1]+b.y[0])/2;
  for(let j=0;j<3;j++)box(x+6*j-6,y,3+j,5,13,6+j*2,0xbfc8ca);
 }
 for(let i=0;i<80;i++){
  const x=-632+i*16,y=i%2?461:-463,h=5+(i*37%23);
  box(x,y,h/2,13,29,h,i%3?0x889ba4:0x72868e);
  box(x,y,h,13.3,29.3,.52,0xe6e3d2);
 }
 for(const x of [-530,-480,-430,470,520,570])for(const y of [-367,357]){
  box(x,y,10,3,3,20,0xb97b3e);box(x,y,20,43,2.4,2.4,0xf4ae41);box(x+18,y,15,.22,.22,10,0x353c41);
 }
 flush(world);
 const markers=new T.Group();world.add(markers);
 function truck(i:number){
  const group=new T.Group(),paint=colors[i],dark=0x263742;
  function part(x:number,y:number,z:number,w:number,h:number,d:number,c:number){
   const m=new T.Mesh(cube,material(c));m.position.set(x,y,z);m.scale.set(w,h,d);group.add(m);
  }
  part(0,.72,0,2.12,.68,4.74,dark);part(0,1.43,-1.18,2.14,1.6,2.25,paint);
  part(0,1.78,-1.15,2.17,.65,2.28,0x27536a);part(0,2.28,-1.18,2.26,.17,2.39,paint);
  part(0,2.48,-1.2,.78,.18,.37,0xff7b13);part(0,1.08,1.14,2.25,.2,2.42,paint);
  for(const s of [-1,1]){
   part(s*1.04,1.35,1.15,.18,.62,2.44,paint);part(s*.8,.8,2.4,.42,.22,.08,0xf34c2c);
   part(s*.96,1.93,-1.16,.12,.74,2.24,paint);
   for(const z of [1.48,-1.39]){
    const wheel=new T.Mesh(new T.CylinderGeometry(.49,.49,.37,12),material(0x18242a));
    wheel.rotation.z=Math.PI/2;wheel.position.set(1.01*s,.55,z);group.add(wheel);
   }
  }
  part(0,1.34,2.25,2.16,.59,.13,paint);part(0,1.34,2.33,1.66,.1,.04,0xfff2ce);
  world.add(group);return group;
 }
 const rigs=colors.map((_,i)=>truck(i));let current:Game|undefined;
 function route(game:Game){
  for(const m of [...markers.children]){markers.remove(m);if(m instanceof T.InstancedMesh)m.dispose()}
  if(game instanceof Heat)for(const p of game.track.path){
   stripe(p,p.len/2,-p.width/2+.46,p.len,.24,0x32dabb,.09);
   for(let i=7;i<p.len;i+=22)for(const sign of [-1,1]){
    const u=p.x+p.dx*i-p.dy*sign*.36,v=p.y+p.dy*i+p.dx*sign*.36;
    box(u,v,.115,1,.19,.025,0x60efc3,Math.atan2(p.dy,p.dx)-sign*.66);
   }
   if(p.start===0||p.name!==game.track.path[game.track.path.indexOf(p)-1]?.name){
    for(const s of [-1,1])box(p.x-p.dy*s*(p.width/2+1.1),p.y+p.dx*s*(p.width/2+1.1),3.1,.32,.32,6.2,0x193947);
    box(p.x,p.y,6.12,.54,p.width+2.45,.85,0xf7a932,Math.atan2(p.dy,p.dx));
   }
  }else for(const id of closed){const p=segment(id,edges[id].a);stripe(p,p.len/2,0,p.len,.55,0xee7249,.12)}
  flush(markers);current=game;
 }
 return (game:Game)=>{
  if(current!==game)route(game);
  const poses=game instanceof Heat?game.drivers.map(c=>game.pos(c)):game.crews.map(c=>game.pos(c));
  rigs.forEach((rig,i)=>{
   const p=poses[i];rig.visible=!!p&&(game instanceof Heat?game.tick>=game.slot(i)*54||i===0:!game.crews[i].ko&&game.crews[i].shuttle);
   if(!p)return;rig.position.set(p.x,.06,-p.y);rig.rotation.y=Math.atan2(-p.dx,p.dy);
  });
  const p=poses[0],ahead=game instanceof Heat?game.pos(game.drivers[0],16):{x:p.x+p.dx*16,y:p.y+p.dy*16};
  const a=Math.atan2(ahead.y-p.y,ahead.x-p.x);
  camera.position.set(p.x-13*Math.cos(a),7.4,-p.y+13*Math.sin(a));camera.lookAt(ahead.x,1.2,-ahead.y);
  renderer.render(world,camera);
 };
}
