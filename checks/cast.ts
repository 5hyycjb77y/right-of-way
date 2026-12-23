// The family: joints, sizes, boots that stay put, slopes, and the same walk at 30, 60 and 120 pictures a second.
//   cast            run the check
//   cast fault <f>  plant one fault in what is measured; the line that covers it must go red (names: see BREAK)
//   cast film <out> write poses for pictures (used by family/film.py)
import "./cast-env";
import * as T from "three";
import {writeFileSync} from "node:fs";
import {bindActor,cast,makeActor,twin} from "../family/actor";
import {hillHeight} from "../station9/inlet";
import arthur from "../family/arthur.glb";
import esme from "../family/esme.glb";
import aly from "../family/aly.glb";
import ethel from "../family/ethel.glb";

type Glb={nodes:{name:string;children?:number[];translation?:number[];extras?:Record<string,unknown>;mesh?:number}[];meshes:{primitives:{indices:number}[]}[];accessors:{count:number}[];scenes:{nodes:number[]}[];skins?:{joints:number[]}[]};
const open=(b:Uint8Array)=>{const v=new DataView(b.buffer,b.byteOffset,b.byteLength);return JSON.parse(new TextDecoder().decode(b.subarray(20,20+v.getUint32(12,true)))) as Glb};
function skeleton(g:Glb){
 const nodes=g.nodes.map(n=>{const o=new T.Object3D();o.name=n.name;if(n.translation)o.position.fromArray(n.translation);Object.assign(o.userData,n.extras);return o});
 g.nodes.forEach((n,i)=>n.children?.forEach(c=>nodes[i].add(nodes[c])));
 const scene=new T.Group();for(const r of g.scenes[0].nodes)scene.add(nodes[r]);return {scene,nodes};
}
const raw=[arthur,esme,aly,ethel],files=raw.map(open);
const needed=["Torso","Head","LegL","LegR","ShinL","ShinR","FootL","FootR","ArmL","ArmR","ForeL","ForeR"];
const mode=process.argv[2]??"",log:string[]=[];let red=0;
const BREAK=["joints","draws","triangles","bytes","height","paint","bones","rigid","tear","slide","sink","gap","hips","stairs","rate","calm","inside"],bad=mode==="fault"?process.argv[3]??"":"";
if(mode==="fault"&&!BREAK.includes(bad)){console.log("name one of "+BREAK.join(" "));process.exit(2)}
const say=(ok:boolean,name:string,want:string,got:string)=>{if(!ok)red++;log.push((ok?"pass  ":"FAIL  ")+name+"  | want "+want+" | got "+got)};
const mm=(v:number)=>(v*1000).toFixed(2)+" mm";

type Ground=(x:number,z:number)=>number;
type Leg={ticks:number;pace:number;head:number};
/** The same stepping as station9/walk.ts: heading turns toward travel, height follows, then a picture. */
function walk(i:number,ground:Ground,legs:Leg[],fps:number,x0=0,z0=0,o:{slip?:number;sink?:number;jolt?:number;rate?:boolean;each?:(t:number,m:T.Object3D[],a:ReturnType<typeof bindActor>)=>void}={}){
 const {scene,nodes}=skeleton(files[i]),actor=bindActor(i,scene),{limbs}=actor.joints;
 const j0=limbs[0],ball=j0.toe.position.z,ankle=limbs[0].foot.getWorldPosition(new T.Vector3()).y,heel=ball*.74;
 let x=x0,z=z0,y=ground(x,z),yaw=(legs[0].head),t=0;
 const seen=limbs.map(()=>null as null|{heel:T.Vector3;ball:T.Vector3;air:boolean;sum:number});
 const worst={slip:0,slipAt:"",stance:0,stanceAt:"",sink:0,sinkAt:"",gap:0,gapAt:"",jump:0,jumpAt:""},trail:number[][]=[],hip0=new T.Vector3();let had=false;
 actor.figure.position.set(x,y,z);actor.figure.rotation.y=yaw;actor.reset();
 function picture(){
  actor.figure.position.set(x,y-(o.sink??0),z);actor.figure.rotation.y=yaw;
  const fx=x,fz=z,c=Math.cos(yaw),s=Math.sin(yaw),by=y;
  actor.pose((side,front)=>ground(fx+c*side+s*front,fz-s*side+c*front)-by);
  actor.figure.position.x+=(o.slip??0)*Math.sin(t*.9);if(t===150)actor.figure.position.y+=o.jolt??0;
  actor.figure.updateMatrixWorld(true);
  limbs.forEach((m,j)=>{
   const h=m.foot.localToWorld(new T.Vector3(0,-ankle,-heel)),b=m.toe.localToWorld(new T.Vector3(0,-m.toe.position.y-ankle,0)),tip=m.toe.localToWorld(new T.Vector3(0,-m.toe.position.y-ankle,ball*.75));
   const air=actor.feet[j].air,where=cast[i].name+" "+"LR"[j]+" tick "+t+" at E "+b.x.toFixed(2)+" N "+(-b.z).toFixed(2);
   for(const p of [h,b,tip]){const d=ground(p.x,p.z)-p.y;if(process.env.CAST_DEBUG&&d>.005&&t)console.log('sink',where,(d*1000).toFixed(1),p===h?'heel':p===b?'ball':'tip','air',air,actor.feet[j].u.toFixed(2),actor.feet[j].p0.toFixed(2),'lift',actor.feet[j].lift.toFixed(3));if(d>worst.sink){worst.sink=d;worst.sinkAt=where}}
   const last=seen[j];
   if(!air){
    const gap=Math.min(h.y-ground(h.x,h.z),b.y-ground(b.x,b.z));if(gap>worst.gap){worst.gap=gap;worst.gapAt=where}
    if(last&&!last.air){
     // Whichever end of the boot is on the ground must not travel.
     const on=(p:T.Vector3)=>p.y-ground(p.x,p.z)<.004,k=[[h,last.heel],[b,last.ball]].filter(([p,q])=>on(p)&&on(q)).map(([p,q])=>Math.hypot(p.x-q.x,p.z-q.z));
     const d=k.length?Math.min(...k):0;if(process.env.CAST_DEBUG&&d>.0015)console.log(where,(d*1000).toFixed(2),"heel",(h.y*1000).toFixed(1),"ball",(b.y*1000).toFixed(1),"moves",k.map(v=>(v*1000).toFixed(1)).join());last.sum+=d;if(d>worst.slip){worst.slip=d;worst.slipAt=where}if(last.sum>worst.stance){worst.stance=last.sum;worst.stanceAt=where}
    }
   }
   seen[j]={heel:h,ball:b,air,sum:last&&!last.air&&!air?last.sum:0};
  });
  const hp=actor.joints.hips.getWorldPosition(new T.Vector3());hp.x-=x;hp.z-=z;hp.y-=y;
  if(had){const d=hp.distanceTo(hip0);if(process.env.CAST_DEBUG&&d>.045)console.log("jump",cast[i].name,t,(d*1000).toFixed(1),hp.toArray().map(v=>v.toFixed(3)).join(),hip0.toArray().map(v=>v.toFixed(3)).join());if(d>worst.jump){worst.jump=d;worst.jumpAt=cast[i].name+" tick "+t}}hip0.copy(hp);had=true;
  o.each?.(t,nodes,actor);
 }
 picture();
 for(const l of legs)for(let k=0;k<l.ticks;k++){
  const d=l.pace/60;let moved=0;
  if(d){x+=Math.sin(l.head)*d;z+=Math.cos(l.head)*d;moved=d;const e=Math.atan2(Math.sin(l.head-yaw),Math.cos(l.head-yaw));yaw+=Math.max(-.22,Math.min(.22,e))}
  else if(l.head!==yaw){const e=Math.atan2(Math.sin(l.head-yaw),Math.cos(l.head-yaw));yaw+=Math.max(-.04,Math.min(.04,e))}
  y+=(ground(x,z)-y)*.24;t++;
  actor.move(o.rate&&t%2?0:moved,{x,y,z,yaw});
  if(fps===30){if(t%2===0)picture()}else{picture();if(fps===120)picture()}
  if(t%2===0)trail.push([...nodes.flatMap(n=>{const p=n.getWorldPosition(new T.Vector3());return [p.x,p.y,p.z]})]);
 }
 return {worst,trail};
}
const flat:Ground=()=>0,tilt=(ex:number,ez:number):Ground=>(x,z)=>x*ex+z*ez;
const stairs:Ground=(_,z)=>Math.max(0,Math.min(12,Math.floor(z/.28)))*.172;
const day=(p:number):Leg[]=>[{ticks:70,pace:0,head:0},{ticks:150,pace:p,head:0},{ticks:60,pace:0,head:0},{ticks:90,pace:p,head:2.6},{ticks:80,pace:0,head:1.0},{ticks:60,pace:p,head:-.6},{ticks:70,pace:0,head:-.6}];

if(mode==="film"){
 const out:Record<string,unknown>={};
 cast.forEach((c,i)=>{
  const rows:Record<string,number[][][]>={};
  const grab=(k:string,legs:Leg[],from:number,every:number,n:number,ground:Ground=flat)=>{const f:number[][][]=[];
   walk(i,ground,legs,60,0,0,{each:(t,nodes,a)=>{if(t>=from&&(t-from)%every===0&&f.length<n){const p=a.figure.position,m=new T.Matrix4().makeTranslation(-p.x,k==="slope"?0:-p.y,-p.z);f.push(nodes.map(o=>m.clone().multiply(o.matrixWorld).toArray().map(v=>+v.toFixed(5))))}}});rows[k]=f};
  const {stepLen}=skeletonActor(i);
  const period=Math.max(3,Math.round(2*stepLen*1.05/2.25*60/8));
  grab("walk",[{ticks:240,pace:2.25,head:0}],120,period,8);grab("run",[{ticks:240,pace:4.6,head:0}],120,Math.max(2,Math.round(period*.62)),8);
  grab("stand",[{ticks:120,pace:0,head:0}],64,1,1);
  grab("slope",[{ticks:200,pace:2.25,head:0}],120,period,4,tilt(0,.12));
  grab("start",[{ticks:60,pace:0,head:0},{ticks:24,pace:2.25,head:0},{ticks:60,pace:0,head:0}],58,5,10);
  // habits, a wave and a seat are posed directly
  const pose=(fn:(a:ReturnType<typeof bindActor>)=>void)=>{const {scene,nodes}=skeleton(files[i]),a=bindActor(i,scene);a.reset();for(let k=0;k<30;k++){a.move(0);a.pose(()=>0)}fn(a);a.figure.updateMatrixWorld(true);return nodes.map(o=>o.matrixWorld.toArray().map(v=>+v.toFixed(5)))};
  const L=skeletonActor(i).habitLength;
  rows.habit=[.12,.24,.36,.48,.60,.72,.86].map(u=>pose(a=>{a.habit(u*L);for(let k=0;k<4;k++){a.move(0);a.pose(()=>0)}}));
  rows.wave=[8,16,24,34].map(n=>pose(a=>{a.wave();for(let k=0;k<n;k++){a.move(0);a.pose(()=>0)}}));
  rows.sit=[pose(a=>{a.sit({height:.46});for(let k=0;k<60;k++){a.move(0);a.pose(()=>0)}})];
  out[c.name]={joints:files[i].nodes.map(n=>n.name),rows};
 });
 writeFileSync(process.argv[3],JSON.stringify(out));console.log("poses written");process.exit(0);
}
function skeletonActor(i:number){return bindActor(i,skeleton(files[i]).scene)}

async function main(){
// 1. what the game relies on
let bytes=0;
files.forEach((file,i)=>{
 const g=bad==="joints"&&!i?{...file,nodes:file.nodes.filter(n=>n.name!=="ForeL")}:bad==="draws"&&!i?{...file,nodes:[...file.nodes,...Array(80).fill({name:"Loose part",mesh:0})]}:bad==="triangles"&&!i?{...file,accessors:file.accessors.map(a=>({...a,count:a.count*2}))}:file;
 const names=g.nodes.map(n=>n.name),missing=needed.filter(n=>!names.includes(n));
 say(!missing.length,cast[i].name+" joints","all "+needed.length+" named joints",missing.length?"missing "+missing.join(", "):"all there");
 const draws=g.nodes.filter(n=>n.mesh!==undefined).reduce((n,x)=>n+g.meshes[x.mesh!].primitives.length,0),tris=g.meshes.reduce((n,m)=>n+m.primitives.reduce((k,p)=>k+g.accessors[p.indices].count/3,0),0);
 say(draws<=75,cast[i].name+" draws","75 or fewer (today 75 to 79)",String(draws));say(tris<=26000,cast[i].name+" triangles","26000 or fewer",String(tris));bytes+=raw[i].length+(bad==="bytes"&&!i?new Uint8Array(3e6).length:0);
 const h=skeletonActor(i).height*(bad==="height"&&i===1?1.06:1),was=[1.895,1.725,1.540,1.507][i];say(Math.abs(h-was)<.06,cast[i].name+" height",was+" m within 60 mm",h.toFixed(3)+" m");
});
say(bytes<3e6,"all four files","under 3,000,000 bytes",String(bytes));
// The real loader, the real skin, and a second player that shares paint but not bones
if(files.every(f=>f.skins))for(const [i,c] of cast.entries()){
 const a=await makeActor(i),b=bad==="bones"?a:twin(a),meshes=(o:T.Object3D)=>{const m:T.SkinnedMesh[]=[];o.traverse(x=>{if(x instanceof T.SkinnedMesh)m.push(x)});return m};
 const [m]=meshes(a.figure),[n]=meshes(b.figure);if(bad==="paint"&&!i)(m.material as T.MeshStandardMaterial).map=null;
 const map=(m.material as T.MeshStandardMaterial).map?.image as {width:number;height:number}|undefined;
 say(meshes(a.figure).length===1&&!!map,c.name+" loads","one painted skin",meshes(a.figure).length+" skin, paint "+map?.width+" x "+map?.height);
 say(m.geometry===n.geometry&&m.material===n.material&&m.skeleton.bones[3]!==n.skeleton.bones[3],c.name+" twin","same paint, own bones",String(m.geometry===n.geometry)+", "+String(m.skeleton.bones[3]!==n.skeleton.bones[3]));
 // Bend a long walk through the skin itself: no edge may tear at an elbow or a knee.
 const ix=m.geometry.index!,W=m.geometry.attributes.skinWeight,J=m.geometry.attributes.skinIndex,names=m.skeleton.bones.map(o=>o.name),count=m.geometry.attributes.position.count;
 if(bad==="rigid"&&!i)for(let v=0;v<count;v++){let s=0;for(let k=1;k<4;k++)if(W.getComponent(v,k)>W.getComponent(v,s))s=k;for(let k=0;k<4;k++)W.setComponent(v,k,k===s?1:0)}
 if(bad==="tear"&&!i)for(let v=0;v<count;v+=7)for(let k=0;k<4;k++)if(names[J.getComponent(v,k)]==="ForeL")J.setComponent(v,k,names.indexOf("Chest"))
 const joint=["ForeL","ForeR","ShinL","ShinR","HandL","HandR"],mixed=joint.map(k=>{let q=0;for(let v=0;v<count;v++)for(let s=0;s<4;s++)if(names[J.getComponent(v,s)]===k&&W.getComponent(v,s)>.05&&W.getComponent(v,s)<.95){q++;break}return q});
 say(Math.min(...mixed)>=60,c.name+" elbows, knees and wrists","60 or more shared points at each",mixed.join(", "));
 const P=[...Array(count)].map(()=>new T.Vector3()),rest:number[]=[],near:number[]=[];
 const read=()=>{a.figure.updateMatrixWorld(true);m.skeleton.update();for(let v=0;v<count;v++)m.getVertexPosition(v,P[v])};
 // At rest: every joint unturned, where the file puts it. Metres.
 for(const o of m.skeleton.bones){o.position.fromArray(files[i].nodes.find(n=>n.name===o.name)?.translation??[0,0,0]);o.quaternion.identity();o.scale.set(1,1,1)}
 read();const spot=m.skeleton.bones.map(o=>o.getWorldPosition(new T.Vector3())),top=P.reduce((h,p)=>Math.max(h,p.y),0),low=P.reduce((h,p)=>Math.min(h,p.y),9);
 say(Math.abs(top-a.height)<.01&&Math.abs(low)<.005,c.name+" skin","as tall as it says, soles on the floor",top.toFixed(3)+" m of "+a.height.toFixed(3)+", soles "+mm(low));
 // Every loose part (a button, a brow) must face out, or the game shows its dark inside.
 {const key=new Map<string,number>(),up=P.map((p,v)=>{const k=p.toArray().map(q=>Math.round(q*2e4)).join();if(!key.has(k))key.set(k,v);return key.get(k)!}),root=(v:number)=>{while(up[v]!==v)v=up[v]=up[up[v]];return v};
  for(let t=0;t<ix.count;t+=3){const r=root(ix.getX(t));up[root(ix.getX(t+1))]=r;up[root(ix.getX(t+2))]=root(r)}
  const vol=new Map<number,number>(),mid=new Map<number,T.Vector3>(),u=new T.Vector3(),w=new T.Vector3(),flip=bad==="inside"&&!i?root(ix.getX(ix.count-1)):-1;
  P.forEach((p,v)=>{const r=root(v),c=mid.get(r)??new T.Vector3();mid.set(r,c);c.add(p)});const many=new Map<number,number>();P.forEach((_,v)=>many.set(root(v),(many.get(root(v))??0)+1));mid.forEach((c,r)=>c.divideScalar(many.get(r)!));
  for(let t=0;t<ix.count;t+=3){const a=ix.getX(t),r=root(a),c=mid.get(r)!,q=P[a].clone().sub(c);u.copy(P[ix.getX(t+1)]).sub(P[a]);w.copy(P[ix.getX(t+2)]).sub(P[a]);vol.set(r,(vol.get(r)??0)+q.dot(u.cross(w))*(r===flip?-1:1))}
  const wrong=[...vol].filter(([,v])=>v<0).map(([r])=>mid.get(r)!.toArray().map(v=>v.toFixed(2)).join(" "));
  say(!wrong.length,c.name+" parts face out","none inside out",wrong.length+" of "+vol.size+(wrong.length?" near "+wrong.slice(0,3).join(", "):""));}
 const at=joint.map(k=>spot[names.indexOf(k)]);
 for(let t=0;t<ix.count;t+=3)for(let k=0;k<3;k++){const p=ix.getX(t+k),q=ix.getX(t+(k+1)%3);if(p<q&&at.some(o=>P[p].distanceTo(o)<.12)&&P[p].distanceTo(P[q])>.004){near.push(p,q);rest.push(P[p].distanceTo(P[q]))}}
 let most=0,z=0;a.reset();
 for(let t=0;t<90;t++){z+=4.6/60;a.figure.position.z=z;a.move(4.6/60,{x:0,y:0,z,yaw:0});a.pose(()=>0);if(t>40&&t%4===0){read();for(let e=0;e<rest.length;e++)most=Math.max(most,P[near[2*e]].distanceTo(P[near[2*e+1]])/rest[e])}}
 say(most<3,c.name+" stretch at a run","under 3 times at the joints",most.toFixed(2)+" times");
}
// 2. boots on flat ground, slopes, stairs and Chester's own hill
const places:[string,Ground,number,number,number,number][]=[["flat",flat,2.25,0,0,.006],["flat run",flat,4.6,0,0,.006],["12% up and across",tilt(.05,.12),2.25,0,0,.012],["12% down run",tilt(-.04,-.12),4.6,0,0,.014],
 ["Chester's hill, 5%",(x,z)=>hillHeight(x,-z)??0,2.25,256,590,.014],["its even 15% bank",(x,z)=>hillHeight(x,-z)??0,2.25,429,639,.014]];
for(const [name,ground,pace,x,z,deep] of places){
 let slip={d:0,at:""},st={d:0,at:""},sink={d:0,at:""},gap={d:0,at:""},jump={d:0,at:""};
 cast.forEach((_,i)=>{const {worst:w}=walk(i,ground,day(pace),60,x,z,bad==="slide"?{slip:.02}:bad==="sink"?{sink:.03}:bad==="gap"?{sink:-.03}:bad==="hips"?{jolt:.09}:{});
  if(w.slip>slip.d)slip={d:w.slip,at:w.slipAt};if(w.stance>st.d)st={d:w.stance,at:w.stanceAt};if(w.sink>sink.d)sink={d:w.sink,at:w.sinkAt};if(w.gap>gap.d)gap={d:w.gap,at:w.gapAt};if(w.jump>jump.d)jump={d:w.jump,at:w.jumpAt}});
 say(slip.d<.002,"slide on "+name,"under 2 mm a tick",mm(slip.d)+" "+slip.at);say(st.d<.008,"slide over a whole step on "+name,"under 8 mm",mm(st.d)+" "+st.at);
 say(sink.d<deep,"sink on "+name,"under "+mm(deep),mm(sink.d)+" "+sink.at);say(gap.d<.012,"planted boot off the ground on "+name,"under 12 mm",mm(gap.d)+" "+gap.at);
 say(jump.d<.05,"hips on "+name,"under 50 mm a tick",mm(jump.d)+" "+jump.at);
}
{let sink={d:0,at:""};cast.forEach((_,i)=>{const {worst:w}=walk(i,stairs,[{ticks:30,pace:0,head:0},{ticks:170,pace:1.32,head:0},{ticks:40,pace:0,head:0}],60,0,0,bad==="stairs"?{slip:.02}:{});if(w.slip>sink.d)sink={d:w.slip,at:w.slipAt}});say(sink.d<.002,"slide on stairs","under 2 mm a tick",mm(sink.d)+" "+sink.at)}
// Known limit, not gated: the raw bank at E 88 N -474 climbs from 19% to 110% inside six metres.
{let k=0,at="";cast.forEach((_,i)=>{const {worst:w}=walk(i,(x,z)=>hillHeight(x,-z)??0,day(2.25),60,88,474);if(w.sink>k){k=w.sink;at=w.sinkAt}});log.push("note  sink on the raw 19 to 110% bank | "+mm(k)+" "+at)}
// 3. the same walk at every picture rate
for(const fps of [30,120]){
 let d=0,at="";cast.forEach((c,i)=>{const A=walk(i,flat,day(2.25),60).trail,B=walk(i,flat,day(2.25),fps,0,0,bad==="rate"?{rate:true}:{}).trail;if(process.env.CAST_DEBUG){const w=(q:number[][])=>q.map(r=>r);const f=A.findIndex((r,k)=>r.some((v,n)=>Math.abs(v-B[k][n])>.004));if(f>=0){const r=A[f];const n=r.findIndex((v,n)=>Math.abs(v-B[f][n])>.004);console.log('differ',fps,c.name,'tick',(f+1)*2,files[i].nodes[Math.floor(n/3)].name,'xyz'[n%3],r[n].toFixed(4),B[f][n].toFixed(4))}}A.forEach((r,k)=>r.forEach((v,n)=>{const e=Math.abs(v-B[k][n]);if(e>d){d=e;at=c.name+" "+files[i].nodes[Math.floor(n/3)].name+" tick "+(k+1)*2}}))});
 say(d<.012,fps+" against 60 pictures a second","every joint within 12 mm",mm(d)+" "+at);
}
// 4. reduced motion: ten quiet seconds hold still, a walk still steps
{const G=globalThis as {matchMedia?:unknown};let still=1,step=9,moving=9;
 for(const quiet of [true,false]){
  if(bad!=="calm"&&quiet)G.matchMedia=()=>({matches:true});else delete G.matchMedia;
  cast.forEach((_,i)=>{let first:number[]|undefined,most=0,lift=0;
   walk(i,flat,[{ticks:600,pace:0,head:0}],60,0,0,{each:(t,nodes)=>{if(t<30)return;const p=nodes.flatMap(n=>n.getWorldPosition(new T.Vector3()).toArray());first??=p;p.forEach((v,k)=>most=Math.max(most,Math.abs(v-first![k])))}});
   if(quiet){still=i?Math.max(still,most):most;walk(i,flat,[{ticks:120,pace:2.25,head:0}],60,0,0,{each:(_,__,a)=>{lift=Math.max(lift,a.feet[0].lift)}});step=Math.min(step,lift)}else moving=Math.min(moving,most)});
 }
 delete G.matchMedia;
 say(still<1e-4,"reduced motion, standing","no joint moves 0.1 mm in ten seconds",mm(still));say(step>.02,"reduced motion, walking","boots still lift 20 mm",mm(step));say(moving>.01,"full motion, standing","someone alive: 10 mm or more each",mm(moving));}
console.log(log.join("\n"));console.log(red?red+" red":"all green");
process.exit(red?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
