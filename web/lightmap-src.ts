import payload from "../render/yard-bake/data.json";
import {inflateDeflate} from "./assets";

const FULL_EDGE=2048,HALF_EDGE=1024,LAYERS=5;

async function inflateB64(lines:string[]){
 const str=atob(lines.join("")),data=new Uint8Array(str.length);
 for(let i=0;i<str.length;i++)data[i]=str.charCodeAt(i);
 return inflateDeflate(data);
}

/** Coverage-aware 2x2 RG8 downsample matching render/yard-bake/pack.py. */
export function downsampleRg8(src:Uint8Array,srcEdge:number):Uint8Array{
 const dstEdge=srcEdge>>1;
 const out=new Uint8Array(dstEdge*dstEdge*2);
 const cov=new Uint8Array(dstEdge*dstEdge);
 for(let y=0;y<dstEdge;y++){
  const y0=y*2,y1=y0+1;
  for(let x=0;x<dstEdge;x++){
   const x0=x*2,x1=x0+1;
   let r=0,g=0,c=0;
   const p00=(y0*srcEdge+x0)*2,p01=(y0*srcEdge+x1)*2,p10=(y1*srcEdge+x0)*2,p11=(y1*srcEdge+x1)*2;
   if(src[p00]|src[p00+1]){r+=src[p00];g+=src[p00+1];c++}
   if(src[p01]|src[p01+1]){r+=src[p01];g+=src[p01+1];c++}
   if(src[p10]|src[p10+1]){r+=src[p10];g+=src[p10+1];c++}
   if(src[p11]|src[p11+1]){r+=src[p11];g+=src[p11+1];c++}
   const idx=y*dstEdge+x;
   if(c){
    out[idx*2]=Math.round(r/c);
    out[idx*2+1]=Math.round(g/c);
    cov[idx]=1;
   }
  }
 }
 // Fill 1 texel along chart edges for linear filtering without black bleed.
 const dirs=[[-1,0],[1,0],[0,-1],[0,1]] as const;
 for(let y=0;y<dstEdge;y++){
  for(let x=0;x<dstEdge;x++){
   const idx=y*dstEdge+x;
   if(cov[idx])continue;
   for(const [dx,dy] of dirs){
    const nx=x+dx,ny=y+dy;
    if(nx>=0&&nx<dstEdge&&ny>=0&&ny<dstEdge&&cov[ny*dstEdge+nx]){
     const n=(ny*dstEdge+nx)*2;
     out[idx*2]=out[n];out[idx*2+1]=out[n+1];
     break;
    }
   }
  }
 }
 return out;
}

export async function loadLightmapData(halfRes=false):Promise<{edge:number;buffer:Uint8Array;layout:Float32Array}>{
 const edge=halfRes?HALF_EDGE:FULL_EDGE;
 if(payload.tiles.length!==LAYERS)throw Error("Tile count");
 const buffer=new Uint8Array(edge*edge*LAYERS*2);
 for(let k=0;k<LAYERS;k++){
  const full=new Uint8Array(await inflateB64(payload.tiles[k]));
  if(full.length!==FULL_EDGE*FULL_EDGE*2)throw Error("Tile length");
  const plane=halfRes?downsampleRg8(full,FULL_EDGE):full;
  buffer.set(plane,plane.length*k);
 }
 const layout=new Float32Array(await inflateB64(payload.layout));
 if(layout.length!==8200*16)throw Error("Chart count");
 return {edge,buffer,layout};
}
