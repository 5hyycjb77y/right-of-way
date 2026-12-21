import {mountLip} from "./lip-paint";
import * as T from "three";
import {points,faces,eastHeight} from "./east-grade";
import {rampSurvey} from "./roof-run";
import {mountApproach} from "./approach-view";
import {mountRamp} from "./ramp-view";
export function mountEast(scene:T.Scene,asphalt:T.Material){
 const root=new T.Group();scene.add(root);
 // The amber posts run outside the driving line, in surveyed world coordinates.
 mountApproach(root,[
  [101,5,0],[124,5,0],[149,5,.38],[166,18,.76],[181,32,.76],
  [195,42,0],[220,42,0],[244,42,0],[268,42,0],[285,42,0],[304,42,0],
  [320,44,.7],[331,56,1.38],[331,70,1.57],[331,85,1.9],[321,100,2.8],
  [310,101,Math.PI],[299,101,Math.PI],[285,101,Math.PI],[273,101,Math.PI]
 ].map(([east,north,heading])=>({east,north,heading,up:eastHeight(east,north)??0})));
 const ramp=mountRamp(root,rampSurvey());
 const geo=new T.BufferGeometry();
 geo.setAttribute("position",new T.Float32BufferAttribute(points.flatMap(([x,y,z])=>[x,z+.009,-y]),3));
 geo.setAttribute("uv",new T.Float32BufferAttribute(points.flatMap(([x,y])=>[x/5,y/5]),2));
 const indices:number[]=[];
 for(const road of [false,true]){
  const start=indices.length;
  for(const face of faces){
   const y=face.reduce((v,i)=>v+points[i][1],0)/3;
   const x=face.reduce((v,i)=>v+points[i][0],0)/3;
   const paved=Math.abs(y-96)<5||(y>42&&y<54&&x<332)||(x>320&&x<332&&y>48&&y<96);
   if(paved===road)indices.push(...face);
  }
  geo.addGroup(start,indices.length-start,road?1:0);
 }
 geo.setIndex(indices);geo.computeVertexNormals();
 const mesh=new T.Mesh(geo,[new T.MeshStandardMaterial({color:0x7c9158,roughness:1}),asphalt]);
 mesh.receiveShadow=true;root.add(mesh);
 // Tie both ends of the strip to the existing level approach and North Road grid.
 for(const [x,width] of [[271,6],[338,4]]){
  const tie=new T.PlaneGeometry(width,10),uv=tie.getAttribute("uv");
  for(let i=0;i<uv.count;i++)uv.setXY(i,(x-width/2+uv.getX(i)*width)/5,(91+uv.getY(i)*10)/5);
  const panel=new T.Mesh(tie,asphalt);panel.rotation.x=-Math.PI/2;panel.position.set(x,.009,-96);
  panel.receiveShadow=true;root.add(panel);
 }
 const marks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0xffd65a}),40);
 let k=0;
 for(const y of [91.25,100.75])for(let x=275;x<335;x+=3){
  const z=eastHeight(x,y)!,dz=eastHeight(x+1,y)!-z;
  marks.setMatrixAt(k++,new T.Matrix4().makeRotationZ(Math.atan(dz)).scale(new T.Vector3(1.65,.022,.14)).setPosition(x,z+.035,-y));
 }
 root.add(marks);
 const removePaint=mountLip(root,(x,y)=>eastHeight(x,y)??0);
 return {draw:ramp.draw.bind(ramp),dispose(){removePaint();ramp.dispose()}};
}
