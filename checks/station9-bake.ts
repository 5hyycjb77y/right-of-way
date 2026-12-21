import {installFirstPartyAddOns} from "../../../moves-answer/packages/bim-first-party/src/index";
import {modelSolids} from "../../../moves-answer/packages/bim-viewer-3d/src/native-geometry";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
installFirstPartyAddOns();
const raw=gunzipSync(readFileSync("../../moves-answer/benchmarks/station-9/model/station9-c44-public.json.gz"));
if(createHash("sha256").update(raw).digest("hex")!=="3e7d56eb4e7c56c0d1115bc8b3b59b9a66f3a8a544c6103cde4a7508934d9a7d")throw Error("wrong model");
const model=JSON.parse(raw.toString()),e=model.elements;
const solids=JSON.parse(JSON.stringify(modelSolids(model),(_,v)=>ArrayBuffer.isView(v)?Array.from(v as any):v));
import * as T from "three";
import assert from "node:assert/strict";
const groups:Record<string,{p:number[],i:number[]}>={},ids=new Set(),doors:any[]=[],counts:Record<string,number>={};
for(const s of solids){
 const a=e[s.elementId],k=a.kind,id=s.elementId;
 if(k==="civil.grading_surface"||/^(s9sl-|s9cb-|s9bd-|s9fn-fleet-)/.test(id))continue;
 if(k==="opening"&&/^D1117-[A-E]$/.test(a.mark)){
  doors.push({id,mark:a.mark,x:s.center[0]+49.43,y:43-s.center[2],width:s.size[0],height:s.size[1]});continue;
 }
 // C44 gameplay-only overrides.
 if(id==="s9sx-ST-S1-CIP-L")continue; // duplicate landing overlay above native treads
 let color=({wall:0xaa5740,slab:0xa9a79e,ceiling:0xf0e6cc,column:0x556572,beam:0x586674,"architecture.roof":0x536474,"architecture.stair":0xf5a83a,"architecture.railing":0xe2a744,opening:0x334652})[k]??({electrical:0xc9bba1,pipe:0xbe5a43,duct:0xa4bbc3,terminal:0xf6ebce,furnishing:0x937556,equipment:0x576c7a})[s.group]??0x82939b;
 if(k==="architecture.stair")color=s.group==="structure"?0xb2bec0:0x255566;
 if(k==="architecture.railing")color=0x305d65;
 if(s.group==="glazing")color=0x4e8197;
 if(k==="wall"&&s.center[1]>4)color=0xdbcab2;
 if(k==="wall"&&s.size[1]<1)color=0x725349;
 let g;
 if(s.mesh){
  g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(s.mesh.positions,3));g.setIndex(s.mesh.indices);
 }else if(s.shape==="cylinder"){g=new T.CylinderGeometry(s.size[1]/2,s.size[1]/2,s.size[0],12);if(!s.vertical)g.rotateZ(Math.PI/2)}
 else g=new T.BoxGeometry(...s.size);
 g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(0,s.yaw,s.pitch||0)).setPosition(...s.center));
 {
  const lift=({
   "s9mx-eq-vef-1":4.65,
   "s9mx-eq-vef-2":4.65,
   "s9ac-ceiling-L1-112":2.84,
   "s9lt-el2-1-r0-sl01-4-17343-22113":2.84,
   "s9fp-p-L1-044-s1":2.60,
   "s9mep-part-ef4":2.45,
   "s9sx-BR-3":2.55,
   "s9px-run-cold-hose-wash-west-to-corridor-s2":1.20,
   "s9px-run-hot-hose-wash-west-to-corridor-s2":1.20,
   "s9px-run-return-hose-wash-west-to-corridor-s1":1.20
  } as Record<string,number>)[id];
  if(lift)g.translate(0,lift,0);
  if(id==="s9pw-ep2-2-r0-duplex-receptacle-13444-23341")g.translate(0,0,-.30);
 }
 // On each stair entrance retain the two jambs and head. The final 24 vertices form the moving 45 mm leaf.
 if(["door-5eed768a9ccdfa85","door-686a144873ba96df"].includes(id)){
   if(g.attributes.position.count!==96||g.index!.count!==144)throw Error(id);
   g.setIndex(Array.from(g.index!.array).slice(0,108));
 }

 const group=groups[color]??={p:[],i:[]},offset=group.p.length/3;
 for(const v of g.attributes.position.array){if(!Number.isFinite(v))throw Error(id);group.p.push(Math.round(v*10000))}
 for(const i of g.index.array)group.i.push(i+offset);
 ids.add(id);counts[k]=(counts[k]||0)+1;
}

doors.sort((a,b)=>a.x-b.x);
if(doors.length!==5||counts["architecture.stair"]!==8)throw Error("check model");

const packed=JSON.parse(readFileSync("station9/c44.json","utf8"));
assert.equal(JSON.stringify(groups),gunzipSync(Buffer.from(packed.gzip,"base64")).toString(),"Native geometry or presentation changed");
assert.deepEqual(doors,JSON.parse(readFileSync("station9/doors.json","utf8")));
console.log("Station 9 native bake matched",ids.size,"elements and",doors.length,"open bays");
