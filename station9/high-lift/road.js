import * as T from "three";
import {samples,at,length,spurStart,widthAt,ground} from "./route.js";
import {batching} from "./batch.js";
import {tableOffset,tableHalfLength} from "./layout.js";
import {mountTable} from "./table.js";

// World east, north, up. Positive lateral distance is on the driver's left.
const finish=length-4.70;
const pivot=length-tableOffset,west=pivot-tableHalfLength,east=pivot+tableHalfLength;
const clamp=x=>Math.max(0,Math.min(1,x));
function section(p){
  const fade=clamp((finish-p.s)/8);
  return {...p,half:widthAt(p.s)/2,lip:.10+.38*fade,
    leftE:-Math.sin(p.h),leftN:Math.cos(p.h)};
}
function point(p,t,dz=0){return [p.e+p.leftE*t,p.n+p.leftN*t,p.u+dz]}
const gradeAt=(p,t)=>ground(p.e+p.leftE*t,p.n+p.leftN*t);
// Ease the outer lip over the original loop's 2 mm gravel apron.
const shoulder=(p,side)=>point(p,side*(p.half+p.lip),
  -(.020+.007*clamp((p.s-spurStart)/12))*clamp((Math.abs(p.s-pivot)-tableHalfLength)/.75));
const edge=(p,side)=>point(p,p.half*side);
function toe(p,side){
  const t=(p.half+.52)*side;
  return point(p,t,Math.min(-.16,gradeAt(p,t)-p.u-.14));
}
// A face uses two successive sections. Flat colours separate the steel folds.
function lining(){
  const xyz=[],rgb=[],indices=[],color=new T.Color();
  function quad(a,b,c,d,hex,side=1){
    const v=xyz.length/3;
    color.setHex(hex);
    for(const [e,n,u] of [a,b,c,d]){
      xyz.push(e,u,-n);rgb.push(color.r,color.g,color.b);
    }
    if(side>0)indices.push(v,v+1,v+2,v,v+2,v+3);
    else indices.push(v,v+2,v+1,v,v+3,v+2);
  }
  function mesh(name,material){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
    g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
    g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    const m=new T.Mesh(g,material);m.name=name;m.receiveShadow=true;
    return m;
  }
  return {quad,mesh};
}
function paved(rows,map){
  const xyz=[],uv=[],idx=[];
  for(const p of rows){
    const v=xyz.length/3;
    for(const side of [-1,1]){
      const [e,n,u]=edge(p,side);
      xyz.push(e,u,-n);uv.push(side<0?0:1,(p.s-finish)/12);
    }
    if(v&&p.s!==east)idx.push(v-2,v,v-1,v-1,v,v+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({map,roughness:.95}));
  mesh.receiveShadow=true;mesh.name="Spur · pavement";
  return mesh;
}
function pier(p,batch){
  const {box,bar}=batch;
  const centres=[],offset=p.half-.48;
  for(const side of [-1,1]){
    const [e,n]=point(p,side*offset);
    const z=[];
    for(const dx of [-.56,0,.56])for(const dy of [-.56,0,.56])z.push(ground(e+dx,n+dy));
    const foot=Math.min(...z)-.21,cap=Math.max(...z)+.17,head=p.u-.91;
    if(!Number.isFinite(foot)||head<=cap+.25)throw new RangeError("Spur bearing has no ground clearance");
    box(e,n,(foot+cap)/2,1.12,1.12,cap-foot,0xaaa997);
    box(e,n,cap+.098,.74,.74,.196,0x909487);
    box(e,n,cap+.218,.65,.65,.044,0x263f41);
    box(e,n,(cap+.24+head)/2,.41,.41,head-cap-.24,0x274f50,null,p.h);
    box(e,n,head-.07,.50,.50,.14,0x416260,null,p.h);
    box(e,n,cap+.31,.49,.49,.14,0x355859,null,p.h);
    centres.push({s:p.s,e,n,foot,cap,head});
  }
  box(p.e,p.n,p.u-.80,.56,2*p.half+.18,.32,0x203f43,null,p.h);
  box(p.e,p.n,p.u-.66,.63,2*p.half+.23,.076,0x496668,null,p.h);
  const [a,b]=centres;
  if(Math.min(a.head-a.cap,b.head-b.cap)>1.82){
    for(const [l,r] of [[a,b],[b,a]]){
      bar([l.e,l.n,l.cap+.47],[r.e,r.n,r.head-.27],.122,0x496e6b,true);
    }
  }
  return centres;
}
function superstructure(rows,firstBridge,batch){
  const {quad,mesh}=lining();
  const b=rows[firstBridge];
  const cut=rows.findIndex(p=>p.s===west);
  if(cut<firstBridge||rows[cut+1]?.s!==east)throw new Error("Table must occupy the straight trestle");
  // Retained approaches meet a solid abutment at the first open span.
  quad(shoulder(b,-1),shoulder(b,1),toe(b,1),toe(b,-1),0x827f73);
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    if(i===cut+1)continue;
    for(const side of [-1,1]){
      const A=shoulder(a,side),B=shoulder(b,side);
      quad(edge(a,side),edge(b,side),B,A,i>firstBridge?0x9b9c8e:0x998e77,side);
      if(i<=firstBridge){
        // The splayed stone edge always finishes below the sampled hill.
        const C=toe(b,side),D=toe(a,side);
        const wall=[0x867e6b,0x817968,0x8d836d,0x8a806d][Math.floor(b.s/3)%4];
        if(Math.min(A[2]-D[2],B[2]-C[2])>.43){
          const cap=(p,q)=>p.map((x,k)=>x+.163*(q[k]-x)/(p[2]-q[2]));
          const P=cap(A,D),Q=cap(B,C);
          quad(A,B,Q,P,0xb1ab98,side);
          quad(P,Q,C,D,wall,side);
        }else quad(A,B,C,D,wall,side);
      }
    }
  }
  // The trestle uses longer facets below the wear surface, with matching
  // outside edges and a folded web under each side.
  for(let i=firstBridge;i<rows.length-1;){
    if(i===cut){i++;continue}
    const j=Math.min(i<cut?cut:rows.length-1,i+3),a=rows[i],b=rows[j];
    const rim=(p,side,z)=>point(p,side*(p.half+p.lip),z);
    for(const side of [-1,1]){
      for(let k=i;k<j;k++){
        const l=rows[k],r=rows[k+1];
        quad(shoulder(l,side),shoulder(r,side),rim(r,side,-.24),rim(l,side,-.24),0xaaa99a,side);
      }
      const web=(p,z)=>point(p,side*(p.half-.04),z);
      quad(web(a,-.21),web(b,-.21),web(b,-.64),web(a,-.64),0x193e42,side);
      quad(web(a,-.56),web(b,-.56),rim(b,side,-.56),rim(a,side,-.56),0x34595b,side);
      quad(rim(a,side,-.56),rim(b,side,-.56),rim(b,side,-.64),rim(a,side,-.64),0x48686a,side);
    }
    quad(rim(a,-1,-.24),rim(a,1,-.24),rim(b,1,-.24),rim(b,-1,-.24),0x6e7772);
    i=j;
  }
  const footings=[];
  const end=rows.at(-1).s,span=end-b.s,count=Math.ceil(span/10);
  for(let i=0;i<count;i++){
    const p=section(at(b.s+span*(i+.50)/count));
    if(p.s>west&&p.s<east)continue;
    const pair=pier(p,batch);
    const prior=footings.at(-1);
    if(prior&&i%3===0&&Math.min(...pair.map(a=>a.head-a.cap))>5){
      for(const side of [0,1]){
        const a=prior[side],b=pair[side];
        batch.bar([a.e,a.n,a.head-.25],[b.e,b.n,b.cap+.44],.13,0x456b69,true);
        batch.bar([a.e,a.n,a.cap+.44],[b.e,b.n,b.head-.25],.13,0x456b69,true);
      }
    }
    footings.push(pair);
  }
  return {body:mesh("Spur · shoulders, fill and viaduct",new T.MeshStandardMaterial({
    // Both shoulders face up, so the underside can cast without self-striping.
    vertexColors:true,roughness:.88,side:T.DoubleSide,shadowSide:T.BackSide
  })),footings};
}

function railSystem(start,batch){
  const {quad,mesh}=lining();
  const row=s=>section(at(s)),offset=p=>p.half+p.lip*.52;
  const height=p=>p.s<=west?.78+.275*clamp((p.s-west+5)/5):
    1.055+.045*clamp((p.s-east)/(finish-east));
  function post(p,side,index){
    const [e,n]=point(p,side*offset(p)),h=height(p);
    batch.box(e,n,p.u+h/2-.02,.104,.076,h+.064,0x354f50,null,p.h);
    if(index%3===0||p.s>finish-.10)
      batch.box(e,n,p.u+h+.058,.117,.086,.092,index%6===0?0xe99739:0xffe7ab,null,p.h);
  }
  for(const [from,to] of [[start,west],[east,finish]])for(const side of [-1,1]){
    const segments=Math.ceil((to-from)/3.7);
    let a=row(from);if(from===start)post(a,side,0);
    for(let i=1;i<=segments*2;i++){
      const b=row(from+(to-from)*i/(segments*2));
      if(i===segments*2&&to===finish)post(row(finish-.083),side,i/2);
      else if(i%2===0&&i<segments*2)post(b,side,i/2);
      const sheet=(p,z,inset)=>point(p,side*(offset(p)-inset),height(p)+z);
      for(const [z0,d0,z1,d1,c] of [
        [-.266,.007,-.13,.041,0x70847f],[-.13,.041,-.046,.012,0xa0afa6],
        [-.046,.012,.014,.037,0xe1ba6b]
      ])quad(sheet(a,z0,d0),sheet(b,z0,d0),sheet(b,z1,d1),sheet(a,z1,d1),c);
      a=b;
    }
  }
  return mesh("Spur · folded edge rails",new T.MeshStandardMaterial({
    vertexColors:true,roughness:.56,metalness:.19,side:T.DoubleSide
  }));
}

/** Static world-space addition. No vehicle or terrain writes, listeners or loop. */
export function mountRoad(scene){
  const run=(from,to)=>[section(at(from)),
    ...samples.filter(p=>p.s>from+.001&&p.s<to-.001).map(section),section(at(to))];
  const rows=[...run(spurStart,west),...run(east,finish)];
  const rise=p=>p.u-Math.max(...[-1,0,1].map(k=>gradeAt(p,(p.half+p.lip)*k)));
  let firstBridge=rows.length-1;
  while(firstBridge>1&&rise(rows[firstBridge-1])>2.15)firstBridge--;
  const firstRail=rows.find(p=>p.u-Math.min(gradeAt(p,p.half),gradeAt(p,-p.half))>.67).s;
  const {batch,done}=batching(null),hardware=batch(),map=asphalt();
  const pavement=paved(rows,map),{body,footings}=superstructure(rows,firstBridge,hardware);
  const rails=railSystem(firstRail,hardware);
  body.castShadow=rails.castShadow=true;
  const supports=hardware.mesh("Spur · piers, bracing and posts",new T.MeshStandardMaterial({vertexColors:true,roughness:.81}));
  done();
  const group=new T.Group();group.name="High Lift · western service road";
  group.add(pavement,body,rails,supports);
  const table=mountTable(group,ground);
  scene.add(group);
  function dispose(){
    group.removeFromParent();
    table.dispose();
    for(const m of [pavement,body,rails,supports]){m.geometry.dispose();m.material.dispose()}
    map.dispose();
  }
  return {group,pavement,body,rails,supports,footings,firstRail,bridgeStart:rows[firstBridge].s,
    table,update:table.update,dispose};
}


// A repeat of sealed aggregate, edge paint and wheel wear. No coplanar decals.
export function asphalt(){
  const w=512,h=1024,rgba=new Uint8ClampedArray(w*h*4);
  let seed=0x4187;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const base=[],stripe=[];
  for(let x=0;x<w;x++){
    const d=Math.min(x,w-1-x)/w;
    const wheel=Math.exp(-(((d-.334)/.046)**2));
    base[x]=84-7*wheel+Math.sin(x*.13)*1.25+(noise()-.5)*3+5*Math.exp(-d/.036);
    stripe[x]=d>.025&&d<.043;
  }
  for(let y=0,k=0;y<h;y++){
    const seam=y<2?-.18:y===2?.08:0;
    const bend=Math.sin(2*Math.PI*y/h);
    for(let x=0;x<w;x++,k+=4){
      const speck=(noise()-.5)*16+(noise()-.5)*7;
      const v=base[x]+speck+1.8*Math.sin(x*.057+4*bend);
      const paint=stripe[x]&&(noise()>.014),s=1+seam;
      rgba[k]=(paint?238+speck:v)*s;
      rgba[k+1]=(paint?222+speck:v+6)*s;
      rgba[k+2]=(paint?183+speck:v+7)*s;
      rgba[k+3]=255;
    }
  }
  const map=new T.DataTexture(new Uint8Array(rgba.buffer),w,h);
  map.colorSpace=T.SRGBColorSpace;map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  map.name="Spur · sealed aggregate and edge paint";
  return map;
}
