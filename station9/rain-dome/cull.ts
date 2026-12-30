import type * as T from "three";
// Call once per opaque static Dome layer after Opus layer(). No topology or material changes.
// Root translated only. Keep a stable instance order and retain original group bounds.
export function prepareDome(root:T.Group){
 const items=[];let bytes=0
 for(const child of root.children){
  const o=child as T.InstancedMesh;
  if(!o.isInstancedMesh)continue
  const a=o.instanceMatrix,source=a.array.slice(),n=o.count
  const {center:c,radius:r}=o.geometry.boundingSphere!, xyz=new Float32Array(n*3)
  for(let i=0,j=0;i<n;i++,j+=16){
   xyz[i*3]=source[j]*c.x+source[j+4]*c.y+source[j+8]*c.z+source[j+12]
   xyz[i*3+1]=source[j+1]*c.x+source[j+5]*c.y+source[j+9]*c.z+source[j+13]
   xyz[i*3+2]=source[j+2]*c.x+source[j+6]*c.y+source[j+10]*c.z+source[j+14]
  }
  items.push({o,a,source,n,xyz,r:r+.03})
  bytes+=source.byteLength+xyz.byteLength
 }
 return {bytes,items,root}
}
export function selectDome(groups:ReturnType<typeof prepareDome>[],camera:T.Camera,dome:T.Group,enabled:boolean){
 camera.updateMatrixWorld();dome.updateMatrixWorld()
 const M=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).multiply(dome.matrixWorld).elements
 const planes=[]
 for(const i of [0,1,2])for(const s of [1,-1]){
  const x=M[3]+s*M[i],y=M[7]+s*M[4+i],z=M[11]+s*M[8+i],w=M[15]+s*M[12+i],l=Math.hypot(x,y,z)
  planes.push([x/l,y/l,z/l,w/l])
 }
 for(const group of groups)if(group.root.visible)for(const {o,a,source,n,xyz,r} of group.items){
  if(!enabled){
   if(o.count!==n){a.array.set(source);o.count=n;a.needsUpdate=true}
   o.visible=true;continue
  }
  let k=0
  outer:for(let i=0;i<n;i++){
   const x=xyz[3*i],y=xyz[3*i+1],z=xyz[3*i+2]
   for(let m=0;m<6;m++){const p=planes[m];if(x*p[0]+y*p[1]+z*p[2]+p[3]<-r)continue outer}
   if(k!==i||o.count!==n)for(let j=0;j<16;j++)a.array[16*k+j]=source[16*i+j]
   k++
  }
  if(k>0&&(k!==n||o.count!==n))a.needsUpdate=true
  o.visible=k>0;o.count=k
 }
}
