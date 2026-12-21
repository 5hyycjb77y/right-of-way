import * as T from "three";
import pavement from "./pavement.json";
import {station9} from "../works-xl/station-9-grade";
import {ground} from "./site";

export async function roadMaterial(){
 const loader=new T.TextureLoader();
 const [map,normalMap,orm]=await Promise.all([pavement.albedo,pavement.normal,pavement.orm].map(async data=>{
  const t=await loader.loadAsync("data:image/webp;base64,"+data);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;
  return t;
 }));
 map.colorSpace=T.SRGBColorSpace;
 // Green carries roughness, red carries visibility. Asphalt is dielectric.
 return new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.82,.82),
  aoMap:orm,roughnessMap:orm,roughness:1,metalness:0});
}

// Keep the civil triangles intact. Give the road its own metre-scale UVs
// without sharing the apron paint UVs along the grade break.
export function addRoad(scene:T.Scene,surface:T.BufferGeometry,material:T.MeshStandardMaterial){
 const road=new T.BufferGeometry(),pavementIndices:number[]=[],yardIndices:number[]=[];
 for(const f of ground.faces){
  const onRoad=f.every(i=>ground.points[i][1]<=station9.edgeY);
  (onRoad?pavementIndices:yardIndices).push(...f);
 }
 road.setAttribute("position",surface.getAttribute("position"));
 road.setAttribute("normal",surface.getAttribute("normal"));
 road.setAttribute("uv",new T.Float32BufferAttribute(ground.points.flatMap(([x,y])=>[x/pavement.tile,y/pavement.tile]),2));
 road.setIndex(pavementIndices);surface.setIndex(yardIndices);
 const strip=new T.Mesh(road,material);strip.receiveShadow=true;strip.name="North Road";scene.add(strip);

 // One draw for centre dashes and both solid edges.
 const coords:number[]=[],colors:number[]=[];
 function line(x:number,y:number,length:number,width:number,color:number){
  const ink=new T.Color(color);
  for(const [a,b] of [[0,0],[length,0],[length,width],[0,0],[length,width],[0,width]]){
   coords.push(x+a,.003,-y-b);colors.push(ink.r,ink.g,ink.b);
  }
 }
 const xs=ground.points.filter(p=>p[1]===station9.southY).map(p=>p[0]);
 const west=Math.min(...xs),east=Math.max(...xs);
 for(let x=west;x<east;x+=7)line(x,9.94,Math.min(3.9,east-x),.13,0xedc264);
 for(const edge of [station9.southY+.3,station9.edgeY-.4])line(west,edge,east-west,.10,0xd3d4cd);
 const paint=new T.BufferGeometry();
 paint.setAttribute("position",new T.Float32BufferAttribute(coords,3));
 paint.setAttribute("color",new T.Float32BufferAttribute(colors,3));paint.computeVertexNormals();
 const lines=new T.Mesh(paint,new T.MeshStandardMaterial({vertexColors:true,roughness:.85,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 lines.receiveShadow=true;scene.add(lines);
}
