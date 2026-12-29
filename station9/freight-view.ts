import * as T from "three";
import {routes,type FreightRun} from "./freight-run";
import {freightSurface,rows,stride} from "./freight-road";

// Colour bands use the actual Civil faces. No second ribbon or floating line at the crests.
export function freightView(scene:T.Scene){
 const geo=new T.BufferGeometry(),xyz:number[]=[],rgb:number[]=[];
 const colour=new T.Color();
 for(const f of freightSurface.faces){
  const col=Math.min(f.a%stride,f.b%stride,f.c%stride),row=Math.floor(f.a/stride);
  const edge=col===3||col===7;
  const c=col===0||col===10?0x849775:col===1||col===9?0x998f7b:
   edge?(row%5<3?0xffeee0:0xe89b45):col===5&&row%5<2?0xffce78:0x414e56;
  colour.setHex(c).multiplyScalar(1+.013*Math.sin(row*.31));
  for(const i of [f.a,f.b,f.c]){
   const p=freightSurface.points[i];xyz.push(p.easting,p.elevation,-p.northing);
   rgb.push(colour.r,colour.g,colour.b);
  }
 }
 geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
 geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
 const deck=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
 deck.receiveShadow=true;deck.name="South · Freight Run";scene.add(deck);

 // A single batch of soft delineators, with amber reflectors on the outside of the bends.
 const posts=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),4*30+16);
 const m=new T.Matrix4();let count=0;
 function mark(x:number,n:number,z:number,w:number,d:number,h:number,c:number){
  m.makeScale(w,h,d);m.setPosition(x,z,-n);posts.setMatrixAt(count,m);posts.setColorAt(count++,colour.setHex(c));
 }
 for(let i=3;i<rows.length;i+=6)for(const side of [-1,1]){
  const p=freightSurface.points[i*stride+(side<0?1:stride-2)];
  mark(p.easting,p.northing,p.elevation+.37,.12,.12,.74,0xeff4df);
  mark(p.easting,p.northing,p.elevation+.7,.15,.15,.18,rows[i][3]*side>0?0xf99135:0x274854);
 }
 // A flying start on the flat. No obstacle across the player's view.
 for(let j=0;j<12;j++)mark(24+(j%2)*.8,-425.5+j,.04,.8,1,.008,0xf4efde);
 for(const side of [-1,1]){
  mark(24,-420+side*6.4,.87,.22,.2,1.74,0x17313a);
  mark(24,-420+side*6.4,1.55,.24,.22,.36,0x64efcf);
 }
 posts.count=count;posts.name="Freight · survey marks";scene.add(posts);

 // Removable course paint. Only the selected trip sees it, never the recorded heat.
 const signs=new T.Group();scene.add(signs);signs.name="Freight · turn arrows";
 const arrow=new T.Shape();
 arrow.moveTo(-1.7,-.22);arrow.lineTo(.15,-.22);arrow.lineTo(.15,-.77);arrow.lineTo(1.8,0);
 arrow.lineTo(.15,.77);arrow.lineTo(.15,.22);arrow.lineTo(-1.7,.22);arrow.closePath();
 const stamp=new T.ShapeGeometry(arrow);stamp.rotateX(-Math.PI/2);
 const ink=new T.MeshBasicMaterial({color:0xffce6e,side:T.DoubleSide});
 let key="";
 scene.userData.freightMark=(run:FreightRun)=>{
  const next=run.line&&!run.finish?run.line:"";
  if(next===key)return;
  key=next;signs.clear();if(!next)return;
  for(const p of routes[next].turns){
   const dir=Math.atan2(p.dn,p.dx),bend=p.turn==="Left"?1:-1;
   for(const t of [12,6]){
    const s=new T.Mesh(stamp,ink);
    s.position.set(p.x+(p.length-t)*p.dx,.083,-p.n-(p.length-t)*p.dn);
    s.rotation.y=dir+bend*(t===6?.72:.3);signs.add(s);
   }
  }
 };
}
