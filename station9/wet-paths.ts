// SPDX-License-Identifier: Apache-2.0
// Vertex indices on a conforming, manifold TIN. The wet part of a linear
// triangle is convex. Two positive vertices share a wet edge and triangles
// can exchange water across an edge only if at least one end is positive.
// Zero head is contact, never an open path. Heads and levels use like units.
export type Facet={a:number;b:number;c:number};
export function wetPaths(size:number,faces:readonly Facet[],ports:readonly number[]){
 const links=Array.from({length:size},()=>[] as number[]);
 const port=new Uint8Array(size);
 const valid=(i:number)=>Number.isInteger(i)&&i>=0&&i<size;
 for(const i of ports){
  if(!valid(i))throw Error("Outlet outside the grade");
  port[i]=1;
 }
 for(const {a,b,c} of faces){
  if(!valid(a)||!valid(b)||!valid(c)||a===b||a===c||b===c)throw Error("Invalid water face");
  links[a].push(b,c);links[b].push(c,a);links[c].push(a,b);
 }
 const queue=new Int32Array(size),kind=new Uint8Array(size);
 // Reuse scratch space. A returned mask is valid until the next read.
 return (head:ArrayLike<number>)=>{
  if(head.length!==size)throw Error("Inconsistent water grade");
  kind.fill(0);
  let joined=0,isolated=0;
  for(let i=0;i<size;i++){
   if(!Number.isFinite(head[i]))throw Error("Unknown water head");
   if(kind[i]||head[i]<=0)continue;
   let count=1,touches=false;
   queue[0]=i;kind[i]=1;
   for(let j=0;j<count;j++){
    const a=queue[j];
    if(port[a])touches=true;
    for(const b of links[a])if(!kind[b]&&head[b]>0){kind[b]=1;queue[count++]=b}
   }
   if(touches)joined++;
   else{
    isolated++;
    for(let j=0;j<count;j++)kind[queue[j]]=2;
   }
  }
  return {kind,joined,isolated};
 };
}
