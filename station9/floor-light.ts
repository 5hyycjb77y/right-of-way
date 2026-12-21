import * as T from "three";
import bake from "./floor-ao.json";

// C13 uses local C44 metres, Y up. The first image row faces north.
// A neutral gutter keeps clamped samples outside the hall fully lit.
const pad=8,w=bake.width+2*pad,h=bake.height+2*pad;
const [west,east]=bake.bounds.x,[rear,front]=bake.bounds.z;
export function floorUV(x:number,z:number){
 return [(pad+(x-west)/(east-west)*bake.width)/w,
         (pad+(front-z)/(front-rear)*bake.height)/h];
}
export function projectFloor(g:T.BufferGeometry,origin?:T.Vector3){
 const p=g.getAttribute("position"),uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
 for(let i=0;i<p.count;i++){
  // Project the TIN continuously across the grade break. Only the C44
  // concrete batch shares vertices with other building levels.
  if(!origin&&Math.abs(p.getY(i))>.005)continue;
  const [u,v]=floorUV(p.getX(i)-(origin?.x??0),p.getZ(i)-(origin?.z??0));
  uv.setXY(i,u,v);
 }
 g.setAttribute("uv1",uv);
}
export async function floorLight(){
 const im=new Image();
 im.src="data:image/png;base64,"+bake.visibility;
 await im.decode();
 if(im.naturalWidth!==bake.width||im.naturalHeight!==bake.height)throw Error("C44 visibility dimensions changed");
 const c=document.createElement("canvas");c.width=w;c.height=h;
 const ctx=c.getContext("2d")!;ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);ctx.drawImage(im,pad,pad);
 const ao=new T.CanvasTexture(c);ao.channel=1;ao.colorSpace=T.NoColorSpace;
 ao.name="C44 hall · indirect visibility";
 return ao;
}
