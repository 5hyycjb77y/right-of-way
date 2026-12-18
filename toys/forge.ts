import * as T from "three";
import type {Seat} from "./seat";
import type {createView} from "../view";

// Decorative cladding only. The Works rig owns the trunnion, exclusion
// zone and swept solid. Heat is a charge indicator, never a flow witness.
export function forge(view:ReturnType<typeof createView>){
 const group=view.mount(new T.Group()),pot=new T.Group();group.add(pot);
 // The scenic billboard pole was centred in the near bed and the first
 // decorative chimney intersected the far bed. Move only the scenery.
 const backdrop=group.parent?.getObjectByName("works-site-dressing");
 for(const piece of backdrop?.children??[]){
  if(piece.name.endsWith(":zone-forge")){piece.position.x+=17;piece.position.z-=18}
  if(piece.name.startsWith("works-forge-stack")&&piece.position.x===224)piece.position.z-=11;
 }
 const steel=new T.MeshStandardMaterial({color:0x263842,roughness:.58,metalness:.4});
 const orange=new T.MeshStandardMaterial({color:0xe45114,roughness:.73});
 const yellow=new T.MeshStandardMaterial({color:0xffad1f});
 const heat=new T.MeshBasicMaterial({color:new T.Color().setRGB(5,1.25,.04)});
 const paint=new T.MeshBasicMaterial({color:0xffbb34});
 function body(parent:T.Group,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number){
  const part=new T.Mesh(geo,mat);part.position.set(x,y,z);part.castShadow=true;part.receiveShadow=true;parent.add(part);return part;
 }
 const box=(p:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material)=>body(p,new T.BoxGeometry(w,h,d),mat,x,y,z);
 const ring=(r:number,h:number,y:number,mat:T.Material)=>body(pot,new T.CylinderGeometry(r,r,h,32),mat,0,y,0);
 body(pot,new T.CylinderGeometry(.77,.61,1.72,32),orange,0,0,0);
 ring(.67,.14,-.83,steel);ring(.78,.11,.72,steel);ring(.79,.11,.83,yellow);
 ring(.74,.12,.08,steel);ring(.72,.08,-.32,steel);
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8;
  body(pot,new T.SphereGeometry(.034,8,5),yellow,.74*Math.cos(a),.08,.74*Math.sin(a));
 }
 const melt=ring(.73,.018,.895,heat),band=ring(.75,.07,.29,heat);
 const hotbed=box(group,215,.838,-5,2.67,.029,2.67,heat);
 for(const x of [215,225])for(const sign of [-1,1]){
  box(group,x,1,-5+sign*1.46,3,.35,.1,steel);box(group,x+sign*1.46,1,-5,.1,.35,3,steel);
 }
 const lamp=body(group,new T.SphereGeometry(.24,16,10),heat,196,3.28,-7);
 box(group,196,1.5,-7,.12,3,.12,steel);box(group,196,3,-7,.52,.15,.52,steel);
 for(let i=0;i<24;i++)box(group,196,.05,-4-i*.48,.48,.04,.47,i%2?steel:yellow);
 for(let i=0;i<48;i++)box(group,202+i*.55,.055,-2.45,.49,.045,.33,i%2?steel:yellow);
 const flag=new T.Group();group.add(flag);
 for(const sign of [-1,1])box(flag,145+sign*.55,.12,-125,2,.07,.38,paint).rotation.y=sign*.7;
 box(flag,145,.12,-123.1,.4,.07,3.2,paint);
 // Some Works box parts share a static draw batch. Keep the original full
 // instance scale and move its centre from the same released pose as the hook.
 const live:{mesh:T.InstancedMesh,index:number,id:string,original:T.Matrix4}[]=[];
 const matrix=new T.Matrix4(),rot=new T.Matrix4();
 let prior:T.Group|undefined;
 return (b:Seat)=>{
  const w=b.world,a=w.actors["forge-trunnion"],f=w.frame;
  const model=view.modelGroup(w.model);
  if(model!==prior){
   const original=model.getObjectByName("model:forge-trunnion");if(original)original.visible=false;
   live.length=0;
   model.traverse(mesh=>{
    if(!(mesh instanceof T.InstancedMesh))return;
    mesh.userData.owners?.forEach((id:string,index:number)=>{
     if(!/^(?:bail-|trunnion-|hoist-fall-|hook-eye|works-as6-mixer-chute\/chute-carrier)/.test(id))return;
     const original=new T.Matrix4();mesh.getMatrixAt(index,original);
     live.push({mesh,index,id,original});mesh.frustumCulled=false;
    });
   });prior=model;
  }
  for(const {mesh,index,id,original} of live){
   const part=w.actors[id];if(!part)continue;
   matrix.copy(original).setPosition(0,0,0).premultiply(rot.makeRotationY(part.h*Math.PI/180));
   matrix.setPosition(part.x/1000,part.z/1000,-part.y/1000);
   mesh.setMatrixAt(index,matrix);mesh.instanceMatrix.needsUpdate=true;
  }
  pot.position.set((a?.x??204000)/1000,(a?.z??3900)/1000,-(a?.y??5000)/1000);
  pot.rotation.z=-(a?.tiltDeg??0)*Math.PI/180;
  const delivered=b.done.some(j=>j.id==="T01")||(b.active?.id==="T01"&&f?.label.includes("received"));
  melt.visible=band.visible=b.active?.id==="T01"&&!delivered;
  hotbed.visible=!!delivered;hotbed.position.x=pot.position.x+1;
  lamp.visible=!!(b.active||b.pending.length)&&b.tick%60<36;
  flag.visible=w.terrain.stage!=="open";
 };
}
