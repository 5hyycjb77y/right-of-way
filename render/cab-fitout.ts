import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {ResponseType} from '../machines/spec';

// The fittings share the same pivots as their shells, including the service tilt.
export function fitOut(g:T.Object3D,t:ResponseType){
 if(t==='hazmat')return;
 const parent=g.getObjectByName(t==='pumper'?'cab':'body') as T.Mesh;
 const pivot=parent.position,items:T.BufferGeometry[]=[];
 const navy=0x193042,teal=0x148588,silver=0xaebac0,orange=0xf86623,cream=0xffefc4;
 function add(q:T.BufferGeometry,col:number,x:number,y:number,z:number){
  const rgb=new T.Color(col),n=q.attributes.position.count,colors=new Float32Array(n*3);
  for(let i=0;i<n;i++)rgb.toArray(colors,3*i);
  q.setAttribute('color',new T.BufferAttribute(colors,3));
  q.translate(x-pivot.x,y-pivot.y,z-pivot.z);items.push(q)
 }
 function box(x:number,y:number,z:number,w:number,h:number,d:number,col:number,a=0){
  add(new T.BoxGeometry(w,h,d).rotateZ(a),col,x,y,z)
 }
 if(t==='pumper'){
  // The baked cab is solid. Open just the two front reveals in cab-local
  // coordinates, leaving the independent front door skins and glass intact.
  const mat=(parent.material as T.MeshStandardMaterial).clone();
  parent.material=mat;
  mat.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 localCab;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n localCab=position;');
   shader.fragmentShader='varying vec3 localCab;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
    '#include <clipping_planes_fragment>\n if (localCab.x > -1.34 && localCab.x < -.35 && localCab.y > -.09 && localCab.y < 1.96 && abs(localCab.z)>.31 && abs(localCab.z)<1.206) discard;');
  };
  for(const s of [-1,1]){
   box(5.765,1.59,s*.317,1.01,2.11,.05,navy);
   for(const x of [5.26,6.27])box(x,1.59,s*.735,.042,2.1,.91,silver);
   box(5.765,2.614,s*.737,1.02,.04,.91,cream);
   box(5.765,.55,s*.735,1.02,.07,.92,navy);
   box(5.765,.604,s*1.176,.89,.042,.067,0xffbd32);
   for(const y of [.71,.936]){
    box(5.8,y,s*.902,.83,.075,.416,silver);
    box(5.8,y,s*1.117,.8,.045,.02,cream)
   }
   box(5.61,1.079,s*.669,.51,.33,.48,navy);
   box(5.65,1.295,s*.713,.57,.14,.58,teal);
   box(5.388,1.615,s*.713,.122,.64,.586,teal,.084);
   box(5.363,2.036,s*.708,.145,.214,.326,navy);
   box(5.41,1.67,s*1.014,.065,.65,.041,orange,.084);
   box(5.55,1.37,s*1.011,.1,.075,.048,silver);
   box(6.18,1.482,s*.753,.19,.24,.74,navy);
   box(6.068,1.518,s*.78,.05,.104,.212,0x61d4cd);
   if(s<0){
    box(6.016,1.536,s*.727,.24,.06,.06,silver,-.24);
    add(new T.TorusGeometry(.172,.022,6,22).rotateY(Math.PI/2).rotateZ(.33),navy,5.931,1.566,-.727)
   }
  }
 }else{
  for(let i=0;i<4;i++){
   const x=-1.443+i*.871;
   box(x,1.115,-.785,.022,.016,.486,navy);
   box(x+.095,1.132,-.785,.053,.022,.466,0x37465a);
   box(x+.095,1.146,-.592,.082,.029,.104,silver);
   box(x+.095,1.165,-.584,.041,.018,.046,orange);
   box(x+.094,1.068,-.523,.059,.12,.016,navy)
  }
  // Quick-release medical case on the bulkhead, plus a shallow side shelf.
  box(2.183,1.755,.19,.113,.774,1.026,navy);
  box(2.058,1.745,.19,.165,.522,.765,orange);
  box(1.971,1.748,.19,.01,.269,.08,cream);
  box(1.967,1.748,.19,.011,.08,.269,cream);
  for(const z of [-.11,.49])box(1.963,1.742,z,.03,.54,.057,navy);
  box(.136,1.781,1.025,2.88,.548,.055,teal);
  box(.136,1.51,.97,2.94,.047,.176,silver);
  for(const x of [-.81,0,.81]){
   box(x,1.832,.965,.515,.198,.062,cream);
   for(const dx of [-.162,0,.162])add(new T.CylinderGeometry(.044,.044,.037,12).rotateX(Math.PI/2),dx?navy:orange,x+dx,1.83,.918)
  }
 }
 const mesh=new T.Mesh(mergeGeometries(items),new T.MeshStandardMaterial({vertexColors:true,roughness:.57}));
 mesh.name='Crew fittings';parent.add(mesh);
 items.forEach(m=>m.dispose())
}
