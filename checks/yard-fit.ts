import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {gzipSync} from "node:zlib";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {Matrix4,Vector3} from "three";
import {MIXER} from "../works/mech/toys/pour";
import {MACHINE_SPECS,toVehicle,resolveParts} from "../machines/spec";
import {posedVehicle} from "../mech/bodies";
import {machine} from "../garage";
import {roster,actions,joints,strokes,witness,pose,demonstration,type Kind,type Controls,type V,type Action} from "../machines/yard/motion";
import {decode} from "../machines/yard/decode";
import {digest} from "../spine/history";

const out="proof/yard";mkdirSync(out,{recursive:true});
type Bounds={lo:V;hi:V};
const point=(p:V):Bounds=>({lo:[...p],hi:[...p]});
const indices=[0,1,2] as const;
const infinity:V=[Infinity,Infinity,Infinity];
const mins=(b:Bounds,i:number,x:number)=>{b.lo[i]=Math.min(b.lo[i],x);b.hi[i]=Math.max(b.hi[i],x)};
// Interval extension of the same ordered revolutes and slides as the renderer.
// A linear functional on a box reaches an extremum at a corner. At each corner
// Rodrigues gives C+A cos(theta)+B sin(theta). Include its stationary points.
function sweep(b:Bounds,op:Action,q:Controls){
 const u=op.bias+op.gain*(q[op.key]??0),v=op.bias+op.gain*(q[op.key]??1);
 if(op.mode!=="turn"){
   for(const j of indices)if(op.axis[j]){
     const [a,d]=[b.lo[j],b.hi[j]],k=op.centre[j];
     const x=(t:number,f:number)=>op.mode==="scale"?k+(t-k)*f:t+op.axis[j]*f;
     b.lo[j]=Math.min(x(a,u),x(a,v));b.hi[j]=Math.max(x(d,u),x(d,v));
   }
   return b;
 }
 const k=new Vector3(...op.axis).normalize(),origin=new Vector3(...op.centre),result={lo:[...infinity] as V,hi:infinity.map(x=>-x) as V};
 const lo=Math.min(u,v),hi=Math.max(u,v);
 for(let m=0;m<8;m++){
   const p=new Vector3(...indices.map(j=>((m>>j)&1?b.hi:b.lo)[j])).sub(origin);
   const axial=k.clone().multiplyScalar(k.dot(p)),A=p.clone().sub(axial).toArray(),B=k.clone().cross(p).toArray(),C=origin.clone().add(axial).toArray();
   for(const j of indices){
     const evalAt=(theta:number)=>mins(result,j,C[j]+A[j]*Math.cos(theta)+B[j]*Math.sin(theta));
     evalAt(lo);evalAt(hi);
     const f=Math.atan2(B[j],A[j]);
     for(let n=Math.ceil((lo-f)/Math.PI);f+n*Math.PI<=hi;n++)evalAt(f+n*Math.PI);
   }
   if(b.lo.every((v,i)=>v===b.hi[i]))break;
 }
 return result;
}
function bands(t:Kind,wide:number,lift:number){
 const parts:Record<string,string>=t==="broom"?{brush:wide?"wide":"narrow"}:t==="telehandler"?{bucket:wide?"wide":"standard"}:t==="reach"?{spreader:wide?"40ft":"20ft"}:{};
 if(t==="mixer")return MIXER.layers;
 const def={...machine(t),...toVehicle(MACHINE_SPECS[t],parts)};
 const mast=def.mast?def.mast.loweredTop+lift*(def.mast.raisedTop-def.mast.loweredTop):0;
 const layers=posedVehicle({def,mast,pose:{z:0}} as any).layers;
 // A rotating tyre can cross a boundary between contiguous layers. Only
 // their XY INTERSECTION belongs to both. Never bridge a vertical gap.
 const low=layers.find(l=>l.id==="undercarriage")!,high=layers.find(l=>l.id==="body")!;
 if(low.z[1]<high.z[0])return layers;
 const intersection=(a:readonly number[],b:readonly number[])=>[Math.max(a[0],b[0]),Math.min(a[1],b[1])] as const;
 return [...layers,{id:"shared footprint",x:intersection(low.x,high.x),y:intersection(low.y,high.y),z:[low.z[0],high.z[1]] as const}];
}
function clearance(b:Bounds,l:ReturnType<typeof bands>[number]){
 return Math.max(0,l.x[0]-1000*b.lo[0],1000*b.hi[0]-l.x[1],
 l.z[0]-1000*b.lo[1],1000*b.hi[1]-l.z[1],l.y[0]+1000*b.hi[2],-1000*b.lo[2]-l.y[1]);
}
function gap(b:Bounds,layers:ReturnType<typeof bands>){
 let best=Infinity;
 for(const l of layers)best=Math.min(best,clearance(b,l));
 return best;
}
const proof:any[]=[];
const report:any={limitMm:10,method:"Per-vertex continuous intervals for every independent joint. Narrow variant and the entire width stroke under the wide variant. Lift co-translates with boom and tool boxes. Mast sleeve heights are affine in lift. Check both endpoints. Also sample 49 complete poses per variant.",machines:{},worstMm:0};
const hash=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
const signatures=[];
for(const t of roster){
 const receipts=Object.keys(strokes(t)).map(k=>witness(t,k));
 proof.push(...receipts);
 const r:any=report.machines[t]={assets:[],total:0,joints:receipts.map(p=>({key:p.key,travel:p.stroke.to,kind:p.chain.joints[0].kind,hash:digest(p)})),intervalMm:0,worstMm:0};
 const failures:Record<string,any>={};
 for(const lod of ["","-lod1"]){
   const file=t+lod+".glb",bytes=readFileSync("machines/yard/"+file),{nodes,png}=decode(bytes);
   const sz=lod?512:1024;
   assert.equal(Buffer.from(png).readUInt32BE(16),sz);assert.equal(Buffer.from(png).readUInt32BE(20),sz);
   const asset={file,sha256:hash(bytes),bytes:bytes.length,vertices:0,posed:0,intervals:0,atlas:sz};r.assets.push(asset);r.total+=bytes.length;
   for(const n of nodes){
     const ops=actions(t,n.id,n.p),p=n.positions;
     assert(p.length===n.normals.length&&n.uv.length*3===p.length*2&&n.indices.every(i=>3*i<p.length));
     asset.vertices+=p.length/3;
     const record=(g:number,b:Bounds,mode:string)=>{
       if(g<=10)return;
       if(!failures[n.id]||g>failures[n.id].gap)failures[n.id]={mode,gap:g,box:b};
     };
     for(const wide of joints[t].wide?[0,1]:[0]){
       // For the lifted prismatic bands the same displacement is applied to
       // the truck envelope and every child. A sleeve also stretches, linearly.
       const baseBounds:Bounds[]=[],baseLayers=bands(t,wide,0);
       for(const lift of ((t==="reach"||t==="telehandler")?[0,1]:[undefined])){
         const q:Controls=wide?{}:{wide:0};if(lift!==undefined)q.lift=lift;
         const layers=bands(t,wide,lift??0);
         for(let j=0;j<p.length;j+=3){
           let b=point([p[j]+n.p[0],p[j+1]+n.p[1],p[j+2]+n.p[2]]);
           for(const op of ops)b=sweep(b,op,q);
           let g=gap(b,layers);
           if(lift===0)baseBounds.push(b);
           if(lift===1){
             // Match the SAME layer at both lift endpoints. Its bounds and
             // each interval endpoint are affine throughout the stroke.
             g=Infinity;
             for(let k=0;k<layers.length;k++){
               assert(layers[k].id===baseLayers[k].id);
               g=Math.min(g,Math.max(clearance(b,layers[k]),clearance(baseBounds[j/3],baseLayers[k])));
             }
           }
           r.intervalMm=Math.max(g,r.intervalMm);record(g,b,"continuous");asset.intervals++;
         }
       }
       const mat=new Matrix4(),v=new Vector3();
       for(let i=0;i<=48;i++){
         const q=Object.fromEntries(Object.keys(strokes(t)).map((k,l)=>[k,i===0?0:i===48?1:((i*7+l*13)%47)/46]));q.wide=wide;
         pose(mat,n.p,ops,q);const layers=bands(t,wide,q.lift||0);
         for(let j=0;j<p.length;j+=3){
           v.fromArray(p,j).applyMatrix4(mat);
           const pt=v.toArray() as V,b={lo:pt,hi:pt};
           const g=gap(b,layers);r.worstMm=Math.max(g,r.worstMm);record(g,b,"sample");asset.posed++;
         }
       }
     }
     for(let i=0;i<=60;i++){
       const q={...demonstration(t,i/60),roll:i/60,steer:i/60};
       const matrix=pose(new Matrix4(),n.p,ops,q);
       signatures.push([n.id,...matrix.elements.map(v=>Math.round(v*1000000))]);
     }
   }
 }
 if(t!=="mixer"){
   const spec=MACHINE_SPECS[t];
   // Optional legacy pit accessories and live numeric stencils retain the
   // original spec primitives. Check all legal combinations against their bands.
   const combos=spec.attachments.reduce<Record<string,string>[]>((a,s)=>a.flatMap(q=>s.choices.map(c=>({...q,[s.id]:c.id}))),[{}]);
   r.configurations=combos.length;
   for(const q of combos){
     const layers=toVehicle(spec,q).layers;
     for(const part of resolveParts(spec,q).filter(p=>/^(crew |beacon bar|ladder rack|cab guard)/.test(p.id))){
       const {x,y,z}=part.bounds;
       const g=gap({lo:[x[0]/1000,z[0]/1000,-y[1]/1000],hi:[x[1]/1000,z[1]/1000,-y[0]/1000]},layers);
       assert(g<=10,t+" "+part.id+" "+g);
       r.intervalMm=Math.max(g,r.intervalMm);
     }
   }
 }
 console.log(t,r.total,r.intervalMm,r.worstMm,JSON.stringify(failures));
 report.worstMm=Math.max(report.worstMm,r.intervalMm,r.worstMm);
 assert(r.total<=1600000&&r.assets[1].bytes<r.assets[0].bytes);
}
assert(report.worstMm<=10);
report.motionHash=digest(signatures);
report.receipts=proof.length;
writeFileSync(out+"/fit.json",JSON.stringify(report,null,2));
writeFileSync(out+"/joints.json.gz",gzipSync(JSON.stringify(proof)));
console.log(proof.length,"checked Moves strokes",report.motionHash);
