import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Gallery tiers already have 2.2 m gaps. Mark each one with a contrasting
// staircase, edge stripes and numbered sections at the front. Share the
// existing white fixture batch on both LODs, without a separate decal pass.
export function trimVenue(root:T.Group,stand:boolean,lamp:T.Material){
 const parts:T.BufferGeometry[]=[];
 function add(g:T.BufferGeometry,paint:number){
  const c=new T.Color(paint),n=g.attributes.position.count,a=new Float32Array(n*3);
  for(let i=0;i<n;i++)c.toArray(a,i*3);
  g.setAttribute('color',new T.BufferAttribute(a,3));g.deleteAttribute('uv');
  parts.push(g);
 }
 function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number){
  add(new T.BoxGeometry(w,h,d).translate(x,y,z),c)
 }
 const navy=0x1b343f,gold=0xffad20,silver=0xa2b4b9,white=0xfffbe4;
 if(stand){
  for(const x of [-17,0,17])for(let j=0;j<24;j++){
   const h=2.27+.335*j,z=7.984-.65*j;
   box(x,h-.232,z,2.03,.46,.649,navy);
   box(x,h,z+.191,2.04,.034,.201,gold);
   if(j%4===0)for(const side of [-1,1])box(x+side*1.01,h+.348,z,.086,1.086,.086,silver);
  }
  // Segments are drawn from the spectator side (+Z).
  for(const [i,mask] of ['bc','abdeg','abcdg','bcfg'].entries()){
   const x=(i-1.5)*17;
   box(x,2.17,8.589,1.49,1.94,1.307,navy);
   for(const [j,[u,v]] of [[0,.632],[.346,.316],[.346,-.316],[0,-.632],[-.346,-.316],[-.346,.316],[0,0]].entries()){
    if(mask.includes('abcdefg'[j]))box(x+u,2.16+v,9.266,u?.15:.81,u?.632:.15,.06,white)
   }
   box(x,3.128,9.267,1.5,.117,.061,gold)
  }
 }else{
  // Rain hood, reveal and conspicuous sill returns above the door tracks.
  box(0,8.352,12.305,54,.295,.98,navy);
  for(const x of [-23,-15,-8,0,8,15,23]){
   box(x,8.188,12.484,4,.096,.29,white);
   box(x,8.591,12.307,5,.176,.75,gold)
  }
  for(const x of [-27.4,27.4]){
   box(x,4.142,12.14,.439,8.28,.32,navy);
   for(let j=0;j<5;j++)box(x,.528+j*.51,12.322,.421,.236,.051,gold)
  }
 }
 root.traverse(o=>{
  if(!(o instanceof T.Mesh)||o.material!==lamp)return;
  const source=o.geometry.clone();
  add(source,0xffffff);
  const material=o.material.clone();
  material.vertexColors=true;
  o.material=material;
  o.geometry=mergeGeometries(parts.map(q=>source.index?q:q.index?q.toNonIndexed():q));
 });
 for(const p of parts)p.dispose()
}
