// Export the actual game meshes. Three and glTF both use Y up and metres.
// UV0 retains the procedural finish coordinates. Each triangle is a separate
// non-overlapping lightmap chart on UV1. Per-tile shelf bins include gutters.
import * as T from "three";
import {mkdirSync,writeFileSync} from "node:fs";
import {worksSite} from "../works-site";
import {buildYardMeshes} from "../render/yard";
import {buildModelScene} from "../render/model-scene";

const {base}=worksSite();
const mat=(color:number)=>new T.MeshStandardMaterial({color});
const yard=buildYardMeshes(base,{asphalt:mat(0x656e78),concrete:mat(0xb2aba0),steel:mat(0xffffff),fence:mat(0x93a4ae),glass:mat(0x6991a2)});
const root=new T.Group();root.add(yard,buildModelScene(base).group);root.updateMatrixWorld();
type Corner={p:T.Vector3,uv:number[],color:number[]};
type Chart={v:Corner[],norm:T.Vector3,w:number,h:number,tip:number,x:number,y:number,s:number,t:number};
const tiles=new Map<string,Chart[]>(),skip=new Set<string>();
let degenerate=0;
root.traverseVisible(o=>{
  if(!(o instanceof T.Mesh))return;
  const g=o.geometry,a=g.attributes,indices=g.index,count=indices?.count??a.position.count;
  for(let j=0;j<(o instanceof T.InstancedMesh?o.count:1);j++){
    const world=o.matrixWorld.clone(),id=o.userData.elementId??o.name;
    // Skip animated parts, including closed leaves. Their shadows would stick around.
    if(o.parent!==yard&&/^(d10-|d11-|d13-|d14-|d15-|d16-|d17-|d18-|forge-|works-mixer-|wl-[we]$)|crossing-arm|bay-leaf|door-leaf|bay-.*-leaf/i.test(id)){skip.add(id);continue}
    if(o instanceof T.InstancedMesh){const m=new T.Matrix4();o.getMatrixAt(j,m);world.multiply(m)}
    for(let i=0;i<count;i+=3){
      const v=[i,i+1,i+2].map(k=>{
        const n=indices?indices.getX(k):k;
        const p=new T.Vector3().fromBufferAttribute(a.position,n).applyMatrix4(world);
        const c=o.material.color.clone();
        if(a.color)c.multiply(new T.Color(a.color.getX(n),a.color.getY(n),a.color.getZ(n)));
        return {p,uv:a.uv?[a.uv.getX(n),a.uv.getY(n)]:[p.x,p.z],color:c.toArray()};
      });
      const len=(k:number)=>v[k].p.distanceTo(v[(k+1)%3].p);
      for(let j=0;j<2&&len(0)<Math.max(len(1),len(2));j++)v.push(v.shift()!);
      const u=v[1].p.clone().sub(v[0].p),b=v[2].p.clone().sub(v[0].p),normal=new T.Vector3().crossVectors(u,b);
      const area=normal.length()/2;
      if(!(area>1e-10)){degenerate++;continue}
      const w=u.length(),h=2*area/w,tip=b.dot(u)/(w*w);
      const centre=v.reduce((s,c)=>s.add(c.p),new T.Vector3()).multiplyScalar(1/3);
      const name=area>3600?"Ground":(centre.z<0?"North":"South")+(centre.x<0?"West":"East");
      if(!tiles.has(name))tiles.set(name,[]);
      tiles.get(name)!.push({v,norm:normal.normalize(),w,h,tip,x:0,y:0,s:0,t:0});
    }
  }
});
const N=4096,pad=6;
function pack(charts:Chart[],density:number){
  let x=pad,y=pad,height=0;
  for(const c of charts){
    c.s=Math.max(5,Math.ceil(c.w*density));c.t=Math.max(5,Math.ceil(c.h*density));
    if(x+c.s+pad>N){x=pad;y+=height+pad*2;height=0}
    if(x+c.s+pad>N||y+c.t+pad>N)return false;
    c.x=x;c.y=y;height=Math.max(c.t,height);x+=c.s+pad*2;
  }
  return true;
}
const gl:any={asset:{version:"2.0",generator:"Works / static yard"},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[{name:"Baked yard",pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.9}}],buffers:[],bufferViews:[],accessors:[]};
const data:Buffer[]=[];let bytes=0;
function floats(values:number[],stride:number,range?:object){
  const b=Buffer.from(new Float32Array(values).buffer);
  gl.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:b.length});bytes+=b.length;data.push(b);
  return gl.accessors.push({bufferView:gl.bufferViews.length-1,componentType:5126,count:values.length/stride,type:"VEC"+stride,...range})-1;
}
for(const [name,charts] of tiles){
  charts.sort((a,b)=>b.h-a.h);
  let density=256;
  while(!pack(charts,density)){density*=.95;if(density<.001)throw Error("Tile full "+name)}
  const p:number[]=[],uv:number[]=[],light:number[]=[],normal:number[]=[],color:number[]=[],box=new T.Box3();
  for(const c of charts)for(const [i,v] of c.v.entries()){
    box.expandByPoint(v.p);p.push(...v.p.toArray());uv.push(...v.uv);color.push(...v.color);normal.push(...c.norm.toArray());
    light.push((c.x+(i===0?0:i===1?1:c.tip)*c.s)/N,1-(c.y+(i===2?c.t:0))/N);
  }
  if(light.some(v=>v<0||v>1||!Number.isFinite(v)))throw Error("Lightmap out of range");
  const attributes={POSITION:floats(p,3,{min:box.min.toArray().map(Math.fround),max:box.max.toArray().map(Math.fround)}),
    NORMAL:floats(normal,3),TEXCOORD_0:floats(uv,2),TEXCOORD_1:floats(light,2),COLOR_0:floats(color,3)};
  gl.scenes[0].nodes.push(gl.nodes.length);gl.nodes.push({name,mesh:gl.meshes.length});
  gl.meshes.push({name,primitives:[{attributes,material:0}]});
  console.log(name,charts.length,"triangles",density.toFixed(2),"texels/m at 4096");
}
gl.buffers.push({byteLength:bytes});
const meta=JSON.stringify(gl),json=Buffer.from(meta+" ".repeat((4-Buffer.byteLength(meta)%4)%4));
const header=Buffer.alloc(20),bin=Buffer.alloc(8);
header.write("glTF");header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bytes,8);header.writeUInt32LE(json.length,12);header.write("JSON",16);
bin.writeUInt32LE(bytes);bin.write("BIN",4);
mkdirSync("checks/out/yard",{recursive:true});
writeFileSync("checks/out/yard/Works.glb",Buffer.concat([header,json,bin,...data]));
console.log(bytes,"buffer bytes",degenerate,"degenerate triangles skipped",skip.size,"dynamic part IDs excluded");
