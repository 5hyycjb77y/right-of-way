import {fitCrane} from "./crane-metal";
import * as T from "three";
import {dome} from "./dome";
import {Lift,rack,seat} from "./crane";
export function craneView(scene:T.Scene,deck:T.Group,l:Lift){
 const yellow=0xffad19,ink=0x172c35,steel=0x367282,white=0xffedc7,orange=0xe85123,mint=0x59ffbb;
 const cube=new T.BoxGeometry(),mats=new Map<number,T.MeshStandardMaterial>();
 function box(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,c:number){
  if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.61,metalness:.18}));
  const b=new T.Mesh(cube,mats.get(c));b.position.set(x,y,z);b.scale.set(w,h,d);parent.add(b);return b;
 }
 function girder(parent:T.Object3D,c:number){
  const b=new T.Group();parent.add(b);
  for(const k of [-1,1])box(b,0,k*.19,0,6.4,.06,.34,c);
  box(b,0,0,0,6.4,.34,.07,c);
  for(const x of [-3,0,3])box(b,x,0,0,.05,.36,.32,c);
  return b;
 }
 const yard=new T.Group();scene.add(yard);yard.position.set(dome.x,0,-dome.y);
 const ring=new T.Mesh(new T.RingGeometry(3.75,4,64),new T.MeshBasicMaterial({color:yellow,side:T.DoubleSide}));
 ring.rotation.x=-Math.PI/2;ring.position.y=.05;yard.add(ring);
 for(const x of [-3,3]){
  box(yard,x,.27,-rack(1),.48,.52,4.4,ink);
  for(let j=0;j<3;j++){
   box(yard,x,2.7,-seat(j),.44,5.4,.44,steel);
   box(yard,x,5.32,-seat(j),.68,.16,.68,yellow);
   box(yard,x,.16,-seat(j),.85,.32,.85,ink);
  }
 }
 const beams=[0,1,2].map(()=>girder(yard,orange));
 const goal=girder(yard,mint);
 const base=new T.Group();deck.add(base);base.position.x=.95;
 box(base,0,1.37,0,4.5,.48,2.14,ink);
 const legs=[-2,2].flatMap(x=>[-1,1].map(s=>({s,arm:box(base,x,1.22,0,.34,.34,1,yellow),jack:box(base,x,.8,s,.26,1,.26,ink),shoe:box(base,x,.1,s,.58,.15,.58,yellow)})));
 const turn=new T.Group();base.add(turn);turn.position.y=3.28;
 box(turn,0,-1,0,1.4,1.52,1.38,yellow);
 box(turn,-1.19,-.58,0,1.14,1.08,2.17,ink);
 for(let i=-3;i<=3;i++)box(turn,-1.78,-.59,i*.29,.04,.62,.14,yellow).rotation.x=.35;
 box(turn,.14,-.6,.85,1.46,1.66,.77,yellow);box(turn,.24,-.44,.88,1.34,1.09,.8,0x23505b);
 box(turn,.14,.29,.85,1.55,.09,.89,white);
 const arm=new T.Group();turn.add(arm);
 const sections=Array.from({length:7},(_,i)=>box(arm,0,0,0,4,.68-i*.073,.69-i*.073,i>4?ink:yellow));
 const cable=box(turn,0,0,0,.045,1,.045,ink),head=box(turn,0,0,0,.55,.46,.46,orange),hook=box(turn,0,0,0,.29,.39,.25,yellow);
 // Standalone mounts keep dimensions in metres instead of inheriting box scale.
 const sheave=new T.Group(),block=new T.Group();turn.add(sheave,block);
 const syncMetal=fitCrane(base,turn,arm,sheave,block);
 const slings=[-1,1].map(s=>{const b=box(yard,0,0,0,Math.hypot(1.8,.94),.04,.04,ink);b.rotation.z=-s*Math.atan2(.94,1.8);return b});
 function update(){
  deck.traverse(o=>{if(["load","stakes","jacks"].includes(o.name))o.visible=false});
  turn.rotation.y=l.yaw;
  const high=3.5+l.feet*9,dh=high-3.28,len=Math.hypot(l.radius,dh);
  arm.rotation.z=Math.atan2(dh,l.radius);
  sections.forEach((b,i)=>{b.position.x=2+(len-4)*i/6});
  head.position.set(l.radius,dh,0);hook.position.set(l.radius,l.hook-turn.position.y,0);
  sheave.position.copy(head.position);block.position.copy(hook.position);syncMetal();
  cable.position.set(l.radius,(high+l.hook)/2-turn.position.y,0);cable.scale.y=high-l.hook;
  for(const {s,arm,jack,shoe} of legs){
   arm.scale.z=1+2*l.feet;arm.position.z=s*arm.scale.z/2;
   shoe.position.z=jack.position.z=s*(.95+2*l.feet);shoe.position.y=.66-.56*l.feet;
   jack.scale.y=1.22-shoe.position.y;jack.position.y=1.22-jack.scale.y/2;
  }
  ring.visible=!l.locked;goal.visible=l.locked&&l.count<3;
  goal.position.set(0,5.62,-seat(l.count));
  const tip=l.tip;
  beams.forEach((b,i)=>{
   if(i<l.count)b.position.set(0,5.62,-seat(i));
   else if(i===l.count&&l.held)b.position.set(tip.x,l.hook-1.15,-tip.y);
   else b.position.set(0,.75,-rack(i));
  });
  slings.forEach((b,i)=>{b.visible=l.held;b.position.set(tip.x+(i?1:-1)*.9,l.hook-.47,-tip.y)});
 }
 update();return update;
}
