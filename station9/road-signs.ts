import * as T from "three";
import {quay,chesterRoad,hillHeight} from "./inlet";
import {built} from "./ground-look";
// Every road sign between Station 9, 519 Chester and the ferry, in one table. checks/sight.ts reads the same one.
// x and n are the middle of the panel. turn is its yaw: 0 faces south, PI north, -PI/2 west. up is the gap under it.
// Marks are placed in metres from the panel's top left. cap is the height of a capital letter.
type Text={text:string;cap:number;x:number;y:number;amber?:boolean;middle?:boolean};
type Arrow={arrow:"right"|"left"|"ahead"|"turn";size:number;x:number;y:number;amber?:boolean};
export type Panel=(Text|Arrow)[];
export type Sign={id:string;x:number;n:number;turn:number;w:number;h:number;up:number;front:Panel;back?:Panel};
const plain=(text:string):Panel=>[{text,cap:.38,x:3,y:.94,middle:true}];
const place=(arrow:"left"|"right"):Panel=>{
 const k=arrow==="right"?0:2.1;
 return [{text:"519",cap:1.28,x:.32+k,y:1.62,amber:true},{text:"CHESTER",cap:.36,x:.4+k,y:2.2},{arrow,size:1.55,x:arrow==="right"?5.1:1.15,y:1.25,amber:true}];
};
export const signs:Sign[]=[
 // The turn hides behind Loop hall. Name it 150 m early, on the outside of the bend, where the driver is already looking.
 {id:"advance",x:439.7,n:-318.5,turn:-2.36,w:5.4,h:3.3,up:2,front:[
  {text:"519",cap:.98,x:.32,y:1.3,amber:true},{text:"CHESTER",cap:.36,x:.37,y:1.88},{arrow:"turn",size:1.62,x:4.36,y:1.02,amber:true},
  {text:"150 m",cap:.22,x:4.36,y:2.2,middle:true},{arrow:"ahead",size:.56,x:.72,y:2.77},{text:"KLITSA FERRY",cap:.28,x:1.24,y:2.91}]},
 // Across the road from the turn, clear of the hall and readable both ways.
 {id:"junction",x:511.2,n:-456,turn:Math.PI,w:6.2,h:2.5,up:1.9,front:place("right"),back:place("left")},
 // Turned a little south, so nobody driving south to the ferry can read its arrows.
 {id:"homeward",x:510.8,n:-469.3,turn:-.85,w:7.9,h:2.9,up:1.9,front:[
  {arrow:"left",size:1.05,x:.86,y:.84,amber:true},{text:"STATION 9",cap:.8,x:1.62,y:1.24},{text:"FERRY",cap:.8,x:3.25,y:2.45},{arrow:"right",size:1.05,x:7.05,y:2.05}]},
 {id:"north road",x:118,n:.6,turn:-Math.PI/2,w:6,h:1.5,up:2.1,front:[{text:"SALVAGE ↑",cap:.44,x:.38,y:.60},{text:"519 + FERRY",cap:.35,x:1.6,y:1.28},{arrow:"turn",size:.49,x:5.55,y:1.07}]},
 {id:"south road",x:136,n:-57,turn:Math.PI,w:6,h:1.5,up:2.1,front:plain("↰   Chester Inlet")},
 {id:"inlet road",x:319,n:-98,turn:-Math.PI/2,w:6,h:1.5,up:2.1,front:plain("Inlet Road   ↱")},
 {id:"ferry",x:488.7,n:-474.6,turn:Math.PI,w:6,h:1.5,up:2.1,front:plain("KLITSA FERRY   ↑")},
];
/** Two amber lantern posts at the mouth of the amber road: east, north, height. */
export const mouth=[[490.7,-456.2,3.1],[490.4,-466.6,3.1]] as const;
/** The low amber posts up to 519 Chester: east, north and the ground they stand on. */
export const posts:[number,number,number][]=[];
for(let i=6;i<chesterRoad.length-1;i+=6){
 const [x,n]=chesterRoad[i],[a,b]=chesterRoad[i+1],angle=Math.atan2(b-n,a-x);
 for(const side of [-1,1]){
  // 1.6 m back from the kerb, so a truck that cuts a corner does not flatten one. The first few would stand in the coast road.
  const e=x-side*5.2*Math.sin(angle),y=n+side*5.2*Math.cos(angle);
  if(Math.abs(e-500)>8)posts.push([e,y,hillHeight(e,y)]);
 }
}
function draw(g:CanvasRenderingContext2D,marks:Panel,w:number,h:number){
 g.fillStyle="#054665";g.fillRect(0,0,w,h);g.strokeStyle="#e8fbf4";g.lineWidth=.045;g.strokeRect(.07,.07,w-.14,h-.14);
 if("text" in marks[0]&&marks[0].text==="SALVAGE ↑"){
  g.fillStyle="#195540";g.fillRect(.1,.1,w-.2,.65);
  g.fillStyle="#075a99";g.fillRect(.1,.75,w-.2,.65);
  g.fillStyle="#8fffd3";g.fillRect(.14,.13,.10,.58);
  g.fillStyle="#74d3ff";g.fillRect(.14,.79,.10,.58);
  // House and ferry on the blue branch, readable without colour.
  g.fillStyle="#ffffff";g.beginPath();g.moveTo(.32,1.08);g.lineTo(.58,.85);g.lineTo(.84,1.08);g.fill();g.fillRect(.40,1.06,.36,.22);
  g.beginPath();g.moveTo(.93,1.12);g.lineTo(1.45,1.12);g.lineTo(1.35,1.28);g.lineTo(1.03,1.28);g.fill();g.fillRect(1.02,.97,.34,.12);g.fillRect(1.14,.87,.1,.11);
 }
 for(const m of marks){
  g.fillStyle=g.strokeStyle=m.amber?"#ffc24d":"#e8fbf4";
  if("text" in m){
   // Set the type at 100 units, so small sizes are not rounded, and scale it to the cap height.
   g.save();g.translate(m.x,m.y);g.scale(m.cap/72,m.cap/72);g.font="bold 100px system-ui";g.textAlign=m.middle?"center":"left";g.fillText(m.text,0,0);g.restore();continue;
  }
  const s=m.size/2;g.save();g.translate(m.x,m.y);if(m.arrow==="left")g.scale(-1,1);if(m.arrow==="ahead")g.rotate(-Math.PI/2);
  g.lineWidth=s*.42;g.lineJoin="round";g.beginPath();
  if(m.arrow==="turn"){g.moveTo(-s*.62,s);g.lineTo(-s*.62,-s*.42);g.lineTo(s*.35,-s*.42);g.stroke();g.beginPath();g.moveTo(s*.3,-s);g.lineTo(s,-s*.42);g.lineTo(s*.3,s*.16)}
  else {g.moveTo(-s,0);g.lineTo(s*.35,0);g.stroke();g.beginPath();g.moveTo(s*.2,-s*.72);g.lineTo(s,0);g.lineTo(s*.2,s*.72)}
  g.closePath();g.fill();g.restore();
 }
}
/** One texture for all of them. Each face keeps its own material, so headlights can pick out one sign at a time. */
export function mountSigns(group:T.Group){
 const scale=100,W=800,H=1792,canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
 const g=canvas.getContext("2d")!,map=new T.CanvasTexture(canvas),parts:number[][]=[];
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
 let row=0;
 for(const s of signs){
  const C=Math.cos(s.turn),D=Math.sin(s.turn),z=quay(s.n)+s.up+s.h/2;
  for(const [side,marks] of [[1,s.front],[-1,s.back]] as const){
   if(!marks)continue;
   g.save();g.translate(0,row);g.scale(scale,scale);draw(g,marks,s.w,s.h);g.restore();
   const plane=new T.PlaneGeometry(s.w,s.h),uv=plane.getAttribute("uv");
   for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*s.w*scale/W,1-(row+(1-uv.getY(i))*s.h*scale)/H);
   const face=new T.Mesh(plane,new T.MeshBasicMaterial({map}));face.name="Sign "+s.id;
   // Just proud of the board, on this side of it. In three.js north is -z.
   face.position.set(s.x+side*.05*D,z,-s.n+side*.05*C);face.rotation.y=s.turn+(side<0?Math.PI:0);group.add(face);
   row+=Math.ceil(s.h*scale)+6;
  }
  parts.push([s.x,s.n,z,s.w+.06,.07,s.h+.06,s.turn,0x4d5f63]);
  for(const k of [-s.w/3,s.w/3])parts.push([s.x+k*C-.1*D,s.n+k*D+.1*C,quay(s.n)+(s.up+s.h)/2-.05,.15,.15,s.up+s.h+.1,s.turn,0x445858]);
 }
 for(const [x,n,h] of mouth){parts.push([x,n,quay(n)+h/2-.05,.2,.2,h,0,0x493627],[x,n,quay(n)+h+.12,.42,.42,.4,0,0xffc367],[x,n,quay(n)+h+.38,.56,.56,.1,0,0x493627])}
 const timber=new T.InstancedMesh(new T.BoxGeometry(),built(new T.MeshLambertMaterial({flatShading:true})),parts.length);
 parts.forEach(([x,n,z,w,d,h,turn,color],i)=>{
  timber.setMatrixAt(i,new T.Matrix4().compose(new T.Vector3(x,z,-n),new T.Quaternion().setFromEuler(new T.Euler(0,turn,0)),new T.Vector3(w,h,d)));timber.setColorAt(i,new T.Color(color));
 });
 timber.name="Sign posts";timber.receiveShadow=true;group.add(timber);
}
