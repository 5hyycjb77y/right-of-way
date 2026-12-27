import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {worksSun} from "../render/yard-light";
import {casting,lamp} from "./hour";
import type {Actor} from "../family/actor";
import type {Unit} from "../machines/free";
import {hillHeight} from "./inlet";
import {Lot,sight,course,chairs,ease,floor,homes,kettle,knee,lantern,line,on,seatHigh,table,timber,type Thing,type XY} from "./lot";
// Everything on the lot is one mesh and one shadow. The people are the family's own figures.
type P3=[along:number,across:number,up:number];
export function mountLot(scene:T.Scene){
 const group=new T.Group();group.name="Chester lot";scene.add(group);
 const parts:T.BufferGeometry[]=[],V=T.Vector3,up=new V(0,1,0),turn=new T.Quaternion(),one=new V(1,1,1);
 let seed=1519;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 let at=new T.Matrix4();
 /** Work in a thing's own axes: along its yaw, across to the left, up from the ground. */
 const stand=(t:XY&{yaw:number},z=hillHeight(t.x,t.y))=>{at=new T.Matrix4().makeRotationY(t.yaw).setPosition(t.x,z,-t.y)};
 function add(g:T.BufferGeometry,color:number,m?:T.Matrix4){
  const o=g.index?g.toNonIndexed():g,c=new T.Color(color),n=o.getAttribute("position").count,rgb=new Float32Array(3*n);
  for(let i=0;i<n;i++)c.toArray(rgb,3*i);
  o.deleteAttribute("uv");o.setAttribute("color",new T.BufferAttribute(rgb,3));if(m)o.applyMatrix4(m);o.applyMatrix4(at);parts.push(o);
 }
 const v=([a,b,z]:P3)=>new V(a,z,-b),tone=(c:number,k:number)=>new T.Color(c).multiplyScalar(k).getHex();
 const box=(a:number,b:number,z:number,w:number,d:number,h:number,c:number,yaw=0)=>add(new T.BoxGeometry(w,h,d),c,new T.Matrix4().compose(v([a,b,z]),turn.setFromAxisAngle(up,yaw),one));
 /** A straight bar between two points. Round unless it has a second width. */
 function bar(p:P3,q:P3,r:number,c:number,flat=0,sides=7){
  const A=v(p),B=v(q),d=B.clone().sub(A),l=d.length(),g=flat?new T.BoxGeometry(r,l,flat):new T.CylinderGeometry(r,r,l,sides,1);
  add(g,c,new T.Matrix4().compose(A.add(B).multiplyScalar(.5),turn.setFromUnitVectors(up,d.normalize()),one));
 }
 const spin=(profile:number[][],a:number,b:number,z:number,c:number,n=18)=>add(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),n),c,new T.Matrix4().makeTranslation(a,z,-b));
 const hoop=(a:number,b:number,z:number,r:number,wire:number,c:number,yaw=0,tip=0)=>add(new T.TorusGeometry(r,wire,6,14,Math.PI),c,new T.Matrix4().compose(v([a,b,z]),turn.setFromEuler(new T.Euler(0,yaw,tip,"YZX")),one));
 /** Cloth from a grid of points. */
 function cloth(rows:P3[][],c:(i:number,j:number)=>number){
  const xyz:number[]=[],rgb:number[]=[],col=new T.Color();
  for(let i=1;i<rows.length;i++)for(let j=1;j<rows[i].length;j++)for(const [m,n] of [[i-1,j-1],[i,j-1],[i-1,j],[i-1,j],[i,j-1],[i,j]]){xyz.push(...v(rows[m][n]).toArray());col.set(c(m,n)).toArray(rgb,rgb.length)}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));g.computeVertexNormals();
  g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));g.applyMatrix4(at);parts.push(g);
 }
 // Folding table: a board, a rim, and two steel legs with a brace each.
 stand(table);const top=table.h,steel=0x59656a,wood=0x9a6b43;
 // Clamp a pennant and hurricane lamp to the end of the table.
 const mast=-.80;
 bar([mast,0,top],[mast,0,4.27],.034,steel);
 spin([[0,4.19],[.08,4.23],[0,4.36]],mast,0,0,0xffbe49,8);
 const flag:P3[][]=[0,.20,.30,.70,1].map((f,i)=>[1,-1].map(d=>
  [mast+.48*f+.08*Math.sin(f*7),1.53*f,3.75+.41*d*(1-f)+.08*Math.sin(f*4)] as P3));
 cloth(flag,i=>i===1?0xffe595:0xef4129);
 bar([mast,0,3.07],[mast,-.55,3.07],.025,steel);
 bar([mast,0,2.75],[mast,-.32,3.07],.02,steel);
 bar([mast,-.44,2.9],[mast,-.44,3.07],.018,steel);
 spin([[0,2.35],[.19,2.35],[.19,2.41],[.14,2.41],[.14,2.81],[.22,2.81],[.06,2.95],[0,2.95]],mast,-.44,0,steel,8);
 const glow=new T.Mesh(new T.CylinderGeometry(.15,.15,.4,8),new T.MeshBasicMaterial({color:0xffcb64}));
 glow.position.copy(v([mast,-.44,2.61]).applyMatrix4(at));group.add(glow);
 lamp(glow.position.x,-glow.position.z,glow.position.y,0xffb456,13);
 for(let i=0;i<5;i++)box(0,(i-2)*.152,top-.014,table.w,.149,.028,[0xb98a58,0xc09363,0xb48552,0xbd8f5d,0xb68756][i]);
 box(0,0,top-.043,table.w-.10,table.d-.08,.03,0x7d5b3a);
 for(const e of [-1,1]){
  for(const s of [-1,1])bar([e*.64,s*.29,top-.05],[e*.72,s*.33,0],.013,steel);
  bar([e*.70,-.315,.17],[e*.70,.315,.17],.010,steel);bar([e*.665,0,top-.30],[e*.22,0,top-.055],.008,steel);bar([e*.665,-.30,top-.30],[e*.665,.30,top-.30],.009,steel);
 }
 // Four mugs, one for each of them.
 const mugs:[number,number,number][]=[[-.20,.12,0x17595f],[-.34,-.17,0x9b3650],[.02,-.24,0xe5a233],[.42,.14,0x2f68a6]];
 for(const [i,[a,b,c]] of mugs.entries()){
  spin([[0,.002],[.034,.002],[.038,.008],[.040,.080],[.041,.084],[.037,.084],[.0355,.064],[0,.064]],a,b,top,c,16);
  spin([[.0405,.0815],[.0418,.0835],[.0405,.0865],[.0370,.0850]],a,b,top,0xf1e8d6,16);
  if(i!==3)spin([[.0352,.0655],[0,.0655]],a,b,top,0x3a2114,14);
  hoop(a+.039*Math.cos(i*1.7),b+.039*Math.sin(i*1.7),top+.043,.022,.0045,c,i*1.7,-Math.PI/2);
 }
 // The kettle, on a cork mat.
 {const {a,b}=kettle,c=0x2c5a72;spin([[.10,0],[.10,.008],[0,.008]],a,b,top,0xa98254,20);
  spin([[.082,.008],[.100,.016],[.112,.045],[.111,.075],[.095,.112],[.066,.136],[.050,.141]],a,b,top,c,24);spin([[.052,.140],[.050,.147],[.026,.158],[0,.161]],a,b,top,tone(c,1.25),20);
  spin([[0,.158],[.010,.160],[.013,.170],[.008,.179],[0,.181]],a,b,top,0x2a2523,10);
  bar([a-.088,b,top+.062],[a-.142,b,top+.108],.0165,c,0,10);bar([a-.137,b,top+.103],[a-.176,b,top+.143],.0115,c,0,10);
  hoop(a,b,top+.112,.092,.0045,0x40474a);bar([a-.03,b,top+.204],[a+.03,b,top+.204],.0095,0x7a4d2c,0,9)}
 // The lantern.
 {const {a,b}=lantern,c=0x8d2f25;spin([[0,0],[.062,0],[.066,.012],[.064,.040],[.040,.054],[.030,.058]],a,b,top,c,20);
  spin([[.030,.058],[.043,.085],[.046,.112],[.036,.150],[.031,.158]],a,b,top,0xffd79a,18);spin([[.036,.156],[.048,.164],[.034,.186],[.034,.206],[.044,.212],[0,.232]],a,b,top,tone(c,.85),18);
  for(const s of [-1,1]){bar([a,b+s*.060,top+.035],[a,b+s*.068,top+.150],.0045,c);bar([a,b+s*.068,top+.150],[a,b+s*.040,top+.205],.0045,c)}
  hoop(a,b,top+.170,.082,.0028,0x40474a,Math.PI/2)}
 // Four low chairs: ash and canvas.
 const canvas=[0x51797a,0xc7a66e,0x9c4f3d,0x5a6c88];
 for(const [i,t] of chairs.entries()){
  stand(t);const s=seatHigh,ash=[0xa77b50,0x9f7449,0xab7f55,0xa37850][i],W=.25;
  for(const e of [-1,1]){
   bar([.25,e*W,0],[-.21,e*W,s-.02],.030,ash,.022);bar([-.27,e*(W-.026),0],[.205,e*(W-.026),s+.005],.030,ash,.022);
   bar([-.15,e*W,s-.09],[-.335,e*W,.83],.030,ash,.022);bar([.195,e*W,s-.01],[.195,e*W,.575],.026,ash,.022);
   box(-.03,e*W,.585,.50,.052,.020,tone(ash,1.08));
  }
  for(const [a,z] of [[.20,s+.004],[-.20,s-.03],[-.327,.80],[-.24,.045],[.215,.045]])bar([a,-W+.01,z],[a,W-.01,z],.0105,ash);
  const sling=(p:number[],q:number[],sag:number[])=>cloth(Array.from({length:7},(_,k)=>{const u=k/6,h=Math.sin(u*Math.PI);return Array.from({length:5},(_,j):P3=>{const w=(j/4-.5)*.43,m=h*(1-.35*(2*w/.43)**2);return [p[0]+(q[0]-p[0])*u+sag[0]*m,w,p[1]+(q[1]-p[1])*u+sag[1]*m]})}),(m,n)=>tone(canvas[i],n===0||n===4?.82:1-.10*Math.sin(m/6*Math.PI)));
  sling([.21,s+.012],[-.205,s-.018],[0,-.045]);sling([-.222,s+.10],[-.330,.808],[-.045,-.004]);
 }
 // Timber on bearers, with stickers between the courses, under a tarp that has been tied down by hand.
 stand(timber);const wide=timber.d/2;
 for(const a of [-1.85,-.62,.62,1.85])box(a,0,.045,.09,timber.d,.09,0x6d5238);
 for(let k=0;k<8;k++){
  const z=.09+k*.075;
  for(let j=0;j<7;j++){const e=(rand()-.5)*.13,l=4.62+rand()*.16;box(e,(j-3)*.152,z+.0225,l,.139,.045,[0xc79c62,0xcfa56c,0xbd9158,0xd4ad78,0xc4985f][Math.floor(rand()*5)])}
  if(k<7)for(const a of [-1.85,-.62,.62,1.85])box(a,0,z+.06,.035,timber.d-.06,.030,0xa98455);
 }
 const high=.688,drape:[number,number,number][]=[[-wide-.055,.24,1],[-wide-.038,.36,.8],[-wide-.024,.52,.5],[-wide-.014,.64,.15],[-wide+.012,high+.012,0],[-wide+.10,high+.020,0],[-.24,high+.017,0],[0,high+.016,0],[.24,high+.017,0],[wide-.10,high+.020,0],[wide-.012,high+.012,0],[wide+.014,.64,.15],[wide+.024,.52,.5],[wide+.038,.36,.8],[wide+.055,.24,1]];
 const fold=(a:number,b:number,z:number,k:number):P3=>{const s=Math.sign(b);return [a,b+s*k*(.020*Math.sin(a*8.3+s)+.014*Math.sin(a*19+2*s)),z+k*(.035*Math.sin(a*2.6+s*1.3)+.012*Math.sin(a*11))+(k?0:.006*Math.sin(a*9+b*7))]};
 const tarp=(k:number)=>tone(0x3d6672,k),west=-2.52,east=1.32;
 cloth(Array.from({length:49},(_,i)=>drape.map(([b,z,k])=>fold(west+(east-west)*i/48,b,z,k))).reverse(),(m,n)=>tarp(n===0||n===14||m===0?.72:.94+.10*Math.sin(m*1.9+n)));
 cloth(Array.from({length:9},(_,i)=>Array.from({length:15},(_,j):P3=>{const [b,z]=drape[j],u=i/8,h=Math.min(z,high+.02);return [west-.012-.05*u*(1+.5*Math.sin(j*1.7)),b*(1-.03*u),h+(.22-h)*u*(h>.23?1:0)]})).reverse(),(m)=>tarp(.80+.06*m/8));
 for(const a of [-1.55,-.1,1.02]){const rope=drape.map(([b,z,k])=>{const [,B,Z]=fold(a,b,z,k);return [a,B*1.012,Z+.008] as P3});for(let i=1;i<rope.length;i++)bar(rope[i-1],rope[i],.0065,0xd9c9a0,0,5);for(const e of [0,14])bar(rope[e],[a+.04,rope[e][1]*.93,.05],.0065,0xd9c9a0,0,5)}
 box(.55,.18,high+.045,.62,.139,.045,0xc79c62,.2);box(-.85,-.12,high+.045,.48,.139,.045,0xd4ad78,-.35);
 // Stakes and string along the lot's own edge.
 for(const run of line){
  const posts:[number,number][]=[];
  for(let i=1;i<run.length;i++){const [a,b]=run[i-1],[c,d]=run[i],n=Math.ceil(Math.hypot(c-a,d-b)/7.5);for(let k=i>1?1:0;k<=n;k++)posts.push([a+(c-a)*k/n,b+(d-b)*k/n])}
  const eye=posts.map(([x,y],i)=>{
   const z=hillHeight(x,y),lean=(rand()-.5)*.05,q=(rand()-.5)*.05;at=new T.Matrix4().makeTranslation(x,z,-y);
   bar([0,0,-.15],[lean,q,.66],.042,[0xc9a36b,0xbf9860][i%2],.030);bar([lean*.86,q*.86,.545],[lean*.98,q*.98,.635],.047,0xff7d3a,.035);
   return new V(x+lean*.8,z+.50,-y-q*.8);
  });
  at=new T.Matrix4();
  for(let i=1;i<eye.length;i++){const p=(k:number):P3=>{const w=eye[i-1].clone().lerp(eye[i],k/6),s=.05*Math.sin(Math.PI*k/6);return [w.x,-w.z,w.y-s]};for(let k=1;k<=6;k++)bar(p(k-1),p(k),.0045,0xf3ead2,0,4)}
 }
 const geo=mergeGeometries(parts)!,things=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
 things.name="Chester lot things";things.receiveShadow=true;group.add(things);
 // The sun's own shadow map only follows the truck. Lay these shadows on the ground once, where the same sun puts them.
 const [x0,y0,w,d]=[131.5,-622.3,20,12.8],c=document.createElement("canvas");c.width=2048;c.height=Math.round(2048*d/w);// 10 mm a pixel, or a chair's legs leave no shadow and it seems to hover.
 const g=c.getContext("2d")!,P=geo.getAttribute("position"),k=c.width/w;g.filter="blur(1.6px)";g.fillStyle="#141d26";g.beginPath();
 for(let i=0;i<P.count;i+=3){
  const q=[0,1,2].map(j=>{const h=(P.getY(i+j)-floor)/worksSun.y;return [(P.getX(i+j)-h*worksSun.x-x0)*k,(P.getZ(i+j)-h*worksSun.z+y0+d)*k]});
  if(q.some(([a,b])=>a<-50||b<-50||a>c.width+50||b>c.height+50))continue;
  // One winding for all, or overlapping pieces cancel out.
  if((q[1][0]-q[0][0])*(q[2][1]-q[0][1])<(q[1][1]-q[0][1])*(q[2][0]-q[0][0]))q.reverse();
  g.moveTo(q[0][0],q[0][1]);g.lineTo(q[1][0],q[1][1]);g.lineTo(q[2][0],q[2][1]);g.closePath();
 }
 g.fill();g.strokeStyle=g.fillStyle;g.lineWidth=1.6;g.stroke();
 const shade=new T.CanvasTexture(c);shade.anisotropy=4;
 const under=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:shade,transparent:true,opacity:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));
 under.rotation.x=-Math.PI/2;under.position.set(x0+w/2,floor+.006,-(y0+d/2));under.name="Chester lot shade";group.add(under);
 // The lantern on the table: lit when the light goes, dark by day.
 const flame=on(table,lantern.a,lantern.b);lamp(flame.x,flame.y,floor+table.h+.13,0xffcf94,9);
}
/** The family at the lot: whoever isn't the player. Each has one figure, so nobody can be in two places. */
export function company(world:T.Scene,family:readonly Actor[],units:readonly Unit[]){
 const group=world.getObjectByName("Chester lot")!,lot=new Lot(),seat={height:seatHigh,lap:true};
 // The sun's shadow map stops 15 m from the truck. Their shadows are drawn from their own joints, along the same sun. One square each on one sheet.
 const cell=112,wide=2.9,sheet=document.createElement("canvas");sheet.width=sheet.height=2*cell;
 const ink=sheet.getContext("2d")!;ink.lineCap="round";ink.strokeStyle="#141d26";
 const map=new T.CanvasTexture(sheet),flat=new T.BufferGeometry(),corners=new T.BufferAttribute(new Float32Array(48),3);map.generateMipmaps=false;map.minFilter=T.LinearFilter;
 flat.setAttribute("position",corners);flat.setIndex([0,1,2,3].flatMap(i=>[0,2,1,1,2,3].map(k=>4*i+k)));
 flat.setAttribute("uv",new T.Float32BufferAttribute([0,1,2,3].flatMap(i=>[0,1,2,3].flatMap(k=>[(i%2+k%2)/2,1-((i>>1)+(k>>1))/2])),2));
 const shade=new T.Mesh(flat,new T.MeshBasicMaterial({map,transparent:true,opacity:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6}));
 shade.frustumCulled=false;shade.name="Chester lot people shade";group.add(shade);
 const slant=[worksSun.x/worksSun.y,worksSun.z/worksSun.y],bones=family.map(a=>{
  const k=a.height,j=(n:string)=>a.figure.getObjectByName(n)!,limb=(s:string):[T.Object3D,T.Object3D,number][]=>[[j("Leg"+s),j("Shin"+s),.095*k],[j("Shin"+s),j("Foot"+s),.085*k],[j("Foot"+s),j("Toe"+s),.06*k],[j("Arm"+s),j("Fore"+s),.075*k],[j("Fore"+s),j("Hand"+s),.055*k]];
  return {head:j("Head"),strokes:[...limb("L"),...limb("R"),[j("Hips"),j("Chest"),.23*k],[j("Chest"),j("Head"),.21*k]] as [T.Object3D,T.Object3D,number][]};
 });
 const p0=new T.Vector3();let beat=0;
 function cast(i:number,x:number,y:number,z:number){
  const cx=x-slant[0]*.45*family[i].height,cz=z-slant[1]*.45*family[i].height,k=cell/wide,left=(i%2)*cell,top=(i>>1)*cell;
  for(let n=0;n<4;n++)corners.setXYZ(4*i+n,cx+(n%2-.5)*wide,y+.007,cz+((n>>1)-.5)*wide);
  family[i].figure.updateMatrixWorld(true);
  const to=(o:T.Object3D,rise=0)=>{o.getWorldPosition(p0);const h=p0.y+rise-y;return [left+cell/2+(p0.x-h*slant[0]-cx)*k,top+cell/2+(p0.z-h*slant[1]-cz)*k] as const};
  const line=(a:readonly [number,number],b:readonly [number,number],w:number)=>{ink.lineWidth=w*k;ink.beginPath();ink.moveTo(...a);ink.lineTo(...b);ink.stroke()},{head,strokes}=bones[i],h=family[i].height;
  ink.clearRect(left,top,cell,cell);for(const [a,b,w] of strokes)line(to(a),to(b),w);line(to(head,.09*h),to(head,.12*h),.225*h);
 }
 const painted=[shade,group.getObjectByName("Chester lot shade") as T.Mesh].map(m=>m.material as T.MeshBasicMaterial);
 let near=false;
 const place=(i:number)=>{const p=lot.people[i],back=knee[i]*ease(p.seat),x=p.x-back*Math.cos(p.yaw),y=p.y-back*Math.sin(p.yaw);return {x,y:hillHeight(x,y),z:-y,yaw:p.yaw+Math.PI/2}};
 /** Put someone where they are, boots on the ground in front of the chair if they are sitting. */
 const settle=(i:number)=>{const p=lot.people[i],a=family[i];a.reset();a.figure.position.set(p.x,hillHeight(p.x,p.y),-p.y);a.figure.rotation.y=p.yaw+Math.PI/2;a.pose(()=>0);a.sit(seat,p.seat)};
 return {lot,
  /** A saved drive opens as somebody else. The lot has to know before the first picture, or it takes their figure. */
  be:(who:number)=>lot.be(who,units.map(sight),null),
  /** One tick of the game, driving or walking. */
  step(driven:number,you:XY|null,who:number){
   lot.step(units.map(sight),driven,you,who);
   const at=you??{x:units[driven].c.pose.x/1000,y:units[driven].c.pose.y/1000},close=Math.hypot(at.x-140,at.y+590)<230;
   if(close&&!near)for(const p of lot.people)if(p.here)settle(p.i);
   near=close;if(!near)return;
   for(const p of lot.people)if(p.here){
    const a=family[p.i];a.sit(seat,p.seat);a.move(p.moved,place(p.i));
    if(p.hello)a.wave();if(p.turned||p.mode!=="home")a.hush();
   }
  },
  draw(){
   shade.visible=near;const fresh=near&&!(beat++%3);
   // Painted shadows fade with the real ones, or they stay sharp in the rain.
   for(const m of painted)m.opacity=.5*casting.value;
   for(const p of lot.people){
    const a=family[p.i],f=a.figure;
    if(!p.here){if(fresh)for(let n=0;n<4;n++)corners.setXYZ(4*p.i+n,0,-99,0);continue}
    if(f.parent!==group){group.add(f);settle(p.i)}
    f.visible=near;if(!near)continue;
    const w=place(p.i);f.position.set(w.x,w.y,w.z);f.rotation.y=w.yaw;
    a.look(p.eye?{x:p.eye[0],y:p.eye[2],z:-p.eye[1]}:null);
    const X=Math.cos(w.yaw),Z=Math.sin(w.yaw);
    a.pose((side,ahead)=>hillHeight(w.x+X*side+Z*ahead,-(w.z-Z*side+X*ahead))-w.y);
    if(fresh)cast(p.i,w.x,w.y,w.z);
   }
   if(fresh)corners.needsUpdate=map.needsUpdate=true;
  }};
}
export {course,homes};
