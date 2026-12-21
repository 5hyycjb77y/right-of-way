import * as T from "three";
import {east,north,freight,type ImpactRow} from "./impact";

// Bake the steel ribs, edge grime and painted markings once per livery.
// All sixteen boxes share one geometry, including corrugated roof panels.
function skin(color:string,id:number){
 const c=document.createElement("canvas");c.width=1024;c.height=432;
 const g=c.getContext("2d")!;
 g.fillStyle=color;g.fillRect(0,0,1024,432);
 g.fillStyle="#ffefd0";g.font="italic 900 146px Arial";g.fillText("ROW",64,228);
 g.font="bold 32px monospace";g.fillText("F R E I G H T",75,283);
 g.font="bold 28px monospace";g.fillText("RWXU  020"+id+"09",698,79);
 g.fillStyle="#202932";g.fillRect(710,237,216,94);
 g.save();g.beginPath();g.rect(710,237,216,94);g.clip();
 g.fillStyle="#ffbc32";
 for(let x=630;x<945;x+=52){
  g.beginPath();g.moveTo(x,331);g.lineTo(x+55,237);g.lineTo(x+81,237);g.lineTo(x+26,331);g.fill();
 }
 g.restore();
 for(let x=24;x<1000;x+=39){
  const rib=g.createLinearGradient(x,0,x+39,0);
  for(const [n,k] of [[0,"#120e0b66"],[.18,"#1c0d0640"],[.24,"#ffffff48"],[.32,"#ffffff08"],[.8,"#ffffff00"],[.92,"#130e0e61"]] as const)rib.addColorStop(n,k);
  g.fillStyle=rib;g.fillRect(x,20,39,392);
 }
 const shade=g.createLinearGradient(0,0,0,432);
 shade.addColorStop(0,"#091621bd");shade.addColorStop(.22,"#08152200");shade.addColorStop(.7,"#10161900");shade.addColorStop(1,"#130f09a6");
 g.fillStyle=shade;g.fillRect(0,0,1024,432);
 g.strokeStyle="#17262a";g.lineWidth=18;g.strokeRect(8,8,1008,416);
 g.strokeStyle="#ffffff60";g.lineWidth=3;g.strokeRect(13,13,998,406);
 for(const x of [0,982])for(const y of [0,397]){
  g.fillStyle="#38393a";g.fillRect(x,y,42,35);g.fillStyle="#11181b";g.fillRect(x+10,y+10,22,15);
 }
 let seed=id+1;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 for(let i=0;i<5000;i++){
  g.fillStyle=i%2?"#371f1380":"#f9d49d55";g.fillRect(rand()*1024,i%3?rand()*432:410+rand()*21,rand()*6,rand()*2);
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return new T.MeshStandardMaterial({map,roughness:.72});
}
export function freightView(scene:T.Scene,row:ImpactRow){
 const mats=["#d55428","#137478","#f0a72c","#244666","#a5332e"].map(skin);
 const geo=new T.BoxGeometry(6.058,2.58,2.438);
 const mask=document.createElement("canvas");mask.width=mask.height=128;
 const ink=mask.getContext("2d")!;
 for(let i=0;i<12;i++){ink.fillStyle="#060d1515";ink.fillRect(i,i,128-i*2,128-i*2)}
 const shadow=new T.InstancedMesh(new T.PlaneGeometry(7.1,3.13),new T.MeshBasicMaterial({
  map:new T.CanvasTexture(mask),transparent:true,depthWrite:false
 }),16);
 shadow.frustumCulled=false;scene.add(shadow);
 const loads=row.piles.flatMap(p=>p.tiers.map(t=>{
  const mesh=new T.Mesh(geo,mats[(p.id*2+t.id)%5]);
  mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
  return {mesh,t};
 }));
 const clouds=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
  new T.MeshBasicMaterial({color:0xc5b49b,transparent:true,opacity:.35,depthWrite:false}),120);
 clouds.frustumCulled=false;scene.add(clouds);
 const m=new T.Matrix4();
 function draw(){
  let grounded=0;
  for(const {mesh,t} of loads){
   if(t.y<1.9)shadow.setMatrixAt(grounded++,m.makeRotationX(-Math.PI/2).setPosition(east(t.z),.018,-north(t.x)));
   mesh.position.set(east(t.z),t.y,-north(t.x));mesh.rotation.x=-t.roll;
  }
  shadow.count=grounded;shadow.instanceMatrix.needsUpdate=true;
  let count=0;
  for(const p of row.piles)for(let j=0;j<24;j++){
   if(p.start<0)continue;
   const life=(row.elapsed+row.piles[0].start-p.start-50-j%12*2)/49;
   if(life<=0||life>=1)continue;
   const r=Math.sin(Math.PI*life)*(.55+j%5*.18);
   m.makeScale(r,r*.7,r).setPosition(freight.x+(j%2?1:-1)*(2.5+life*(2+j%4)),
    .15+life*(1+j%3),-north(p.x)-j%11*.86);
   clouds.setMatrixAt(count++,m);
  }
  clouds.count=count;clouds.instanceMatrix.needsUpdate=true;
 }
 draw();return draw;
}

export function freightPad(scene:T.Scene,asphalt:T.Material){
 const pad=new T.PlaneGeometry(28,102),uv=pad.getAttribute("uv");
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*7,uv.getY(i)*25.5);
 const base=new T.Mesh(pad,asphalt);base.rotation.x=-Math.PI/2;
 base.position.set(freight.x,.002,-freight.y-5);base.receiveShadow=true;scene.add(base);
 const paint=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),100);
 let n=0;
 function line(x:number,y:number,w:number,h:number,angle=0,color=0xffbc3d){
  const m=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w,.008,h));
  m.setPosition(freight.x+x,.009,-freight.y-y);
  paint.setMatrixAt(n,m);paint.setColorAt(n++,new T.Color(color));
 }
 for(const s of [-1,1]){
  line(s*4,5,.12,100);
  line(s*13.6,5,.15,100,0,0xf3e6c4);
  for(let y=-42;y<-2;y+=7)line(s*.78,y,1.94,.32,-s*.57,0xfff4d5);
  for(let y=-2;y<=43;y+=1.5)line(s*4.7,y,1.23,.42,s*.7);
 }
 paint.count=n;paint.receiveShadow=true;scene.add(paint);
}
