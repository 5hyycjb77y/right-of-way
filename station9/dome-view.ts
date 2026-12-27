import * as T from "three";
import {beams,columns,dome} from "./dome";

// XL artwork, separate from the imported frame. North is up on the texture.
export function field(g:CanvasRenderingContext2D){
 g.save();g.translate(1024,1024);g.scale(1024/111,1024/111);
 const circle=(x:number,y:number,r:number,color:string)=>{g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()};
 circle(0,0,114,"#203e48");circle(0,0,99,"#be6942");circle(0,0,94,"#377358");
 g.save();g.clip();g.fillStyle="#417e5d";for(let i=-96;i<95;i+=16)g.fillRect(i,-96,8,192);g.restore();
 g.fillStyle="#34444b";g.fillRect(83,-7,29,14);
 g.fillStyle="#ffac46";for(const y of [-6,6])g.fillRect(83,y,29,.32);
 g.save();g.rotate(Math.PI/2);g.textAlign="center";g.fillStyle="#fff4cf";g.font="900 5px sans-serif";g.fillText("OPEN   ASTRODOME",0,-74);g.restore();
 g.save();g.translate(42,0);g.rotate(Math.PI/4);
 const L=27.432;
 g.fillStyle="#be6942";g.fillRect(-L-2,-2,L+4,L+4);
 g.fillStyle="#418161";g.fillRect(-L+2,2,L-4,L-4);
 for(const x of [-L,0])for(const y of [0,L]){circle(x,y,3.3,"#be6942");g.fillStyle="ivory";g.fillRect(x-.4,y-.4,.8,.8)}
 circle(-13,13,3,"#be6942");g.strokeStyle="#fff5d7";g.lineWidth=.22;
 g.beginPath();g.moveTo(-104,0);g.lineTo(0,0);g.lineTo(0,104);g.stroke();g.restore();
 g.strokeStyle="rgba(7,29,41,.24)";g.lineWidth=.44;g.beginPath();
 for(const {a,b} of beams){g.moveTo(a[0]+a[2]*.32,-a[1]+a[2]*.19);g.lineTo(b[0]+b[2]*.32,-b[1]+b[2]*.19)}
 g.stroke();g.restore();
}
export function mountDome(scene:T.Scene){
 const root=new T.Group();root.name="Open Astrodome";root.position.set(dome.x,0,-dome.y);scene.add(root);
 const matrices:T.Matrix4[]=[],colors:number[]=[];
 function add(m:T.Matrix4,color:number){matrices.push(m);colors.push(color)}
 const up=new T.Vector3(0,1,0);
 for(const {a,b,w,d,mark} of beams){
  const v=new T.Vector3(b[0]-a[0],b[2]-a[2],a[1]-b[1]);
  const z=v.clone().cross(up).normalize().multiplyScalar(w);
  add(new T.Matrix4().makeBasis(v,up.clone().multiplyScalar(d),z).setPosition((a[0]+b[0])/2,(a[2]+b[2]-d)/2,-(a[1]+b[1])/2),
   mark.startsWith("RIB")?0xd95225:mark.startsWith("TENSION")?0xff8d38:mark.startsWith("LAMELLA")?0xfff0cb:0x96c5c9);
 }
 for(const c of columns){
  const m=new T.Matrix4().makeRotationY(c.yaw).setPosition(c.x,0,-c.y);
  function part(w:number,d:number,y:number,lo:number,hi:number,color:number){
   add(m.clone().multiply(new T.Matrix4().makeTranslation(0,(lo+hi)/2,-y)).scale(new T.Vector3(w,hi-lo,d)),color);
  }
  const {width:w,depth:d,outline:p,base,top}=c;
  if(base<1)part(w,d,0,0,base,0x899292);
  if(p){
   const f=p[2][1]-p[1][1];
   for(const sign of [-1,1])part(w,f,sign*(d-f)/2,base,top,0x397482);
   part(p[3][0]*2,d-2*f,0,base,top,0x245468);
  }else part(w,d,0,base,top,0xe4d9bd);
 }
 // Gate canopies span pairs of existing uprights. Maintain vehicle clearance.
 for(const side of [-1,1])for(const a of [0,.6981317,1.3962634]){
  if(a===0&&side<0)continue;
  const m=new T.Matrix4().makeRotationY(a*side);
  function panel(x:number,y:number,h:number,d:number,w:number,t:number,col:number){
   add(m.clone().multiply(new T.Matrix4().makeTranslation(x,h,-y)).scale(new T.Vector3(d,t,w)),col);
  }
  const rust=0xcd4826,ink=0x143541,gold=0xffb42b;
  for(const s of [-1,1]){
   panel(-108.3,s*4.73,4.4,1.02,.96,8.8,ink);
   for(const z of [.61,1.1,5.85,6.34])panel(-108.3,s*4.73,z,1.08,1.02,.259,gold);
   panel(-108.3,s*5.04,8.21,5.88,.36,.94,rust);
  }
  panel(-108.3,0,8.41,5.9,10.4,.51,rust);
  for(const x of [-111.1,-105.5]){
   panel(x,0,8.03,.27,9.83,1.41,ink);
   for(let k=-3;k<=3;k++)panel(x,0+k*1.176,8.08,.32,.61,.66,k===0?gold:0xffedd1);
  }
  for(const y of [-3,0,3])panel(-108.3,y,8.1,4.71,.19,.28,0xfff1b4);
 }
 const frame=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.72}),matrices.length);
 matrices.forEach((m,i)=>{frame.setMatrixAt(i,m);frame.setColorAt(i,new T.Color(colors[i]))});root.add(frame);
 const canvas=document.createElement("canvas");canvas.width=canvas.height=2048;field(canvas.getContext("2d")!);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const turf=new T.Mesh(new T.CircleGeometry(111,160),new T.MeshStandardMaterial({map,roughness:1}));
 turf.rotation.x=-Math.PI/2;turf.position.y=.016;turf.receiveShadow=true;root.add(turf);
 const drive=new T.Mesh(new T.PlaneGeometry(19,14),new T.MeshStandardMaterial({color:0x34444b}));
 drive.rotation.x=-Math.PI/2;drive.position.set(118,.012,0);root.add(drive);
 return frame;
}
