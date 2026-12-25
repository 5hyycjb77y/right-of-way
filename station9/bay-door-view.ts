import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {foldAngle,jamb,leafBoxes,marks,openingWidth,wallLine} from "./bay-door";
import {surfaceAt} from "./site";
// Station 9's five folding doors as they are drawn. Every leaf fills the box the trucks are checked against, no more and no less.
// Only two things sit outside those boxes: a fixed head track above the opening, and hinge knuckles that stand 9 mm proud of the folds.
const [box]=leafBoxes(0,0),L=(box.x[1]-box.x[0])/1000,t=(box.y[1]-box.y[0])/1000,H=box.z[1]/1000,W=openingWidth/1000;
const mid=(jamb(0)+jamb(marks.length-1)+openingWidth)/2000,floor=surfaceAt(mid,wallLine/1000)??0;
const steel=0x1d272d,rail=0x2a373f,rubber=0x0c0f11,amber=0xffb634;
/** The status light's bar, in the leading edge of each leaf that meets the other side. It grows as the door folds. */
const bar={at:1.6,least:.3,most:1.7};
const inks={shut:new T.Color(0xb9d3dc).multiplyScalar(.7),open:new T.Color(0x3fe39a),moving:new T.Color(0xffa51f),held:new T.Color(0xff3524)};

function join(parts:readonly (readonly [T.BufferGeometry,number])[]){
 const c=new T.Color();
 return mergeGeometries(parts.map(([g,ink])=>{
  const a=new Float32Array(g.attributes.position.count*3);c.setHex(ink);
  for(let i=0;i<a.length;i+=3)c.toArray(a,i);
  g.setAttribute("color",new T.BufferAttribute(a,3));g.deleteAttribute("uv");return g;
 }));
}
const block=(x0:number,x1:number,y0:number,y1:number,d:number,ink:number)=>[new T.BoxGeometry(x1-x0,y1-y0,d).translate((x0+x1)/2,(y0+y1)/2,0),ink] as const;
/** One leaf about its own middle: x along it, y up, z through it. The dark strip at +x is the hinge side of a jamb leaf and the meeting edge of a fold leaf. */
function leaf(){
 const e=L/2,strip=.014,stile=.066,a=-e+stile,b=e-strip-.054,low=bar.at-bar.most/2-.02,high=bar.at+bar.most/2+.02,d=t-.012;
 return join([
  block(-e,a,0,H,t,steel),block(b,e-strip,0,H,t,steel),
  block(e-strip,e,0,low,t,rubber),block(e-strip,e-.004,low,high,t-.008,rubber),block(e-strip,e,high,H,t,rubber),
  block(a,b,0,.24,d,steel),block(a,b,H-.12,H,d,steel),
  // In line with the amber bands on the brick piers outside.
  block(a,b,1.0325,1.1275,d,amber),
  block(a,b,2.1,2.15,d,rail),block(a,b,3.123,3.173,d,rail),
 ]);
}
/** Tinted glass that you see through square on and that mirrors the hour's own sky at a glance. Fog colour carries the hour. */
function glazing(){
 const m=new T.MeshStandardMaterial({color:0x36585e,roughness:.16,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
 m.name="bay door glazing";
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
  {
   vec3 eye=normalize(vViewPosition),back=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
   float glance=.09+.91*pow(1.-abs(dot(eye,normal)),5.),tint=.3;
   vec3 air=vec3(.6);
   #ifdef USE_FOG
    air=pow(fogColor,vec3(2.2));
   #endif
   // South of the wall is sky over apron. North of it is the hall.
   vec3 seen=mix(air*.3,mix(air,air*vec3(.42,.62,.86),smoothstep(.05,.7,back.y)),smoothstep(-.04,.05,back.y));
   seen=mix(air*.12,seen,smoothstep(-.2,.3,back.z));
   diffuseColor.a=tint+glance-tint*glance;
   outgoingLight=(outgoingLight*tint+seen*glance)/diffuseColor.a;
  }
  #include <opaque_fragment>`);
 };
 return m;
}

export function mountBayDoors(scene:T.Scene){
 const root=new T.Group(),n=marks.length;root.name="Station 9 bay doors";root.position.set(mid,floor,-wallLine/1000);scene.add(root);
 // Wide enough for the leaves at any fold, so nothing has to be measured again as they move.
 const reach=new T.Sphere(new T.Vector3(0,H/2,0),(jamb(n-1)-jamb(0)+openingWidth)/2000+3);
 function many<M extends T.Material>(g:T.BufferGeometry,m:M,count:number){
  const mesh=new T.InstancedMesh(g,m,count);mesh.boundingSphere=reach;root.add(mesh);return mesh;
 }
 const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.5});
 const frames=many(leaf(),paint,n*4),lights=many(new T.BoxGeometry(.0139,1,t),new T.MeshBasicMaterial({toneMapped:false}),n*2);
 const panes=many(new T.PlaneGeometry(L-.12,H-.3).translate(-.001,.18+(H-.3)/2,0),glazing(),n*4);
 const pins=many(mergeGeometries([.32,1.62,2.63,3.9].map(y=>new T.CylinderGeometry(.009,.009,.15,6,1,true).translate(0,y,0)))!,new T.MeshStandardMaterial({color:0x74808a,roughness:.4}),n*2);
 const track=many(join([block(-W/2-.06,W/2+.06,H+.004,H+.075,.05,steel),block(-W/2-.06,W/2+.06,H+.075,H+.087,.09,rail)]),paint,n);
 // The track must not take shadow. hour.ts reads a thing that takes shadow and casts none as ground, and rain would soak its paint.
 frames.castShadow=frames.receiveShadow=panes.receiveShadow=true;
 const m=new T.Matrix4(),x0=(i:number)=>jamb(i)/1000-mid;
 // On the hall's face of the lintel, clear of the opening.
 for(let i=0;i<n;i++)track.setMatrixAt(i,m.makeTranslation(x0(i)+W/2,0,-.1255));
 const last=marks.map(()=>({q:NaN,ink:inks.shut}));
 function pose(i:number,q:number){
  const a=foldAngle(q),c=Math.cos(a),s=Math.sin(a),north=(L*s+t*c)/2,long=bar.least+(bar.most-bar.least)*q;
  for(let side=0;side<2;side++){
   const sign=side?-1:1,edge=x0(i)+side*W;
   for(let fold=0;fold<2;fold++){
    // The far side is the near side turned about, so its dark strip still falls on the jamb or the meeting edge.
    const about=side===fold?-1:1,turn=(fold?-a:a)*sign+(about<0?Math.PI:0),k=i*4+side*2+fold;
    const x=edge+sign*((.5+fold)*L*c+(fold?1:-1)*t*s/2);
    m.makeRotationY(turn).setPosition(x,0,-north);
    frames.setMatrixAt(k,m);panes.setMatrixAt(k,m);
    if(!fold)continue;
    const e=m.elements,out=L/2-.00695;
    e[12]+=e[0]*out;e[14]+=e[2]*out;e[13]=bar.at;e[5]=long;
    lights.setMatrixAt(i*2+side,m);
   }
   pins.setMatrixAt(i*2+side,m.makeTranslation(edge+sign*L*c,0,-L*s));
  }
 }
 function update(doors:readonly {q:number;target:number;held:string|null}[]){
  let moved=false,lit=false;
  for(let i=0;i<n;i++){
   const d=doors[i],was=last[i];if(!d)continue;
   const ink=d.held!==null?inks.held:d.q!==d.target?inks.moving:d.q>0?inks.open:inks.shut;
   if(d.q!==was.q){pose(i,d.q);was.q=d.q;moved=true}
   if(ink!==was.ink){lights.setColorAt(i*2,ink);lights.setColorAt(i*2+1,ink);was.ink=ink;lit=true}
  }
  if(moved)frames.instanceMatrix.needsUpdate=panes.instanceMatrix.needsUpdate=pins.instanceMatrix.needsUpdate=lights.instanceMatrix.needsUpdate=true;
  if(lit)lights.instanceColor!.needsUpdate=true;
 }
 for(let i=0;i<n*2;i++)lights.setColorAt(i,inks.shut);
 update(marks.map(()=>({q:0,target:0,held:null})));
 return {update};
}
