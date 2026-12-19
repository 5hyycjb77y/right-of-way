import {fetchAssetBytes,inflateDeflate,yieldToPaint} from "./assets";

const FULL_EDGE=2048,HALF_EDGE=1024,LAYERS=5;

export async function loadLightmapData(halfRes=false):Promise<{edge:number;buffer:Uint8Array;layout:Float32Array}>{
 // Yield past the first drivable frames and fetch at low priority so baked tiles never block driving.
 await yieldToPaint();
 await new Promise(r=>setTimeout(r,260));
 const edge=halfRes?HALF_EDGE:FULL_EDGE;
 const variant=halfRes?"1k":"2k";
 const [layoutCompressed,...tileCompressed]=await Promise.all([
  fetchAssetBytes("lightmap/layout.bin",{priority:"low"}),
  ...Array.from({length:LAYERS},(_,k)=>fetchAssetBytes(`lightmap/${variant}/${k}.bin`,{priority:"low"})),
 ]);
 const [layoutBuf,...planes]=await Promise.all([
  inflateDeflate(layoutCompressed),
  ...tileCompressed.map(inflateDeflate),
 ]);
 const buffer=new Uint8Array(edge*edge*LAYERS*2);
 for(let k=0;k<LAYERS;k++){
  const plane=new Uint8Array(planes[k]!);
  if(plane.length!==edge*edge*2)throw Error("Tile length");
  buffer.set(plane,plane.length*k);
 }
 const layout=new Float32Array(layoutBuf);
 if(layout.length!==8200*16)throw Error("Chart count");
 return {edge,buffer,layout};
}
