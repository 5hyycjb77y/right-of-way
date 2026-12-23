// Can you see where you're going? Reads the recorded drives and looks through the game's own camera.
//   ./rc.sh <you> trip          writes the tracks this reads
//   ./rc.sh <you> sight [--only=posts,signs,road,camera] [--every=4] [--fault=post|sign|arrow|lean|wall|jump]
// The lens is the game's: 50 degrees tall. Desktop is 1440 x 900, phone is 844 x 390 on its side.
import * as T from "three";
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {site,surfaceAt,openRoad,lookGround} from "../station9/site";
import {hillHeight,coast,grade,quay} from "../station9/inlet";
import {along} from "../station9/chester-path";
import {paved} from "../station9/paving";
import {signs,mouth} from "../station9/road-signs";
import {mountInlet} from "../station9/inlet-view";
import {Berth} from "../station9/klitsa/berth";
import {practice} from "../machines/free";
import {computeFreeCameraPose,createFreeCameraState,orbitFreeCamera,type FreeCameraState} from "../render/free-camera";
import {RoadCamera,sightline,driving,bays,type Rig} from "../render/road-camera";
type Row=[tick:number,x:number,n:number,z:number,h:number,v:number,steer:number];
type P=readonly number[];
const opt=(k:string)=>process.argv.find(a=>a.startsWith("--"+k+"="))?.split("=")[1];
const only=opt("only")?.split(","),fault=opt("fault")??"",every=+(opt("every")??1),want=(k:string)=>!only||only.includes(k);
const world=site(true),rad=Math.PI/180;
const solid=(world.obstacles as any[]).filter(o=>o.kind==="box"&&!o.rotDeg&&o.x[0]>-700000&&o.z[1]>=900&&!/^Chester/.test(o.id));
const flatbed=practice(["flatbed","pumper"],world).units[0].c.def as any;
const span=(k:"x"|"y"|"z",i:0|1)=>Math[i?"max":"min"](...flatbed.layers.map((l:any)=>l[k][i]))/1000;
const body={x:[span("x",0),span("x",1)],y:[span("y",0),span("y",1)],z:[.35,span("z",1)]};
const read=(k:string)=>JSON.parse(readFileSync("checks/out/trip/track-"+k+".json","utf8")) as Row[];
const all=read("trip"),drives:Record<string,Row[]>={up:all.slice(0,9410),down:all.slice(9410,9410+3821),home:all.slice(9410+3821),missed:read("missed")};
const ground=(x:number,n:number)=>n<-430?(x>=60&&x<=465?hillHeight(x,n):coast(x,n)):0;
let bad=0;const say=(ok:boolean,...a:unknown[])=>{if(!ok)bad++;console.log(ok?"  ok  ":"  FAIL",...a)};
/** Does the straight line from a to b meet a box? All in metres. */
function hits(a:P,b:P,x:P,y:P,z:P){
 let lo=0,hi=1;
 for(const [i,r] of [[0,x],[1,y],[2,z]] as const){
  const p=a[i],q=b[i]-p;if(Math.abs(q)<1e-9){if(p<r[0]||p>r[1])return false;continue}
  const u=(r[0]-p)/q,v=(r[1]-p)/q;lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
 }
 return lo<hi;
}
const boxes=solid.map(o=>({id:o.id as string,x:[o.x[0]/1000,o.x[1]/1000],y:[o.y[0]/1000,o.y[1]/1000],z:[o.z[0]/1000,o.z[1]/1000]}));
const local=(r:Row,p:P)=>{const h=r[4]*rad,u=p[0]-r[1],v=p[1]-r[2];return [u*Math.cos(h)+v*Math.sin(h),v*Math.cos(h)-u*Math.sin(h),p[2]-r[3]]};
const out=(r:Row,p:P)=>{const h=r[4]*rad;return [r[1]+p[0]*Math.cos(h)-p[1]*Math.sin(h),r[2]+p[0]*Math.sin(h)+p[1]*Math.cos(h),r[3]+p[2]]};
/** What stands between the eye and a point: a building, the ground, the truck itself, or nothing. */
function between(r:Row,a:P,b:P,near=boxes){
 for(const o of near)if(hits(a,b,o.x,o.y,o.z))return o.id;
 if(a[1]<-428||b[1]<-428){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(let s=3;s<len-1.5;s+=1.5){const k=s/len;if(a[2]+(b[2]-a[2])*k<ground(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k)-.02)return "ground"}
 }
 return hits(local(r,a),local(r,b),body.x,body.y,body.z)?"truck":"";
}
const lens=(H:number)=>H/2/Math.tan(25*rad);
/** Where a point lands on the picture, in pixels, and how far off it is along the view. */
function project(eye:P,target:P,p:P,W:number,H:number){
 const d=[target[0]-eye[0],target[1]-eye[1],target[2]-eye[2]],l=Math.hypot(...d),F=d.map(v=>v/l),k=Math.hypot(F[0],F[1]);
 const R=[F[1]/k,-F[0]/k],U=[-F[2]*F[0]/k,-F[2]*F[1]/k,k],v=[p[0]-eye[0],p[1]-eye[1],p[2]-eye[2]],z=v[0]*F[0]+v[1]*F[1]+v[2]*F[2];
 return {x:W/2+lens(H)*(v[0]*R[0]+v[1]*R[1])/z,y:H/2-lens(H)*(v[0]*U[0]+v[1]*U[1]+v[2]*U[2])/z,z};
}
const rig=(r:Row):Rig=>({x:r[1],n:r[2],z:r[3],h:r[4]*rad,v:r[5],bend:Math.tan(r[6]*rad)*1000/flatbed.wheelbase});
const clear=sightline(world.obstacles,lookGround);
/** The eye and target at every tick, as response.ts draws them. */
function film(t:Row[],moving:boolean,calm=false){
 const cam=createFreeCameraState(driving),road=new RoadCamera(fault==="wall"?()=>true:clear);
 return t.map(r=>{
  const s=moving&&fault!=="lean"?road.view(cam,rig(r),r[0],openRoad(r[1],r[2]),calm):cam,p=computeFreeCameraPose(s,{split:false});
  const [x,n,z]=out(r,p.eye),eye={x,y:z,z:-n};bays(r[1],r[2],eye);
  return {eye:[eye.x,-eye.z,eye.y],target:out(r,p.target),lean:road.lean,rise:road.rise};
 });
}
const at=(r:Row)=>"tick "+r[0]+" E "+r[1].toFixed(1)+" N "+r[2].toFixed(1);

if(want("posts")){
 console.log("posts: nothing that stands up is where a truck drives");
 const canvas=require("@napi-rs/canvas");Object.assign(globalThis,{document:{createElement:()=>canvas.createCanvas(8,8)},matchMedia:()=>({matches:false})});
 const scene=new T.Scene();mountInlet(scene,new Berth(true,true));
 const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),tint=new T.Color();
 const things:{x:number;n:number;w:number;d:number;turn:number;lo:number;hi:number;what:string}[]=[];
 scene.traverse((b:any)=>{
  if(!b.isInstancedMesh||b.name==="Klitsa")return;
  for(let i=0;i<b.count;i++){
   b.getMatrixAt(i,m);m.decompose(p,q,s);b.getColorAt?.(i,tint);
   const e=new T.Euler().setFromQuaternion(q,"YZX"),tall=b.geometry.type==="DodecahedronGeometry"?s.y*.9:s.y;
   things.push({x:p.x,n:-p.z,w:s.x,d:s.z,turn:e.y,lo:p.y-tall/2,hi:p.y+tall/2,what:b.geometry.type.replace("Geometry","")+" #"+tint.getHexString()});
  }
 });
 if(fault==="post")things.push({x:498.8,n:-461.2,w:.12,d:.12,turn:0,lo:-1,hi:.3,what:"planted post"});
 // Three places a truck may be: on asphalt, on the hill road, and anywhere a recorded drive has put its body.
 const cells=new Map<string,Row[]>();
 for(const t of Object.values(drives))for(const r of t){const k=Math.round(r[1]/8)+","+Math.round(r[2]/8);(cells.get(k)??cells.set(k,[]).get(k)!).push(r)}
 let looked=0;const seen=new Map<string,string>();
 for(const o of things)for(const k of [-.5,-.25,0,.25,.5]){
  const x=o.x+k*o.w*Math.cos(o.turn),n=o.n+k*o.w*Math.sin(o.turn);
  if(n<-549||Math.abs(x)>640)continue;
  const floor=surfaceAt(x,n);if(floor===null||o.hi<floor+.2||o.lo>floor+body.z[1])continue;
  looked++;
  const add=(why:string)=>{const id=o.what+" at E "+o.x.toFixed(1)+" N "+o.n.toFixed(1);if(!seen.has(id))seen.set(id,why)};
  if(n>-513&&paved(x,n)>-Infinity)add("on the asphalt or its shoulder");
  else if(n<-430&&n>-600&&grade(x,n).distance<3.7)add("on the hill road");
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(const r of cells.get(Math.round(x/8)+i+","+(Math.round(n/8)+j))??[]){
   const [f,l]=local(r,[x,n,r[3]]);
   if(f>body.x[0]&&f<body.x[1]&&Math.abs(l)<body.y[1]&&o.lo<r[3]+body.z[1])add("under the truck at "+at(r));
  }
 }
 say(looked>300,"looked at",looked,"places on",things.length,"standing things");
 for(const [k,v] of seen)say(false,k,v);
 if(!seen.size)say(true,"none on a road, none in the way of a recorded drive");
 // The walking path is for people and chairs. No rock on it.
 const rocks=things.filter(o=>o.what.startsWith("Dodeca")&&along(o.x,o.n).distance<.95+o.w*.45);
 say(!rocks.length,"rocks on the walking path:",rocks.length,rocks.map(o=>o.x.toFixed(1)+", "+o.n.toFixed(1)).join(" / "));
}

if(want("signs")){
 console.log("signs: capital letters 10 pixels tall on a desktop or 7 on a phone count as readable");
 const quads=signs.map(s=>({...s,z:quay(s.n)+s.up+s.h/2,cap:Math.max(...s.front.map(m=>"cap" in m?m.cap:0)),small:Math.min(...s.front.map(m=>"cap" in m?m.cap:9))}));
 for(const [name,W,H,need] of [["desktop",1440,900,10],["phone",844,390,7]] as const)for(const [drive,id,least] of [["up","advance",120],["missed","advance",120],["up","junction",50],["missed","junction",50],["down","homeward",10]] as const){
  const t=drives[drive],cams=film(t,true),s=quads.find(q=>q.id===id)!;
  // Metres along the road to the start of the turn: N -448 going south, or the end of the hill road going home.
  const end=id==="homeward"?t.findIndex(r=>r[1]>486&&r[2]>-470):t.findIndex(r=>r[2]<-448&&r[1]>480),run=[0];
  for(let i=1;i<=end;i++)run.push(run[i-1]+Math.hypot(t[i][1]-t[i-1][1],t[i][2]-t[i-1][2]));
  let first=0,last=0,count=0,small=0,why:Record<string,number>={};
  const C=Math.cos(s.turn),D=Math.sin(s.turn);
  for(let i=0;i<=end;i++){
   const left=run[end]-run[i];if(left>400)continue;
   const {eye,target}=cams[i],mid=project(eye,target,[s.x,s.n,s.z],W,H),note=(k:string)=>{why[k]=(why[k]??0)+1};
   if(mid.z<3)continue;
   // The front looks along (sin turn, -cos turn).
   const face=((eye[0]-s.x)*D-(eye[1]-s.n)*C)/Math.hypot(eye[0]-s.x,eye[1]-s.n)*(fault==="sign"?-1:1);
   if(face<.5){note("side on");continue}
   if(lens(H)*s.cap/mid.z<need){note("too small");continue}
   const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[s.x+a*s.w/2*C,s.n+a*s.w/2*D,s.z+b*s.h/2]);
   if(corners.some(p=>{const q=project(eye,target,p,W,H);return q.z<1||q.x<0||q.x>W||q.y<0||q.y>H})){note("out of the picture");continue}
   const by=corners.map(p=>between(t[i],eye,p)).find(Boolean);if(by){note("behind "+by);continue}
   if(!count)first=left;last=left;count++;if(lens(H)*s.small/mid.z>=need)small++;
  }
  say(first>=least&&count>=(name==="phone"?60:90),name,drive,id+": readable from",first.toFixed(0),"m to",last.toFixed(0),"m before the turn,",(count/60).toFixed(1),"s, small print",(small/60).toFixed(1),"s. Wanted",least,"m. Otherwise",JSON.stringify(why));
 }
 // Its arrows are for people coming down the hill. Nobody going south may read them: FERRY points right, up to Chester.
 {const s=signs.find(q=>q.id==="homeward")!,turn=fault==="arrow"?-Math.PI/2:s.turn,C=Math.cos(turn),D=Math.sin(turn);let most=-1,where="";
  for(const [name,t] of [["up",drives.up],["missed",drives.missed]] as const)film(t,true).forEach(({eye,target},i)=>{
   const r=t[i],q=project(eye,target,[s.x-s.w/2*C,s.n-s.w/2*D,quay(s.n)+s.up+s.h/2],1440,900),dx=eye[0]-s.x,dn=eye[1]-s.n,far=Math.hypot(dx,dn);if(Math.abs(r[1]-500)>6||r[2]<-470||r[2]>-400||Math.sin(r[4]*rad)>-.8||q.z<1||q.x<0||q.x>1440)return;
   const face=(dx*D-dn*C)/far;if(face>most){most=face;where=name+" "+at(r)}});
  say(most<.1,"homeward from the north: at most",(Math.asin(Math.max(0,most))/rad).toFixed(0),"degrees off edge-on,",where)}
 // Something to aim at that the hall never hides: the lantern posts at the mouth of the amber road.
 const t=drives.up,cams=film(t,true),end=t.findIndex(r=>r[2]<-448&&r[1]>480);
 for(const [x,n,h] of mouth){let i=end;while(i>0&&!boxes.some(o=>hits(cams[i].eye,[x,n,quay(n)+h],o.x,o.y,o.z)))i--;
  let d=0;for(let j=i+1;j<=end;j++)d+=Math.hypot(t[j][1]-t[j-1][1],t[j][2]-t[j-1][2]);say(d>40,"lantern post at E",x,"N",n,"in sight for the last",d.toFixed(0),"m")}
}

if(want("road")){
 console.log("road: how far ahead you can follow the road, through the camera before and after. The truck is "+(body.x[1]-body.x[0]).toFixed(2)+" m long and "+body.z[1].toFixed(2)+" m tall.");
 const total={before:0,after:0},table=["drive,tick,east,north,metres of road in view before,after"];
 for(const [name,t] of Object.entries(drives)){
  const run=[0];for(let i=1;i<t.length;i++)run.push(run[i-1]+Math.hypot(t[i][1]-t[i-1][1],t[i][2]-t[i-1][2]));
  const rows:Record<string,{far:number[];hid:[number[],number[]];strip:number[];ticks:number[]}>={};
  for(const kind of ["before","after"] as const){
   const cams=film(t,kind==="after"),far:number[]=[],hid:[number[],number[]]=[[],[]],strip:number[]=[],ticks:number[]=[];
   for(let i=0;i<t.length;i+=every){
    const r=t[i],ahead=run.at(-1)!-run[i]-body.x[1];if(r[5]<1||ahead<25)continue;
    const {eye,target}=cams[i],near=boxes.filter(o=>o.x[0]<r[1]+130&&o.x[1]>r[1]-130&&o.y[0]<r[2]+130&&o.y[1]>r[2]-130);
    let j=i,seen=0,gap=false,first=0;
    for(const d of [5,10,15,20,25,30,35,40,45,50,60,70,80]){
     if(d>ahead)break;while(run[j]-run[i]<d+body.x[1])j++;
     const p=[t[j][1],t[j][2],t[j][3]+.15],q=project(eye,target,p,1440,900);
     const inside=q.z>.5&&q.x>=0&&q.x<=1440&&q.y>=0&&q.y<=900,by=inside?between(r,eye,p,near):"edge";
     // The truck hides a strip of its own lane, but the kerbs show either side of it. Anything else ends the view.
     if(!by&&!gap){seen=d;first||=d}else if(by!=="truck")gap=true;
     if(d===25&&by&&by!=="truck")hid[0].push(i);if(d===45&&by&&by!=="truck")hid[1].push(i);
    }
    far.push(seen);strip.push(first||99);ticks.push(i);
   }
   rows[kind]={far,hid,strip,ticks};
  }
  rows.before.ticks.forEach((i,k)=>table.push([name,t[i][0],t[i][1].toFixed(1),t[i][2].toFixed(1),rows.before.far[k],rows.after.far[k]].join()));
  for(const kind of ["before","after"] as const){
   const {far,hid,strip,ticks}=rows[kind],sorted=[...far].sort((a,b)=>a-b),pick=(q:number)=>sorted[Math.floor(q*(sorted.length-1))];
   const longest=(list:number[])=>{let best=0,from=0,start=0;list.forEach((k,j)=>{if(!j||k-list[j-1]>every*3)start=k;if(k-start>best){best=k-start;from=start}});return best?(best/60).toFixed(1)+" s from "+at(t[from]):"none"};
   const worst=far.indexOf(sorted[0]),blind=far.filter(d=>d<25).length*every/60;total[kind]+=blind;
   console.log("  "+name.padEnd(7)+kind.padEnd(7)+"median",pick(.5),"m, worst twentieth",pick(.05),"m, worst",sorted[0],"m at",at(t[ticks[worst]])+";","under 25 m for",blind.toFixed(1),"s; road 25 m on unseen",(hid[0].length*every/60).toFixed(1),"s, longest",longest(hid[0])+"; 45 m on",(hid[1].length*every/60).toFixed(1),"s, longest",longest(hid[1])+"; own lane first seen",[...strip].sort((a,b)=>a-b)[strip.length>>1],"m past the bumper");
  }
 }
 writeFileSync("checks/out/road-ahead.csv",table.join("\n")+"\n");
 say(total.after<total.before*.5,"time with less than 25 m of road in view, all four drives:",total.before.toFixed(1),"s before,",total.after.toFixed(1),"s after");
}

if(want("camera")){
 console.log("camera: smooth, never inside anything, and the player's the moment they drag");
 const turn=(a:P,b:P)=>Math.atan2(b[1]-a[1],b[0]-a[0]),wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
 for(const calm of [false,true]){
  let most=0,low=[Infinity,""] as [number,string],inside=0,was=0,through=0,thru=0,speed=[0,""] as [number,string],step=0,first="";
  // The whole trip by ferry as well: onto the quay, aboard, and ashore in reverse.
  for(const [name,t] of Object.entries({...drives,whole:read("whole")})){
   const a=film(t,true,calm),b=film(t,false);
   for(let i=0;i<t.length;i++){
    const {eye,target,lean}=a[i],r=t[i],roof=[r[1],r[2],r[3]+2.7];most=Math.max(most,Math.abs(lean));
    const g=eye[2]-ground(eye[0],eye[1]);if(g<low[0])low=[g,name+" "+at(r)];
    // Buildings against the eye itself, and between the eye and the roof of the truck.
    const near=(e:P)=>boxes.some(o=>e[0]>o.x[0]&&e[0]<o.x[1]&&e[1]>o.y[0]&&e[1]<o.y[1]&&e[2]<o.z[1]),cut=(e:P)=>boxes.some(o=>hits(roof,e,o.x,o.y,o.z));
    if(near(eye)){inside++;first||=name+" "+at(r)}if(near(b[i].eye))was++;if(cut(eye))through++;if(cut(b[i].eye))thru++;
    if(i){
     // How much faster the picture turns against the truck than the old view did at the same tick. In the bays the old view turns by itself.
     const own=(f:{eye:P;target:P}[])=>wrap(turn(f[i].eye,f[i].target)-turn(f[i-1].eye,f[i-1].target)),deg=Math.abs(wrap(own(a)-own(b)))*60/rad;
     if(deg>speed[0])speed=[deg,name+" "+at(r)];step=Math.max(step,Math.hypot(...eye.map((v,k)=>v-a[i-1].eye[k])));
    }
   }
  }
  const tag=calm?"reduced motion:":"normal:";
  say(most<=(calm?.201:.661)&&(fault==="lean"||most>.05),tag,"turns up to",(most/rad).toFixed(1),"degrees, fastest",speed[0].toFixed(0),"degrees a second at",speed[1]);
  say(speed[0]<(calm?12:50),tag,"wanted under",calm?12:50,"degrees a second");
  say(low[0]>2.5,tag,"eye never nearer the ground than",low[0].toFixed(2),"m,",low[1]);
  say(inside<=was&&through<=thru,tag,"eye inside a building",inside,"ticks (before",was+"), a building between eye and truck",through,"ticks (before",thru+")",first);
  say(step<.9,tag,"largest move of the eye in one tick",step.toFixed(2),"m");
 }
 // Stop the tape in the middle of the tightest bend and drag one pixel.
 const cam:FreeCameraState=createFreeCameraState(driving),road=new RoadCamera(clear),t=drives.down;let peak=0,k=0;
 film(t,true).forEach((f,i)=>{if(Math.abs(f.lean)>Math.abs(peak)){peak=f.lean;k=i}});
 let shown=cam;for(let i=0;i<=k;i++)shown=road.view(cam,rig(t[i]),t[i][0]);
 const before=computeFreeCameraPose(shown,{split:false});orbitFreeCamera(cam,1,0);
 if(fault==="jump")road.rest();
 const after=computeFreeCameraPose(road.view(cam,rig(t[k]),t[k][0]),{split:false}),jump=Math.hypot(...before.eye.map((v,i)=>v-after.eye[i]));
 say(jump<.15,"dragging one pixel at",at(t[k]),"moves the eye",jump.toFixed(3),"m, with the view turned",(peak/rad).toFixed(1),"degrees");
 const held={...cam,pan:[...cam.pan]};for(let i=k+1;i<k+240;i++)road.view(cam,rig(t[i]),t[i][0]);
 assert.deepEqual(cam,held);say(true,"after that the view is the player's: 4 s of driving changes nothing in it");
 // At rest with the wheels straight it is the same view as before.
 const rest=new RoadCamera(clear),still=createFreeCameraState(driving),r=drives.up[0];let s=still;for(let i=0;i<120;i++)s=rest.view(still,{...rig(r),v:0,bend:0},i);
 assert.deepEqual(s,still);say(true,"standing still with the wheels straight it is the old view exactly");
}
console.log(bad?bad+" FAILED":"sight passes");process.exit(bad?1:0);
