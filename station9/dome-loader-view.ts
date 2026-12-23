import * as T from 'three';
import {createLoader} from './OPUS-MACHINES-01-v01/src/loader';
import type {Bowl,Truck} from './bowl';
export function makeLoader(scene:T.Scene,j:Bowl){
 const l=j.tooth!.loader,model=createLoader({lod:1});
 const frame=new T.Group();scene.add(frame);frame.add(model.root);
 const marker=new T.Mesh(new T.RingGeometry(.62,.72,36),new T.MeshBasicMaterial({color:0xffbe54,side:T.DoubleSide,depthTest:false,transparent:true,opacity:.88}));
 marker.rotation.x=-Math.PI/2;marker.renderOrder=40;scene.add(marker);
 let last="";
 return (t:Truck)=>{
  const {x,y,heading:h}=l,c=Math.cos(h),s=Math.sin(h);
  const z=(u:number,v:number)=>j.ground(x+u*c-v*s,y+u*s+v*c);
  const a=z(1.5,1),b=z(1.5,-1),d=z(-1.5,1),e=z(-1.5,-1);
  frame.position.set(x-472.5,(a+b+d+e)/4,155-y);
  frame.rotation.set(Math.atan((a+d-b-e)/4),h,Math.atan((a+b-d-e)/6),'YZX');
  const progress=Math.min(1,l.cycle/54),out=Math.min(1,(108-l.cycle)/54);
  const lift=Math.min(progress,out),dump=l.mode==="Tipping";
  const curl=Math.max(0,Math.min(1,(lift-.64)/.36));
  const proximity=Math.max(0,Math.min(1,(4-l.distance(j.crawler!.tray(t),3.63))/2));
  const raised=dump||(!l.cycle&&(l.held||l.message.startsWith("Loaded")))?proximity:0;
  const arm=-26+64*Math.max(raised,dump?Math.min(1,lift/.68):0)-(dump?0:18*lift);
  const bucket=dump?32-73*curl:32-(l.mode==="Setting down"?50:32)*lift;
  const key=[arm,bucket,l.steer,l.held,l.travel].join(",");
  if(last!==key){
   model.update({arm,bucket,steer:l.steer,load:l.held*j.swell/14500});
   model.roll(l.travel,l.travel);last=key;
  }
  marker.visible=l.active&&!l.cycle;
  if(marker.visible){
   const p=l.point(l.held?3.63:4.01);
   marker.position.set(p.x-472.5,l.held?2.25:j.ground(p.x,p.y)+.1,155-p.y);
   marker.material.color.setHex(l.ready(j,t)?0x56ffbe:0xffbd54);
  }
 }
}
