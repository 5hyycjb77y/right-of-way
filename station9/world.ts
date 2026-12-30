import {stadium} from "./rain-dome/state";
import {activeYard,neon} from "./site";
import {signalCases} from "./signal-cases";
import {dress} from "./neon-view";
import * as T from "three";
import {mountInlet} from "./inlet-view";
import {mountPath} from "./chester-path-view";
import {mountLot} from "./lot-view";
import {mountDome} from "./dome-view";
import {work} from "./bowl";
import {salvagePad} from "./salvage-yard";
import {mountEast} from "./east-view";
import {freightPad} from "./freight";
import {frontage} from "./facade";
import {buildBay} from "./bay";
import {ground,bays,yard} from "./site";
import {staticXL,yardView} from "../works-xl/scene";
import {mountScenery} from "../render/scenery";
import {freightView} from "./freight-view";
import {mountWoods} from "./woods";
import {mountHeadwaters} from "./headwaters-view";
import {headwaters,gate} from "./headwaters";
import {along as hillAlong} from "./hill-road";
import {X as creekX} from "./creek-grade";
import {roadMaterial,addRoad} from "./pavement";
import {floorLight,projectFloor} from "./floor-light";
import {works} from "./ground-look";
export async function mount(scene:T.Scene,berth?:unknown,low=false){
const [visibility,asphalt]=await Promise.all([floorLight(),roadMaterial()]);
const before=new Set(scene.children);
const fold=staticXL(scene,yard,!!work,!!activeYard,!!stadium);
const bridge=yard.machines.find(m=>m.id==="T04");
if(activeYard&&bridge)void signalCases(scene,bridge,fold).catch(()=>{}); // Original cases stay up if decode fails.
freightView(scene);
const motion=activeYard?yardView(scene,activeYard):undefined;
scene.userData.drawYard=motion?.draw;
mountScenery(scene,fold,low,{"loop-farm--1--154":-82},motion?.bind);
const woods=mountWoods(scene,low);
mountHeadwaters(scene,low);
scene.userData.neon=dress(scene,neon,low);
// Ranked XL draws the same blocks through its own material, so only free drive sees this one.
const laid=scene.children.find(o=>!before.has(o)&&(o as T.InstancedMesh).isInstancedMesh) as T.InstancedMesh|undefined;
if(laid)works(laid.material as T.MeshLambertMaterial,asphalt.map);
scene.fog=new T.FogExp2(0xc9d6da,.0031);
let seed=399;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const geo=new T.BoxGeometry(1,1,1);
function box(x:number,y:number,z:number,w:number,d:number,h:number,color:number){
const m=new T.Mesh(geo,new T.MeshStandardMaterial({color}));m.scale.set(w,h,d);m.position.set(x,z,-y);m.castShadow=m.receiveShadow=true;scene.add(m);return m}
function texture(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
const el=document.createElement("canvas");el.width=w;el.height=h;draw(el.getContext("2d")!);const t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
const map=texture(2048,1360,g=>{
g.scale(16,16);g.translate(-14,-4);g.fillStyle="#849468";g.fillRect(14,4,128,85);

g.fillStyle="#b1b3ab";g.fillRect(40,15,65,67);
g.fillStyle="#929b9b";g.fillRect(60.6,46,24.8,21);

g.fillStyle="#424a4d69";for(let i=40;i<=105;i+=5)g.fillRect(i,15,.024,67);
for(let i=15;i<=82;i+=5)g.fillRect(40,i,65,.024);
for(const x of bays){
 for(const side of [-1,1]){
 g.fillStyle="#ffd15b";g.fillRect(x+side*1.85,34,.095,29);
 g.fillStyle="#ffffff";for(let i=18;i<34;i+=3)g.fillRect(x+side*1.85,i,.08,1.45);
 for(let i=0;i<16;i++){g.fillStyle="rgba(42,46,48,.009)";g.fillRect(x+side*.94+rand()*.25,18+rand()*10,.22,26+rand()*5)}
 }
}
g.fillStyle="#f4ecd6";g.fillRect(60.8,33.8,24.4,.2);
g.fillStyle="#283c45";g.fillRect(60.8,28.06,24.4,.22);g.fillStyle="#99adb1";for(let i=61;i<85;i+=.13)g.fillRect(i,28.07,.025,.2);
// Contact at the two projecting wings and shade under the bay lintels.
for(const [x,n,w] of [[52.48,42.89,8.12],[85.3,42.89,5.8],[60.6,45.46,24.7]]){
 const shade=g.createLinearGradient(0,n-2,0,n+.2);
 shade.addColorStop(0,"#1a253000");shade.addColorStop(1,"#1a25306b");
 g.fillStyle=shade;g.fillRect(x,n-2,w,2.2);
}
const img=g.getImageData(0,0,2048,1360);for(let j=0;j<img.data.length;j+=4){const v=rand()*17-8;for(let k=0;k<3;k++)img.data[j+k]+=v}g.putImageData(img,0,0);
});
const surface=new T.BufferGeometry();
surface.setAttribute("position",new T.Float32BufferAttribute(ground.points.flatMap(([x,y,z])=>[x,z,-y]),3));
surface.setAttribute("uv",new T.Float32BufferAttribute(ground.points.flatMap(([x,y])=>[(x-14)/128,1-(y-4)/85]),2));
surface.setIndex(ground.faces.flat());surface.computeVertexNormals();
addRoad(scene,surface,asphalt);
freightPad(scene,asphalt);
salvagePad(scene,asphalt);
scene.userData.eastRamp=mountEast(scene,asphalt);
const building=buildBay(scene,visibility);
projectFloor(surface,building.position);
const apron=new T.Mesh(surface,new T.MeshStandardMaterial({map,aoMap:visibility,aoMapIntensity:.85,roughness:.93,side:T.DoubleSide}));apron.receiveShadow=true;scene.add(apron);

for(const x of bays.slice(1,4))for(const side of [-1,1])box(x+side*1.62,53,.012,.25,4.7,.022,0xffc44a);
scene.add(new T.AmbientLight(0xfff8e9,.42));
frontage(scene,bays);
for(const x of [-650,650])box(x,0,.4,.4,940,.8,0x899794);
// The north wall stops at the creek and at the gate to the hills. Trucks still meet the whole wall.
const service=headwaters()&&["dig-west","high-lift"].includes(new URLSearchParams(location.search).get("start")??"");
const breaks=headwaters()?[-650,...service?[-604,-592]:[],creekX-7,creekX+7,gate.x-gate.half,gate.x+gate.half,650]:[-650,650];
for(let i=0;i<breaks.length;i+=2){
 // One wall, following the hills in 6 m lengths.
 const [a,b]=[breaks[i],breaks[i+1]],n=headwaters()?Math.ceil((b-a)/6):1,s=(b-a)/n,wall=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color:0x899794}),n);
 for(let k=0;k<n;k++){const x=a+(k+.5)*s,l=headwaters()?hillAlong(x-s/2):0,r=headwaters()?hillAlong(x+s/2):0;wall.setMatrixAt(k,new T.Matrix4().makeRotationZ(Math.atan2(r-l,s)).scale(new T.Vector3(Math.hypot(s,r-l)+.03,n>1?1:.8,.4)).setPosition(x,(l+r)/2+(n>1?.3:.4),-470))}
 wall.castShadow=wall.receiveShadow=true;wall.frustumCulled=false;scene.add(wall);
}
mountInlet(scene,berth);
mountPath(scene);
mountLot(scene);
if(!work&&!stadium)mountDome(scene);
await Promise.all([woods.userData.ready,scene.userData.neon]);
}
