import * as T from 'three';
import type {FreeRig} from '../machines/free-fleet';

// Plate centres in vehicle metres, +x forward, y up, z starboard.
// The pumper plates follow the door leaf. The tender uses the black staff panel.
const stations:Record<Exclude<FreeRig,"pickup">,[number,number,number,number]>={
 flatbed:[5.55,1.287,1.015,.414],
 pumper:[-.52,1.062,.015,.56],
 ambulance:[.46,1.395,1.135,.55],
 hazmat:[6.255,1.462,1.037,.55],
 tender:[4.47,3.027,1.652,.475],
 broom:[5.434,1.514,1.048,.57],
 reach:[-.325,1.823,1.97,.59],
 telehandler:[1.34,1.142,.957,.44],
 mixer:[3.927,1.563,1.05,.50]
};
function face(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,rotation:number,
 paint:(c:CanvasRenderingContext2D)=>void){
 const a=document.createElement('canvas');a.width=512;a.height=256;
 paint(a.getContext('2d')!);
 const map=new T.CanvasTexture(a);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
 const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
 m.name='Unit enamel';m.position.set(x,y,z);m.rotation.y=rotation;g.add(m);
}
export function unitMarks(g:T.Object3D,t:Exclude<FreeRig,"pickup">,id?:number){
 const [x,y,z,w]=stations[t];
 if(id!==undefined)for(const s of [-1,1]){
  const door=t==='pumper'?g.getObjectByName(s===1?'frontR':'frontL'):undefined;
  // Never mirror the decal in UV space. Rotate the entire panel to face out.
  face(door??g,x,y,s*z,w,w*.52,s===1?0:Math.PI,c=>{
   c.fillStyle='#13252d';c.fillRect(0,0,512,256);
   c.strokeStyle='#ffc548';c.lineWidth=10;c.strokeRect(10,10,492,236);
   c.textAlign='center';c.font='900 265px "Liberation Sans", sans-serif';
   c.fillStyle='#fff7df';c.fillText(String(id).padStart(2,'0'),256,217,389);
   for(const px of [39,473]){c.fillStyle='#acb5b9';c.beginPath();c.arc(px,128,10,0,Math.PI*2);c.fill()}
  });
 }
 // Continuous diagonals over the low-density baked chart. The split along
 // the centre lets each ambulance panel move with its own door.
 function hazard(parent:T.Object3D,x:number,z:number,width:number,bottom:number,top:number,offset=0){
  const height=top-bottom;
  face(parent,x,(bottom+top)/2,z,width,height,-Math.PI/2,c=>{
   c.fillStyle='#fbf44c';c.fillRect(0,0,512,256);
   c.scale(512/width,256/height);c.strokeStyle='#dc2a15';c.lineWidth=.156;
   for(let h=-6;h<6;h+=.44){
    c.beginPath();c.moveTo(0,h+Math.abs(offset-width/2));
    if(Math.abs(offset)<width/2)c.lineTo(width/2-offset,h);
    c.lineTo(width,h+Math.abs(offset+width/2));c.stroke()
   }
  })
 }
 if(t==='ambulance'){
  for(const s of [-1,1])hazard(g.getObjectByName(s===1?'doorR':'doorL')!,-.016,-s*.644,.998,.62,1.05,s*.538);
 }else if(t==='pumper'){
  for(const s of [-1,1])hazard(g,-2.402,s*.866,.805,.63,2.22,s*.866);
  hazard(g,-2.412,0,.917,1.89,2.235);
  hazard(g.getObjectByName('shutterTail')!,-2.414,0,.91,-.936,0);
 }else if(t==='hazmat'){
  for(const s of [-1,1])hazard(g,-3.766,s*1.015,.51,.72,2.4,s*1.015)
 }else{
  const [rear,width]={flatbed:[-2.177,1.18],tender:[-4.045,1.678],broom:[-3.879,1.231],
   reach:[-1.323,2.076],telehandler:[-1.347,1.145],mixer:[-4.244,1.227]}[t];
  hazard(g,rear-.009,0,width*1.14,.561,.769);
  if(t==='broom')hazard(g,-3.878,0,2.26,.839,3.119);
  if(t==='tender')hazard(g,-4.052,0,3.162,.7,3.35);
  if(t==='reach')hazard(g,-1.352,0,3.598,1.305,1.938);
  if(t==='tender'||t==='broom')for(const s of [-1,1]){
   const air=t==='tender';
   face(g,air?1.004:-1.453,air?3.081:2.901,s*(air?1.646:1.209),air?3.42:2.861,air?.379:.374,s===1?0:Math.PI,c=>{
    c.fillStyle='#15222b';c.fillRect(0,0,512,256);c.scale(.18,1);
    c.textAlign='center';c.fillStyle='#fffbea';c.font='bold 255px "Liberation Sans",sans-serif';
    c.fillText(air?'A I R F I E L D':'R U N W A Y',1422,219)
   })
  }
 }
}
