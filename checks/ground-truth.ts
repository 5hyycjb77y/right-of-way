import * as T from "three";
import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import * as inlet from "../station9/inlet";
const {road,chesterRoad,hillHeight,inside,sea}=inlet;

// What you see is what holds you up. Mount the real scene, drop a ray at each contact,
// and compare the top drawn surface with the height the wheels, shoes and chair use.
// Rerun after any change to the ground:  ./rc.sh <you> ground-truth
// Prove it can fail:                     ./rc.sh <you> ground-truth --plant=mesh|support|water|belly|lean
// Add a place here. line: metres of centreline, half: driveable half width. box: west, south, east, north.
type Place={name:string;line?:readonly (readonly number[])[];half?:number;box?:readonly number[]};
const PLACES:Place[]=[
 {name:"station yard",box:[60,5,140,15]},
 {name:"south road",line:road.slice(0,5),half:3.3},
 {name:"coast road",line:road.slice(4),half:6},
 {name:"amber turn",line:[[500,-420],[500,-448],...chesterRoad.slice(0,18)],half:3.6},
 {name:"hill road",line:chesterRoad.slice(15),half:3.6},
 {name:"shoulders",line:chesterRoad.slice(15),half:5},
 {name:"lot and driveway",box:[106,-627,174,-545]},
 {name:"quay",box:[466.4,-548.6,533.6,-470]},
 {name:"junction, drawn and held",box:[466.4,-478,506,-446]},
 {name:"mesh row by the ferry slip",box:[60.3,-551,464.7,-547]},
 {name:"mesh rows south of the lot",box:[60.3,-631,464.7,-625]},
 {name:"far landing",box:[466.4,-800,533.6,-771]},
 {name:"open hill",box:[60.3,-699.7,464.7,-430.3]},
];
// The walking path, where that work is merged in. Its module exports path and half.
try{const walk=require("../station9/chester-path");PLACES.push({name:"walking path",line:walk.path,half:walk.half})}catch{}
const arg=(k:string)=>process.argv.find(a=>a.startsWith("--"+k+"="))?.split("=")[1];
const plant=arg("plant");
const NOTICE=.020; // metres under a wheel or shoe that a player would see

// Node stand-ins for the page. Pictures are blank. Every triangle is the game's own.
const canvas=require("@napi-rs/canvas");
class Img{
 width=8;height=8;naturalWidth=8;naturalHeight=8;complete=true;private on:Function[]=[];
 addEventListener(k:string,f:Function){if(k==="load")this.on.push(f)}
 removeEventListener(){}
 set src(_:string){queueMicrotask(()=>this.on.splice(0).forEach(f=>f.call(this)))}
 async decode(){const b=(await import("../station9/floor-ao.json")).default as any;this.naturalWidth=b.width;this.naturalHeight=b.height}
}
const make=(k:string)=>{
 if(k==="img")return new Img();
 const c=canvas.createCanvas(8,8),get=c.getContext.bind(c);
 c.getContext=(...a:unknown[])=>{const g=get(...a);if(g){const draw=g.drawImage.bind(g);g.drawImage=(o:unknown,...r:unknown[])=>{if(!(o instanceof Img))draw(o,...r)}}return g};
 c.style={};return c;
};
Object.assign(globalThis,{Image:Img,self:globalThis,matchMedia:()=>({matches:false,addEventListener(){}}),innerWidth:1280,innerHeight:800,
 document:{createElement:make,createElementNS:(_:string,k:string)=>make(k),getElementById:()=>null,querySelector:()=>null,body:{append(){}}}});

// All upward triangles in the trip's footprint, hashed on a 4 m plan grid.
const W=-60,E=680,S=-760,N=140,cell=4,cols=Math.ceil((E-W)/cell);
type Tri=[ax:number,ay:number,az:number,bx:number,by:number,bz:number,cx:number,cy:number,cz:number,label:number];
export class Surface{
 tris:Tri[]=[];cells=new Map<number,number[]>();big:number[]=[];labels:string[]=[];
 private label(s:string){let i=this.labels.indexOf(s);if(i<0)i=this.labels.push(s)-1;return i}
 add(a:T.Vector3,b:T.Vector3,c:T.Vector3,label:string){
  const ax=a.x,ay=-a.z,bx=b.x,by=-b.z,cx=c.x,cy=-c.z;
  if(Math.abs((bx-ax)*(cy-ay)-(by-ay)*(cx-ax))<1e-9)return;
  const l=Math.min(ax,bx,cx),r=Math.max(ax,bx,cx),t=Math.max(ay,by,cy),s=Math.min(ay,by,cy);
  if(r<W||l>E||t<S||s>N)return;
  const i=this.tris.push([ax,ay,a.y,bx,by,b.y,cx,cy,c.y,this.label(label)])-1;
  const x0=Math.floor((Math.max(W,l)-W)/cell),x1=Math.floor((Math.min(E,r)-W)/cell),y0=Math.floor((Math.max(S,s)-S)/cell),y1=Math.floor((Math.min(N,t)-S)/cell);
  if((x1-x0+1)*(y1-y0+1)>400){this.big.push(i);return}
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const k=y*cols+x;let v=this.cells.get(k);if(!v)this.cells.set(k,v=[]);v.push(i)}
 }
 /** Every surface on the vertical line, highest first. */
 ray(x:number,n:number){
  const out:{z:number;what:string}[]=[],k=Math.floor((n-S)/cell)*cols+Math.floor((x-W)/cell);
  const test=(i:number)=>{
   const [ax,ay,az,bx,by,bz,cx,cy,cz,l]=this.tris[i],d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
   const u=((by-cy)*(x-cx)+(cx-bx)*(n-cy))/d,v=((cy-ay)*(x-cx)+(ax-cx)*(n-cy))/d,w=1-u-v;
   if(u>=-1e-7&&v>=-1e-7&&w>=-1e-7)out.push({z:u*az+v*bz+w*cz,what:this.labels[l]});
  };
  for(const i of this.big)test(i);for(const i of this.cells.get(k)??[])test(i);
  return out.sort((a,b)=>b.z-a.z);
 }
}
// The coast road shares one mesh with the hill. Its three flat colours tell it apart.
const paints:[number,string][]=[[0x898a80,"coast road shoulder"],[0x414c51,"coast road asphalt"],[0xfff1c9,"coast road edge line"]];
function bake(scene:T.Object3D,skip:(o:T.Object3D)=>boolean){
 const out=new Surface(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),m=new T.Matrix4(),col=new T.Color();
 scene.updateMatrixWorld(true);
 const walk=(o:T.Object3D)=>{
  if(skip(o)||!o.visible)return;
  if(o instanceof T.Mesh){
   const p=o.geometry.getAttribute("position"),ix=o.geometry.index,count=ix?ix.count:p.count;
   const land=o.parent?.name==="Chester Inlet"&&o.geometry.hasAttribute("color")&&!(o instanceof T.InstancedMesh)&&count>9000;
   const inst=o instanceof T.InstancedMesh?o.count:1;
   for(let j=0;j<inst;j++){
    m.copy(o.matrixWorld);let what=o.name||o.parent?.name||o.geometry.type;
    if(o instanceof T.InstancedMesh){const q=new T.Matrix4();o.getMatrixAt(j,q);m.multiply(q);
     if(o.instanceColor){o.getColorAt(j,col);what=(o.parent?.name||"XL")+" "+o.geometry.type.replace("Geometry","")+" #"+col.getHexString()}}
    for(let i=0;i<count;i+=3){
     const [u,v,w]=[0,1,2].map(k=>ix?ix.getX(i+k):i+k);
     a.fromBufferAttribute(p,u);b.fromBufferAttribute(p,v);c.fromBufferAttribute(p,w);
     let name=what;
     if(land){name="terrain mesh";const rgb=o.geometry.getAttribute("color");for(const [h,s] of paints){col.set(h);if([u,v,w].every(i=>Math.abs(rgb.getX(i)-col.r)+Math.abs(rgb.getY(i)-col.g)+Math.abs(rgb.getZ(i)-col.b)<1e-5))name=s}}
     out.add(a.applyMatrix4(m),b.applyMatrix4(m),c.applyMatrix4(m),name);
    }
   }
  }
  for(const k of o.children)walk(k);
 };
 walk(scene);return out;
}

type Row={gap:number;x:number;n:number;z:number;what:string;note?:string};
/** Keeps the worst sink and the worst float for a key, and counts how many samples passed the notice line. */
class Tally{
 rows=new Map<string,{n:number;bad:number;sink?:Row;float?:Row}>();
 put(key:string,r:Row){
  let t=this.rows.get(key);if(!t)this.rows.set(key,t={n:0,bad:0});
  t.n++;if(Math.abs(r.gap)>=NOTICE)t.bad++;
  if(!t.sink||r.gap>t.sink.gap)t.sink=r;if(!t.float||r.gap<t.float.gap)t.float=r;
 }
 print(title:string){
  console.log("\n"+title+"\n"+["place","samples",">=20mm","worst mm","east","north","height","surface seen"].join(" | "));
  for(const [k,t] of this.rows)for(const r of [t.sink!,t.float!]){
   if(r===t.float&&r.gap>-.001)continue;
   console.log([k,t.n,t.bad,(r.gap*1000).toFixed(1)+(r.gap>0?" sinks":" floats"),r.x.toFixed(3),r.n.toFixed(3),r.z.toFixed(3),r.what+(r.note?" ("+r.note+")":"")].join(" | "));
  }
 }
}
const mm=(v:number)=>(v*1000).toFixed(1);
/** Points across a place: an even grid, then the awkward ones just either side of every 2 m mesh line. */
function*samples(p:Place,step=.3):Generator<[number,number]>{
 if(p.box){
  const [l,b,r,t]=p.box;
  const xs:number[]=[],ns:number[]=[];
  for(let x=l;x<=r;x+=step)xs.push(x);for(let n=b;n<=t;n+=step)ns.push(n);
  for(const x of xs)for(const n of ns)yield [x,n];
  const e=.001;
  for(let x=2*Math.ceil(l/2);x<=r;x+=2)for(let n=b;n<=t;n+=step*2)for(const d of [-e,e])yield [x+d,n];
  for(let n=2*Math.ceil(b/2);n<=t;n+=2)for(let x=l;x<=r;x+=step*2)for(const d of [-e,e])yield [x,n+d];
  for(const x of [l,r])for(const n of ns)yield [x,n];
  return;
 }
 for(const {x,n,h} of along(p.line!,step))for(let l=-p.half!;l<=p.half!+1e-9;l+=p.half!/12)yield [x-l*Math.sin(h),n+l*Math.cos(h)];
}
/** Stations down a centreline with its heading. */
function along(line:readonly (readonly number[])[],step:number){
 const out:{x:number;n:number;h:number}[]=[];
 for(let i=1;i<line.length;i++){
  const [a,b]=line[i-1],[c,d]=line[i],len=Math.hypot(c-a,d-b);if(!len)continue;
  const h=Math.atan2(d-b,c-a);
  // Start a little in, so no sample lands exactly on a shared edge.
  for(let t=.013;t<len;t+=step)out.push({x:a+(c-a)*t/len,n:b+(d-b)*t/len,h});
 }
 return out;
}
async function main(){
 const S9=await import("../station9/site"),{site,pose,ground}=S9;
 const {eastHeight}=await import("../station9/east-grade"),{bowlHeight}=await import("../station9/bowl");
 const {floorAt,footing}=await import("../station9/footing"),{mount}=await import("../station9/world");
 const {wheelContacts}=await import("../station9/tracks"),{support}=await import("../station9/support");
 const {freeChoices,isYardRig,freeNames}=await import("../machines/free-fleet"),{practice,createUnit}=await import("../machines/free");
 const rigs=freeChoices.map(c=>c.type);
 const faults:string[]=[],fault=(s:string)=>{faults.push(s);console.log("FAULT "+s)};
 /** Exactly what site.ts hands the wheels. */
 const wheel:(x:number,n:number)=>number|null=(S9 as any).surfaceAt??((x:number,y:number)=>inside(x,y,0)?bowlHeight(x,y)??eastHeight(x,y)??ground.heightM(x,y)??hillHeight(x,y):null);
 // The fourth argument opens the far landing where that work is merged in.
 const world=(site as any)(true,false,undefined,true) as ReturnType<typeof site>,scene=new T.Scene();
 await mount(scene,world.surface);
 const water=scene.getObjectByName("Chester water")!,ship=scene.getObjectByName("Klitsa")!;
 assert.ok(water&&ship);
 if(plant==="mesh"){
  // Raise one drawn vertex on the hill road by 60 mm.
  scene.getObjectByName("Chester Inlet")!.traverse(o=>{
   if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||o.geometry.getAttribute("position").count<9000)return;
   const p=o.geometry.getAttribute("position");let best=0,d=9;
   for(let i=0;i<p.count;i++){const q=Math.hypot(p.getX(i)-chesterRoad[60][0],p.getZ(i)+chesterRoad[60][1]);if(q<d){d=q;best=i}}
   p.setY(best,p.getY(best)+.06);
  });
 }
 const drawn=bake(scene,o=>o===water||o===ship);
 console.log("scene triangles in the trip's footprint",drawn.tris.length);
 // The quick ray above must agree with three.js itself.
 {
  const caster=new T.Raycaster(),down=new T.Vector3(0,-1,0),list:T.Object3D[]=[];
  scene.traverse(o=>{if(o instanceof T.Mesh&&o!==water&&!within(o,ship)){const m=o.material as T.Material|T.Material[];for(const k of Array.isArray(m)?m:[m])k.side=T.DoubleSide;list.push(o)}});
  let worst=0,k=0;
  for(const [x,n] of [[73.1,10.2],[145.7,-50.3],[250.3,-91.1],[380.7,-262.1],[500.7,-441.3],[468.3,-462.2],[300.7,-516.9],[133.1,-549.4],[140.3,-590.7],[497.9,-530.3]]){
   caster.set(new T.Vector3(x,60,-n),down);const a=caster.intersectObjects(list,false)[0],b=drawn.ray(x,n)[0];
   worst=Math.max(worst,Math.abs(a.point.y-b.z));k++;
  }
  console.log("three.js raycaster against the quick ray, "+k+" places, worst mm",mm(worst));assert.ok(worst<.0005,"ray disagreement "+worst);
 }
 /** Top of the ground at a point. Standing things (over 150 mm proud) are reported apart. */
 function seen(x:number,n:number,z:number){
  let top:{z:number;what:string}|undefined,object:{z:number;what:string}|undefined;
  for(const h of drawn.ray(x,n)){
   const landish=/terrain|coast road|North Road/.test(h.what);
   if(!landish&&h.z>z+.15){if(h.z<z+6)object=h;continue}
   top=h;break;
  }
  return {top,object};
 }
 const only=arg("only")?.split(",");const want=(k:string)=>!only||only.includes(k);
 // 1. Bare surface against bare support.
 const wheels=new Tally(),shoes=new Tally(),through=new Map<string,{n:number;at:string}>();
 const paint=(s:string)=>/1fcbff|edge line|fff4d8|d6cdae|ffffff|ffd258|ffde8c|68ecc1/.test(s);
 // Nobody stands inside a building or a rail.
 const walls=world.obstacles.flatMap(o=>o.kind==="box"&&o.z[0]<1000&&!o.rotDeg?[[o.x[0]/1000,o.y[0]/1000,o.x[1]/1000,o.y[1]/1000]]:[]).filter(([l,b,r,t])=>r>W&&l<E&&t>S&&b<N);
 const walled=(x:number,n:number)=>walls.some(([l,b,r,t])=>x>l-.1&&x<r+.1&&n>b-.1&&n<t+.1);
 if(want("surface"))for(const p of PLACES)for(const [x,n] of samples(p,p.name==="open hill"?.7:.3)){
  let z=wheel(x,n);if(z===null||walled(x,n))continue;
  if(plant==="support"&&Math.hypot(x-chesterRoad[60][0],n-chesterRoad[60][1])<1)z+=.03;
  const {top,object}=seen(x,n,z);
  if(!top){fault("nothing drawn under "+x.toFixed(2)+", "+n.toFixed(2));continue}
  const kind=paint(top.what)?" / paint":"";
  wheels.put(p.name+kind,{gap:top.z-z,x,n,z,what:top.what});
  const f=floorAt(x,n);
  if(f!==null)shoes.put(p.name+kind,{gap:top.z-f,x,n,z:f,what:top.what});
  if(object){const k=p.name+": "+object.what,v=through.get(k);if(v)v.n++;else through.set(k,{n:1,at:x.toFixed(2)+", "+n.toFixed(2)+" top "+(object.z-z).toFixed(2)+" m"})}
 }
 wheels.print("1a. Drawn surface minus wheel support");
 shoes.print("1b. Drawn surface minus shoe and chair support");
 console.log("\nStanding things drawn over drivable ground (no gap test):");for(const [k,v] of through)console.log(" ",k,v.n,"first",v.at);
 for(const [name,t] of [["wheel",wheels],["shoe",shoes]] as const)for(const [k,v] of t.rows)if(v.bad){const r=Math.abs(v.sink!.gap)>Math.abs(v.float!.gap)?v.sink!:v.float!;fault(name+" "+k+" "+mm(r.gap)+" mm at "+r.x.toFixed(3)+", "+r.n.toFixed(3))}
 const cached=new Map(rigs.map(t=>[t,createUnit(t,0)]));
 const place=(t:typeof rigs[number],x:number,n:number,h:number)=>{const u=cached.get(t)!;Object.assign(u.c.pose,{x:x*1000,y:n*1000,h:h*180/Math.PI});return pose(u)};
 /** A point on the solved body plane, in the frame response.ts draws. */
 // Read the drawing's own line, so a change there shows up here.
 const line=readFileSync("render/response.ts","utf8").match(/group\.rotation\.set\((-?)p\.roll,p\.h,p\.pitch,"YZX"\)/);
 assert.ok(line,"response.ts no longer sets the truck's rotation the way this check copies");
 const lean=(line[1]?-1:1)*(plant==="lean"?-1:1);
 if(lean<0)fault("trucks are drawn leaning the wrong way: left tyres go down where the ground goes up");
 const lowered=readFileSync("render/response.ts","utf8").includes("p.z-xl.tyreLift(");
 const onBody=(p:ReturnType<typeof pose>,f:number,l:number,up=0)=>{
  const v=new T.Vector3(f,up,-l).applyEuler(new T.Euler(lean*p.roll,p.h,p.pitch,"YZX"));return {x:p.x+v.x,n:p.y-v.z,z:p.z+v.y};
 };
 (Uint8Array as any).fromBase64??=(s:string)=>new Uint8Array(Buffer.from(s,"base64"));
 const {drawnRig}=await import("./ground-truth-rigs");
 /** How far response.ts lowers a drawn truck so its tyres sit on its contact points. */
 const sits=(t:typeof rigs[number]):number=>lowered?(S9 as any).tyreLift(t):0;
 /** Height of the drawn tyre bottoms above the solved plane, and so above the contact points. */
 const tyreUp=new Map(rigs.map(t=>[t,drawnRig(t).tyre-sits(t)]));
 // 2. Rigid trucks. The body is one plane through its tyres, so twisted ground shows as a gap even when the support is right.
 if(want("rigid")){
  const rigid=new Tally(),each=new Map<string,Row>();
  for(const p of PLACES)if(p.line&&p.name!=="walking path")for(const s of along(p.line,1))for(const turn of [0,Math.PI])for(const t of rigs)for(const l of [-1.7,0,1.7]){
   const x=s.x-l*Math.sin(s.h),n=s.n+l*Math.cos(s.h),q=place(t,x,n,s.h+turn);
   if(!q.supported)continue;
   for(const [f,w] of wheelContacts(t)){
    const c=onBody(q,f,w,tyreUp.get(t)),{top}=seen(c.x,c.n,c.z);if(!top||paint(top.what)||Math.abs(top.z-c.z)>1)continue;
    const r={gap:top.z-c.z,x:c.x,n:c.n,z:c.z,what:top.what,note:t+(turn?" down":" up")};
    rigid.put(p.name+(t==="flatbed"?" / flatbed":" / other rigs"),r);const old=each.get(t);if(!old||Math.abs(r.gap)>Math.abs(old.gap))each.set(t,r);
   }
  }
  for(const [k,v] of rigid.rows)if(k.endsWith("/ flatbed")&&k!=="shoulders / flatbed"&&v.bad){const r=Math.abs(v.sink!.gap)>Math.abs(v.float!.gap)?v.sink!:v.float!;fault("drawn flatbed tyre, "+k+" "+mm(r.gap)+" mm at "+r.x.toFixed(2)+", "+r.n.toFixed(2)+", "+v.bad+" of "+v.n+" samples")}
  rigid.print("2. Drawn surface minus tyre bottom on the drawn (rigid) truck, both ways, three lanes");
  for(const [t,r] of each)console.log("  "+freeNames[t as typeof rigs[number]]+" worst "+mm(r.gap)+" mm at "+r.x.toFixed(2)+", "+r.n.toFixed(2)+" "+r.what);
 }
 // 2b. The recorded drive, tick by tick.
 if(want("tape")){
  const dir=arg("tapes")??["../../inputs","../../trip/out"].find(d=>existsSync(d+"/up.json"));
  if(!dir)console.log("\n2b. No tapes found. Not tested.");
  else{
   const g=S9.spawn(practice(["flatbed","pumper"],site(true))),u=g.units[0],drive=new Tally();
   for(const key of ["up","down"]){
    for(const [n,throttle,steer] of JSON.parse(readFileSync(dir+"/"+key+".json","utf8")))for(let i=0;i<n;i++){
     g.step([{throttle,steer},{}]);if(g.match.tick%5)continue;
     const q=pose(u);
     for(const [f,w] of wheelContacts("flatbed")){
      const c=onBody(q,f,w,tyreUp.get("flatbed")),{top}=seen(c.x,c.n,c.z);if(!top||paint(top.what)||Math.abs(top.z-c.z)>1)continue;
      const place=c.n>-245?"south road":c.n>-430?"coast road":c.x>470?"amber turn":c.n< -551&&c.x<172?"lot":"hill road";
      drive.put("tape "+key+", "+place,{gap:top.z-c.z,x:c.x,n:c.n,z:c.z,what:top.what,note:"tick "+g.match.tick});
     }
    }
    const e=pose(u);console.log((key==="up"?"\n":"")+"tape "+key+" ends "+e.x.toFixed(2)+", "+e.y.toFixed(2)+" tick "+g.match.tick);
   }
   drive.print("2b. The recorded flatbed drive: drawn surface minus tyre bottom");
  }
 }
 // 3. Turning circle against the bends.
 if(want("turn")){
  const bends:[string,readonly (readonly number[])[]][]=[["coast road curve",road.slice(4)],["junction, coast road to hill road",chesterRoad.slice(0,16)],["hill road",chesterRoad.slice(13,-15)],["bend into the lot",chesterRoad.slice(-18)]];
  console.log("\n3a. Tightest bend in each centreline (circle through points 4 m either side)");
  for(const [name,line] of bends){
   const pts=along(line,.5);let best={r:Infinity,x:0,n:0};
   for(let i=8;i+8<pts.length;i++){const a=pts[i-8],b=pts[i],c=pts[i+8],A=Math.hypot(b.x-c.x,b.n-c.n),B=Math.hypot(a.x-c.x,a.n-c.n),C=Math.hypot(a.x-b.x,a.n-b.n),k=Math.abs((b.x-a.x)*(c.n-a.n)-(b.n-a.n)*(c.x-a.x));if(k>1e-6&&A*B*C/(2*k)<best.r)best={r:A*B*C/(2*k),x:b.x,n:b.n}}
   console.log("  "+name+" "+best.r.toFixed(1)+" m at "+best.x.toFixed(1)+", "+best.n.toFixed(1));
  }
  console.log("3b. Driven full lock at a crawl. Radii in metres: middle of rear axle, inner body side, outer front corner, and the width swept");
  for(const t of rigs){
   const g=practice([t,"pumper"],{base:world.base,obstacles:[]} as any),u=g.units[0];
   Object.assign(u.c.pose,{x:250000,y:-340000,h:0});Object.assign(g.units[1].c.pose,{x:-300000,y:300000,h:0});
   for(let i=0;i<90;i++)g.step([{steer:1,throttle:.12},{}]);
   const a={...u.c.pose};let h=0,last=a.h,far=a;
   for(let i=0;i<30000&&h<180;i++){g.step([{steer:1,throttle:.12},{}]);h+=(u.c.pose.h-last+540)%360-180;last=u.c.pose.h;far={...u.c.pose}}
   const R=Math.hypot(far.x-a.x,far.y-a.y)/2000,ls=u.c.def.layers;
   const out=Math.max(...ls.map(l=>Math.hypot(Math.max(Math.abs(l.x[0]),l.x[1])/1000,R+Math.max(-l.y[0],l.y[1])/1000))),inn=R-Math.max(...ls.filter(l=>l.x[0]<=0&&l.x[1]>=0).map(l=>Math.max(-l.y[0],l.y[1])/1000));
   console.log("  "+freeNames[t]+" | "+[R,inn,out,out-inn].map(v=>v.toFixed(2)).join(" | ")+(R>14?"  WIDER THAN THE 14 m JUNCTION":""));
   if(h<180)fault(t+" never finished its circle");
  }
 }
 // 4. Bellies at the grade breaks. Every drawn vertex under 700 mm on the yard rigs, declared boxes on the response rigs.
 if(want("belly")){
  console.log("\n4. Lowest gap under each truck's drawn body, not its wheels (mm). Both ways, three lanes, every metre\nrig | resting gap | least gap | east | north | way | part of the body (forward, left) | place");
  for(const t of rigs){
   const under=new Map<string,[number,number,number]>(),{tyre,body}=drawnRig(t),sunk=sits(t);
   for(const [f,l,z] of body){const k=Math.round(f*4)+","+Math.round(l*3),v=under.get(k);if(!v||z<v[2])under.set(k,[f,l,z-sunk])}
   const pts=[...under.values()],rest=Math.min(...pts.map(v=>v[2]));
   if(plant==="belly")for(const v of pts)v[2]-=.25;
   let worst={gap:Infinity,x:0,n:0,way:"",f:0,l:0,place:""},hits=0;
   for(const p of PLACES)if(p.line&&!/shoulders|walking/.test(p.name))for(const s of along(p.line,1))for(const turn of [0,Math.PI])for(const l of [-1.7,0,1.7]){
    const q=place(t,s.x-l*Math.sin(s.h),s.n+l*Math.cos(s.h),s.h+turn);if(!q.supported)continue;let low=Infinity;
    for(const [f,w,z] of pts){const c=onBody(q,f,w,z),g=wheel(c.x,c.n);if(g===null)continue;const gap=c.z-g;low=Math.min(low,gap);if(gap<worst.gap)worst={gap,x:c.x,n:c.n,way:turn?"down":"up",f,l:w,place:p.name}}
    if(low<0)hits++;
   }
   console.log([freeNames[t],mm(rest),mm(worst.gap),worst.x.toFixed(2),worst.n.toFixed(2),worst.way,worst.f.toFixed(2)+", "+worst.l.toFixed(2),worst.place].join(" | ")+" | tyre bottoms drawn at "+mm(tyre-sunk)+(hits?" | poses touching "+hits:""));
   if(Math.abs(tyre-sunk)>=NOTICE)fault(t+" tyres are drawn "+mm(tyre-sunk)+" mm above their own contact points");
   if(worst.gap<0)fault(t+" belly touches by "+mm(-worst.gap)+" mm at "+worst.x.toFixed(2)+", "+worst.n.toFixed(2)+" going "+worst.way);
  }
 }
 // 5. The sea and the open bank.
 if(want("sea")){
  let held=0,dry=0,low={z:9,x:0,n:0},wet=0;
  const seaTop=plant==="water"?-4:sea;
  for(let x=-700;x<=700;x+=1)for(let n=-820;n<=-429;n+=1)for(const h of [wheel(x,n),floorAt(x,n)]){
   if(h===null)continue;held++;if(h<low.z)low={z:h,x,n};
   if(h<=seaTop)wet++;else dry++;
  }
  console.log("\n5a. Land and sea on a 1 m grid. Held up "+held+", at or under the sea "+wet+", lowest support "+low.z.toFixed(3)+" at "+low.x+", "+low.n+" (sea "+seaTop+")");
  if(wet)fault("the sea holds something up at "+wet+" points, lowest "+low.z.toFixed(3)+" at "+low.x+", "+low.n);
  // Walk away from the road in every direction at a run until something stops you.
  let lowest={z:99,x:0,n:0},steep={g:0,x:0,n:0},count=0,trapped=0;
  for(let i=0;i<chesterRoad.length;i+=6)for(let k=0;k<16;k++){
   const [x,n]=chesterRoad[i],a=k*Math.PI/8;let at={x,y:n,z:floorAt(x,n)??NaN};if(!Number.isFinite(at.z))continue;
   for(let j=0;j<6000;j++){
    const p={x:at.x+Math.cos(a)*4.6/60,y:at.y+Math.sin(a)*4.6/60},z=footing(p,at);if(z===null)break;
    const g=Math.abs(z-at.z)*60/4.6;if(g>steep.g)steep={g,x:p.x,n:p.y};at={...p,z};
   }
   count++;if(at.z<lowest.z)lowest={z:at.z,x:at.x,n:at.y};
   if(![0,1,2,3,4,5,6,7].some(d=>footing({x:at.x+Math.cos(d*Math.PI/4)*.077,y:at.y+Math.sin(d*Math.PI/4)*.077},at)!==null)){trapped++;console.log("  trapped on foot at",at)}
  }
  console.log("5b. "+count+" straight runs off the hill road on foot. Lowest reached "+lowest.z.toFixed(3)+" at "+lowest.x.toFixed(2)+", "+lowest.n.toFixed(2)+". Steepest ground walked "+(steep.g*100).toFixed(0)+"% at "+steep.x.toFixed(2)+", "+steep.n.toFixed(2)+". Trapped "+trapped);
  if(lowest.z<=seaTop)fault("a walker went under the sea");if(trapped)fault("walkers trapped "+trapped);
 }
 // 6. Leave the road on purpose, flat out, then try to come back.
 if(want("leave")){
  let runs=0,stuck=0,unsupported=0,low={z:99,x:0,n:0},pitch={v:0,x:0,n:0,t:""},roll={v:0,x:0,n:0,t:""},ends=new Map<string,number>(),tree=0;
  const starts=chesterRoad.map(([x,n],i)=>{const q=chesterRoad[Math.min(i+1,chesterRoad.length-1)],r=chesterRoad[Math.max(0,i-1)];return {x,n,h:Math.atan2(q[1]-r[1],q[0]-r[0])}}).filter((_,i)=>i%14===4);
  for(const t of ["flatbed","pumper"] as const)for(const s of starts)for(const side of [-1,1]){
   const g=practice([t,"ambulance"],site(true)),u=g.units[0];
   Object.assign(u.c.pose,{x:s.x*1000,y:s.n*1000,h:(s.h+side*1.2)*180/Math.PI});Object.assign(g.units[1].c.pose,{x:87500,y:18000,h:90});
   let still=0;
   for(let i=0;i<1500&&still<40;i++){
    g.step([{throttle:1,steer:i%240<40?side*.4:0},{}]);const p=pose(u);still=u.c.v?0:still+1;
    if(!p.supported){unsupported++;if(unsupported<4)console.log("  unsupported",t,g.match.tick,p.x.toFixed(2),p.y.toFixed(2))}
    for(const [f,l] of wheelContacts(t)){const c=onBody(p,f,l),z=wheel(c.x,c.n);if(z!==null&&z<low.z)low={z,x:c.x,n:c.n}}
    if(Math.abs(p.pitch)>pitch.v)pitch={v:Math.abs(p.pitch),x:p.x,n:p.y,t};if(Math.abs(p.roll)>roll.v)roll={v:Math.abs(p.roll),x:p.x,n:p.y,t};
    if(seen(p.x,p.y,p.z).object?.what.includes("Cone"))tree++;
   }
   if(Math.hypot(u.c.pose.x/1000-s.x,u.c.pose.y/1000-s.n)<.5)continue; // started against a wall
   const why=still?(u.notice||"stopped"):"still rolling after 25 s";ends.set(why,(ends.get(why)??0)+1);runs++;
   const a={...u.c.pose};for(let i=0;i<240;i++)g.step([{throttle:-1},{}]);
   if(still&&Math.hypot(u.c.pose.x-a.x,u.c.pose.y-a.y)<500){stuck++;console.log("  cannot reverse out:",t,(a.x/1000).toFixed(2),(a.y/1000).toFixed(2),"heading",a.h.toFixed(1),u.notice)}
  }
  console.log("\n6. "+runs+" trucks driven off the hill road at full throttle. Unsupported ticks "+unsupported+". Cannot reverse out "+stuck);
  console.log("  lowest tyre "+low.z.toFixed(3)+" at "+low.x.toFixed(2)+", "+low.n.toFixed(2)+" (sea "+sea+"). Steepest pitch "+(pitch.v*180/Math.PI).toFixed(1)+" deg "+pitch.t+" at "+pitch.x.toFixed(1)+", "+pitch.n.toFixed(1)+". Steepest roll "+(roll.v*180/Math.PI).toFixed(1)+" deg "+roll.t+" at "+roll.x.toFixed(1)+", "+roll.n.toFixed(1)+". Ticks inside a drawn tree "+tree);
  for(const [k,v] of ends)console.log("  ended: "+k+" x"+v);
  if(low.z<=sea)fault("a truck's tyre went under the sea");if(stuck)fault(stuck+" trucks could not reverse out");if(unsupported)fault("trucks unsupported off road");
 }
 // 7. The ferry's seams. Drive on, sail, return, reverse off. Compare each tyre with the drawn steel beneath it.
 if(want("ferry")){
  const berth=world.surface,g=practice(["flatbed","pumper"],world),u=g.units[0],seams=new Tally();
  Object.assign(u.c.pose,{x:500000,y:-528000,h:-90});Object.assign(g.units[1].c.pose,{x:87500,y:18000,h:90});
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),steel:{from:T.Mesh;thin:T.Mesh}[]=[];
  // Only the ship's flat faces near the lane can carry a tyre. Keep those triangles and follow the ship's own matrices.
  scene.userData.klitsaDraw();ship.updateMatrixWorld(true);
  ship.traverse(o=>{
   if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||((o.material as T.Material).transparent&&!(o.material as T.Material).polygonOffset))return;
   const p=o.geometry.getAttribute("position"),ix=o.geometry.index,count=ix?ix.count:p.count,keep:number[]=[],q=[new T.Vector3(),new T.Vector3(),new T.Vector3()],nrm=new T.Vector3();
   for(let i=0;i<count;i+=3){
    const id=[0,1,2].map(k=>ix?ix.getX(i+k):i+k);q.forEach((v,k)=>v.fromBufferAttribute(p,id[k]).applyMatrix4(o.matrixWorld));
    nrm.crossVectors(q[1].clone().sub(q[0]),q[2].clone().sub(q[0])).normalize();
    if(Math.abs(nrm.y)<.3||Math.min(...q.map(v=>v.x))>505||Math.max(...q.map(v=>v.x))<495||Math.min(...q.map(v=>v.y))>0)continue;
    keep.push(...id);
   }
   if(!keep.length)return;
   const g=new T.BufferGeometry();g.setAttribute("position",p);g.setIndex(keep);
   const thin=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));thin.matrixAutoUpdate=false;thin.name=(o.material as T.Material).name||o.name||"Klitsa";steel.push({from:o,thin});
  });
  console.log("\nferry triangles that can carry a tyre "+steel.reduce((v,s)=>v+s.thin.geometry.index!.count/3,0));
  const step=(throttle=0,steer=0)=>g.step([{throttle,steer},{}]);
  let prev:number|undefined,jump={v:0,tick:0,n:0},look=0;
  const watch=(way:string)=>{
   const p=pose(u),q=p.z;if(prev!==undefined&&Math.abs(q-prev)>jump.v&&!berth.trip)jump={v:Math.abs(q-prev),tick:g.match.tick,n:p.y};prev=q;
   if(look++%4)return;
   scene.userData.klitsaDraw();ship.updateMatrixWorld(true);
   const shown=(o:T.Object3D|null)=>{for(;o;o=o.parent)if(!o.visible)return false;return true};
   for(const {from,thin} of steel){thin.matrixWorld.copy(from.matrixWorld);thin.visible=shown(from)}
   const list=steel.filter(s=>s.thin.visible).map(s=>s.thin);
   for(const [f,l] of wheelContacts("flatbed")){
    const c=onBody(p,f,l,tyreUp.get("flatbed"));ray.set(new T.Vector3(c.x,c.z+.3,-c.n),down);ray.far=1.5;
    const hit=ray.intersectObjects(list,false)[0];
    const still=drawn.ray(c.x,c.n).find(h=>h.z<c.z+.3&&!paint(h.what));
    const top=Math.max(hit?.point.y??-99,still?.z??-99),t=berth.current?.tyres.find((v:any)=>Math.abs(v.f/1000-f)<.1&&Math.sign(v.l)===Math.sign(l));
    const where=t?(t.under??"over a gap"):"quay";
    seams.put(way+" "+where+(t&&t.face!==t.under?" bridging to "+t.face:""),{gap:top-c.z,x:c.x,n:c.n,z:c.z,what:hit&&hit.point.y===top?"Klitsa "+hit.object.name:still?.what??"nothing",note:"tick "+g.match.tick});
   }
  };
  for(let i=0;i<2600&&!berth.run.released;i++){step();if(i%40===0)watch("waiting")}
  assert.ok(berth.run.released,"never released");
  for(let i=0;i<3000&&u.c.pose.y>-573000;i++){const h=pose(u).h+Math.PI/2,to=Math.max(-.065,Math.min(.065,(500-pose(u).x)*.17));step(u.c.v<2000?1:0,Math.abs(h-to)<.004?0:Math.sign(to-h));watch("aboard")}
  for(let i=0;i<500&&!berth.trip;i++){step();if(i>60)(berth as any).depart?.();watch("parked")}
  console.log("\nSailing",berth.trip,"tick",g.match.tick);
  for(let i=0,lain=0;i<9000&&berth.trip;i++){step();if((berth as any).docked&&++lain>120)(berth as any).depart();if(i%10===0)watch("sailing")}
  for(let i=0;i<1500&&!berth.run.released;i++)step();
  prev=undefined;
  for(let i=0;i<2400&&u.c.pose.y<-528000;i++){const h=pose(u).h+Math.PI/2,to=Math.max(-.065,Math.min(.065,(pose(u).x-500)*.17));step(u.c.v>-2100?-1:0,Math.abs(h-to)<.004?0:Math.sign(h-to));watch("ashore")}
  seams.print("7. Ferry seams. Drawn steel minus the tyre bottom");
  console.log("  biggest change of height in one tick while driving "+mm(jump.v)+" mm at north "+jump.n.toFixed(2)+", tick "+jump.tick);
  console.log("  ended at north "+pose(u).y.toFixed(2)+", refusals logged "+g.match.log.length);
  for(const [k,v] of seams.rows)if(!/bridging|gap/.test(k)&&v.bad){const r=Math.abs(v.sink!.gap)>Math.abs(v.float!.gap)?v.sink!:v.float!;fault("ferry "+k+" "+mm(r.gap)+" mm at "+r.x.toFixed(2)+", "+r.n.toFixed(2)+" "+r.note)}
 }
 // 8. Shoes and the chair on the slope.
 if(want("feet")){
  // The figures as shipped: is the lowest vertex of each shoe at the height the game stands them on?
  const {GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js"),{familyBytes}=await import("./ground-truth-rigs");
  for(const [name,bytes] of Object.entries(familyBytes))try{
   const {scene:body}=await new GLTFLoader().parseAsync(bytes.slice().buffer as ArrayBuffer,"");
   body.updateMatrixWorld(true);const low=new T.Box3().setFromObject(body,true).min.y;
   console.log("  "+name+" soles at "+mm(low)+" mm");if(Math.abs(low)>=NOTICE)fault(name+"'s soles are drawn "+mm(low)+" mm from the ground");
  }catch(e){console.log("  "+name+" soles not tested: "+String(e).slice(0,120))}
  const chair=new Tally(),wheels4:[number,number][]=[[0,.27],[0,-.27],[.42,.22],[.42,-.22]];
  for(const p of PLACES)if(p.line||/lot|quay/.test(p.name)){
   const list=p.line?along(p.line,.5):[...samples(p,2)].map(([x,n])=>({x,n,h:x+n}));
   for(const s of list)for(const turn of [0,Math.PI/2,Math.PI]){
    const q=support((x,n)=>floorAt(x,n),s.x,s.n,s.h+turn,wheels4);if(!q.supported)continue;
    const c=Math.cos(s.h+turn),d=Math.sin(s.h+turn);
    for(const [f,l] of wheels4){const x=s.x+c*f-d*l,n=s.n+d*f+c*l,z=q.z+f*Math.tan(q.pitch)+l*Math.tan(q.roll),{top}=seen(x,n,z);if(top&&!paint(top.what)&&Math.abs(top.z-z)<1)chair.put(p.name,{gap:top.z-z,x,n,z,what:top.what})}
   }
  }
  chair.print("8a. Drawn surface minus the wheels of a rigid 540 mm chair (no chair rides here yet)");
  // The body height eases toward the ground. At a run on a slope the figure lags it.
  let lag={v:0,x:0,n:0,g:0};
  for(const pts of [along(chesterRoad,4.6/60),along(chesterRoad.slice().reverse(),4.6/60)]){let z=floorAt(pts[0].x,pts[0].n)!;for(const p of pts){const q=floorAt(p.x,p.n);if(q===null)continue;z+=(q-z)*.24;if(Math.abs(q-z)>Math.abs(lag.v))lag={v:q-z,x:p.x,n:p.n,g:0}}}
  console.log("8b. Running the hill road, the body trails the ground by at most "+mm(lag.v)+" mm at "+lag.x.toFixed(1)+", "+lag.n.toFixed(1)+". Feet are placed on the ground itself.");
 }
 console.log("\nFaults",faults.length);for(const f of faults)console.log("  "+f);
 mkdirSync("checks/out",{recursive:true});writeFileSync("checks/out/ground-truth-faults.json",JSON.stringify(faults,null,1));
 if(faults.length)process.exitCode=1;
}
function within(o:T.Object3D|null,g:T.Object3D){for(;o;o=o.parent)if(o===g)return true;return false}
main().catch(e=>{console.error(e);process.exit(1)});
