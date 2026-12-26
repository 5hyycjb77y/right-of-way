import "./cast-env";
import assert from "node:assert/strict";
import * as T from "three";
import {looks,wardrobe,footwell,driver} from "../family/hero";
import {freeChoices} from "../machines/free-fleet";
import {MIXER} from "../works/mech/toys/pour";
import {isResponseRig} from "../machines/free-fleet";
import {responseSpec,MACHINE_SPECS} from "../machines/spec";
import {pace} from "../station9/gait";
async function check(low:boolean){
 const make=await wardrobe(low),cam=new T.PerspectiveCamera();
 for(let i=0;i<4;i++){
  const a=make(i),root=a.figure,truck=new T.Group(),drive=driver();
  assert.equal(a.height,1.88);assert.notEqual(a.joints.hips,make(i).joints.hips);
  for(const t of freeChoices){
   drive(a,truck,t.type,0,cam);truck.updateMatrixWorld(true);
   const [x,l,h]=footwell[t.type];
   assert(root.parent!.position.distanceTo(new T.Vector3(x,h,-l))<1e-6);
   assert(a.joints.hips.position.y<.61);
   // Skin every vertex in the selected LOD, including the helmet and roll.
   const b=new T.Box3();
   root.traverseVisible(o=>{if(o instanceof T.SkinnedMesh){o.computeBoundingBox();b.union(o.boundingBox!.clone().applyMatrix4(o.matrixWorld))}});
   const parts=(isResponseRig(t.type)?responseSpec(t.type):MACHINE_SPECS[t.type])?.parts;
   const c=t.type==="mixer"?MIXER.layers.find(l=>l.id==="cab")!:parts.find(p=>p.id==="cab"||p.id==="offset cab")!.bounds;
   // On the compact loader the lower half of the cab is part of the chassis.
   const bottom=t.type==="telehandler"?parts.find(p=>p.id==="chassis")!.bounds.z[0]:c.z[0];
   const margin=Math.min(b.min.x*1000-c.x[0],c.x[1]-b.max.x*1000,-b.max.z*1000-c.y[0],c.y[1]+b.min.z*1000,b.min.y*1000-bottom,c.z[1]-b.max.y*1000);
   if(!i)console.log(t.type,"outer clearance",margin.toFixed(1),"mm");
   assert(margin>0,t.type+" seat clearance "+margin);
   for(const limb of a.joints.limbs){
    const foot=limb.foot.getWorldPosition(new T.Vector3());
    assert(foot.x>x+.3&&foot.y>=h&&foot.y<h+.2);
   }
  }
  root.removeFromParent();console.log(looks[i],low?"phone":"normal",freeChoices.length,"seats");
  for(const [name,speed] of Object.entries(pace)){
   const ground=(z:number)=>name==="stairs"?Math.max(0,Math.min(12,Math.floor(z/.28)))*.172:0;
   const prev:Array<{points:T.Vector3[];sum:number}|undefined>=[];
   let y=0,z=0,peak=0,stance=0,n=0;
   root.position.set(0,0,0);root.rotation.set(0,0,0);a.reset();
   for(let t=0;t<300;t++){
    const d=t<30||t>=260?0:speed/60;
    z+=d;y+=.24*(ground(z)-y);root.position.set(0,y,z);
    a.move(d,{x:0,y,z,yaw:0});a.pose((_,f)=>ground(z+f)-y);
    cam.position.set(0,y,z+(t%40<20?5:10));a.detail(cam);
    root.updateMatrixWorld(true);
    assert.equal(root.children.filter(o=>o.visible).length,1);
    assert.equal(root.children.at(-1)!.visible,low||t%40>=20);
    const visible=root.children.find(o=>o.visible)!;
    visible.traverse(o=>{if(o instanceof T.SkinnedMesh)assert(o.skeleton.bones.includes(a.joints.hips as T.Bone))});
    // Same heel and ball probes, contact band and limits as checks/cast.ts.
    a.joints.limbs.forEach((m,j)=>{
     const last=prev[j];if(a.feet[j].air){prev[j]=undefined;return}
     const points=[m.foot.localToWorld(new T.Vector3(0,-.106,-.13*.74)),m.toe.localToWorld(new T.Vector3(0,-.055,0))];
     const on=(p:T.Vector3)=>p.y-ground(p.z)<.004;
     const travel=last?points.map((p,k)=>[p,last.points[k]]).filter(([p,q])=>on(p)&&on(q)).map(([p,q])=>Math.hypot(p.x-q.x,p.z-q.z)):[];
     const drift=travel.length?Math.min(...travel):0;if(travel.length)n++;
     const sum=(last?.sum??0)+drift;peak=Math.max(peak,drift);stance=Math.max(stance,sum);prev[j]={points,sum};
    });
   }
   console.log(name,n,"contacts", (peak*1000).toFixed(4),"mm/tick", (stance*1000).toFixed(4),"mm/stance");
   assert(n>100&&peak<.002&&stance<.008);
  }
 }
}
check(false).then(()=>check(true)).then(()=>console.log("PASS"));
