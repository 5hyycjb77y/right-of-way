import * as T from "three";
import {creekEnabled,cutWidth} from "./creek-view";
import {X,mouth,grade as bank} from "./creek-grade";
import {worksSun} from "../render/yard-light";
import {soil,built} from "./ground-look";
import {grade,hillHeight,quay,rails,road,sea} from "./inlet";
import {Berth,channel,pocket,voyageEnd} from "./klitsa/berth";
import {wake,waves,mist} from "./klitsa/coast-data";
import {mountKlitsa} from "./klitsa/view.js";
import {asphalt,thin} from "./paving";
import {along} from "./chester-path";
import {mountSigns,posts} from "./road-signs";
import Malahat from "../malahat/src/far.js";
import {land as plot} from "./far-shore";
import {mountFarShore} from "./far-shore-view";
export function mountInlet(scene:T.Scene,surface?:unknown){
 const on=surface instanceof Berth&&surface.enabled;
 if(on)mountKlitsa(scene,surface);
 const street=on&&surface.landing&&surface.street;
 const coast=(x:number,n:number)=>x>=60&&x<=465&&n>=-700?hillHeight(x,n):grade(x,n).height;
 const terrain=(x:number,n:number)=>on?channel(x,n,coast(x,n)):coast(x,n);
 const before=(x:number,n:number)=>x>=60&&x<=465&&n>=-700?hillHeight(x,n,false):grade(x,n,false).height;
 const port=new T.Group();port.name="Chester Inlet";scene.add(port);
 let seed=519;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const batches=new Map<T.BufferGeometry,Array<[T.Matrix4,number]>>();
 const cube=new T.BoxGeometry(),rock=new T.DodecahedronGeometry(.5),fir=new T.ConeGeometry(.5,1,8),drum=new T.CylinderGeometry(.5,.5,1,16);
 // Uneven, fractured stone. Compute the offset by position, keeping
 // duplicate face corners together on this non-indexed mesh.
 const rim=rock.attributes.position;
 for(let i=0;i<rim.count;i++){
  const x=rim.getX(i),y=rim.getY(i),z=rim.getZ(i),r=.94+.22*Math.sin(41*x+19*y-17*z);
  rim.setXYZ(i,x*r+.19*y,Math.min(.364,y*r+.14*x),z*r);
 }
 rock.computeVertexNormals();
 function put(x:number,n:number,z:number,w:number,d:number,h:number,color:number,geo:T.BufferGeometry=cube,angle=0,tilt=0){
  if(!batches.has(geo))batches.set(geo,[]);
  const q=new T.Quaternion().setFromEuler(new T.Euler(0,angle,tilt,"YZX"));
  batches.get(geo)!.push([new T.Matrix4().compose(new T.Vector3(x,z,-n),q,new T.Vector3(w,h,d)),color]);
 }
 const xyz:number[]=[],rgb:number[]=[],lane:number[]=[],idx:number[]=[],wide:number[]=[];
 function point(x:number,n:number,z:number,c:number,l=1,ribbon=0){
  xyz.push(x,z,-n);const {distance,pad}=grade(x,n);
  // Distance is close to linear across a 2 m triangle, so the kerb can be cut per pixel.
  lane.push(Math.min(distance,20),Math.min(pad,20),ribbon,1);const col=new T.Color(c).multiplyScalar(l);rgb.push(col.r,col.g,col.b)
 }
 function quad(i:number,j:number,to=idx){to.push(i,j,i+1,i+1,j,j+1)}
 // Rows run south. Sample the same longitudinal profile as the tyre contacts.
 const xs=[...Array.from({length:62},(_,i)=>-800+i*20),...Array.from({length:81},(_,i)=>440+i*2),...Array.from({length:10},(_,i)=>620+i*20)];
 const ns=[...Array.from({length:71},(_,i)=>-430-2*i),...Array.from({length:60},(_,i)=>-580-i*10)];
 for(let x=60;x<440;x+=2)if(x%20)xs.push(x);
 const creek=creekEnabled();
 // Snap five columns instead of adding any, preserving seeded shore decoration.
 if(creek)xs.splice(xs.indexOf(-160),5,X-cutWidth,X-8,X,X+8,X+cutWidth);
 xs.sort((a,b)=>a-b);
 for(let n=-572;n>=-700;n-=2)if(n%10)ns.push(n);
 ns.sort((a,b)=>b-a);
 if(on){
  ns.splice(60,0,-549,-549.01);
  // Snap existing columns to the breaklines so scenery keeps its seeded layout.
  xs[xs.indexOf(492)]=500-pocket.halfWidth;
  xs[xs.indexOf(508)]=500+pocket.halfWidth;
  for(let i=0;i<=4;i+=2)if(!ns.includes(-549-voyageEnd-i))ns.push(-549-voyageEnd-i);
  ns.sort((a,b)=>b-a);
 }
 for(const [j,n] of ns.entries())for(const [i,x] of xs.entries()){
  const r=Math.abs(x-X);
  // The existing inland ridge continues to the last row of the atlas. Open
  // its centre to the horizon, flaring the channel south of the tidal sill.
  const flare=Math.max(0,mouth-n),width=Math.min(95,1+.45*flare);
  let z=terrain(x,n);
  if(creek&&n>=mouth&&r<=cutWidth)z=r===cutWidth?.005:bank(x,n)+.015;
  if(creek&&n<mouth&&r<width+54){
   const k=T.MathUtils.smoothstep(r,width,width+42);
   z=T.MathUtils.lerp(-8.8,z,k);
  }
  const c=z<sea+.9?0xa9a499:z<sea+3?0x777d70:0x788557;
  // Where the street has its own finer ground, these wide rows come last so they can be left out.
  if(i&&j&&!(creek&&x>X-cutWidth&&x<=X+cutWidth&&n>=mouth))quad(xyz.length/3-xs.length-1,xyz.length/3-1,street&&x>plot.west&&x<=plot.east&&n<plot.north&&n>=plot.south?wide:idx);
  point(x,n,x>=60&&x<=465&&n>=-700?z:z-.015,c,.9+.15*rand());
 }
 // Asphalt ribbon and painted edges. Stations are metres along the road.
 const path=road.slice(4,-2);for(let n=-396;n>=-544;n-=2)path.push([500,n]);
 function strip(offset:number,width:number,color:number,lift:number){
  for(const [i,[x,n]] of path.entries()){
   const [a,b]=path[Math.max(0,i-1)],[c,d]=path[Math.min(i+1,path.length-1)],ang=Math.atan2(d-b,c-a);
   if(i)quad(xyz.length/3-2,xyz.length/3);
   for(const k of [offset-width/2,offset+width/2])point(x-k*Math.sin(ang),n+k*Math.cos(ang),quay(n)+lift*thin(n),color,1,1);
  }
 }
 strip(0,15,0x898a80,.009);strip(0,12,0x414c51,asphalt);
 for(const k of [-5.6,5.6])strip(k,.16,0xfff1c9,.046);
 // Turnaround, timber curb and wharf apron.
 put(500,-531,quay(-531)-(on?.12:.08),68,36,.24,0x717878);
 for(let x=467;x<534;x+=3)put(x,-546,quay(-531)+(on?-.038:.055),2.95,5.6,.08,0xb09b79);
 if(on){
  for(const side of [-1,1])for(let i=0;i<10;i++)put(500+side*1.8,-525-i*2.4,i<8?-4.476:-4.493,.1,1.35,.008,0xffd258);
  put(500,-546.9,-4.493,3.6,.25,.008,0xffffff);
 }
 // The quay's head under the sea rail. Without it the rail hangs over open water a third of a metre off the edge.
 if(on)for(const [a,c] of [[466,497.2],[502.8,534]])put((a+c)/2,-549.5,-5.42,c-a,1,1.8,0x8b938d);
 for(let x=470;x<=530;x+=5)if(Math.abs(x-500)>9)put(x,-538,-4.489,.12,9,.02,0xffde8c);
 for(const [a,b,c,d] of on?[...rails.slice(0,-1),[466,-550,497.2,-549],[502.8,-550,534,-549]]:rails){
  const len=Math.max(c-a,d-b),steps=Math.ceil(len/3);
  for(let i=0;i<steps;i++){
   const x=a+(i+.5)*(c-a)/steps,n=b+(i+.5)*(d-b)/steps,w=(c-a)/steps,h=(d-b)/steps;
   const X=c-a>d-b?x:(a+c)/2,N=c-a>d-b?(b+d)/2:n;
   put(X,N,quay(N)+.4,Math.max(.28,w),Math.max(.28,h),.8,0x899794);
   if(X>450&&X<545){put(X,N,quay(N)+.86,Math.max(.32,w),Math.max(.32,h),.11,0x29424a);put(X,N,quay(N)+.6,.32,.32,1.23,0x423e37);put(X,N,quay(N)+1.23,.32,.32,.09,0xffb440)}
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));geo.setAttribute("lane",new T.Float32BufferAttribute(lane,4));geo.setIndex([...idx,...wide]);geo.computeVertexNormals();
 const land=new T.Mesh(geo,soil(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));land.receiveShadow=true;port.add(land);
 // The sun's shadow map only follows the truck. Lay each tree's shadow into the ground vertices once.
 const flat=Math.hypot(worksSun.x,worksSun.z),reach=flat/worksSun.y,shade=geo.getAttribute("lane");
 function shadow(x:number,n:number,h:number){
  const u=-worksSun.x/flat,v=worksSun.z/flat,long=h*reach;
  for(let i=xs.findIndex(e=>e>x-long-3);i>0&&xs[i]<x+4;i++)if(xs[i]-xs[i-1]<=2)
   for(let j=ns.findIndex(e=>e<n+long+3);j>0&&ns[j]>n-4;j++)if(ns[j-1]-ns[j]<=2){
    const a=(xs[i]-x)*u+(ns[j]-n)*v,b=Math.abs((ns[j]-n)*u-(xs[i]-x)*v),half=h*.23*Math.min(1,1.12-a/long);
    const dark=Math.max(a>0?T.MathUtils.smoothstep(half+1-b,0,1.6):0,1-Math.hypot(a,b)/(h*.2+1)),k=j*xs.length+i;
    if(dark>0)shade.setW(k,Math.min(shade.getW(k),1-.6*dark));
   }
 }
 // Blue reflectors mark a suggestion only. No physics or steering input.
 for(let i=1;i<road.length;i++){
  const [a,b]=road[i-1],[c,d]=road[i],len=Math.hypot(c-a,d-b),ang=Math.atan2(d-b,c-a);
  if(len<6&&i%4)continue;
  for(let t=len<6?0:7;t<len;t+=14){
   const x=a+t*Math.cos(ang),n=b+t*Math.sin(ang);
   // Clear the lane paint on the Works, lie on the asphalt beyond it, and follow the slope.
   const dn=1.15*Math.sin(ang),rise=quay(n+dn)-quay(n-dn);
   put(x,n,(quay(n+dn)+quay(n-dn))/2+(i>4?.043:.084),2.3,.42,.018,0x1fcbff,cube,ang,Math.atan(rise/2.3));
  }
 }
 function sign(x:number,n:number,angle:number,title:string){
  const canvas=document.createElement("canvas");canvas.width=768;canvas.height=192;const ctx=canvas.getContext("2d")!;
  ctx.fillStyle="#054665";ctx.fillRect(0,0,768,192);ctx.strokeStyle=ctx.fillStyle="#e8fbf4";ctx.lineWidth=6;ctx.strokeRect(8,8,752,176);ctx.font="bold 67px system-ui";ctx.textAlign="center";ctx.fillText(title,384,119,714);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const face=new T.Mesh(new T.PlaneGeometry(6,1.5),new T.MeshBasicMaterial({map:tex}));
  face.position.set(x,quay(n)+2.85,-n);face.rotation.y=angle;port.add(face);
  for(const k of [-2,2])put(x+k*Math.cos(angle),n+k*Math.sin(angle),quay(n)+1.06,.14,.14,2.13,0x445858);
 }
 mountSigns(port);
 for(const [e,y,z] of posts){put(e,y,z+.32,.12,.12,.64,0x493627);put(e,y,z+.66,.16,.16,.12,0xffc367)}
 for(let j=0;j<145;j++){
  const x=370+rand()*275,n=-473-rand()*160,z=coast(x,n);
  if((Math.abs(x-500)<37&&n> -555)||grade(x,n).distance<9)continue;
  if(on&&Math.abs(x-500)<14&&n> -617)continue;
  if(before(x,n)<sea-2||before(x,n)>sea+4)continue;
  const k=1+rand()*5;
  // Leave the walking path clear. The draw above still counts, so nothing after it moves.
  if(along(x,n).distance<1.2+k*.65)continue;
  put(x,n,z-.2,k,k*1.2,k*.7,j%2?0x656967:0x858984,rock,j,j*.31);
 }
 function tree(x:number,n:number,z:number,h:number){
  shadow(x,n,h);
  put(x,n,z+h*.23,h*.059,h*.059,h*.54,0x584c3d,drum);
  // Use the same three random draws and instance slots for each tree.
  const form=Math.abs(Math.floor(x*13+n*19))%5;
  for(let k=0;k<3;k++){
   const a=rand()*6.28;
   if(form<2){
    const w=h*(form===0?.413:.328);
    put(x+Math.cos(a)*w*.22,n+Math.sin(a)*w*.22,z+h*(.46+k*.134),w,w*.9,w*1.23,
      (form===0?[0x42713e,0x608a46,0x7b9941]:[0x355f4c,0x498462,0x69965b])[k],rock,a,.19*k);
   }else{
    const w=h*(.45-.083*k)*(form===2?.68:1);
    put(x,n,z+h*(.43+k*.17),w,w,h*(form===4?.439:.56),[0x133f3a,0x1b5048,0x2b6451][k],fir,a);
   }
  }
 }
 for(let j=0;j<255;j++){
  const x=205+rand()*470,n=-483-rand()*280,z=coast(x,n);
  if(!(grade(x,n).distance>9&&before(x,n)>sea+1.7&&(x<460||x>540)))continue;
  const h=5+rand()*16;
  // Keep the trunk off the walking path and its wide rests. The draws still count, so no other tree moves.
  if(along(x,n).distance<2.4+h*.03){rand();rand();rand();continue}
  tree(x,n,z,h);
 }
 // Forested headlands beyond the charted approach.
 const hills:T.Mesh[]=[];
 for(let layer=0;layer<3;layer++){
  const ridge:number[]=[],tri:number[]=[];
  // Run west behind the lot and come down to the water at both ends.
  const west=-72,east=220,ease=(k:number)=>T.MathUtils.smoothstep(k,0,1);
  for(let i=west;i<=east;i++){
   const x=230+i*2.5,n=-893+layer*51,end=ease((i-west)/(64-14*layer))*ease((east-i)/(70-14*layer));
   const h=44-14*layer+12*Math.sin(i*.065+layer*2)+5*Math.sin(i*.17+layer)+2*Math.cos(i*.39)+(i<0?1:rand()*2);
   ridge.push(x,sea-3,-n,x,sea+Math.max(-1,h*end-2*(1-end)),-n);
   if(i>west){const k=2*(i-west);tri.push(k-2,k,k+1,k-2,k+1,k-1)}
  }
  const range=new T.BufferGeometry();range.setAttribute("position",new T.Float32BufferAttribute(ridge,3));range.setIndex(tri);
  hills.push(new T.Mesh(range,new T.MeshBasicMaterial({color:[0x8b9dab,0x547987,0x1a4f56][layer],side:T.DoubleSide})));port.add(hills[layer]);
 }
 for(let i=0;i<54;i++){
  const x=550+rand()*93,n=-680-rand()*32,h=12+7*Math.sin((x-550)/93*Math.PI);
  put(x,n,sea-4,28,36,h,0x425b52,rock,i);
  tree(x,n,sea+h*.42-5,7+rand()*14);
 }
 // Red lantern on the point.
 const lx=553,ln=-633;
 put(lx,ln,sea-1,22,15,9,0x5a6665,rock);
 put(lx,ln,sea+3,9,9,1,0x96948a,drum);
 for(let i=0;i<4;i++)put(lx,ln,sea+5+i*3,5-i*.35,5-i*.35,3,i===2?0xc23c29:0xfff1d0,drum);
 put(lx,ln,sea+15.5,6,6,.45,0x243b44,drum);put(lx,ln,sea+16.9,3.4,3.4,2.5,0xffca5b,drum);put(lx,ln,sea+19,5,5,2.4,0xb8301d,fir);
 for(let i=0;i<8;i++)put(lx+1.72*Math.cos(i*Math.PI/4),ln+1.72*Math.sin(i*Math.PI/4),sea+16.9,.15,.15,2.65,0x263747);
 for(const [x,n,c] of [[514,-603,0xf1ac42],[543,-582,0xef593b],[532,-659,0xefefe2]]){
  put(x,n,sea+.12,3.7,1.8,.72,c,drum);put(x,n,sea+1.25,.17,.17,2.4,0x303940);put(x,n,sea+2.6,.68,.68,.55,c,drum);
 }
 // Harbour launch, cabin windows and fenders.
 const bx=527,bn=-574;
 put(bx,bn,sea+.23,13,4.3,1.7,0x123145);put(bx,bn,sea+.87,13.3,4.5,.32,0xff9b40);
 put(bx,bn,sea+1.22,12.6,4,.39,0xefe3c3);put(bx+1,bn,sea+2.2,6,3.6,2,0xf0e7cc);
 for(let j=-1;j<3;j++)put(bx+.3+j*1.4,bn+1.81,sea+2.55,1.19,.06,.91,0x16374a);
 put(bx+1,bn,sea+3.34,6.7,4.2,.28,0x236571);put(bx,bn,sea+5,.1,.1,4,0x283c48);
 for(let j=-4;j<6;j+=3)put(bx+j,bn+2.26,sea+.97,.68,.32,.95,0x162f37,rock);
 if(on&&surface.landing){
  // The landing at Malahat. Every floor and rail a truck can reach is drawn from the same numbers it is stopped by.
  const {SITE:{apron,back,bay,hinge,level}}=Malahat,SHORE=Malahat.shoreOf({street}),top=level/1000-4.5,open=2800;
  const block=(s:number[],l:number[],z:number,h:number,color:number)=>put(500+(l[0]+l[1])/2000,-549-(s[0]+s[1])/2000,z-h/2,(l[1]-l[0])/1000,(s[1]-s[0])/1000,h,color);
  const west=apron.l0-200,east=apron.l1+200;
  block([hinge,back],[west,east],top,.78,0x786355);
  block([back-2080,back-1650],[-2990,2990],top+.019,.025,0xffbe32);
  sign(508,-789.75,Math.PI,"← WALK OVERLOOK");
  // The ramp lies between these two. Nothing is under it but water.
  block([hinge-1000,hinge],[west,-open],top,.78,0x6b5849);block([hinge-1000,hinge],[open,east],top,.78,0x6b5849);
  // The old level stays on either side.
  // With the street the west side comes down to the landing and carries on ashore.
  block([227500,back],[-26000,west],street?top:-4.4,street?.78:1.2,0x786355);block([227500,back],[east,26000],-4.4,1.2,0x786355);
  for(const b of SHORE)if(b.id.startsWith("apron.rail.")){
   const s=[b.c[0]-b.h[0],b.c[0]+b.h[0]],l=[b.c[1]-b.h[1],b.c[1]+b.h[1]],along=l[1]-l[0]>s[1]-s[0]||b.id.includes("front");
   if(b.id.includes("front"))s[0]=s[1]-200;
   block(s,l,top+.27,.27,0x5f4c38);block(s,l,top+.76,.24,0x8a6f50);
   const [a,z]=along?l:s,n=Math.max(1,Math.round((z-a)/2400));
   for(let i=0;i<=n;i++){const m=Math.min(z-100,Math.max(a+100,a+(z-a)*i/n)),post=(e:number,h:number,d:number,c:number)=>{const p=[m-100-e,m+100+e],q=([u,v]:number[])=>[u-e,v+e];block(along?q(s):p,along?p:q(l),top+h,d,c)};
    // A little proud of the rails, or the two flicker. Timber with a yellow cap, like the causeway it runs into.
    post(12,.86,.86,0x5f4c38);post(22,.93,.08,0xd9a32a)}
  }
  for(const k of [-1750,1750])block([bay.s+k-60,bay.s+k+60],[bay.nose[0]-2800,bay.nose[1]-750],top+.004,.02,0xe6e2cf);
  block([bay.s-1810,bay.s+1810],[bay.nose[1]-750,bay.nose[1]-630],top+.004,.02,0xe6e2cf);
  for(let j=-3;j<=3;j++)if(j){
   put(500+j*7,-777,sea+.35,.68,.68,5,0x473e32,drum);
   put(500+j*7,-777,sea+2.8,.72,.72,.36,0xf2d69f,drum);
  }
  for(const k of [-1,1]){
   put(500+k*9,-771,sea+.8,1.4,1.4,7,0x343d41,drum);
   put(500+k*9,-771,sea+4.2,1.6,1.6,.55,0xffbf47,drum);
  }
  if(!street){
   put(486,-784,sea+3.4,10,6,3.8,0x98573c);put(486,-784,sea+5.5,11,7,.56,0x224842);
   for(const k of [-3,-1,1,3])put(486+k,-780.95,sea+3.5,1.5,.12,1.65,0xffda88);
  }
  sign(500,-789.75,Math.PI,"MALAHAT");for(const k of [-2,2])put(500+k,-789.75,sea+.6,.2,.2,2.4,0x445858);
  for(let i=0;i<74;i++){
   const x=404+rand()*195,n=-789-rand()*3,h=5+rand()*14;
   // The street comes ashore through the west ones. Their draws still count, so nothing after them moves.
   if(street&&x<486)for(let k=0;k<3;k++)rand();
   else if(x<486||x>520){
    // They stand on a low spit, not in the water. Its top stays under the pier's old level.
    if(street)put(x+(x<530?4:0),n-2.5,sea-.7,9+i%5,8+i%3,3.4,0x59665a,rock,i);
    tree(x,n,sea-.6,h);
   }
  }
 }else if(on){
  // Scenic turnaround only. The hull stops north of the timber landing.
  put(500,-783,sea+1,52,13,1.2,0x786355);
  for(let j=-3;j<=3;j++){
   put(500+j*7,-777,sea+.35,.68,.68,5,0x473e32,drum);
   put(500+j*7,-777,sea+2.8,.72,.72,.36,0xf2d69f,drum);
  }
  for(const k of [-1,1]){
   put(500+k*9,-771,sea+.8,1.4,1.4,7,0x343d41,drum);
   put(500+k*9,-771,sea+4.2,1.6,1.6,.55,0xffbf47,drum);
  }
  for(let j=0;j<3;j++){
   const x=486+14*j;
   put(x,-784,sea+3.4,10,6,3.8,0x98573c);
   put(x,-784,sea+5.5,11,7,.56,0x224842);
   for(const k of [-3,-1,1,3])put(x+k,-780.95,sea+3.5,1.5,.12,1.65,0xffda88);
  }
  sign(500,-780,Math.PI,"MALAHAT");
  for(let i=0;i<74;i++)tree(404+rand()*195,-789-rand()*3,sea-.6,5+rand()*14);
 }
 // Shelter belt west and south of the lot. Planted last, so nothing already placed moves.
 let sown=590;const chance=()=>((sown=Math.imul(sown,1664525)+1013904223>>>0)/4294967296);
 for(let j=0;j<330;j++){
  const x=62+chance()*137,n=-486-chance()*210,size=chance(),z=coast(x,n),{distance,pad}=grade(x,n);
  // Stay in the smooth 2 m ground, clear of the drive and the walk, and leave the north and east views open.
  if(z<sea+1.7||distance<11||pad<8||x>112&&n>-632||Math.sin(x*.07)+Math.cos(n*.083)<-.35)continue;
  if(j%3)tree(x,n,hillHeight(x,n),5+size*13);
  else put(x,n,hillHeight(x,n)+.25,1.6+size*1.6,1.5+size,1.1+size*.7,size>.5?0x4c6b3a:0x5d7442,rock,j);
 }
 for(const [shape,list] of batches){
  const mesh=new T.InstancedMesh(shape,built(new T.MeshLambertMaterial({flatShading:true})),list.length);
  list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))});mesh.receiveShadow=true;port.add(mesh)
 }
 if(street){
  const far=mountFarShore(port,surface),sail=scene.userData.klitsaDraw,all=idx.length+wide.length;
  scene.userData.klitsaDraw=()=>{sail?.();geo.setDrawRange(0,far.draw()?idx.length:all)};
  // Hills this far off keep their distance from whoever looks at them. At Chester they are where they always were.
  for(const hill of hills)hill.onBeforeRender=(_r,_s,camera)=>{hill.position.z=Math.max(0,camera.position.z-574);hill.updateMatrixWorld()};
 }
 const load=(data:string,tile=true)=>{
  const tex=typeof Image==="undefined"?new T.Texture():new T.TextureLoader().load(data);
  tex.flipY=false;
  if(tile)tex.wrapS=tex.wrapT=T.RepeatWrapping;
  else {tex.minFilter=T.LinearFilter;tex.generateMipmaps=false}
  return tex;
 };
 // Local tide uses breaklines only in the estuary. No displacement at the ferry.
 const columns=[-900,X-125,X-36,X,X+36,X+125,900],lines=[430,-mouth+3,554,610,1270];
 const ocean=creek?new T.PlaneGeometry(1800,840,6,4):new T.PlaneGeometry(1800,840);
 if(creek)lines.forEach((n,j)=>columns.forEach((x,i)=>ocean.attributes.position.setXYZ(j*7+i,x,850-n,0)));
 const water=new T.Mesh(ocean,new T.ShaderMaterial({
  uniforms:{t:{value:0},boat:{value:new T.Vector4()},foamMap:{value:on?load(wake,false):null},seaMap:{value:load(waves)},hazeMap:{value:load(mist)}},vertexShader:`varying vec3 p;void main(){vec4 q=modelMatrix*vec4(position,1.);p=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
  fragmentShader:`varying vec3 p;uniform float t;uniform vec4 boat;
  uniform sampler2D foamMap,seaMap,hazeMap;
  void main(){
   vec2 a=p.xz;float d=length(cameraPosition-p);
   float w=sin(a.y*5.+sin(a.x*1.3+t)+t*1.4)+.55*sin(a.y*8.3+a.x*.67-t)+.35*sin(a.y*11.+a.x*.3+2.*t);
   float f=sin(a.x*.14+a.y*.43+t*.4)*.5+.5;
   vec3 c=mix(vec3(.012,.125,.158),vec3(.035,.33,.32),f*.5+.15*w+.27);
   vec3 sw=texture2D(seaMap,a/54.+vec2(.012,-.016)*t).rgb;
   vec2 slope=sw.rg-.5;
   float veil=texture2D(hazeMap,a*vec2(.006,.013)+vec2(.003*t,0.)).r;
   c=mix(c,vec3(.025,.13,.16),.52)+vec3(.09,.17,.18)*(slope.y+.45*slope.x);
   c+=vec3(.52,.62,.62)*(sw.b*.6+.22*smoothstep(1.32,1.87,w))*(1.-smoothstep(20.,125.,d));
   c=mix(c,vec3(.44,.57,.61),veil*smoothstep(18.,145.,d)*.38);
   if(abs(boat.z)>.025){
    vec2 q=vec2(.5+(a.x-boat.x)/48.,(boat.y-a.y)*sign(boat.z)/52.);
    if(min(q.x,q.y)>0.&&max(q.x,q.y)<1.){
     vec2 cell=vec2(mod(boat.w,8.),floor(boat.w/8.));
     float wash=texture2D(foamMap,(cell+clamp(q,.003,.997))/8.).r;
     c=mix(c,vec3(.76,.96,.91),wash*min(abs(boat.z)/3.,1.));
    }
   }
   c=mix(c,vec3(.57,.69,.72),1.-exp(-.0000096*d*d));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`}));
 if(creek){
  // Keep sea fragments out of the tidal channel until the lip of the outlet.
  water.material.fragmentShader=water.material.fragmentShader.replace("vec2 a=p.xz;",`if(abs(p.x-(${X.toFixed(1)}))<${cutWidth.toFixed(1)} && p.z<${(-mouth+3).toFixed(1)})discard; vec2 a=p.xz;`);
 }
 water.rotation.x=-Math.PI/2;water.position.set(0,sea,850);port.add(water);
 const quiet=matchMedia("(prefers-reduced-motion: reduce)").matches;
 water.name="Chester water";
 let tide=sea;
 water.onBeforeRender=()=>{
  if(creek&&tide!==(scene.userData.creekSea??sea)){
   tide=scene.userData.creekSea??sea;
   for(const row of [1,2])for(const col of [2,3,4])ocean.attributes.position.setZ(row*7+col,tide-sea);
   ocean.attributes.position.needsUpdate=true;
  }
  const u=water.material.uniforms;
  u.t.value=quiet?0:on?surface.run.tick/60:performance.now()*.001;
  if(on){
   const D=surface.run.B.D,x=surface.speed<0?47.549:0;
   u.boat.value.set(500+D.o[1]/1000+D.X[1]*x,549+D.o[0]/1000+D.X[0]*x,surface.speed,Math.floor(u.t.value*24)%64);
  }
 };
}
