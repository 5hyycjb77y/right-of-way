// SPDX-License-Identifier: Apache-2.0
// The way to Build Day: a gantry over North Road on the way out to everything else. Its feet stand off the road, so nothing can hit it.
import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Short of the Chester Inlet sign at x 118, which reads under the beam.
export const gate={x:107,y:10,reach:17} as const;
export function mountGate(scene:T.Scene){
 const g=new T.Group();g.name="Build Day gate";g.position.set(gate.x,0,-gate.y);scene.add(g);
 const steel:T.BufferGeometry[]=[],box=(w:number,h:number,d:number,x:number,y:number,z:number)=>{const b=new T.BoxGeometry(w,h,d);b.translate(x,y,z);steel.push(b.toNonIndexed())};
 const bar=(a:readonly [number,number,number],b:readonly [number,number,number],r=.045)=>{
  const u=new T.Vector3(...a),v=new T.Vector3(...b),c=new T.CylinderGeometry(r,r,u.distanceTo(v),6);
  c.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().sub(u).normalize()));
  c.translate((u.x+v.x)/2,(u.y+v.y)/2,(u.z+v.z)/2);steel.push(c.toNonIndexed());
 };
 const half=6.6,low=6.2,high=7.7,deep=.45;
 for(const z of [-half,half]){
  for(const x of [-deep,deep]){box(.16,high,.16,x,high/2,z);for(let y=.6;y<high-1;y+=1.4)if(x<0)bar([-deep,y,z],[deep,y+1.4,z])}
  box(1.5,.35,1.1,0,.175,z);
 }
 for(const x of [-deep,deep]){
  for(const y of [low,high])box(.13,.13,2*half,x,y,0);
  for(let z=-half;z<half-.1;z+=1.32)bar([x,low,z],[x,high,z+.66]),bar([x,high,z+.66],[x,low,z+1.32]);
 }
 const frame=new T.Mesh(mergeGeometries(steel),new T.MeshStandardMaterial({color:0xf08a24,roughness:.55,metalness:.25}));frame.castShadow=true;g.add(frame);
 function sign(x:number,turn:number,line:string,under:string){
  const c=document.createElement("canvas");c.width=1536;c.height=304;const p=c.getContext("2d")!;
  p.fillStyle="#0d2836";p.fillRect(0,0,1536,304);
  p.save();p.beginPath();p.rect(0,264,1536,40);p.clip();p.fillStyle="#ffc83d";p.fillRect(0,264,1536,40);p.fillStyle="#17191c";
  for(let i=-1;i<34;i++){p.beginPath();p.moveTo(i*48,304);p.lineTo(i*48+24,304);p.lineTo(i*48+64,264);p.lineTo(i*48+40,264);p.fill()}
  p.restore();p.textBaseline="middle";
  p.fillStyle="#fff7e2";p.font="900 172px system-ui,sans-serif";p.fillText(line,44,136,900);
  p.fillStyle="#ffb45e";p.font="700 62px system-ui,sans-serif";
  under.split("\n").forEach((t,i,all)=>p.fillText(t,1000,136+(i-(all.length-1)/2)*78,500));
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const m=new T.Mesh(new T.PlaneGeometry(10.1,2),new T.MeshBasicMaterial({map}));m.position.set(x,6.95,0);m.rotation.y=turn;g.add(m);
 }
 sign(-.62,-Math.PI/2,"BUILD DAY","Walk the site\nStop here");
 sign(.62,Math.PI/2,"STATION 9","North Road\nStraight on");
}
