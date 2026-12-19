import * as T from "three";
import light from "../results/night/light.json";
import type {Fixture} from "../render/lights";
export const circuits=["tower-dock","tower-rail","tower-dig"] as const;
export function worksTowerFixtures():Fixture[]{
 return light.towers.map(t=>{
  const [x,y]=t.xy,a=t.heading_deg*Math.PI/180,lm=light.derived.singleTowerUsableLm;
  return {id:t.id,circuit:circuits[t.id.includes("cd-")?0:t.id.includes("rail")?1:2],
   positionMm:[x*1000,y*1000,t.mast_m*1000],direction:[Math.cos(a)*.8,Math.sin(a)*.8,-.6],
   intensityCandela:lm/(2*Math.PI*(1-Math.cos(Math.PI/4))),lumens:lm,beamAngleDeg:90,penumbra:.55,
   rangeMm:78000,colorHex:0xdcecff,apertureMm:[1200,450],candelaCurve:[1,.98,.87,.64,.32,.09,.02,0,0,0]};
 });
}
export function towerTelemetry(circuit:string){
 const head=worksTowerFixtures().find(f=>f.circuit===circuit)!;
 const zone=light.zones.find(z=>z.declaredHeadIds.some(id=>id===head.id));
 if(!zone||zone.idealTowerMeanLuxDerived===null)throw Error("Missing light zone for "+head.id);
 return zone.label+" · "+zone.idealTowerMeanLuxDerived.toFixed(1)+" lx mean · game rule";
}
export function buildTowerVisuals(){
 const group=new T.Group();
 const banks=worksTowerFixtures().map(f=>{
  const [x,y,z]=f.positionMm.map(v=>v/1000);
  const mast=new T.Mesh(new T.CylinderGeometry(.09,.16,z,8),new T.MeshStandardMaterial({color:0xffad54}));
  mast.position.set(x,z/2,-y);group.add(mast);
  const lamps=new T.MeshStandardMaterial({color:0x647883,emissive:f.colorHex,emissiveIntensity:0});
  for(let i=0;i<4;i++){
   const head=new T.Mesh(new T.BoxGeometry(.57,.32,.25),lamps);
   head.position.set(x+(i%2-.5)*.68,z+Math.floor(i/2)*.4,-y);group.add(head);
  }
  const pool=new T.Mesh(new T.PlaneGeometry(36,28),new T.ShaderMaterial({transparent:true,depthWrite:false,
   blending:T.AdditiveBlending,uniforms:{power:{value:0}},
   vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
   fragmentShader:"varying vec2 v;uniform float power;void main(){gl_FragColor=vec4(.68,.84,1.,power*(1.-smoothstep(.0,.5,length(v-.5))));}"}));
  pool.rotation.x=-Math.PI/2;pool.position.set(x+f.direction[0]*10,.16,-y-f.direction[1]*10);group.add(pool);
  return {lamps,pool,circuit:f.circuit};
 });
 return {group,setCircuitLit(circuit:string,on:boolean){
  for(const b of banks)if(b.circuit===circuit){
   b.lamps.emissiveIntensity=on?5:0;b.pool.material.uniforms.power.value=on?.55:0;
  }
 }};
}
