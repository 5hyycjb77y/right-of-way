import * as T from "three";
import {salvageSite as s} from "./salvage-site";
import {mountImpact,type ImpactEvent} from "./impact-fx";
import {mountSalvage} from "./salvage-view";
import type {SalvageDrive} from "./salvage-drive";

export function yardView(scene:T.Scene,shed:SalvageDrive){
 const parent=new T.Group();
 parent.position.set(s.east,0,-s.north);scene.add(parent);
 const art=mountSalvage(parent),fx=mountImpact(parent);
 const beacon=new T.Mesh(new T.BoxGeometry(4.2,.25,.19),new T.MeshBasicMaterial({color:0x94ffca}));
 beacon.position.set(0,5.72,3.22);parent.add(beacon);
 let effectsActive=false;
 let last=-1,cleared=0,previous:SalvageDrive["bays"]|undefined;
 return (contact?:{tick:number;east:number;north:number;up:number},tick=0)=>{
  beacon.visible=!!shed.cleanup&&!shed.down;
  const events:ImpactEvent[]=[];
  if(contact&&tick>=contact.tick&&tick-contact.tick<28)
   events.push({id:100000+contact.tick,kind:"snap",x:contact.east-s.east,y:contact.up,z:s.north-contact.north,age:tick-contact.tick});
  for(const b of shed.bays){
   if(b.start<0)continue;
   const age=shed.sim.tick-b.start;
   if(age<28)events.push({id:b.id,x:5*b.id+(b.removed&2?-2:2),y:b.removed?1:6.475,z:b.removed?2.6:0,kind:"snap",age});
   if(age>=51&&age<85)events.push({id:10+b.id,x:5*b.id,y:0,z:0,kind:"slam",age:age-51});
  }
  const hit=shed.cleanup?.lastEvent;
  if(hit&&shed.sim.tick-hit.tick<42)events.push({id:100+hit.tick,kind:hit.kind,x:hit.east-s.east,y:.06,z:s.north-hit.north,age:shed.sim.tick-hit.tick});
  if(events.length||effectsActive)fx.draw(events);
  effectsActive=events.length>0;
  const claims=shed.cleanup?.state.claims.length??0;
  if(previous===shed.bays&&cleared===claims&&(last===shed.sim.tick||shed.age>240))return;
  cleared=claims;
  previous=shed.bays;
  art.draw(shed.visibleBays,shed.sim.tick);last=shed.sim.tick;
 };
}

export function salvagePad(scene:T.Scene,asphalt:T.Material){
 for(const [l,b,r,t] of [s.pad,...s.links,[161,15,173,24]]){
  const geo=new T.PlaneGeometry(r-l,t-b),uv=geo.getAttribute("uv");
  for(let i=0;i<uv.count;i++)uv.setXY(i,(l+uv.getX(i)*(r-l))/4,(b+uv.getY(i)*(t-b))/4);
  const mesh=new T.Mesh(geo,asphalt);mesh.rotation.x=-Math.PI/2;mesh.position.set((l+r)/2,.002,-(b+t)/2);
  mesh.receiveShadow=true;scene.add(mesh);
 }
 const paint=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),130);
 const mint=0x68ecc1,gold=0xffbd42;
 let n=0;
 function mark(x:number,y:number,w:number,h:number,a=0,c=mint){
  const m=new T.Matrix4().makeRotationY(a).scale(new T.Vector3(w,.006,h));
  m.setPosition(x,y<16&&x>=140?.077:.025,-y);paint.setMatrixAt(n,m);paint.setColorAt(n++,new T.Color(c));
 }
 function arrow(x:number,y:number,a:number){
  for(const side of [-1,1])mark(x-side*Math.sin(a)*.68,y+side*Math.cos(a)*.68,2.16,.32,a-side*.76);
 }
 for(let x=91;x<160;x+=9)arrow(x,10,0);
 arrow(161,11,.5);arrow(164,14,1.04);
 for(let y=20;y<54;y+=8)arrow(165,y,Math.PI/2);
 arrow(166,54,1);arrow(169,57,.45);
 for(let x=173;x<=208;x+=8)arrow(x,58,0);
 arrow(211,59,.42);arrow(215,63,1.15);
 for(let y=67;y<88;y+=7)arrow(216,y,Math.PI/2);
 for(const side of [-1,1]){
  mark(194,58+side*6.7,10,.16);mark(194,116+side*6.7,10,.16);
  mark(224,87+side*37.65,49,.15,0,gold);
 }
 // Loader stop box aligned with the second bay.
 for(const y of [83,91.6])mark(221,y,4.2,.24,0,gold);
 for(const x of [219,223])mark(x,87.3,.2,8.6,0,gold);
 for(let i=0;i<=4;i++)mark(s.east-2.5+i*5,80,.12,21,0,gold);
 for(let i=0;i<36;i++)mark(213.6+.565*i,92.52,.54,.36,.62,i%2?gold:0x182127);
 paint.count=n;paint.receiveShadow=true;scene.add(paint);
}
