import * as T from "three";
import {shuttleModel} from "./index";
import {inspect} from "./answer";

// Local visual fit study on the existing bed. No added collision or load claims.
export function railDeck({deck,scene,renderer}:{deck:T.Group,scene:T.Scene,renderer:T.WebGLRenderer}){
 const base=new T.Group();deck.add(base);base.name="Tideglass / movable fixture";
 base.position.set(-1.26,1.12,.16);
 const cube=new T.BoxGeometry();
 const paint=(color:number)=>new T.MeshStandardMaterial({color,metalness:.18,roughness:.54});
 function add(x:number,y:number,z:number,w:number,d:number,h:number,c:number){
  const part=new T.Mesh(cube,paint(c));
  part.scale.set(w,h,d);part.position.set(x,y,-z);base.add(part);return part;
 }
 // Decorative mounting plate and supports stay outside the scoped tray/post test.
 add(.16,.025,0,.56,.4,.05,0x173440);
 add(.16,.054,0,.54,.38,.008,0xbfc6bd);
 // All ruler marks move with the bed, never relative to one another.
 const marks=new T.InstancedMesh(cube,paint(0x203940),33),stamp=new T.Matrix4();
 for(let i=0;i<marks.count;i++){
  stamp.makeScale(.002,.002,i%4?.012:.025).setPosition(i*.01,.059,.166);
  marks.setMatrixAt(i,stamp);
 }
 base.add(marks);
 for(const x of [-.09,.41])for(const y of [-.17,.17])add(x,.061,y,.016,.016,.007,0x405963);
 const screwGeometry=new T.CylinderGeometry(.008,.008,.006,6);
 for(const x of [-.09,.41])for(const y of [-.17,.17]){
  const bolt=new T.Mesh(screwGeometry,paint(0xb0bebd));bolt.position.set(x,.067,y);base.add(bolt);
  add(x,.0705,y,.011,.0018,.0008,0x172934);
 }
 const guides=[-1,1].map(s=>{
  const rail=add(.16,.257,s*.04,.44,.016,.025,0x385564);
  const legs=[-.04,.36].map(x=>add(x,.151,s*.04,.018,.018,.19,0x29414c));
  return {s,rail,legs};
 });
 const support=add(.16,.134,.078,.04,.04,.152,0xe3a140);
 const tray=add(0,0,0,1,1,1,0x17b7a8),post=add(0,0,0,1,1,1,0xffa22b);
 const camera=new T.PerspectiveCamera(37,1,.005,120);
 const target=new T.Vector3();
 function update(offset:number,position:number,missing:boolean){
  const model=shuttleModel({offset}),v=inspect(offset,missing);
  for(const [id,mesh] of [["tray",tray],["post",post]] as const){
   const body=model.elements[id],geo=model.elements[body.typeId].definition.geometry[0];
   const [w,d,h]=geo.size;mesh.scale.set(w/1000,h/1000,d/1000);
   mesh.position.set((body.position.x+(id==="tray"?position:0))/1000,body.offsetMm/1000,-body.position.y/1000);
  }
  for(const {s,rail,legs} of guides)for(const obj of [rail,...legs])obj.position.z=-offset/1000+s*.04;
  post.visible=support.visible=!missing;
  const contact=v.state==="blocked"&&position>=v.start&&position<=v.end;
  post.material.color.setHex(contact?0xff3928:0xffa22b);
  tray.material.color.setHex(contact?0xef6643:0x1ac7b3);
 }
 function draw(){
  const w=innerWidth,h=innerHeight,portrait=w<760;
  camera.aspect=w/h;
  const dist=portrait?Math.max(1.12,.94/camera.aspect):Math.max(1.23,1.54/camera.aspect);
  camera.position.copy(base.localToWorld(new T.Vector3(.16-.37*dist,.2+.63*dist,.72*dist)));
  target.copy(base.localToWorld(new T.Vector3(.16,.19,0)));
  camera.up.set(0,1,0);camera.lookAt(target);camera.updateProjectionMatrix();
  camera.setViewOffset(w,h,portrait?0:Math.min(205,w*.21),portrait?Math.min(h*.215,182):0,w,h);
  renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);renderer.render(scene,camera);
 }
 update(0,0,false);
 return {draw,update};
}
