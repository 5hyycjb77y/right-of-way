import * as T from 'three';
import {makeSite,advance,addOutlet} from './flood-engine/water.mjs';
import {keep,open} from './flood-engine/keep.mjs';
import {sha256Text} from './flood-engine/hash.mjs';
import storms from './inputs/cloudburst-tapes.json';
const tape=storms.tapes.find(t=>t.id==='cloudburst-longer-record-100yr')!;
const digest=sha256Text(JSON.stringify(tape));
const key='row.xl.s9.watershed.1',nx=48,ny=32,X=49,Y=14,cell=14*nx+25;
const bin=tape.stepMinutes*60000,wet=bin*tape.mm_h.length,stop=wet+1800000;
const rate=(ms:number)=>(tape.mm_h[Math.floor(ms/bin)]??0)/3.6;
export class Flood {
 s:any; private last:string|null=null;private store?:Storage;
 private saved=0;notice="";
 constructor(height:(x:number,y:number)=>number|null,storage:()=>Storage=()=>localStorage){
  const kind:number[]=[],zM:number[]=[];
  for(let i=0;i<nx*ny;i++){
   const x=X+i%nx+.5,y=Y+Math.floor(i/nx)+.5,z=height(x,y);
   if(z===null)throw Error("Missing Station 9 apron");
   kind.push(y>=43&&x>=49.43&&x<91&&(x<=60.72||x>=85.19)?0:1);
   zM.push(z);
  }
  this.s=makeSite({nx,ny,dx:1,place:[X,Y],terrainId:'XL-S9-C44-apron-1',stepMs:100,zM,kind});
  addOutlet(this.s,{id:'game-grate',cell,invertUm:this.s.z[cell],widthM:.8,open:0,status:'known',maxM3S:.081});
  try{
   this.store=storage();this.last=this.store.getItem(key);
   if(this.last){
    const save=JSON.parse(this.last);
    if(save.id!==tape.id||save.digest!==digest)throw Error();
    const t=open(save.state);
    if(t.ms%200!==0||t.rainUmS!==(t.ms===0&&t.rainUmS===0?0:rate(t.ms)))throw Error();
    if(t.terrainId!==this.s.terrainId||t.nx!==nx||t.ny!==ny||t.stepMs!==100||t.dx!==1||t.outlets.length!==1||t.outlets[0].cell!==cell||
       t.z.some((z:number,i:number)=>z!==this.s.z[i]||t.kind[i]!==kind[i])||t.ms<0||t.ms>stop)throw Error();
    this.s=t;this.saved=t.ms;
   }
  }catch{this.store=undefined;this.notice=" · Session only"}
 }
 get depth(){return this.s.V[cell]/1e6}
 get opened(){return !!this.s.outlets[0].open}
 get raining(){return this.s.rainUmS>0}
 get running(){return this.raining||this.s.ms>0&&this.s.ms<stop}
 start(){
  if(this.running)return;
  this.s.ms=0;this.s.rainUmS=rate(0);this.flush(true);
 }
 drain(){this.s.outlets[0].open=this.opened?0:1;if(this.s.ms===stop)this.s.ms=wet;this.flush(true)}
 tick(){
  if(!this.running)return;
  const s=this.s;
  const result=advance(s,200);
  if(result.residual!==0)throw Error("Station 9 water imbalance");
  s.rainUmS=rate(s.ms);
  if(s.ms-this.saved>=30000||s.ms===stop)this.flush();
 }
 flush(force=false){
  if(!this.store||!force&&this.saved===this.s.ms)return;
  try{
   if(this.last!==this.store.getItem(key))throw Error();
   const data=JSON.stringify({id:tape.id,digest,state:keep(this.s)});this.store.setItem(key,data);this.last=data;this.saved=this.s.ms;
  }catch{this.store=undefined;this.notice=" · Session only"}
 }
}
export function apron(scene:T.Scene,root:HTMLElement,height:(x:number,y:number)=>number|null,allowed:()=>boolean){
 const f=new Flood(height),s=f.s;
 const panel=document.createElement('div');panel.id="apron";
 panel.style.cssText="position:absolute;top:20%;right:10px;background:#092231ed;color:#a4f3ee;padding:8px;border-radius:10px;font:bold 13px system-ui;pointer-events:auto;text-align:center";
 panel.innerHTML='<div></div><button type="button" id="shower9">G · Cloudburst</button><button type="button" id="grate9">N · Drain</button>';
 root.append(panel);
 const [rain,drain]=panel.querySelectorAll('button');
 for(const b of [rain,drain])b.style.cssText='margin:5px 2px 0;border:none;border-radius:6px;min-height:44px;background:#a4f3ee;color:#092231;padding:7px;font:bold 13px system-ui';
 const action=(code:string)=>{
  if(panel.hidden||!allowed())return false;
  if(code==='KeyG'&&!rain.disabled)f.start();else if(code==='KeyN')f.drain();else return false;
  return true;
 };
 rain.onclick=()=>action("KeyG");drain.onclick=()=>action("KeyN");
 window.addEventListener('pagehide',()=>f.flush());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)f.flush()});
 const grate=new T.Group();scene.add(grate);
 for(let i=-4;i<=4;i++){
  const x=74.5+i*.09;
  const b=new T.Mesh(new T.BoxGeometry(.064,.012,.83),new T.MeshStandardMaterial({color:0x253137}));
  b.position.set(x,height(x,28.5)!+.015,-28.5);grate.add(b);
 }
 const geometry=new T.BufferGeometry(),xyz=new Float32Array(nx*ny*18);
 geometry.setAttribute('position',new T.BufferAttribute(xyz,3));
 const pool=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0x2494b6,roughness:.18,transparent:true,opacity:.76,side:T.DoubleSide,depthWrite:false}));
 pool.frustumCulled=false;scene.add(pool);
 const drops=new Float32Array(600*6),rainGeo=new T.BufferGeometry();
 rainGeo.setAttribute('position',new T.BufferAttribute(drops,3));
 const lines=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0xb9e5ff,transparent:true,opacity:.58}));
 lines.frustumCulled=false;scene.add(lines);
 let last=-1;
 function draw(x:number,y:number){
  const close=Math.hypot(x-74.5,y-28.5)<55;
  panel.hidden=!close||!allowed();pool.visible=close;lines.visible=close&&f.raining;
  if(!close)return;
  if(lines.visible){
   for(let i=0;i<drops.length;i+=6){
    const a=48+((i*13.477)%50),b=(i*9.61-s.ms*.0017)%13+13,h=b%13,n=-8-(i*4.135)%38;
    drops.set([a,h,n,a-.05,h+.54,n],i);
   }
   rainGeo.attributes.position.needsUpdate=true;
  }
  if(last!==s.ms){
   last=s.ms;let k=0;
   for(let i=0;i<s.n;i++){
    if(s.V[i]<1500000)continue;
    const x=X+i%nx,n=Y+Math.floor(i/nx),h=s.z[i]/1e6+s.V[i]/1e9+.006;
    xyz.set([x,h,-n,x+1,h,-n,x+1,h,-n-1,x,h,-n,x+1,h,-n-1,x,h,-n-1],k);k+=18;
   }
   geometry.setDrawRange(0,k/3);geometry.attributes.position.needsUpdate=true;
   if(!geometry.attributes.normal){const normals=new Float32Array(xyz.length);for(let i=1;i<normals.length;i+=3)normals[i]=1;geometry.setAttribute('normal',new T.BufferAttribute(normals,3))}
  }
  const msg="Station 9 · "+Math.floor(s.ms/60000)+" min · "+Math.round(f.depth)+" mm"+f.notice;
  if(panel.firstChild!.textContent!==msg)panel.firstChild!.textContent=msg;
  rain.disabled=f.running;rain.textContent=f.raining?(s.rainUmS*3.6).toFixed(1)+" mm/h":f.running?"Settling":"G · Cloudburst";
  drain.textContent=f.opened?"N · Close":"N · Drain";
 }
 return {f,draw,action};
}

