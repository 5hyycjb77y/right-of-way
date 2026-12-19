import * as T from "three";
import {CrewAvatar,type CrewKit} from "./avatar/runtime";
import {normalizeSpec,SAMPLE_SPECS,type AvatarSpec} from "./avatar/spec";
import {fitted} from "./crew-state";
import {openLocker} from "./locker";
import {openGarageWalk} from "./garage-walk";

const storage="row.avatar.v1";
export function personalSpec(){
 try{const value=localStorage.getItem(storage);if(value)return fitted(JSON.parse(value))}
 catch{/* The kit still works with browser storage disabled. */}
 return SAMPLE_SPECS[0]!;
}

function portrait(canvas:HTMLCanvasElement,kit:CrewKit){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});
 renderer.setSize(470,360,false);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,470/360,.02,30);
 const key=new T.DirectionalLight(0xffebcf,2.2),rim=new T.DirectionalLight(0xa8ddff,2.5);
 key.position.set(2,3,4);rim.position.set(-3,2,-3);
 scene.add(key,rim,new T.HemisphereLight(0xf3f6fc,0x989da3,1.65));
 function draw(spec:AvatarSpec){
  const chair=spec.mobility.mode==="manual-wheelchair",a=new CrewAvatar(kit,spec);
  scene.add(a.root);a.setAction(chair?"chair_push":"idle");
  const h=spec.body.statureMm/1000;
  // Frame the whole body, hat to boots, with a little air.
  const top=chair?1.35:h+.12,aim=top/2-.02,dist=(top+.1)/(2*Math.tan(15*Math.PI/180))*1.08;
  camera.position.set(dist*.17,aim+.17,dist);
  camera.lookAt(0,aim,0);
  a.root.rotation.y=-.19;a.update(.04,camera);renderer.render(scene,camera);
  scene.remove(a.root);a.dispose();
 }
 return {draw,dispose(){renderer.dispose()}};
}

export function crewPanel(kit:CrewKit,selectMobility:(s:AvatarSpec)=>void){
 const item=(id:string)=>document.getElementById(id)!;
 const picture=portrait(item("crewPhoto") as HTMLCanvasElement,kit);
 let player=personalSpec();
 function paint(){
  item("crewName").textContent=player.nameTag||"Your crew";
  picture.draw(player);
 }
 function save(s:AvatarSpec){
  player=fitted(s);paint();selectMobility(player);
  try{localStorage.setItem(storage,JSON.stringify(normalizeSpec(player)))}
  catch{item("crewName").textContent+= " · this visit only"}
 }
 for(const id of ["crewEdit","crewTour"])(item(id) as HTMLButtonElement).disabled=false;
 item("crewEdit").onclick=()=>openLocker(kit,player,save,()=>item("crewEdit").focus());
 item("crewTour").onclick=()=>openGarageWalk(kit,player,(spec,done)=>{
  let edited=spec;
  openLocker(kit,spec,next=>{save(next);edited=player},()=>done(edited));
 },()=>item("crewTour").focus());
 paint();return picture.dispose;
}
