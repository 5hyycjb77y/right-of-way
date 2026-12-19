import * as T from "three";
import {setup,retire} from "../render";
import {buildModelScene} from "../render/model-scene";
import {mapMetersToScene} from "../render/game-camera";
import {createWorksView} from "../works-view";
import type {QualityPreset} from "../render/quality";
import type {Boot} from "./boot-checks";
import {sampleIntroPose} from "./path";
import {bayDemo} from "./bay-demo";
import {circuits,buildTowerVisuals,worksTowerFixtures,towerTelemetry} from "./works-lights";

const clamp=(t:number)=>Math.max(0,Math.min(1,t));
const rise=(t:number,start:number,end:number)=>1-.98*(1-clamp((t-start)/(end-start)))**3;
const metres=({x,y,z}:{x:number,y:number,z:number})=>mapMetersToScene([x/1000,y/1000,z/1000]);
export function createFlight(canvas:HTMLCanvasElement,boot:Boot,quality:QualityPreset|"auto"){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(42,1,.12,2600);
 const renderer=new T.WebGLRenderer({canvas,logarithmicDepthBuffer:true,powerPreference:"high-performance"});
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.type=T.PCFShadowMap;
 const works=!!boot.bay,fixtures=works?worksTowerFixtures():undefined;
 // Leave the fixed crane apron on its own circuit. An all-open installation
 // is a blackout in YardLights and would turn the afternoon sky black.
 if(fixtures)fixtures.push({...fixtures[0],id:"cine-crane",positionMm:[-224000,160000,12000],
  circuit:"cine-hw-amber",colorHex:0xffad54,direction:[0,-.6,-.8]});
 const gfx=setup(renderer,scene,boot.model,fixtures,quality,works?"works":"crossdock");
 const yard=scene.getObjectByName("model-yard")!;
 const model=buildModelScene(boot.model);scene.add(model.group);
 const dressing=works?createWorksView():undefined;
 if(dressing){
  dressing.group.traverse(obj=>{if(obj.name.startsWith("works-district-sign:"))obj.visible=false});
  scene.add(dressing.group);
 }
 const bay=boot.bay?bayDemo(boot.bay):undefined;
 const leaves=new Map(bay?.currentLeaves().map(l=>[l.elementId,model.group.getObjectByName("model:"+l.elementId)]));
 // Safety bands travel with the checked leaf centres. The fixed apron
 // lights use the model's mounted fittings and never enter collision state.
 const band=new T.MeshStandardMaterial({color:0xffaa34,emissive:0x754202});
 for(const leaf of leaves.values())if(leaf){
  const stripe=new T.Mesh(new T.BoxGeometry(1.06,.19,.061),band);
  stripe.position.y=-.72;leaf.add(stripe);
 }
 const fixed=Object.values(boot.model.elements).filter(e=>e.kind==="part"&&e.id.startsWith("hw-"));
 const bulbs=new T.InstancedMesh(new T.BoxGeometry(1.1,.34,.65),new T.MeshBasicMaterial({color:0xffdf9e}),fixed.length);
 const glow=new T.InstancedMesh(new T.PlaneGeometry(23,19),new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{gain:{value:0}},
  vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
  fragmentShader:"varying vec2 v;uniform float gain;void main(){gl_FragColor=vec4(1.,.61,.24,gain*pow(1.-smoothstep(.0,.5,length(v-.5)),2.));}"}),fixed.length);
 fixed.forEach((e,i)=>{
  if(e.kind!=="part")return;
  const x=e.position.x/1000,z=-e.position.y/1000;
  bulbs.setMatrixAt(i,new T.Matrix4().makeTranslation(x,e.offsetMm/1000-.1,z));
  glow.setMatrixAt(i,new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(x,.09,z));
 });
 if(works)model.group.add(bulbs,glow);
 const towers=works?buildTowerVisuals():undefined;
 if(towers)scene.add(towers.group);
 const lit=new Set<string>();
 for(const c of circuits)gfx.openBreakers.add(c);
 function paint(t:number,reduced=false){
  const p=sampleIntroPose(t),w=canvas.clientWidth,h=canvas.clientHeight;
  cam.aspect=w/Math.max(1,h);cam.fov=works?p.fovDeg:41;
  if(works){
   cam.position.copy(metres(p.eyeMm));cam.lookAt(metres(p.targetMm));
   if(t>26&&!reduced)cam.rotateY(.021*Math.sin((t-26)/3));
   yard.scale.y=rise(t,3.5,4.1);model.group.scale.y=rise(t,3.9,5.3);
   dressing!.group.scale.y=rise(t,4.5,5.8);towers!.group.scale.y=model.group.scale.y;
   const amber=clamp((t-12.5)/7.5);
   bulbs.material.color.setRGB(.4+amber*3,.4+amber*1.7,.38+amber*.3);
   glow.material.uniforms.gain.value=.72*amber;
   const fog=scene.fog as T.Fog,u=clamp((cam.position.y-40)/80),night=clamp((t-18)/2);
   fog.near=280+340*u+60*night;fog.far=1150+1050*u+250*night;
   if(reduced)bay!.completeInstant();
   if(t>=15.8)for(const l of bay!.currentLeaves()){
    const mesh=leaves.get(l.elementId);
    if(!mesh)throw Error("Missing bay leaf "+l.elementId);
    const a=l.pose.deg*Math.PI/180,x=(l.local.min.x+l.local.max.x)/2,y=(l.local.min.y+l.local.max.y)/2;
    mesh.rotation.y=a;mesh.position.x=(l.pose.x+x*Math.cos(a)-y*Math.sin(a))/1000;
    mesh.position.z=-(l.pose.y+x*Math.sin(a)+y*Math.cos(a))/1000;
   }
   circuits.forEach((c,i)=>{
    if(t>=[21.6,22.8,23.4][i]&&!lit.has(c)){
     lit.add(c);gfx.openBreakers.delete(c);towers!.setCircuitLit(c,true);
    }
   });
  }else{cam.position.set(-33.5,7.4,16.7);cam.lookAt(0,2,0)}
  cam.updateProjectionMatrix();
  gfx.setAtmosphere(works?p.atmosphere:{localTimeHours:19.5});
  gfx.frame(performance.now(),1,false);gfx.draw(cam,0,w,h);
 }
 const tags=circuits.map(towerTelemetry);
 function caption(t:number){
  if(!bay)return "Crossdock 8  /  Evening shift";
  if(t>=9.2&&t<11.8)return "The Works  ·  48 ha  ·  5.520 km of roads";
  if(t>=15.8&&t<19.5){
   const s=bay.status();
   return (s.certifiedClear?"◆ Certified  ·  ":"")+"Bay fold  "+s.angleDeg.toFixed(1)+"°"+(s.certifiedClear?"":s.problem?"  ·  Held":"  ·  Checking");
  }
  return t>=21.6&&t<24.2?tags[lit.size-1]:"";
 }
 return {paint,caption,bay,lit,ready:gfx.ready,
  async warm(){
   cam.position.set(0,560,16);cam.lookAt(0,0,0);
   gfx.setAtmosphere({localTimeHours:18});
   const texture=new T.Texture();
   try{await gfx.warm([cam],1,texture)}finally{texture.dispose()}
  },
  dispose(){
   yard.scale.y=model.group.scale.y=1;
   if(dressing){dressing.group.scale.y=1;dressing.dispose();retire(scene,dressing.group)}
   if(towers)retire(scene,towers.group);
   bulbs.dispose();glow.dispose();
   if(!works){retire(scene,bulbs,glow);band.dispose()}
   retire(scene,model.group);gfx.dispose();renderer.dispose();renderer.forceContextLoss();
  }};
}
