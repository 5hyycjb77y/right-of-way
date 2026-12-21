// Offline CPU visibility bake. Run from row with NODE_PATH set as in checks/run.sh.
// Project merged static triangles across a cosine-weighted sky and the XL sun.
import {createRequire} from "node:module";
import {writeFileSync} from "node:fs";
const require=createRequire(import.meta.url),sharp=require("sharp");
const code=require("esbuild").buildSync({stdin:{contents:`
 import {mountWinter} from "./station9/winter-set";
 import {Scene} from "three";
 import {worksSun} from "./render/yard-light";
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
 const scene=new Scene();
 mountWinter(scene);
 const square=scene.children[0];
 square.position.set(0,0,0);square.updateMatrixWorld(true);
 export {square,worksSun};`,resolveDir:process.cwd()},bundle:true,format:"cjs",platform:"node",write:false,
 nodePaths:process.env.NODE_PATH.split(":")}).outputFiles[0].text;
const m={exports:{}};
new Function("module","require",code)(m,require);
const {square,worksSun}=m.exports;
const verts=[];
square.traverse(o=>{
 if(!o.isMesh||o.castShadow||o.material.map||o.receiveShadow)return;
 const g=o.geometry,p=g.getAttribute("position"),a=o.matrixWorld.elements;
 for(let i=0;i<(g.index?.count??p.count);i++){
  const j=g.index?g.index.getX(i):i,x=p.getX(j),y=p.getY(j),z=p.getZ(j);
  for(let k=0;k<3;k++)verts.push(x*a[k]+y*a[k+4]+z*a[k+8]+a[k+12]);
 }
});
const w=2000,h=1000,n=w*h,mask=new Uint8Array(n),sum=new Float32Array(n);
function project(dx,dz,weight){
 mask.fill(0);
 for(let i=0;i<verts.length;i+=9){
  const X=k=>20*(54+verts[i+k]-dx*verts[i+k+1]),Y=k=>20*(34+verts[i+k+2]-dz*verts[i+k+1]);
  const a=X(0),b=Y(0),c=X(3),d=Y(3),e=X(6),f=Y(6);
  if(Math.max(verts[i+1],verts[i+4],verts[i+7])<.04)continue;
  const end=Math.min(h,Math.ceil(Math.max(b,d,f)));
  for(let y=Math.max(0,Math.ceil(Math.min(b,d,f)));y<end;y++){
   const mid=(b>y)!==(d>y),second=(d>y)!==(f>y);
   const edge=e+(a-e)*(y-f)/(b-f);
   const l=mid?a+(c-a)*(y-b)/(d-b):edge,r=second?c+(e-c)*(y-d)/(f-d):edge;
   const lo=Math.max(0,Math.ceil(Math.min(l,r))),hi=Math.min(w,Math.ceil(Math.max(l,r)));
   if(lo<hi)mask.fill(1,y*w+lo,y*w+hi);
  }
 }
 for(let k=0;k<n;k++)sum[k]+=mask[k]*weight;
}
for(let i=0;i<64;i++){
 const angle=i*2.399963,r=Math.sqrt((i+.5)/(64-i-.5));
 project(r*Math.sin(angle),r*Math.cos(angle),100/64);
}
project(worksSun.x/worksSun.y,worksSun.z/worksSun.y,76);
const raw=Buffer.alloc(n*4);
for(let i=0;i<n;i++)raw.set([18,33,56,Math.round(sum[i]*Math.min(1,(i%w)/24,(w-i%w)/24,Math.floor(i/w)/24,(h-Math.floor(i/w))/24))],4*i);
const out=await sharp(raw,{raw:{width:w,height:h,channels:4}}).blur(2).png({palette:true,colours:64,dither:0}).toBuffer();
console.log(verts.length/9,"triangles",out.length,"bytes");
writeFileSync(process.argv[2]??"winter-light.json",JSON.stringify({png:out.toString("base64")})+"\n");
