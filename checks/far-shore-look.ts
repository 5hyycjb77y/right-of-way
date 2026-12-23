// What the street costs to draw, and whether what is drawn is what the tyres and shoulders meet. No browser.
// rc.sh <you> far-shore-look   --fault=mesh lifts one corner of the drawn ground, --fault=box drops one house from the drawing, --fault=hill fells the woods. Each must go red.
import * as T from "three";
import assert from "node:assert/strict";
import {Berth} from "../station9/klitsa/berth";
import {mountInlet} from "../station9/inlet-view";
import {circle,height,solids,out,bridge,spot} from "../station9/far-shore";
import {site} from "../station9/site";
import {hillHeight} from "../station9/inlet";
const canvas=require("@napi-rs/canvas"),fault=process.argv.find(a=>a.startsWith("--fault="))?.slice(8),bad:string[]=[];
Object.assign(globalThis,{document:{createElement:(_:string)=>canvas.createCanvas(8,8)},matchMedia:()=>({matches:false})});
const say=(ok:boolean,text:string)=>{console.log((ok?"ok   ":"RED  ")+text);if(!ok)bad.push(text)};
// The street off comes first: whichever site is made last decides whether the land is open.
const off=new T.Scene();mountInlet(off,site(true,false,undefined,true,false).surface);
const surface=site(true,false,undefined,true,true).surface as Berth,scene=new T.Scene();mountInlet(scene,surface);
const port=()=>inlet;const inlet=scene.getObjectByName("Chester Inlet")!,street=scene.getObjectByName("Malahat street") as T.Group,draw=()=>scene.userData.klitsaDraw();
const cost=(root:T.Object3D)=>{let calls=0,tris=0;root.traverseVisible(o=>{if(o instanceof T.Mesh){const g=o.geometry,all=g.index?g.index.count:g.attributes.position.count,n=Math.min(all,g.drawRange.count);calls++;tris+=n/3*(o instanceof T.InstancedMesh?o.count:1)}});return {calls,tris}};
draw();const once=street.visible;draw();const home=cost(inlet);say(once&&!street.visible,"at Chester the street is drawn on the first frame, to ready its shaders, and never again");
surface.shift=171;draw();const away=cost(inlet);surface.shift=0;draw();
say(away.calls-home.calls<70&&away.tris-home.tris<35000,"at Malahat it adds "+(away.calls-home.calls)+" draws (limit 70) and "+Math.round(away.tris-home.tris)+" triangles (limit 35,000)");
street.traverse(o=>{if(o instanceof T.Mesh)console.log("     "+o.name.padEnd(16),o instanceof T.InstancedMesh?o.count+" x "+(o.geometry.index?.count??o.geometry.attributes.position.count)/3:(o.geometry.index!.count/3)+" triangles")});
say(!off.getObjectByName("Malahat street"),"off: no street in the scene");
const plain=cost(off.getObjectByName("Chester Inlet")!);say(home.calls===plain.calls,"at Chester with the street on, as many draws as without it: "+home.calls+" and "+plain.calls+", triangles "+Math.round(home.tris)+" and "+Math.round(plain.tris));
// The drawn ground and deck, from above.
surface.shift=171;draw();scene.updateMatrixWorld(true);const ground=street.getObjectByName("Malahat ground") as T.Mesh;
if(fault==="mesh"){const p=ground.geometry.attributes.position,k=[...Array(p.count).keys()].find(i=>p.getX(i)===412&&p.getZ(i)===792)!;p.setY(k,p.getY(k)+.05)}
const boxes:{m:T.Matrix4;i:T.Matrix4}[]=[];street.traverse(o=>{if(o instanceof T.InstancedMesh&&o.geometry.index?.count===36)for(let i=0;i<o.count;i++){const m=new T.Matrix4();o.getMatrixAt(i,m);boxes.push({m,i:m.clone().invert()})}});
const ray=new T.Raycaster();let worst=0,where="",n=0;
for(let s=1;s<=57;s+=.7)for(let o=-3.2;o<=4.8;o+=.8){// On the causeway and the pier: the top of the highest box under the point that is near the deck.
 const [x,y]=spot(s,o),want=height(x,y);if(x>473.9)continue;let top=-99;
 for(const {m,i} of boxes){const a=new T.Vector3(x,want+.25,-y).applyMatrix4(i),b=new T.Vector3(x,want-.25,-y).applyMatrix4(i);if(Math.abs(a.x)>.5||Math.abs(a.z)>.5||a.y<.5||b.y>.5)continue;const t=(a.y-.5)/(a.y-b.y);top=Math.max(top,want+.25-.5*t)}
 n++;const d=Math.abs(top-want);if(d>worst){worst=d;where="E "+x.toFixed(1)+" N "+y.toFixed(1)+" (deck)"}
}
for(let x=402;x<433.8;x+=.7)for(let y=-877;y<-778;y+=.7){if(out(x,y)>-.05||x>bridge-.4)continue;
 ray.set(new T.Vector3(x,20,-y),new T.Vector3(0,-1,0));const hit=ray.intersectObject(ground)[0],d=hit?Math.abs(hit.point.y-height(x,y)):9;n++;if(d>worst){worst=d;where="E "+x.toFixed(1)+" N "+y.toFixed(1)}}
say(worst<.004,"drawn ground and deck against what the tyres stand on, "+n+" points: worst "+(1000*worst).toFixed(2)+" mm at "+where);
// Everything solid is drawn where it is solid: something of its own colour stands inside each box, a metre up or at its own height.
const all:{x:number;n:number;z:number;w:number}[]=[];street.traverse(o=>{if(o instanceof T.InstancedMesh)for(let i=0;i<o.count;i++){const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();o.getMatrixAt(i,m);m.decompose(p,q,s);all.push({x:p.x,n:-p.z,z:p.y,w:Math.max(s.x,s.z)})}});
const lost=solids.filter(b=>{if(fault==="box"&&b.id==="Cottage 2")return true;const c=Math.cos(b.turn),s=Math.sin(b.turn);return !all.some(p=>{const u=p.x-b.x,v=p.n-b.n;return Math.abs(u*c+v*s)<=b.w/2+.1&&Math.abs(v*c-u*s)<=b.d/2+.1})});
say(!lost.length,"all "+solids.length+" solid things are drawn where they are solid"+(lost.length?": not "+lost.map(b=>b.id).join(", "):""));
// Nothing drawn stands in the way at bumper height: no box over the road, the strip or the circle between 0.1 and 2.4 m up, unless it is in the table.
let clash="";for(const {m,i} of boxes){const p=new T.Vector3().setFromMatrixPosition(m),x=p.x,y=-p.z;if(out(x,y)>-.3||Math.hypot(x-circle.x,y-circle.n)<circle.island)continue;const h=height(x,y),low=new T.Vector3(x,h+.1,-y).applyMatrix4(i);
 if(p.y>h+.1&&p.y<h+2.4&&!solids.some(b=>Math.hypot(x-b.x,y-b.n)<Math.hypot(b.w,b.d)/2+.3))clash||="E "+x.toFixed(2)+" N "+y.toFixed(2)+" "+(p.y-h).toFixed(2)+" m up";void low}
say(!clash,"nothing drawn stands in the way that is not in the table"+(clash&&": "+clash));
// The crossing is a change of place only if the family's hill stays out of sight. Look for the lot, and a house's height over it, from the truck's own camera all the way in and back.
{
 const solid:T.Matrix4[][]=[],round:T.Matrix4[]=[];port().traverse(o=>{if(!(o instanceof T.InstancedMesh)||!o.visible)return;const g=o.geometry as T.BufferGeometry,cone=g.type==="ConeGeometry";if(!cone&&g.index?.count!==36)return;
  for(let i=0;i<o.count;i++){const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();o.getMatrixAt(i,m);m.decompose(p,q,s);if(s.y<2||p.x<100||p.x>470||fault==="hill")continue;(cone?round:(solid[0]??=[])).push(m.invert())}});
 const a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3();
 const through=(e:T.Vector3,t:T.Vector3)=>{
  for(const i of round){a.copy(e).applyMatrix4(i);b.copy(t).applyMatrix4(i);d.subVectors(b,a);// A cone, tip up, half a metre round and one high.
   const k=d.x*d.x+d.z*d.z,at=-(a.x*d.x+a.z*d.z)/k;if(at<=0||at>=1)continue;const y=a.y+at*d.y;if(y>-.5&&y<.5&&Math.hypot(a.x+at*d.x,a.z+at*d.z)<.42*(.5-y))return true}
  for(const i of solid[0]??[]){a.copy(e).applyMatrix4(i);b.copy(t).applyMatrix4(i);d.subVectors(b,a);let lo=0,hi=1;for(const k of ["x","y","z"] as const){const u=(-.5-a[k])/d[k],v=(.5-a[k])/d[k];lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v))}if(lo<hi)return true}
  for(let k=.02;k<.98;k+=.01){const x=e.x+k*(t.x-e.x),n=-(e.z+k*(t.z-e.z)),y=e.y+k*(t.y-e.y);if(y<hillHeight(x,n))return true}
  return false};
 let seen=0,looks=0;const at:string[]=[];
 for(const foot of [false,true])for(const dir of [1,-1])for(let s=dir>0?-6:134;dir>0?s<=134:s>=-6;s+=dir){
  const side=foot?3.95:dir>0?.4:-.4,[x,n]=spot(s,side),[u,v]=spot(s+dir,side),h=Math.atan2(v-n,u-x),e=foot?new T.Vector3(x,height(x,n)+1.62,-n):new T.Vector3(x-9*Math.cos(h),height(x,n)+3.6,-(n-9*Math.sin(h)));let clear=0,tries=0;
  for(let q=112;q<=168;q+=8)for(let r=-620;r<=-560;r+=12)for(const up of [17.4,21,25]){tries++;if(!through(e,new T.Vector3(q,up,-r)))clear++}
  looks+=tries;seen+=clear;if(clear)at.push((foot?"on foot ":"")+(dir>0?"in":"out")+" at "+s+" m "+clear);
 }
 say(!seen,"the family's hill stays out of sight from the truck's camera and a walker's eyes, every metre from the ferry's apron to the circle and back: "+seen+" of "+looks+" sight lines get through"+(at.length?", "+at.join(", "):""));
}
assert.deepEqual(bad,[]);console.log("Drawn as driven.");
