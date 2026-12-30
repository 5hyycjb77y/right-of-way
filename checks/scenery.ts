// zsh heavy.sh zsh checks/run.sh scenery
// The slots point at real machines, fold away the right boxes, and the file checker catches what it should.
import "./cast-env";
import {signalSlots} from "../station9/signal-cases";
import assert from "node:assert/strict";
import * as T from "three";
import type {Box} from "../works-xl/machine";
import {dressing} from "../station9/neon";
import {hasScenery,sceneryBytes} from "../web/scenery-src";
import {readFileSync} from "node:fs";
import {slots} from "../works-xl/scenery";
import {Yard} from "../works-xl/filled";
import {staticXL} from "../works-xl/scene";
import {inspect} from "../machines/scenery/inspect.mjs";
import spec from "../machines/scenery/spec.json";
const yard=new Yard(),byId=new Map(yard.machines.map(m=>[m.id,m]));
assert.equal(new Set(slots.map(s=>s.id+"/"+s.places[0].art)).size,slots.length);
const boxes=(id:string)=>{const out:Parameters<Box>[]=[],m=byId.get(id)!;m.build?.((...a)=>{out.push(a)});m.move?.((...a)=>{out.push(a)},0);return out};
const keeps=(s:typeof slots[number])=>{const all=boxes(s.id);return all.filter((_,i)=>s.keep(i,all.length))},kept=(id:string)=>keeps(slots.find(s=>s.id===id)!);
const sizes:Record<string,{size:number[]}>={...spec.pieces,mixer:{size:[9.97,2.47]}};
for(const s of slots){
 const m=byId.get(s.id);assert(m,"no machine called "+s.id);assert(m.solids?.length);
 // Whatever stands at truck height stays over a solid. The crane's boom and the siding's couplers pass overhead or between cars.
 for(const p of s.places){
  const piece=sizes[p.art];assert(piece,"no size for "+p.art);
  if(p.art==="crane")continue;
  const k=p.scale??1,turned=Math.abs(Math.sin(p.yaw??0))>.5,[w,d]=turned?[piece.size[1],piece.size[0]]:piece.size,[l,b,r,t]=[Math.min(...m.solids!.map(q=>q[0])),Math.min(...m.solids!.map(q=>q[1])),Math.max(...m.solids!.map(q=>q[2])),Math.max(...m.solids!.map(q=>q[3]))];
  // The mixer's own origin is over its rear axles, so measure it end to end.
  const [x0,x1]=p.art==="mixer"?[p.x-4.98*k,p.x+4.26*k]:[p.x-w*k/2,p.x+w*k/2];
  const slack=p.art==="plant-silos"?.76:p.art==="shed"?.9:.2; // Its tank solids are checked one by one in the file.
  assert(x0>=l-slack-(/car$/.test(p.art)?.6:0)&&x1<=r+slack+(/car$/.test(p.art)?.6:0)&&p.y-d*k/2>=b-slack&&p.y+d*k/2<=t+slack,s.id+" model leaves its solid: "+[x0,x1,p.y-d*k/2,p.y+d*k/2]+" in "+[l,b,r,t]);
  if(p.art==="mixer")assert(x0>=l&&x1<=r);
 }
}
// Exactly these boxes stay.
assert.deepEqual(kept("west-berths"),[]);assert.equal(kept("weigh-house").length,1);assert.equal(kept("weigh-house")[0][5],.28);
const rails=kept("freight-siding");assert.equal(rails.length,40);assert(rails.every(b=>b[2]<.13));assert.equal(boxes("freight-siding")[40][3],15);
const ropes=kept("T07");assert.equal(ropes.length,2);assert(ropes.every(b=>b[3]===.13&&b[5]===55),"the crane's two ropes");
assert.equal(kept("T02").length,0);
// The train: one slot takes the engine, the other the three flat cars, and between them they take nothing else.
{const [engine,flats]=slots.filter(s=>s.id==="T05"),all=boxes("T05"),gone=(s:typeof engine)=>all.filter((_,i)=>!s.keep(i,all.length));
 assert(gone(engine).length>14&&gone(engine).every(b=>Math.abs(b[0]-engine.places[0].x)<=6.5&&Math.abs(b[1]+164)<1.6),"engine");
 assert.equal(flats.places.length,6);assert(gone(flats).every(b=>flats.places.some(p=>Math.abs(b[0]-p.x)<=8.1)&&Math.abs(b[1]+164)<1.6),"flat cars");
 assert(all.every((_,i)=>engine.keep(i,all.length)||flats.keep(i,all.length)));
 assert.equal(all.filter((b,i)=>engine.keep(i,all.length)&&flats.keep(i,all.length)&&b[0]<-215&&Math.abs(b[1]+164)<1.6&&b[2]>.3).length,0,"a piece of the train was left behind")}
assert.equal(slots.flatMap(s=>s.places).filter(p=>p.art==="hall").length,13+1);
// Folding moves only the chosen boxes, and never a neighbour's.
const world=new T.Scene(),fold=staticXL(world,yard,true),meshes=world.children.filter((o):o is T.InstancedMesh=>o instanceof T.InstancedMesh);
const read=()=>meshes.map(m=>Float32Array.from(m.instanceMatrix.array.subarray(0,m.count*16)));
let before=read();
for(const s of slots){
 fold(s.id,s.keep);const after=read(),all=boxes(s.id);let gone=0,strays=0;
 after.forEach((a,k)=>{for(let i=0;i<a.length;i+=16){
  if(a[i+13]===before[k][i+13]&&a[i+12]===before[k][i+12]&&a[i]===before[k][i])continue;
  gone++;const x=before[k][i+12],y=-before[k][i+14];
  if(!all.some(b=>Math.abs(b[0]-x)<.01&&Math.abs(b[1]-y)<.01))strays++;
 }});
 assert.equal(gone,all.length-keeps(s).length,s.id+" folded the wrong number");assert.equal(strays,0,s.id+" folded a neighbour's box");
 before=after;
}
// An art swap may fold only the fixed housings. A stale callback layout
// must fall back to the original batch, even if the count is unchanged.
const bridge=byId.get("T04")!,plan=signalSlots(bridge)!;
assert.deepEqual(plan.slots,[2,7,12,17]);
for(const slot of plan.slots){
 for(const change of [0,1,2,3,4,5,6] as const){
  const altered=plan.rows.map(a=>a.slice()) as Parameters<Box>[];
  altered[slot][change]+=1;
  assert.equal(signalSlots({...bridge,build:b=>altered.forEach(row=>b(...row))}),undefined);
 }
}
const liveScene=new T.Scene(),hide=staticXL(liveScene,yard,false,true);
const fixed=()=>liveScene.children.filter((o):o is T.InstancedMesh=>o instanceof T.InstancedMesh)
 .flatMap(o=>Array.from({length:o.count},(_,i)=>new T.Matrix4().fromArray(o.instanceMatrix.array,i*16).elements));
const prior=fixed();
hide("T04",(i,n)=>n!==plan.rows.length||!plan.slots.includes(i));
const changed=fixed().flatMap((a,i)=>a[13]===prior[i][13]?[]:[prior[i]]);
assert.equal(changed.length,4);
for(const k of plan.slots){
 const [x,y,z,w,d,h]=plan.rows[k];
 assert(changed.some(a=>[a[12],-a[14],a[13],a[0],a[10],a[5]].every((q,i)=>Math.abs(q-[x,y,z,w,d,h][i])<1e-5)));
}
console.log("T04 four fixed signals, 28 stale slot refusals, other static instances intact");
// The file checker, against a small good model and one fault at a time.
type Opt={size?:number[];material?:string;extra?:object;nodes?:string[];repeat?:number;nan?:boolean;cut?:number};
function glb({size=[7.6,7.6,15],material="finish",extra={},nodes=["beacon"],repeat=1,nan=false,cut=0}:Opt={}){
 const g=new T.BoxGeometry(size[0],size[2],size[1]).translate(0,size[2]/2,0),p=g.attributes.position.array as Float32Array,n=g.attributes.normal.array as Float32Array;
 if(nan)p[4]=NaN;
 const index=new Uint32Array(Array.from({length:repeat},()=>[...g.index!.array]).flat()),bin=Buffer.concat([p,n,index].map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)));
 const doc={asset:{version:"2.0"},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes:nodes.map((name,i)=>i?{name}:{name,mesh:0}),materials:[{name:material}],
  meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material:0}]}],buffers:[{byteLength:bin.length}],
  bufferViews:[{buffer:0,byteOffset:0,byteLength:p.byteLength},{buffer:0,byteOffset:p.byteLength,byteLength:n.byteLength},{buffer:0,byteOffset:p.byteLength*2,byteLength:index.byteLength}],
  accessors:[{bufferView:0,componentType:5126,count:p.length/3,type:"VEC3"},{bufferView:1,componentType:5126,count:p.length/3,type:"VEC3"},{bufferView:2,componentType:5125,count:index.length,type:"SCALAR"}],...extra};
 let json=JSON.stringify(doc);while(json.length%4)json+=" ";
 const head=Buffer.alloc(20),mid=Buffer.alloc(8),all=[head,Buffer.from(json),mid,bin];
 head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(28+json.length+bin.length,8);head.writeUInt32LE(json.length,12);head.writeUInt32LE(0x4e4f534a,16);
 mid.writeUInt32LE(bin.length,0);mid.writeUInt32LE(0x004e4942,4);
 const out=Buffer.concat(all);return cut?out.subarray(0,out.length-cut):out;
}
const faults=(o:Opt,name="cabin.glb")=>inspect(glb(o),name,spec).wrong.join("; ");
assert.equal(faults({}),"");assert.equal(faults({nodes:["x"]},"cabin-far.glb"),"");assert.equal(faults({},"cabin-3.glb"),"");
for(const [o,text,name] of [[{size:[9,7,15]},"side to side"],[{size:[7,9,15]},"front to back"],[{size:[7,7,19]},"high"],[{size:[7,7,4]},"only"],[{material:"Material.001"},"not one of"],
 [{nodes:["x"]},"no part named beacon"],[{extra:{extensionsRequired:["KHR_draco_mesh_compression"]}},"add-ons"],[{repeat:700},"triangles, limit"],[{nan:true},"not a number"],[{cut:9},"whole"],[{},"no slot","shack.glb"],[{size:[34,22,33],nodes:["x"]},"where trucks drive","plant-silos.glb"]] as [Opt,string,string?][])
 assert(faults(o,name).includes(text),text+" was missed: "+faults(o,name));
console.log("Scenery:",slots.length,"slots,",slots.flatMap(s=>s.places).length,"places, 12 kinds of bad file caught");

// dress() awaits every non-procedural part, including those added only with creek enabled.
// A missing mesh prevents the entire single-file game from opening.
async function offlineDressing(){
 const parts=new Set([false,true].flatMap(on=>dressing(on).pieces.map(p=>p.art)));
 for(const key of ["guardrail","guardrail-end","guardrail-east","delineator"]){
  for(const suffix of ["","-far"]){
   const id="scenery/"+key+suffix+".glb";
   assert(Buffer.from(await sceneryBytes(id)).equals(readFileSync("machines/"+id)),id);
  }
 }
 const enamel="scenery/t04-enamel.png";
 assert(Buffer.from(await sceneryBytes(enamel)).equals(readFileSync("machines/"+enamel)));
 for(const name of parts){
  if(name==="bleacher"||name==="scaffold")continue;
  const id="scenery/"+name+"-far.glb";
  assert(hasScenery(id),id);
  assert(Buffer.from(await sceneryBytes(id)).equals(readFileSync("machines/"+id)),id);
 }
 assert(!hasScenery("scenery/missing.glb"));
 await assert.rejects(sceneryBytes("scenery/missing.glb"),/No scenery model/);
 console.log("Offline service court and creek match the local model files");
}
offlineDressing().catch(e=>{console.error(e);process.exitCode=1});
