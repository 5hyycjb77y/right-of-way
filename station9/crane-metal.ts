import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

// One batch per moving part. The ram ends share the turret and boom pivots.
export function fitCrane(base:T.Group,turn:T.Group,arm:T.Group,head:T.Group,hook:T.Group){
 const steel=0xb3c4c9,iron=0x202c36,graphite=0x455661,paint=0xffaa12,brass=0xdf7e1b;
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.19});
 const parts:T.BufferGeometry[]=[];
 function add(g:T.BufferGeometry,c:number,x=0,y=0,z=0){
  const color=new T.Color(c),n=g.attributes.position.count,a=new Float32Array(n*3);
  for(let i=0;i<n;i++)color.toArray(a,3*i);
  g.setAttribute("color",new T.BufferAttribute(a,3));parts.push(g.translate(x,y,z));
 }
 function batch(p:T.Object3D){
  const m=new T.Mesh(mergeGeometries(parts),material);m.castShadow=true;p.add(m);
  parts.splice(0).forEach(q=>q.dispose())
 }
 function plate(x:number,y:number,z:number,w:number,h:number,d:number,c:number){add(new T.BoxGeometry(w,h,d),c,x,y,z)}
 function pin(x:number,y:number,z:number,r:number,d:number,c:number){add(new T.CylinderGeometry(r,r,d,16).rotateX(Math.PI/2),c,x,y,z)}
 for(const s of [-1,1]){
  for(let j=0;j<24;j++)plate(-1.7+j*.146,1.621,s*.906,.072,.026,.306,graphite);
  plate(0,1.52,s*1.079,4.38,.043,.02,steel);
  for(let j=-3;j<4;j++)plate(j*.57,1.304,s*1.079,.31,.082,.026,j%2?0xe0412b:0xfff0d3);
 }
 add(new T.CylinderGeometry(.94,.94,.11,32),steel,0,1.665,0);
 add(new T.CylinderGeometry(.9,.9,.086,32),graphite,0,1.749,0);
 batch(base);
 for(const s of [-1,1]){
  plate(-1.195,-.57,s*1.094,.99,.39,.026,graphite);
  for(let i=0;i<6;i++)plate(-1.55+i*.14,-.57,s*1.119,.065,.318,.031,iron);
  for(const y of [-.94,-.21])plate(-1.19,y,s*1.091,1.08,.042,.028,steel);
 }
 {
  for(const x of [-.49,.27,.81])plate(x,-.455,.88,.042,1.111,.848,iron);
  plate(.14,-.44,.88,1.31,.041,.82,iron);
 }
 for(let i=0;i<4;i++)plate(.587,-1.124+.053*i,1.251,.28,.02,.023,iron);
 for(const s of [-1,1]){
  pin(0,0,s*.414,.239,.136,graphite);pin(0,0,s*.49,.162,.049,steel);pin(0,0,s*.529,.087,.04,iron);
  pin(.606,-.848,s*.563,.155,.364,brass);
  pin(.606,-.848,s*.753,.088,.044,steel);
 }
 batch(turn);
 for(const s of [-1,1]){
  plate(1.98,-.232,s*.348,3.875,.056,.02,brass);
  plate(1.983,.22,s*.348,3.885,.021,.019,steel);
  pin(2.91,-.23,s*.439,.156,.206,iron);pin(2.91,-.23,s*.561,.094,.063,steel);
  if(s===1)for(const x of [.41,2.31,3.88])plate(x,0,0,.083,.709,.721,graphite);
  const hose=new T.CatmullRomCurve3([[.204,.22],[.346,.403],[.718,.433],[2.24,.433],[2.47,.22],[2.54,-.1]].map(([x,y])=>new T.Vector3(x,y,s*.303)));
  add(new T.TubeGeometry(hose,20,.027,6,false),iron);
  for(const x of [.764,1.927])plate(x,.399,s*.303,.068,.15,.08,steel);
 }
 batch(arm);
 for(const s of [-1,1]){
  pin(0,0,s*.256,.209,.04,iron);pin(0,0,s*.294,.155,.041,steel);pin(0,0,s*.328,.058,.04,paint);
 }
 batch(head);
 add(new T.TorusGeometry(.142,.048,8,15,Math.PI*1.45).rotateZ(1.58),iron,0,-.26,0);
 pin(0,0,0,.074,.276,graphite);
 batch(hook);
 const ram=new T.Group();turn.add(ram);ram.position.set(.606,-.848,0);
 const rod=new T.Group();ram.add(rod);
 for(const s of [-1,1]){
  add(new T.CylinderGeometry(.088,.088,1.49,14).rotateZ(Math.PI/2),paint,.745,0,s*.487);
  for(const x of [.135,1.42])add(new T.CylinderGeometry(.105,.105,.094,14).rotateZ(Math.PI/2),iron,x,0,s*.487);
 }
 batch(ram);
 for(const s of [-1,1])add(new T.CylinderGeometry(.056,.056,1,14).rotateZ(Math.PI/2),steel,.5,0,s*.487);
 batch(rod);
 return ()=>{
  const a=arm.rotation.z,x=2.91*Math.cos(a)+.23*Math.sin(a)-.606,y=2.91*Math.sin(a)-.23*Math.cos(a)+.848;
  ram.rotation.z=Math.atan2(y,x);rod.position.x=1.474;rod.scale.x=Math.hypot(x,y)-1.474;
 }
}
