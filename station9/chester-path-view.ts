import * as T from "three";
import {hillHeight} from "./inlet";
import {rests,half} from "./chester-path";
import {wheelway as path,gateWidth} from "./wheelway";
// Paving laid on the same ground the wheels use, flush at both edges, with a level bay, a bench and a marker at every rest.
export function mountPath(scene:T.Scene){
 const group=new T.Group();group.name="Chester path";scene.add(group);
 const S=[0];for(let i=1;i<path.length;i++)S.push(S[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
 const total=S.at(-1)!;
 function at(s:number){
  s=Math.max(0,Math.min(total,s));let i=1;while(i<S.length-1&&S[i]<s)i++;
  const t=(s-S[i-1])/(S[i]-S[i-1]),[a,b]=path[i-1],[c,d]=path[i];
  return [a+t*(c-a),b+t*(d-b)];
 }
 const heading=(s:number)=>{const [a,b]=at(s-.7),[c,d]=at(s+.7);return Math.atan2(d-b,c-a)};
 const stops=rests.map(r=>S[Math.floor(r.i+1)]+(r.i%1)*(S[Math.floor(r.i+1)+1]-S[Math.floor(r.i+1)]));
 const ease=(k:number)=>{k=Math.max(0,Math.min(1,k));return k*k*(3-2*k)};
 // Fine bound gravel. One texture tile covers 2 m.
 const canvas=document.createElement("canvas");canvas.width=canvas.height=256;
 const g=canvas.getContext("2d")!;let seed=519;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 g.fillStyle="#cbb991";g.fillRect(0,0,256,256);
 for(let i=0;i<5200;i++){g.fillStyle=["#b39f78","#ddcda8","#a8977a","#c2ab7f","#8f8570"][i%5];const k=.6+rand()*1.7;g.fillRect(rand()*256,rand()*256,k,k)}
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;map.wrapS=map.wrapT=T.RepeatWrapping;
 const xyz:number[]=[],uv:number[]=[],rgb:number[]=[],idx:number[]=[],steps=Math.ceil(total/.5),cols=9;
 const plain=new T.Color(0xffffff),bay=new T.Color(0xf4ead0),edge=new T.Color(0x8c7a5c);
 for(let i=0;i<=steps;i++){
  const s=total*i/steps,[x,n]=at(s),h=heading(s),near=Math.min(...stops.map(q=>Math.abs(q-s)));
  const open=ease((3.6-near)/1.1),w=Math.max(gateWidth(s),half+(1.9-half)*open);
  for(let j=0;j<cols;j++){
   const o=[-w,-w+.09,-w+.09,-w/2,0,w/2,w-.09,w-.09,w][j],X=x-o*Math.sin(h),N=n+o*Math.cos(h);
   xyz.push(X,hillHeight(X,N)+.006,-N);uv.push(o/2,s/2);
   const c=j<2||j>6?edge:plain.clone().lerp(bay,open);rgb.push(c.r,c.g,c.b);
   if(i&&j&&j!==2&&j!==7){const k=i*cols+j;idx.push(k-cols-1,k-cols,k-1,k-1,k-cols,k)}
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
 geo.setIndex(idx);geo.computeVertexNormals();
 const paving=new T.Mesh(geo,new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6}));
 paving.receiveShadow=true;paving.name="Chester path paving";group.add(paving);
 // Benches stand on the uphill side of the bay. Half the bay beside them stays open for a chair.
 const parts:Array<[T.Matrix4,number]>=[];
 const box=(x:number,n:number,z:number,w:number,d:number,h:number,color:number,angle:number)=>
  parts.push([new T.Matrix4().compose(new T.Vector3(x,z,-n),new T.Quaternion().setFromEuler(new T.Euler(0,angle,0)),new T.Vector3(w,h,d)),color]);
 function plate(lines:string[],x:number,n:number,z:number,w:number,h:number,angle:number,big=false){
  // Drawn 512 wide. The small signs keep half of that, so sixteen of them stay light on a phone.
  const el=document.createElement("canvas"),k=w>1?1:.5,tall=Math.round(512*h/w);el.width=512*k;el.height=tall*k;const c=el.getContext("2d")!;c.scale(k,k);
  c.fillStyle="#054665";c.fillRect(0,0,512,tall);c.strokeStyle=c.fillStyle="#e8fbf4";c.lineWidth=6;c.strokeRect(8,8,496,tall-16);c.textAlign="center";
  lines.forEach((t,i)=>{c.font=(i||big?"bold 40px":"bold 62px")+" system-ui";c.fillText(t,256,tall*(i+1)/(lines.length+1)+16,440)});
  const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}));face.position.set(x,z,-n);face.rotation.y=angle;group.add(face);
  box(x-.025*Math.sin(angle),n+.025*Math.cos(angle),z,w+.06,.04,h+.06,0x29424a,angle);
 }
 rests.forEach((r,k)=>{
  const s=stops[k],h=heading(s),[x,n]=at(s),C=Math.cos(h),D=Math.sin(h),up=r.bench;
  // Local frame: a runs along the path, o runs to its left.
  const put=(a:number,o:number,lift:number,w:number,d:number,t:number,color:number)=>{
   const X=x+a*C-o*D,N=n+a*D+o*C;box(X,N,hillHeight(X,N)+lift,w,d,t,color,h);
  };
  for(const o of [1.42,1.56,1.7])put(-1.35,up*o,.46,1.7,.12,.045,0x9a6b43);
  for(const z of [.66,.82])put(-1.35,up*1.82,z,1.7,.04,.11,0x9a6b43);
  for(const a of [-2.1,-1.35,-.6]){put(a,up*1.58,.22,.07,.42,.44,0x30403f);put(a,up*1.82,.62,.06,.05,.6,0x30403f)}
  for(const a of [-2.17,-.53])put(a,up*1.58,.68,.06,.42,.05,0x9a6b43);
  put(2.55,up*2.15,.5,.1,.1,1,0x493627);put(2.55,up*2.15,1.04,.15,.15,.12,0xffc367);
  const X=x+1.95*C-up*2.15*D,N=n+1.95*D+up*2.15*C;
  put(1.95,up*2.15,.42,.05,.05,.84,0x445858);
  plate(["Rest "+(k+1)+" of "+rests.length,Math.round((total-s)/10)*10+" m to 519 Chester",Math.round(s/10)*10+" m to the quay"],X,N,hillHeight(X,N)+1.0,.62,.4,h+(up>0?0:Math.PI));
 });
 // The gate in the quay's west rail.
 const z=hillHeight(465.5,-547.95);
 for(const n of [-549.12,-544.88]){box(465.5,n,z+1.2,.16,.16,2.4,0x423e37,0);box(465.5,n,z+2.46,.24,.24,.14,0xffb440,0)}
 plate(["519 CHESTER","The gentle way up · "+Math.round(total/10)*10+" m"],465.5,-547,z+2.95,4.4,1.02,Math.PI/2,true);
 plate(["TO THE FERRY"],465.42,-547,z+2.95,4.4,1.02,-Math.PI/2);
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
 parts.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))});mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
}
