import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {roofSite} from "./roof-drain";

// Two fixed batches and a single seekable water mesh. Local offsets are east, north, up.
export function mountRoofDrain(root:T.Group){
 const {east,north,bed,sourceE,sourceN,sourceZ}=roofSite;
 const still=typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
 const ink=0x173842,slate=0x456268,zinc=0xaac4c0,teal=0x078985,brass=0xffb638,stone=0xa5a799;
 const parts:T.BufferGeometry[]=[],colour=new T.Color(),metal=new T.MeshLambertMaterial({vertexColors:true});
 function part(g:T.BufferGeometry,x:number,n:number,u:number,tint:number){
  const rgb=new T.BufferAttribute(new Float32Array(g.getAttribute("position").count*3),3);
  colour.setHex(tint);
  for(let i=0;i<rgb.count;i++)rgb.setXYZ(i,colour.r,colour.g,colour.b);
  g.setAttribute("color",rgb);parts.push(g.translate(x,u,-n));
 }
 const box=(x:number,n:number,u:number,w:number,d:number,h:number,tint:number,yaw=0)=>
  part(new T.BoxGeometry(w,h,d).rotateY(yaw),x,n,u,tint);
 function batch(name:string,e:number,n:number){
  const mesh=new T.Mesh(mergeGeometries(parts),metal);
  mesh.name=name;mesh.position.set(e,0,-n);mesh.receiveShadow=true;root.add(mesh);
  for(const g of parts)g.dispose();parts.length=0;
 }

 // South eave of Odour Control. The closed leader sits west of both the sign and the door.
 box(4,-.038,sourceZ-.063,8.72,.148,.123,teal);
 box(4,-.114,sourceZ-.013,8.74,.024,.038,zinc);
 for(let i=0;i<8;i++)box(-.28+i*1.22,-.046,sourceZ-.071,.045,.165,.142,slate);
 part(new T.CylinderGeometry(.147,.078,.185,12),0,-.04,sourceZ-.19,ink);
 part(new T.CylinderGeometry(.073,.073,sourceZ-.28,12),0,-.04,(sourceZ-.28)/2,zinc);
 for(const h of [.38,1.74,3.17,4.9]){
  box(0,.102,h,.083,.25,.07,slate);
  part(new T.CylinderGeometry(.085,.085,.069,12),0,-.04,h,teal);
 }
 for(const h of [.44,4.84])part(new T.CylinderGeometry(.081,.081,.044,12),0,-.04,h,brass);
 box(0,-.04,.038,.284,.28,.074,ink);
 part(new T.CylinderGeometry(.094,.103,.22,12),0,-.04,.169,slate);
 batch("Roof drain · Odour Control leader",sourceE,sourceN);

 // Embedded wing walls on the north bank. The rim faces south (+Z) over the low point.
 box(0,.755,.079,1.02,.255,.345,stone);
 box(0,.755,.253,1.063,.291,.047,slate);
 box(0,.617,.116,.376,.029,.277,ink);
 for(const s of [-1,1]){
  box(s*.485,.544,.008,.104,.46,.218,stone,s*.29);
  box(s*.485,.544,.119,.112,.466,.027,slate,s*.29);
  box(s*.366,.619,.107,.071,.023,.202,teal);
  box(s*.366,.605,.163,.073,.01,.054,brass);
 }
 const mouth=.444,hub=.136;
 part(new T.CylinderGeometry(.111,.111,.191,20,1,true).rotateX(Math.PI/2),0,.535,hub,slate);
 part(new T.CircleGeometry(.108,20),0,mouth+.031,hub,0x071f27);
 part(new T.TorusGeometry(.099,.014,6,24),0,mouth,hub,teal);
 part(new T.TorusGeometry(.084,.006,5,24),0,mouth-.003,hub,brass);
 for(let i=0;i<4;i++){
  const a=(i+.5)*Math.PI/2;
  part(new T.CylinderGeometry(.009,.009,.018,6).rotateX(Math.PI/2),.1*Math.cos(a),mouth-.011,hub+.1*Math.sin(a),zinc);
 }
 batch("Roof drain · swale-18-E outfall",east,north);

 // Fixed topology. The jet contracts as it falls, then breaks into beads and two expanding rings.
 const steps=16,sides=8,arcs=24,drops=5,total=(steps+1)*sides+4*arcs+4*drops;
 const geometry=new T.BufferGeometry(),index:number[]=[];
 const position=new T.BufferAttribute(new Float32Array(total*3),3).setUsage(T.DynamicDrawUsage);
 const color=new T.BufferAttribute(new Float32Array(total*4),4).setUsage(T.DynamicDrawUsage);
 function band(base:number,k:number){
  for(let i=0;i<k;i++){
   const a=base+i,b=base+(i+1)%k;
   index.push(a,b,b+k,a,b+k,a+k);
  }
 }
 for(let i=0;i<steps;i++)band(i*sides,sides);
 for(let j=0;j<2;j++)band((steps+1)*sides+j*2*arcs,arcs);
 for(let j=total-4*drops;j<total;j+=4)index.push(j,j+1,j+2,j,j+2,j+3,j,j+3,j+1,j+1,j+3,j+2);
 geometry.setAttribute("position",position);geometry.setAttribute("color",color);geometry.setIndex(index);
 geometry.boundingSphere=new T.Sphere(new T.Vector3(0,0,-.2),.7);
 const liquid=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
 liquid.forceSinglePass=true;
 const stream=new T.Mesh(geometry,liquid);stream.position.set(east,0,-north);
 stream.name="Roof drain · discharge stream";stream.visible=false;stream.renderOrder=3;root.add(stream);
 const tau=2*Math.PI;
 let lastTick=-1,lastFlow=-1,lastStage=-1;
 return (deliveredUL:number,tick:number,ditchStage:number)=>{
  if(!(deliveredUL>0)){stream.visible=false;return}
  const frame=still?0:tick,stage=Math.max(0,Math.min(.105,ditchStage));
  if(stream.visible&&frame===lastTick&&deliveredUL===lastFlow&&stage===lastStage)return;
  lastTick=frame;lastFlow=deliveredUL;lastStage=stage;stream.visible=true;
  const f=Math.min(1,Math.sqrt(deliveredUL/600000)),time=frame/60;
  const surface=bed+Math.max(.006,stage),lip=hub-.052,fall=lip-surface;
  // A dry or nearly empty pipe must not look like a full jet. Project the
  // fall to the surveyed low point and taper the optical section with Q.
  const horizontal=mouth*Math.sqrt(9.81/(2*fall)),alpha=Math.min(1,deliveredUL/25000);
  let v=0;
  function point(x:number,n:number,y:number,light:number,alpha:number){
   position.setXYZ(v,x,y,-n);color.setXYZW(v++,.04+.87*light,.29+.66*light,.39+.61*light,alpha);
  }
  for(let i=0;i<=steps;i++){
   const t=i/steps,a=Math.atan2(2*fall*t,mouth);
   const r=Math.sqrt(deliveredUL*1e-9*Math.cos(a)/(Math.PI*horizontal))*1.8;
   const shine=Math.pow(.5+.5*Math.cos(tau*(2.4*t-2.7*time)),4);
   for(let j=0;j<sides;j++){
    const b=tau*j/sides,h=Math.sin(b);
    point(r*Math.cos(b),mouth*(1-t)-r*h*Math.sin(a),lip-fall*t*t+r*h*Math.cos(a),
      .10+.38*Math.max(0,h)+.48*shine,.78);
   }
  }
  for(let j=0;j<2;j++){
   const life=(time*1.15+.18+j*.5)%1;
   for(let edge=0;edge<2;edge++)for(let i=0;i<arcs;i++){
    const a=tau*i/arcs,r=.013+life*(.088+.09*f)+edge*.005;
    point(r*Math.cos(a),r*.81*Math.sin(a),surface+.003,.82,(1-life)*.68*alpha);
   }
  }
  for(let j=0;j<drops;j++){
   const t=(time*2.7+j*.382+.13)%1,a=j*2.4,r=.019+t*(.054+.048*f);
   const x=r*Math.cos(a),n=r*Math.sin(a),y=surface+4*t*(1-t)*(.018+.031*f);
   for(let i=0;i<3;i++)point(x+.0035*Math.cos(tau*i/3),n+.0035*Math.sin(tau*i/3),y,.65,.8*alpha);
   point(x,n,y+.007,.99,.85*alpha);
  }
  position.needsUpdate=color.needsUpdate=true;
 };
}
