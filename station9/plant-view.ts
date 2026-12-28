import * as T from "three";
import {sea} from "./inlet";
import {structures,siteName,stops,route} from "./plant";
// One placement list per primitive. Static rail posts, trim, curbs and pipe
// fittings instance together across the entire yard.
export function plantView(scene:T.Scene){
 const root=new T.Group();root.name="Ternwater · exterior";scene.add(root);
 const chalk=0xf4eede,concrete=0xb2b8b2,ink=0x213f49,teal=0x087974,blue=0x039abd,
  trim=0xf4a934,dark=0x314851,slate=0x4b666e,pale=0xbfe7d8,road=0x516066,deck=0x8f9998;
 const cube=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,48),pipe=new T.CylinderGeometry(1,1,1,10);
 const cap=new T.SphereGeometry(1,32,12,0,Math.PI*2,0,Math.PI/2);
 const water=new T.CylinderGeometry(1,1,1,56),lane=new T.BoxGeometry();
 const solid=new T.MeshStandardMaterial({roughness:.78}),wet=new T.MeshStandardMaterial({roughness:.28,metalness:.08});
 const batches=new Map<T.BufferGeometry,{m:T.Matrix4;c:number}[]>();
 const v=(x:number,n:number,h:number)=>new T.Vector3(x,h,-n);
 const up=new T.Vector3(0,1,0),q=new T.Quaternion(),size=new T.Vector3();
 function put(g:T.BufferGeometry,p:T.Vector3,s:T.Vector3,c:number,rot:T.Quaternion){
  if(!batches.has(g))batches.set(g,[]);
  batches.get(g)!.push({m:new T.Matrix4().compose(p,rot,s),c});
 }
 function box(x:number,n:number,z:number,w:number,d:number,h:number,c:number,a=0,g:T.BufferGeometry=cube){
  put(g,v(x,n,z),size.set(w,h,d),c,q.setFromAxisAngle(up,a));
 }
 function cyl(x:number,n:number,z:number,r:number,h:number,c:number,g=round){
  put(g,v(x,n,z),size.set(r,h,r),c,q.identity());
 }
 function bar(a:T.Vector3,b:T.Vector3,r:number,c:number){
  const dir=b.clone().sub(a);put(pipe,a.clone().lerp(b,.5),size.set(r,dir.length(),r),c,q.setFromUnitVectors(up,dir.normalize()));
 }
 function pad(l:number,s:number,r:number,n:number,c:number,z=.004){
  box((l+r)/2,(s+n)/2,z-.025,r-l,n-s,.05,c);
 }
 // Paving is flush with the XL ground plane. A clear throat south of the
 // buildings leaves the full width of North Road and its ditches alone.
 pad(-73,19,-38,48,deck);pad(-58,48,-38,98,deck);
 pad(-63.3,15,-57.9,49,road,.009);pad(-72.7,16,-38.2,24,road,.008);
 for(const x of [-63.1,-58.1])box(x,35.8,.016,.084,25,.008,chalk);
 for(let n=25;n<48;n+=4)box(-60.6,n,.017,.11,1.85,.009,0xf6bc57);
 for(let i=0;i<8;i++)box(-62.8+i*.65,17.65,.02,.36,2,.01,chalk);
 for(let x=-72;x<-65;x+=2.4)box(x,21.1,.02,.09,4.6,.012,chalk);
 for(let x=-54;x<-38;x+=3.6)box(x,21.7,.019,.08,4.3,.012,chalk);
 // A flush pedestrian loop, with a continuous colour band and direction arrows.
 for(const x of [-56.9,-39.65])pad(x-.92,19,x+.92,97.5,0xd9d8c7,.015);
 pad(-57.8,95.7,-38.73,97.5,0xd9d8c7,.016);
 pad(-57.8,20.1,-38.73,21.9,0xd9d8c7,.016);
 box(-56.9,58.6,.024,.23,77,.009,teal);
 for(let n=23;n<96;n+=5)for(const s of [-1,1])box(-56.9+s*.22,n,.035,.74,.14,.012,teal,-s*.8);
 for(let n=24;n<95;n+=4)box(-39.65,n,.024,.14,2.25,.009,blue);
 for(let n=25;n<93;n+=4)box(-38.8,n,.025,.33,.64,.01,ink);
 for(let i=0;i<5;i++)box(-56.15,stops[i].n,.032,.33,1.65,.028,trim);
 // A single sign atlas for the façades, treatment sequence and outfall marks.
 const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=2048;
 const ctx=canvas.getContext("2d")!,atlas=new T.CanvasTexture(canvas);atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
 const pos:number[]=[],uv:number[]=[],indices:number[]=[];
 function sign(row:number,title:string,x:number,n:number,z:number,width:number,west=false){
  const top=row*192;
  ctx.fillStyle="#123e48";ctx.fillRect(0,top,1024,192);ctx.fillStyle="#f8ac37";ctx.fillRect(0,top,20,192);
  ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="800 100px system-ui, sans-serif";ctx.fillStyle="#fdf8de";
  ctx.fillText(title,519,top+91,946);
  const i=pos.length/3;
  for(const [s,t] of [[0,0],[1,0],[0,1],[1,1]]){
   const d=(s-.5)*width;
   pos.push(x+(west?0:d),z+(t-.5)*width*180/1024,-n+(west?d:0));
   uv.push(.003+s*.994,1-(top+186-t*180)/2048);
  }
  indices.push(i,i+1,i+2,i+1,i+3,i+2);
 }
 function building(i:number,base:number){
  const {x,n,w,d,h}=structures[i];
  box(x,n,h*.5,w,d,h,base);
  box(x,n,.42,w+.03,d+.03,.84,dark);
  box(x,n,h-.54,w+.06,d+.06,.72,teal);
  box(x,n,h+.05,w+.42,d+.4,.18,ink);
  box(x,n,h+.19,w+.12,d+.07,.12,0x4b7478);
  for(let j=-w/2+.3;j<w/2;j+=.76)box(x+j,n,h+.28,.043,d,.095,0x87a4a1);
  for(const a of [-1,1])for(let j=-d/2+.5;j<d/2;j+=1.3)box(x+a*w/2,n+j,h*.5,.13,.09,h-.7,0xa4b1ad);
  for(const a of [-1,1]){
   box(x+a*w*.26,n,h+.5,w*.2,d*.35,.57,concrete);
   for(let j=-1;j<2;j++)box(x+a*w*.26+j*.56,n,h+.8,.36,d*.29,.06,slate);
  }
  const y=n-d*.5;
  box(x-1.1,y-.06,1.83,3.9,.12,3.66,ink);
  for(let j=0;j<12;j++)box(x-1.1,y-.14,.19+j*.285,3.58,.08,.244,0x6e898c);
  box(x+2.04,y-.08,1.2,1.22,.16,2.4,teal);
  box(x+2.04,y-.17,1.76,.77,.04,.66,0x284656);
  for(let j=0;j<4;j++)box(x-w/2-.08,n+(j-1.5)*d/5,h*.61,.15,d*.16,1.01,0x365763);
 }
 building(0,chalk);building(5,0xd6d6c5);
 sign(0,siteName.toUpperCase()+"   /   01",-48,25.25,4.97,10.6);
 sign(1,"ODOUR CONTROL",-68,24.43,4.24,6.5);
 for(let i=0;i<3;i++){
  const x=-70.5+i*2.5;
  cyl(x,28.95,6.6,.48,2.72,slate);cyl(x,28.95,7.96,.61,.2,ink);
  cyl(x,28.95,7.64,.5,.23,trim);
 }
 function rail(x:number,n:number,r:number,z:number){
  const count=36;
  for(let j=0;j<count;j++){
   const a=2*Math.PI*j/count,b=a+2*Math.PI/count;
   const pt=(a:number,h:number)=>v(x+r*Math.cos(a),n+r*Math.sin(a),z+h);
   if(j%2===0)bar(pt(a,0),pt(a,.98),.037,trim);
   for(const k of [.5,.98])bar(pt(a,k),pt(b,k),.043,trim);
  }
 }
 function basin(i:number,c:number){
  const {x,n,r=0,h}=structures[i];
  cyl(x,n,h/2,r,h,concrete);cyl(x,n,.43,r+.025,.75,ink);
  cyl(x,n,h-.24,r+.075,.45,chalk);cyl(x,n,h-.05,r-.25,.18,dark);
  cyl(x,n,h+.055,r-.43,.11,c,water);rail(x,n,r-.13,h);
  cyl(x,n,h+.19,r*.225,.42,0xbecac3);cyl(x,n,h+.41,r*.193,.04,ink);
  cyl(x,n,h+.77,.54,.74,teal);cyl(x,n,h+1.17,.61,.18,trim);
  const a=i===1?.32:-.54;
  box(x,n,h+.34,2*r,.86,.26,slate,a);
  for(const s of [-1,1]){
   const pt=(l:number,b:number)=>v(x+l*Math.cos(a)-s*.41*Math.sin(a),n+l*Math.sin(a)+s*.41*Math.cos(a),h+b);
   bar(pt(-r,1.37),pt(r,1.37),.045,trim);
   for(let j=-5;j<=5;j++)bar(pt(j*r/5,.44),pt(j*r/5,1.37),.03,trim);
  }
  for(let j=0;j<14;j++){
   const a=j*Math.PI/7;box(x+(r-.055)*Math.cos(a),n+(r-.055)*Math.sin(a),h*.5,.26,.24,h*.92,0x939e9a,a);
  }
 }
 basin(1,0x648f8c);basin(3,0x2397ae);
 const bio=structures[2];
 box(-48,bio.n,1.79,bio.w,bio.d,3.58,concrete);
 for(const s of [-1,1]){
  box(-48+s*3.19,bio.n,3.6,5.82,15.72,.12,0x448e97,0,lane);
  for(let j=0;j<43;j++){
   const x=-48+s*3.19+Math.sin(j*123.2)*2.26,n=62.5+Math.cos(j*18.37)*7.15;
   cyl(x,n,3.68,.09+.24*(j%7)/6,.034,j%3?pale:0x77bbb9,pipe);
  }
  if(s===1)for(const dx of [-6.49,0,6.49]){
   box(-48+dx,bio.n,4.58,.078,16.6,.086,trim);
   for(let j=0;j<=8;j++)box(-48+dx,54.3+j*2.05,4.09,.075,.075,1.01,trim);
  }
  box(-48,62.5+s*8.12,4.58,13.1,.084,.09,trim);
  for(let j=-3;j<=3;j++)box(-48+j*2.1,62.5+s*8.12,4.09,.074,.074,1.01,trim);
 }
 for(let j=0;j<3;j++)box(-48,55.1+j*7.4,3.78,13.3,.85,.14,slate);
 for(let i=6;i<=7;i++){
  const {x,n,r=0}=structures[i];
  cyl(x,n,3.42,r,6.84,0x91aaa6);
  for(const z of [.28,3.3,6.69])cyl(x,n,z,r+.042,.17,z>6?trim:slate);
  box(x,n,6.78,r,r,1.47,teal,0,cap);
  cyl(x,n,8.34,.65,.48,ink);cyl(x,n,8.65,.71,.16,trim);
  for(let j=0;j<20;j++){const a=j*Math.PI/10;box(x+r*Math.cos(a),n+r*Math.sin(a),3.47,.082,.094,6.3,0xb5cac5,a)}
  sign(8,"DIGESTION",x,n-r-.06,4.77,4.15);
 }
 bar(v(-68,34.95,8.55),v(-68,43.45,8.55),.18,trim);
 // Outfall chamber and raised transfer pipes. No exposed pipe crosses the path.
 box(-48,93,1.16,8.4,4.8,2.32,0xc6cec5);box(-48,93,2.36,8.6,4.98,.17,ink);
 for(let i=-1;i<=1;i++)box(-48+i*2.52,93,2.53,1.92,3.62,.17,teal);
 for(const [x,a,b,z] of [[-48,33.6,38.3,2.1],[-48,50.7,54.2,2.12],[-48,70.8,74.3,2.1],[-48,87.8,90.6,1.8]]){
  for(const d of [-.6,.6]){
   bar(v(x+d,a,z),v(x+d,b,z),.31,blue);
   for(const n of [a+.45,b-.45])cyl(x+d,n,z/2,.2,z,slate);
  }
 }
 // Each equipment marker is mounted on its west face, clear of the walk.
 for(const [i,s] of stops.entries()){
  const b=structures[i],x=b.x-b.w/2-.14;
  box(x,b.n,2,.14,3.85,1.04,ink);
  sign(i+2,["01   SCREEN","02   SETTLE","03   TREAT","04   SETTLE","05   TO SEA"][i],x-.078,b.n,2,3.74,true);
 }
 // Recessed controls below the 01 sign. Keep the face within the pedestrian stand-off.
 box(-54.5,29.5,.99,.20,1.4,.89,ink);
 box(-54.615,29.5,.99,.04,1.32,.79,trim);
 box(-54.64,29.5,1.12,.04,1.12,.28,dark);
 for(const k of [-1,1])box(-54.68,29.5+k*.32,1.12,.06,.12,.12,k<0?0xdb492d:pale);
 box(-54.655,29.5,.82,.05,.42,.09,ink);
 for(const x of [-62.85,-58.35])for(const n of [22,34]){
  box(x,n,.034,.17,2,.012,trim);
  box(x+(x<-61?.45:-.45),n+(n<28?-1:1),.034,1.07,.17,.012,trim);
 }
 sign(7,"OUTFALL   /   05",-48,90.54,1.58,6.95);
 const signs=new T.BufferGeometry();
 signs.setAttribute("position",new T.Float32BufferAttribute(pos,3));signs.setAttribute("uv",new T.Float32BufferAttribute(uv,2));signs.setIndex(indices);
 const labels=new T.Mesh(signs,new T.MeshBasicMaterial({map:atlas,side:T.DoubleSide}));labels.name="Plant signs";root.add(labels);
 for(const [geo,items] of batches){
  const mesh=new T.InstancedMesh(geo,geo===water||geo===lane?wet:solid,items.length);
  items.forEach(({m,c},i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))});
  mesh.computeBoundingSphere();mesh.receiveShadow=true;mesh.name="Ternwater / "+geo.type+" × "+items.length;root.add(mesh);
 }
 const seaMark=new T.Group();seaMark.name="Ternwater / outfall marker";scene.add(seaMark);
 // Beyond the inlet's tidal mesh break at N -610 the ocean stays at mean sea level.
 const [e,n]=route[route.length-1];seaMark.position.set(e,sea,-n);
 const profile=[[0,-.56],[.61,-.56],[.95,.05],[.95,.33],[.62,.58],[.51,.58],[.32,1.21],[.28,1.21],
  [.28,1.55],[.16,1.55],[.16,2.02],[.35,2.02],[.35,2.16],[.13,2.16],[.13,2.44],[0,2.44]];
 const hull=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),24);
 const colors=[];
 for(let i=0;i<hull.attributes.position.count;i++){
  const j=i%profile.length;
  colors.push(...new T.Color(j===7||j===8?chalk:j<3||j===9||j===10?ink:j>=13?0xfffcbe:0xffb900).toArray());
 }
 hull.setAttribute("color",new T.Float32BufferAttribute(colors,3));
 const buoy=new T.Mesh(hull,new T.MeshStandardMaterial({vertexColors:true}));
 seaMark.add(buoy);
 return {root,seaMark,dispose(){
  root.removeFromParent();seaMark.removeFromParent();
  for(const mesh of root.children)if(mesh instanceof T.InstancedMesh)mesh.dispose();
  batches.forEach((_,g)=>g.dispose());atlas.dispose();solid.dispose();wet.dispose();signs.dispose();labels.material.dispose();
  buoy.geometry.dispose();buoy.material.dispose();
 }};
}
