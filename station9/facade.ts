import * as T from "three";

// Game finishes on the benchmark's existing colour batches, in local metres.
// The wall axes are orthogonal. Summing x and z wraps courses around corners.
function paint(w:number,h:number,draw:(g:CanvasRenderingContext2D)=>void){
 const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
 draw(canvas.getContext("2d")!);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}
function brick(g:CanvasRenderingContext2D){
 let seed=9;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 g.fillStyle="#ac8d77";g.fillRect(0,0,512,512);
 for(let j=0;j<32;j++)for(let i=-1;i<12;i++){
  const x=(i+(j%2)*.5)*512/12,y=j*16;
  g.fillStyle=["#88382a","#9d4531","#91412e","#ad553a","#823427","#a4452b"][Math.floor(rand()*6)];
  g.fillRect(x,y,41.5,15);
  g.fillStyle="#44181085";g.fillRect(x,y,41,1.8);
  g.fillStyle="#ffcf952b";g.fillRect(x,y+14,41,1);
 }
 const im=g.getImageData(0,0,512,512);
 for(let i=0;i<im.data.length;i+=4){
  const n=rand()*25-12;for(let k=0;k<3;k++)im.data[i+k]+=n;
 }
 g.putImageData(im,0,0);
}
function metal(g:CanvasRenderingContext2D){
 for(let x=0;x<512;x+=32){
  g.fillStyle="#485762";g.fillRect(x,0,32,512);
  g.fillStyle="#24343e";g.fillRect(x,0,4,512);
  g.fillStyle="#809098";g.fillRect(x+4,0,2,512);
 }
}
function glass(g:CanvasRenderingContext2D){
 const sky=g.createLinearGradient(0,0,0,512);
 for(const [t,c] of [[0,"#132630"],[.25,"#284654"],[.67,"#59879b"],[.83,"#97b0b3"],[1,"#f8c798"]] as const)sky.addColorStop(t,c);
 g.fillStyle=sky;g.fillRect(0,0,512,512);
 for(let i=0;i<4;i++){
  const x=i*128;
  g.fillStyle=["#fff2c811","#1222320a","#ffffff08","#12223226"][i];g.fillRect(x,0,128,512);
  g.fillStyle="#142634";g.fillRect(x,0,5,512);g.fillRect(x,384,128,8);
  g.fillStyle="#bfd6dd";g.fillRect(x+5,0,1,512);
 }
}
export function finish(g:T.BufferGeometry,m:T.MeshStandardMaterial,key:number){
 const draw=key===0xaa5740?brick:key===0xdbcab2?metal:key===0x4e8197?glass:null;
 if(!draw)return;
 const p=g.getAttribute("position"),uv=new T.Float32BufferAttribute(new Float32Array(p.count*2),2);
 const colors=new T.Float32BufferAttribute(new Float32Array(p.count*3),3);
 for(let i=0;i<p.count;i++){
  const u=p.getX(i)+p.getZ(i),v=p.getY(i),depth=-p.getZ(i);
  const pane=v<3.96?v/3.96:(v-4.6)/1.94;
  uv.setXY(i,u/(draw===glass?4.87:3.2),draw===glass?pane:v/3.2);
  // Soften the transition from the apron into the covered apparatus hall.
  const shade=1-.52*T.MathUtils.smoothstep(depth,2.7,7);
  colors.setXYZ(i,shade,shade,shade);
 }
 g.setAttribute("color",colors);m.vertexColors=true;
 g.setAttribute("uv",uv);m.color.set(0xffffff);m.map=paint(512,512,draw);
 m.map.wrapS=T.RepeatWrapping;
 if(draw!==glass)m.map.wrapT=T.RepeatWrapping;
}

// Applied lettering and shallow trim only. The 4.267 m openings stay clear.
export function frontage(scene:T.Scene,bays:number[]){
 const steel=0x202d35,edge=0x74808a;
 const parts:number[][]=[];
 function box(x:number,y:number,n:number,w:number,h:number,d:number,color:number){
  parts.push([x,y,n,w,h,d,color]);
 }
 function print(x:number,y:number,n:number,w:number,h:number,map:T.Texture){
  const sign=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  sign.position.set(x,y,-n);scene.add(sign);
 }
 print(56.5,2.08,42.875,7.3,3.32,paint(1024,464,g=>{
  g.fillStyle="#fff1cf";g.font="900 528px Arial";g.fillText("9",40,421);
  g.font="900 172px Arial";g.fillText("F I R E",380,210,593);
  g.font="bold 102px Arial";g.fillText("R E S C U E",386,328,578);
  g.fillStyle="#ffb331";g.fillRect(388,367,574,13);
 }));
 box(73,4.445,45.25,24.32,.35,.58,steel);
 box(73,4.625,45.24,24.36,.048,.64,edge);
 for(const [x,w] of [[56.55,8.12],[88.2,5.7]]){
  box(x,3.97,42.84,w,.12,.18,steel);box(x,.16,42.87,w,.32,.08,0x474c4d);
 }
 for(const [i,x] of bays.entries()){
  for(const side of [-1,1]){
   const a=x+side*2.26;
   box(a,2.134,45.425,.23,4.268,.12,steel);
   box(a,.62,45.35,.18,1.24,.05,edge);
   for(const y of [.84,1.08])box(a,y,45.317,.18,.095,.025,0xffb634);
  }
  box(x,4.29,44.936,2.92,.045,.035,0xffe7b5);
  box(x,4.51,44.94,1.12,.58,.09,steel);
  print(x,4.51,44.886,1.04,.52,paint(256,128,g=>{
   g.fillStyle="#ffcf75";g.font="bold 120px Arial";g.textAlign="center";g.fillText("0"+(i+1),128,107);
  }));
 }
 const trim=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),parts.length);
 parts.forEach(([x,y,n,w,h,d,color],i)=>{
  trim.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,-n));
  trim.setColorAt(i,new T.Color(color));
 });
 trim.receiveShadow=true;scene.add(trim);
}
