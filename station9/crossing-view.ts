import * as T from "three";
import {X,invert} from "./creek-grade";
import {Lift} from "./crane";
import {craneView} from "./crane-view";
import {createExcavator} from "./earth/index";
import {dig,carry} from "./earth-arm";
import {fishAt,type NorthJob} from "./crossing";

const steel=0x324857,white=0xf9efe0,amber=0xffb028,red=0xd94b25,teal=0x087e83,grey=0x99998a;
function release(...objects:T.Object3D[]){
 const materials=new Set<T.Material>(),geometry=new Set<T.BufferGeometry>();
 for(const obj of objects)obj.traverse(o=>{if(o instanceof T.Mesh){geometry.add(o.geometry);materials.add(o.material)}});
 geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
}
// The deck, utility support and stream bed are shared by the job and the ordinary trip.
function span(scene:T.Scene){
 const root=new T.Group();root.name="North Road • open arch";scene.add(root);root.position.set(X,0,-10);
 const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,12,8),mats=new Map<number,T.MeshStandardMaterial>();
 function mat(c:number){if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.68}));return mats.get(c)!}
 function box(p:T.Object3D,x:number,n:number,z:number,a:number,b:number,h:number,c:number,g:T.BufferGeometry=cube){
  const m=new T.Mesh(g,mat(c));p.add(m);m.position.set(x,z,-n);m.scale.set(a,h,b);m.castShadow=true;m.receiveShadow=true;return m;
 }
 function group(p:T.Object3D=root){const a=new T.Group();p.add(a);return a}
 function rod(p:T.Object3D,a:number[],b:number[],r:number,c:number){
  const v=new T.Vector3(a[0],a[2],-a[1]),u=new T.Vector3(b[0],b[2],-b[1]);
  const m=new T.Mesh(new T.CylinderGeometry(r,r,v.distanceTo(u),10),mat(c));p.add(m);
  m.position.lerpVectors(v,u,.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),u.sub(v).normalize());return m;
 }
 const arch=group(),services=group(),truss=group();
 const flex=[-1,1].flatMap(s=>[0,1].map(power=>{
  const tube=rod(root,[0,0,0],[0,0,1],power?.06:.155,power?0xf3be32:0x248bd1);
  const anchor=new T.Vector3(s*9.5,.32,4.4-power*.31);
  return ()=>{const end=services.position.clone().add(new T.Vector3(s*8,power*.17,-power*.31));
   tube.position.lerpVectors(anchor,end,.5);tube.scale.y=anchor.distanceTo(end);
   tube.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(anchor).normalize())};
 }));
 function pave(p:T.Group,color:number){
  box(p,0,0,-.07,7,10,.32,color);box(p,0,0,.104,2,.14,.028,0xffda6c);
  for(const s of [-1,1])box(p,0,s*4.88,.11,7,.16,.03,white);
 }
 pave(arch,0x47545b);
 for(const d of [-1,1]){
  box(truss,0,-7.7+d*.48,.3,16,.14,.4,steel);
  for(let j=0;j<8;j++)rod(truss,[-8+j*2,-7.7+d*.48,.48],[-7+j*2,-7.7+d*.48,1.5],.065,amber);
  for(let j=0;j<8;j++)rod(truss,[-7+j*2,-7.7+d*.48,1.5],[-6+j*2,-7.7+d*.48,.48],.065,amber);
  box(truss,0,-7.7+d*.48,1.5,16,.12,.12,amber);
  box(truss,d*7.87,-7.7,-.18,.52,1.35,.94,grey);
 }
 rod(services,[-8,0,0],[8,0,0],.21,0x248bd1);rod(services,[-8,.31,.17],[8,.31,.17],.075,0xf5c034);
 for(let i=-7;i<=7;i+=2)box(services,i,0,-.2,.2,.88,.16,steel);
 // Precast shell in longitudinal strips. No slab beneath the stream.
 for(let i=0;i<24;i++){
  const a=(i+.5)*Math.PI/24;
  box(arch,2.58*Math.cos(a),0,-2.97+2.58*Math.sin(a),.38,10.08,.36,i%2?0xd3cbbb:0xb9b7aa).rotation.z=a+Math.PI/2;
 }
 for(const s of [-1,1])for(let i=0;i<9;i++){
  const x=(i+.5)*.37,bottom=-2.98+Math.sqrt(Math.max(0,2.58**2-x*x));
  box(arch,s*x,0,(bottom-.2)/2,.38,9.92,-.2-bottom,grey);
 }
 const feet=[-1,1].map(s=>box(root,s*2.65,0,-3.08,1.06,10,.58,0xd2c6ad));
 box(root,0,0,-3.69,7.1,10.12,.6,0x806448);
 const gravel=group(),stones=group();
 for(let i=0;i<78;i++){
  const r=.06+(i%8)*.021;
  box(gravel,Math.sin(i*74)*2.1,Math.cos(i*17)*4.91,-3.37,r,r*.88,r*.64,[0x897866,0xc4ad89,0xa79b87][i%3],sphere);
 }
 for(const s of [-1,1])for(let i=0;i<8;i++)box(stones,s*(1.62+.28*Math.sin(i)),i*1.24-4.38,-3.28,.38,.49,.32,i%3?grey:0x776758,sphere);
 const sheet=box(root,0,0,-3.34,3.95,10.16,.07,0x278a94);
 sheet.material.transparent=true;sheet.material.opacity=.72;
 const ripples=Array.from({length:18},(_,i)=>box(root,Math.sin(i*40)*1.5,0,0,.018,.18+.24*(i%4),.008,0x99e1d8));
 function water(depth:number,flow:number,time:number,gate=1,failed=false){
  sheet.visible=failed||gate>0;
  sheet.scale.x=3.95*(failed?1.1:gate);sheet.position.y=-3.35+Math.min(2.6,depth*(failed?1:gate));
  sheet.material.color.setHex(failed?0x956c48:0x278a94);
  ripples.forEach((p,i)=>{p.visible=sheet.visible&&Math.abs(p.position.x)<sheet.scale.x*.48;
   p.position.y=sheet.position.y+.04;p.position.z=(i*2.37+time*(.29+Math.min(2,flow)))%9.8-4.9});
 }
 function hang(){
  services.position.set(0,.82,7.7);
  for(const connect of flex)connect();
 }
 return {root,box,group,rod,pave,mat,sphere,arch,services,flex,feet,gravel,stones,water,hang};
}
export function finishedCrossing(scene:T.Scene){
 const {root,water,hang}=span(scene);
 hang();
 return {water,dispose(){root.removeFromParent();release(root)}};
}
export function crossingView(scene:T.Scene,deck:T.Group,w:NorthJob){
 const {root,box,group,rod,pave,mat,sphere,arch,services,flex,feet,gravel,stones,water,hang}=span(scene);
 root.name="North Road • temporary works";
 const old=group(),traffic=group();
 pave(old,0x56616a);
 for(const d of [-1,1]){
  for(const r of [-1,1])box(old,d*2.9,r*4.5,-1.64,.45,.6,2.88,grey);
  box(old,0,d*4.77,-.4,7,.38,.55,0x9e5038);
  for(let j=-3;j<=3;j++)box(traffic,d*4.9,j*1.32,.54,.22,1.32,.2,j%2?white:red);
  for(let j=-3;j<=3;j+=3)box(traffic,d*4.9,j*1.32,.31,.15,.15,.62,steel);
 }
 const digs=[-1,1].map(s=>box(root,s*2.65,0,-3.03,1.1,10,.85,0x885f41));
 const dams=[1,-1].map(s=>{
  const g=group();g.position.set(0,invert(10+s*6),-s*6);
  for(let i=-4;i<=4;i++)box(g,i*.68,0,.1,.66,.43,1.47,i%2?0xa45433:0xc06a39);
  box(g,0,0,.79,6.4,.56,.1,amber);return g;
 });
 const nets=[1,-1].map(s=>{
  const g=group();g.position.set(0,-3.18,-7*s);
  for(let i=-10;i<=10;i++)box(g,i*.28,0,.12,.027,.04,1.3,white);
  for(let i=0;i<5;i++)box(g,0,0,i*.26-.35,5.8,.04,.025,white);
  for(let i=-4;i<=4;i++)box(g,i*.67,0,.67,.12,.12,.12,red,sphere);return g;
 });
 const refuge=group();refuge.position.set(4,-.42,5.8);
 box(refuge,0,0,0,2.3,1.45,.73,steel);box(refuge,0,0,.38,2.12,1.28,.04,0x4db9b2);
 const fish=fishAt.map(()=>{
  const g=group();box(g,0,0,0,.41,.118,.126,0xfe9653,sphere);box(g,-.38,0,0,.17,.13,.08,0xf4b05a,sphere);
  box(g,.23,-.08,.075,.04,.04,.04,steel,sphere);return g;
 });
 const pump=group();pump.position.set(5.45,.16,-3.32);
 box(pump,0,0,.13,2.1,1.25,.28,steel);box(pump,0,0,.56,1.35,.95,.8,0xe56929);
 for(let i=-2;i<=2;i++)box(pump,i*.18,-.49,.62,.08,.04,.54,steel);
 const light=box(pump,.38,0,1.1,.17,.17,.17,amber,sphere);
 const hose=new T.CatmullRomCurve3([[0,-3.2,-8.1],[-3,-2.16,-8],[-7,.18,-5.3],[-11,.32,-4],[-13,.64,-3.6],[-11,.31,-2.6],[-9,.24,1],[-7,.19,5.2],[-3.1,-2.18,8.8],[-.38,-2.82,9]].map(p=>new T.Vector3(...p)));
 const pilot=new T.CatmullRomCurve3([[-13,.65,-3.6],[-8,.21,-4.1],[1,.19,-4.63],[5.45,.48,-3.32]].map(p=>new T.Vector3(...p)));
 root.add(new T.Mesh(new T.TubeGeometry(pilot,36,.062,8,false),mat(amber)));
 root.add(new T.Mesh(new T.TubeGeometry(hose,84,.148,10,false),mat(teal)));
 const beads=Array.from({length:10},()=>box(root,0,0,0,.177,.177,.177,0x98faff,sphere));
 // Use the XL mobile crane on the existing yard flatbed. Its girder yard
 // lives off scene. Only the articulated deck, stabilisers and hook render.
 const lift=new Lift(),yard=new T.Scene(),before=new Set(deck.children),boom=craneView(yard,deck,lift);
 const mount=deck.children.find(o=>!before.has(o))!;lift.feet=1;
 const ex=createExcavator({lod:1});root.add(ex.root);ex.root.position.set(-6.5,.1,0);
 const hook=group();const bucket=box(hook,0,0,-.42,.96,.96,.79,0xe29a36,new T.CylinderGeometry(.53,.42,1,16));
 const straps=[-1,1].map(s=>rod(hook,[s*1.85,0,-1.7],[0,0,0],.05,steel));
 function ring(r:number,k:number,c:number){
  const m=new T.Mesh(new T.RingGeometry(r,r+k,56),new T.MeshBasicMaterial({color:c,side:T.DoubleSide,depthTest:false,transparent:true,opacity:.93}));
  m.rotation.x=-Math.PI/2;m.renderOrder=70;root.add(m);return m;
 }
 const target=ring(.76,.105,0xffcd42),tip=ring(.26,.105,0xf9ffff);
 const rescue=fishAt.map(()=>ring(.48,.065,0xff6422));
 const lens=(camera:T.PerspectiveCamera)=>{
  const portrait=camera.aspect<1,scale=Math.max(1,1.18/camera.aspect);
  camera.fov=43;camera.near=.1;
  if(side){
   camera.position.set(X-5,5.4*scale,6+5*scale);camera.lookAt(X,-1.8,-10);
  }else if(w.task().stage===2||w.task().stage===5){
   camera.position.set(X,26*scale,-10+3*scale);camera.lookAt(X,-1,-10);
  }else{
   camera.position.set(X+.6,25*scale,-10+16*scale);camera.lookAt(X,-1.8+(portrait?1:0),-10);
  }
 };
 let side=false;scene.userData.northLens=lens;
 function draw(){
  const m=w.task(),t=w.elapsed,u=w.progress,a=w.has,busy=!!w.busy;
  const liftUp=m.id==="pick"||m.id==="rack"||m.id==="collect"||m.id.startsWith("scoop");
  const k=busy?(liftUp?Math.sin(Math.PI*u):u):0,lower=busy?.5-.5*Math.cos(Math.PI*k):0;
  const z=4.6+(m.z-4.6)*lower;
  const crane=m.rig==="Crane",exc=m.rig==="Excavator";
  const cx=crane?w.x:4,cn=crane?w.n:1;
  // The crane's hook is measured from the rotating carrier, 3.28 m above the deck.
  lift.yaw=Math.atan2(cn,cx-11.95);lift.radius=Math.hypot(cx-11.95,cn);lift.hook=z-3.28;
  boom();hook.position.set(cx,z,-cn);hook.visible=crane&&!w.done()&&!w.failed;
  bucket.visible=m.id.startsWith("carry")||m.id.startsWith("scoop")||m.id==="collect"||m.id==="release";
  straps.forEach(v=>v.visible=!bucket.visible);
  const e=exc?w.x:0,n=exc?w.n:1.5;
  const base=m.id==="digE"||m.id==="rocks"?6.4:-6.4;
  const track=m.stage===6?Math.sign(m.n)*3.1:0;
  ex.root.visible=exc;ex.root.position.set(base,.12,-track);
  const heading=Math.atan2(n-track,e-base),r=Math.hypot(e-base,n-track);
  const goal=dig(r,m.z-.12);
  if(busy&&exc&&!goal)throw Error("Unreachable bucket target "+m.id);
  const dip=busy?Math.sin(u*Math.PI):0;
  const pose=goal??carry;
  ex.update({yaw:heading,boom:T.MathUtils.lerp(carry.boom,pose.boom,dip),stick:T.MathUtils.lerp(carry.stick,pose.stick,dip),bucket:T.MathUtils.lerp(carry.bucket,pose.bucket,dip),litres:dip*280});
  old.visible=!a("remove");old.position.set(0,0,0);
  if(a("pick")||m.id==="pick"&&u>.5)old.position.set(cx,Math.max(0,z-1.7),-cn);
  arch.visible=a("arch")||m.id==="arch"&&busy;arch.position.y=a("arch")?0:Math.max(0,z-1.7);
  if(a("hang"))hang();
  else{
   services.position.set(0,.53,4.4);
   if(a("rack")||m.id==="rack"&&u>.5)services.position.set(cx,Math.max(.53,z-1.25),-cn);
   for(const connect of flex)connect();
  }
  const opening=a("pick")&&!a("arch");
  gravel.visible=a("gravel");stones.visible=a("rocks");
  water(w.stage,w.c.flow[3],t,w.gate,w.failed);
  for(let i=0;i<2;i++){
   feet[i].visible=a(i?"footE":"footW");digs[i].visible=opening&&!a(i?"digE":"digW");
   nets[i].visible=a(i?"netS":"netN")&&!w.done();
   dams[i].visible=a(i?"south":"north")&&!a("open");
   dams[i].position.y=invert(10+(i?-6:6))-(w.failed?1.18:i&&a("third")?1.6:w.gate<1?w.gate:0);
   dams[i].rotation.x=w.failed?1.23:0;
  }
  fish.forEach((f,i)=>{
   const [x,n]=fishAt[i];
   if(w.done())f.position.set(x,-3.12+w.c.depth[3],-9-i*.7);
   else if(a("collect")||m.id==="collect"&&u>.5)f.position.set(cx+(i%2-.5)*.33,z-.1,-cn+Math.floor(i/2)*.18);
   else if(a("carry"+i))f.position.set(4+(i%2-.5)*.89,.05,5.5+Math.floor(i/2)*.5);
   else if(a("scoop"+i)||m.id==="scoop"+i&&u>.5)f.position.set(cx,z-.09,-cn);
   else f.position.set(x,invert(10+n)+w.c.depth[n>0?3:4]+.09,-n);
   f.rotation.y=.24*Math.sin(t*3+i);f.scale.setScalar(w.miss&&!a("carry"+i)?1.5:1);
   rescue[i].visible=w.miss&&!a("carry"+i);rescue[i].position.copy(f.position);
  });
  light.material=mat(w.dam.rate>0?0x67fe9f:amber);
  for(const [i,m] of beads.entries()){m.visible=w.dam.rate>0;if(m.visible)m.position.copy(hose.getPoint((i/10+w.dam.pumped/4e9)%1))}
  target.position.set(m.x,.55,-m.n);tip.position.set(w.x,.59,-w.n);
  target.material.color.setHex(w.miss?0xff673e:w.distance()<=.48?0x6df8ac:0xffcf46);
  target.visible=tip.visible=!w.done()&&!w.failed;
  traffic.visible=w.closed&&!exc;
 }
 draw();
 return {draw,angle(){side=!side},clearSite(){
  delete scene.userData.northLens;mount.visible=hook.visible=pump.visible=refuge.visible=false;
  for(const o of root.children)if(o instanceof T.Mesh&&o.geometry instanceof T.TubeGeometry)o.visible=false;
 },dispose(){
  delete scene.userData.northLens;root.removeFromParent();ex.dispose();mount.removeFromParent();
  release(root,mount,yard);
 }};
}
