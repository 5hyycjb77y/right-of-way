import * as T from "three";
import {loadAvatarFiles} from "../web/crew-assets-src";
import {loadCrewKit,CrewAvatar} from "../avatar/runtime";
import {DEFAULT_SPEC} from "../avatar/spec";
async function run(){
 const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 r.setSize(900,500);document.body.append(r.domElement);
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(31,1.8,.01,40);
 scene.background=new T.Color(0x78919e);scene.add(new T.HemisphereLight(0xfff6ee,0xc2d8f1,2.2));
 const sun=new T.DirectionalLight(0xfff4cc,2.6);sun.position.set(2,4,4);scene.add(sun);
 const av=new CrewAvatar(await loadCrewKit(await loadAvatarFiles()),DEFAULT_SPEC);scene.add(av.root);
 Object.assign(window,{show:(name:"idle"|"walk"|"sit",ticks:number,side:number)=>{
  av.setAction(name);for(let i=0;i<ticks;i++)av.update(1/60);
  const hand=(s:string)=>av.bones.get("hand_"+s)!.getWorldPosition(new T.Vector3());
  const aim=side===0?hand("l").lerp(hand("r"),.5):hand("l");
  aim.y-=.06;cam.position.copy(aim).add(side?new T.Vector3(.44,-.06,.36):new T.Vector3(0,0,1.02));
  cam.lookAt(aim);r.render(scene,cam);return r.domElement.toDataURL("image/jpeg",.94).split(",")[1];
 }});
}
run();
