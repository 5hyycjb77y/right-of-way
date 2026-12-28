// Lower Chester bend. No inference from a sampled PASS or a tolerance-
// merged profile. Check the supplied grid itself before querying elevations.
import "./xl-globals";
import "./free-drive-page";
import assert from "node:assert/strict";
import * as T from "three";
import {lowerBend,chesterRoad} from "../station9/inlet";
import {pose,surfaceAt,tyreLift} from "../station9/site";
import {wheelContacts} from "../station9/tracks";
import {floorAt} from "../station9/footing";
import {createUnit} from "../machines/free";

const {points,faces,sample}=lowerBend();
const rows=39,cols=38;
assert.equal(points.length,rows*cols);
assert.equal(faces.length,2*(rows-1)*(cols-1));
const keys=new Set(faces.map(({a,b,c})=>[a,b,c].join("/")));
for(let i=0;i<points.length;i++){
 const {easting:x,northing:n,elevation:h}=points[i];
 assert.equal(x,420+2*Math.floor(i/rows));assert.equal(n,-440-2*(i%rows));
 assert(Number.isFinite(h));
 if(i<rows||i%rows===0)continue;
 // Each rectangle must be filled by exactly these two oriented faces.
 const a=i-rows-1,b=i-rows,c=i-1;
 assert(keys.delete([a,b,c].join("/"))&&keys.delete([c,b,i].join("/")));
}
assert.equal(keys.size,0);
let error=0;
for(const f of faces){
 const [a,b,c]=[f.a,f.b,f.c].map(i=>points[i]);
 const avg=(k:"easting"|"northing"|"elevation")=>(a[k]+b[k]+c[k])/3;
 const z=sample(avg("easting"),avg("northing"));assert(z!==null);
 error=Math.max(error,Math.abs(z-avg("elevation")));
}
assert(error<1e-7);assert.equal(sample(419.999,-470),null);
console.log("Civil grid",points.length,faces.length,"centroid error m",error);

// The front twin tyres of the reach are static in the shell mesh
// (machines/yard/build.py, wheels). Keep the existing whole-map check.
// Here report their low tread vertices separately from the chassis.
(Uint8Array as any).fromBase64??=(s:string)=>new Uint8Array(Buffer.from(s,"base64"));
const {drawnRig}=require("./ground-truth-rigs") as typeof import("./ground-truth-rigs");
for(const t of ["mixer","broom","reach"] as const){
 const u=createUnit(t,0),mesh=drawnRig(t),lift=tyreLift(t);
 assert(Math.abs(mesh.tyre-lift)<1e-5);
 const verts=new Map<string,[number,number,number,boolean]>();
 for(const [f,l,z] of mesh.body){
  if(z-lift>.30)continue;
  const twin=t==="reach"&&Math.abs(f-6.2)<.65&&Math.abs(l)>1.02&&z<.175;
  verts.set([f,l,z].join(),[f,l,z-lift,twin]);
 }
 const v=new T.Vector3(),m=new T.Matrix4();
 let body=Infinity,tread=Infinity,tyre=0,poses=0;
 for(let i=1;i<chesterRoad.length&&chesterRoad[i-1][0]>430;i++){
  const [a,b]=chesterRoad[i-1],[c,d]=chesterRoad[i],ang=Math.atan2(d-b,c-a),len=Math.hypot(c-a,d-b);
  for(let s=.013;s<len;s+=.5)for(const turn of [0,Math.PI])for(const side of [-1.7,0,1.7]){
   const x=a+(c-a)*s/len-side*Math.sin(ang),y=b+(d-b)*s/len+side*Math.cos(ang);
   Object.assign(u.c.pose,{x:x*1000,y:y*1000,h:(ang+turn)*180/Math.PI});
   const p=pose(u);assert(p.supported);poses++;
   m.makeRotationFromEuler(new T.Euler(p.roll,p.h,p.pitch,"YZX"));
   for(const [f,l] of wheelContacts(t)){
    v.set(f,0,-l).applyMatrix4(m);
    const h=surfaceAt(x+v.x,y-v.z);assert(h!==null);
    tyre=Math.max(tyre,Math.abs(p.z+v.y-h));
    const foot=floorAt(x+v.x,y-v.z);if(foot!==null)assert(Math.abs(foot-h)<1e-7);
   }
   for(const [f,l,z,twin] of verts.values()){
    v.set(f,z,-l).applyMatrix4(m);
    const h=surfaceAt(x+v.x,y-v.z);assert(h!==null);
    const clearance=p.z+v.y-h;
    if(twin)tread=Math.min(tread,clearance);else body=Math.min(body,clearance);
   }
  }
 }
 console.log(t,{poses,vertices:verts.size,bodyMm:body*1000,tyreMm:tyre*1000,twinMm:t==="reach"?tread*1000:null});
 assert(poses>1000&&verts.size>0&&Number.isFinite(body)&&body>0);
 assert(tyre<.020);
 if(t==="reach")assert(Number.isFinite(tread)&&tread>-.020);
}
