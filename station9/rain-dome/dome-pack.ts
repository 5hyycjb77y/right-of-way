// Reads DOME-PACK-01 and draws it. No map code in here.
// Units: metres from the Dome's centre. Drawn in three.js as x = east, y = up, z = -north, like the map.
import * as T from "three";
export const CENTRE={x:-472.5,y:-155}; // map metres, no turn
export type Bytes=Uint8Array|ArrayBuffer;
type Head={v:number;name:string;colours:Record<string,string>;arrays:[string,number,number][];[k:string]:unknown};
export type Raw={head:Head;arrays:Record<string,Int32Array>};

/** Unzip one .dome file. Needs DecompressionStream: Chrome 80, Safari 16.4, Firefox 113. */
export async function open(bytes:Bytes):Promise<Raw>{
 const buf=await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
 return read(buf);
}
export function read(buf:ArrayBuffer):Raw{
 const u=new Uint8Array(buf);if(String.fromCharCode(...u.subarray(0,4))!=="DOM1")throw Error("Not a Dome pack file");
 const n=new DataView(buf).getUint32(4,true),head=JSON.parse(new TextDecoder().decode(u.subarray(8,8+n))) as Head,arrays:Raw["arrays"]={};
 if(head.v!==1)throw Error("Dome pack version "+head.v);
 for(const[k,at,len]of head.arrays)arrays[k]=new Int32Array(buf,8+n+at,len);
 return{head,arrays};
}
/** Columns were written as differences. Gives back one plain array per column. */
export function columns(a:Int32Array,n:number):Int32Array[]{
 const rows=a.length/n;return Array.from({length:n},(_,j)=>{const o=new Int32Array(rows);let p=0;for(let i=0;i<rows;i++)o[i]=p=p+a[j*rows+i]|0;return o});
}
export type Mats={solid:T.Material;glass:T.Material;lamp:T.Material};
export function materials():Mats{return{
 solid:new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.85}),
 glass:new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.35,emissive:0xffffff,emissiveIntensity:.12}),
 lamp:new T.MeshStandardMaterial({vertexColors:true,flatShading:true,emissive:0xfff0c4,emissiveIntensity:.5}),
}}
/** One layer. Put the group at CENTRE: position.set(CENTRE.x, 0, -CENTRE.y). Every mesh is cut into 30 degree sectors so what's behind you isn't drawn. */
export function layer(raw:Raw,mats:Mats):T.Group{
 const root=new T.Group(),A=raw.arrays,names=Object.keys(raw.head.colours),rgb=names.map(n=>new T.Color(raw.head.colours[n]));
 root.name=raw.head.name;
 const mat=(c:number)=>names[c]==="glass"?mats.glass:names[c]==="lamp"?mats.lamp:mats.solid;
 const geo=(X:Int32Array[],v0:number,vn:number,I:Int32Array,i0:number,n:number,c:number)=>{
  const p=new Float32Array(vn*3),k=new Uint8Array(vn*3),col=rgb[c].clone(),g=new T.BufferGeometry();
  // vertex colours are read as linear light
  for(let i=0;i<vn;i++){p[i*3]=X[0][v0+i]/1000;p[i*3+1]=X[2][v0+i]/1000;p[i*3+2]=-X[1][v0+i]/1000;k[i*3]=Math.round(col.r*255);k[i*3+1]=Math.round(col.g*255);k[i*3+2]=Math.round(col.b*255)}
  g.setAttribute("position",new T.BufferAttribute(p,3));g.setAttribute("color",new T.BufferAttribute(k,3,true));
  g.setIndex(new T.BufferAttribute(vn<65536?Uint16Array.from(I.subarray(i0,i0+n)):Uint32Array.from(I.subarray(i0,i0+n)),1));return g};
 {const S=columns(A.shapes,20),P=columns(A.pos,3),I=columns(A.idx,1)[0],at=columns(A.places,4),m=new T.Matrix4(),far=new T.Vector3();
  for(let s=0;s<S[0].length;s++){if(!S[4][s])continue;const g=geo(P,S[1][s],S[2][s],I,S[3][s],S[4][s],S[0][s]);g.computeBoundingSphere();
   // neighbouring sectors share one draw when the shape is small in number
   const step=S[6][s]<240?12:3;
   for(let a=0;a<12;a+=step){const lo=S[7+a][s],hi=S[7+a+step][s],n=hi-lo;if(!n)continue;const mesh=new T.InstancedMesh(g,mat(S[0][s]),n);
    for(let i=0;i<n;i++){const j=S[5][s]+lo+i;m.makeRotationY(at[3][j]/1e5).setPosition(far.set(at[0][j]/1000,at[2][j]/1000,-at[1][j]/1000));mesh.setMatrixAt(i,m)}
    mesh.computeBoundingSphere();root.add(mesh)}}}
 {const M=columns(A.merged,6),P=columns(A.mpos,3),I=columns(A.midx,1)[0];
  // same material and sector: one mesh, whatever its colours
  const by=new Map<string,number[]>();for(let i=0;i<M[0].length;i++){if(!M[5][i])continue;const k=M[0][i]+"|"+names[M[1][i]].replace(/^(?!glass$|lamp$).*/,"solid");(by.get(k)??by.set(k,[]).get(k)!).push(i)}
  for(const L of by.values()){const G=L.map(i=>geo(P,M[2][i],M[3][i],I,M[4][i],M[5][i],M[1][i])),v=G.reduce((s,g)=>s+g.attributes.position.count,0),n=G.reduce((s,g)=>s+g.index!.count,0),p=new Float32Array(v*3),c=new Uint8Array(v*3),x=new Uint32Array(n);let a=0,b=0;
   for(const g of G){p.set(g.attributes.position.array as Float32Array,a*3);c.set(g.attributes.color.array as Uint8Array,a*3);const q=g.index!.array;for(let i=0;i<q.length;i++)x[b+i]=q[i]+a;a+=g.attributes.position.count;b+=q.length}
   const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(p,3));g.setAttribute("color",new T.BufferAttribute(c,3,true));g.setIndex(new T.BufferAttribute(x,1));g.computeBoundingSphere();root.add(new T.Mesh(g,mat(M[1][L[0]])))}}
 for(const o of root.children)o.matrixAutoUpdate=false;return root;
}
export type Want={outside:"near"|"far";bowl:boolean;chairs:"near"|"far"|"off";roof:"near"|"far"|"off";rooms:boolean};
/** What to draw from where the eye is. r = metres from the centre, up = metres above map ground. */
export function choose(r:number,up:number,phone=false):Want{
 const inside=r<109&&up<60;
 return{outside:r<190&&!phone?"near":"far",bowl:r<700,chairs:inside?(phone?"far":"near"):r<450?"far":"off",roof:inside?(phone?"far":"near"):r<450?"far":"off",rooms:false};
}
export type Tag={id:string;name:string;source:string;place:string;size:string;height:string};
/** What is at this point? The smallest piece whose box holds it. Metres from the centre. */
export function tags(raw:Raw){
 const R=columns(raw.arrays.rows,10),h=raw.head as unknown as {how:string[];ids:string[];names:string[];srcs:string[]};
 return(x:number,y:number,z:number,pad=.03):Tag|null=>{let best=-1,vol=Infinity;const p=[x,y,z].map(v=>v*1000),e=pad*1000;
  for(let i=0;i<R[0].length;i++){let v=1,ok=true;for(let k=0;k<3&&ok;k++){const a=R[4+k][i],b=R[7+k][i];ok=p[k]>=a-e&&p[k]<=b+e;v*=b-a+1}if(ok&&v<vol){vol=v;best=i}}
  if(best<0)return null;const b=R[3][best];return{id:h.ids[best],name:h.names[R[1][best]],source:h.srcs[R[2][best]],place:h.how[b>>4&3],size:h.how[b>>2&3],height:h.how[b&3]}};
}
