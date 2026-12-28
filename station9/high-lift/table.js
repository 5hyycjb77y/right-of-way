import * as T from "three";
import {batching} from "./batch.js";
import {tableCentre as origin, tableRadius as radius, rimRadius, tableHalfLength as half,
        turntableGuards,joinLip} from "./layout.js";

const tau=2*Math.PI,segments=192;
const steel=0x1b4349,edge=0x416367,deep=0x122d32,cream=0xf1e4bc,gold=0xf3b43e;
const point=(r,a)=>new T.Vector2(r*Math.cos(a),r*Math.sin(a));
function outline(){
  // A round collar with two tangent approach slabs. Snap just the two
  // abutting edges to the world-space Float32 vertices on the old roadway.
  const result=[];
  const w=2+joinLip(-1),e=2+joinLip(1);
  const a=Math.asin(e/rimRadius),b=Math.asin(w/rimRadius);
  const end=(sign,n)=>new T.Vector2(Math.fround(origin.e+sign*half)-origin.e,
      Math.fround(origin.n+n)-origin.n);
  result.push(end(1,-e),end(1,e));
  for(let i=0;i<=48;i++)result.push(point(rimRadius,a+(Math.PI-a-b)*i/48));
  result.push(end(-1,w),end(-1,-w));
  for(let i=0;i<=48;i++)result.push(point(rimRadius,Math.PI+b+(Math.PI-b-a)*i/48));
  return result;
}
function apronGeometry(out){
  const shape=new T.Shape(out);
  const hole=new T.Path(Array.from({length:segments},(_,i)=>point(radius+.012,-tau*i/segments)));
  shape.holes.push(hole);
  const g=new T.ShapeGeometry(shape),{position,uv}=g.attributes;
  for(let i=0;i<uv.count;i++)uv.setXY(i,.5+position.getX(i)/(2*half),.5+position.getY(i)/(2*half));
  return g.rotateX(-Math.PI/2);
}
function fascia(batch,out){
  for(let i=0;i<out.length;i++){
    const a=out[i],b=out[(i+1)%out.length];
    const v=(p,z)=>[p.x,p.y,z];
    for(const [hi,lo,color] of [[0,-.085,cream],[-.085,-.19,edge],
      [-.19,-.665,steel],[-.665,-.715,gold],[-.715,-.78,deep]]){
      batch.panel(v(a,hi),v(a,lo),v(b,lo),v(b,hi),color);
    }
    const inset=p=>p.clone().setLength(3.76);
    batch.panel(v(a,-.78),v(inset(a),-.78),v(inset(b),-.78),v(b,-.78),deep);
    if(i%3===0&&Math.abs(a.x)<4.6){
      const h=Math.atan2(a.y,a.x);
      batch.box(a.x*.996,a.y*.996,-.416,.069,.095,.46,edge,null,h);
    }
  }
  // Two full-span stringers pick up the existing road girders at both ends.
  for(const side of [-1,1]){
    batch.box(0,side*1.74,-1.394,11.19,.266,.37,steel);
    batch.box(0,side*1.74,-1.22,11.19,.38,.066,edge);
    for(const x of [-4.69,4.69]){
      batch.box(x,side*1.74,-.965,1.74,.255,.48,steel);
      batch.box(x,side*1.74,-.769,1.78,.382,.072,edge);
    }
  }
  batch.drum(0,0,-1.154,3.04,.094,steel);
  batch.drum(0,0,-1.093,2.86,.061,0xa68c5b);
}
function supports(batch,ground){
  const pads=[];
  for(const e of [-2.78,2.78])for(const n of [-2.25,2.25]){
    const z=[];
    for(const dx of [-.61,0,.61])for(const dn of [-.61,0,.61])
      z.push(ground(origin.e+e+dx,origin.n+n+dn)-origin.u);
    const foot=Math.min(...z)-.23,cap=Math.max(...z)+.195,head=-1.89;
    if(!Number.isFinite(foot)||head<cap+.7)throw new Error("No bearing depth below turntable");
    batch.box(e,n,(foot+cap)/2,1.22,1.22,cap-foot,0xb5b4a1);
    batch.box(e,n,cap+.155,.81,.81,.31,0x939791);
    batch.box(e,n,cap+.343,.72,.72,.066,deep);
    batch.box(e,n,(head+cap+.37)/2,.48,.48,head-cap-.37,steel);
    for(const u of [cap+.44,head-.08])batch.box(e,n,u,.60,.60,.16,edge);
    batch.box(e,n,head,.75,.68,.093,deep);
    pads.push({e,n,foot,cap,head});
  }
  for(const e of [-2.78,2.78]){
    batch.box(e,0,-1.719,.46,6.92,.328,steel);
    batch.box(e,0,-1.572,.57,6.96,.068,edge);
    for(const n of [-2.97,2.97])batch.box(e,n,-1.17,.39,.372,.82,steel);
  }
  for(const [i,j] of [[0,1],[2,3],[0,2],[1,3]]){
    for(const [a,b] of [[pads[i],pads[j]],[pads[j],pads[i]]]){
      batch.bar([a.e,a.n,a.cap+.70],[b.e,b.n,b.head-.32],.145,0x4c7472,true);
    }
  }
  return pads;
}
function runningGear(b){
  // The moving hub passes through the clear central bore in the fixed frame.
  b.drum(0,0,-.091,3.985,.18,deep);
  b.drum(0,0,-.48,3.27,.714,steel);
  b.drum(0,0,-.924,3.425,.209,0x304a4b);
  b.drum(0,0,-1.03,3.492,.065,gold);
  b.drum(0,0,-.85,3.49,.048,edge);
  for(let i=0;i<64;i++){
    const a=tau*i/64;
    b.box(3.458*Math.cos(a),3.458*Math.sin(a),-.936,.128,.159,.126,i%8===0?gold:0x70807a,null,a);
  }
}
function guarding(frame,lamps){
  const colors={sill:steel,middle:edge,handrail:gold,post:steel,foot:deep,collar:cream,
    base:deep,cover:deep,lens:0xffffff};
  for(const p of turntableGuards){
    const b=p.part==="lens"?lamps:frame;
    b.box(p.e,p.n,p.u,p.w,p.d,p.h,colors[p.part],null,p.yaw);
  }
}

export function mountTable(parent,ground){
  const group=new T.Group(),rotor=new T.Group();
  group.name="Return table · fixed";rotor.name="Return table · slew";
  group.position.set(origin.e,origin.u,-origin.n);group.add(rotor);
  const {batch,done}=batching(null),fixed=batch(),gear=batch(),lamps=batch();
  const out=outline();fascia(fixed,out);guarding(fixed,lamps);runningGear(gear);
  const pads=supports(fixed,ground);
  const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.17,
    side:T.DoubleSide,shadowSide:T.BackSide});
  const lens=new T.MeshBasicMaterial({color:0x51efbe,toneMapped:false});
  const frame=fixed.mesh("Table · bents, bearing and guards",metal);
  const crown=gear.mesh("Table · powered ring",metal);
  const indicators=lamps.mesh("Table · locking beacons",lens);
  const top=(name,geometry,moving)=>{
    const map=markings(moving);
    const material=new T.MeshStandardMaterial({color:map?0xffffff:0x607977,map,roughness:.83,metalness:.11,
      side:T.DoubleSide});
    const m=new T.Mesh(geometry,material);
    m.name=name;m.receiveShadow=true;return m;
  };
  const plate=top("Table · rotating plate",new T.CircleGeometry(radius,segments).rotateX(-Math.PI/2),true);
  const apron=top("Table · fixed apron",apronGeometry(out),false);
  // A flush dark elastomer joint spans the polygon chord error at every angle.
  // Polygon offset puts the overlaps behind both wearing faces in the depth buffer.
  const gasket=new T.Mesh(new T.RingGeometry(radius-.002,radius+.014,segments).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0x112427,roughness:1,side:T.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2}));
  gasket.name="Table · expansion joint";gasket.receiveShadow=true;
  rotor.add(plate,crown);group.add(apron,gasket,frame,indicators);done();parent.add(group);
  function update({angle=rotor.rotation.y,armed=false,rotating=false,time=0}={}){
    if(!Number.isFinite(angle))throw new TypeError("Finite platform angle required");
    rotor.rotation.y=angle;
    const free=rotating||Math.abs(Math.sin(angle))>1e-6;
    if(free)lens.color.setHex(Math.cos(time*10)>0?0xffad2c:0xc84b17);
    else lens.color.setHex(armed?0x6de2ff:0x53f4ad);
  }
  function dispose(){
    group.removeFromParent();
    for(const m of [frame,crown,indicators,plate,apron,gasket])m.geometry.dispose();
    for(const m of [plate.material,apron.material,gasket.material,metal,lens]){
      m.map?.dispose();m.dispose();
    }
  }
  update();return {group,rotor,frame,crown,indicators,apron,plate,gasket,pads,update,dispose};
}


// The two masks share a metre grid. Paint lives in the deck material so
// rotating across the tyre contact patch never adds a raised decal.
export function markings(rotor){
  if(typeof document==="undefined")return null;
  const canvas=document.createElement("canvas"),size=1024,span=rotor?8:11.2;
  canvas.width=canvas.height=size;
  const c=canvas.getContext("2d",{willReadFrequently:true}),tau=2*Math.PI;
  const chalk="#f6e9c7",gold="#ffbc45",iron="#233d40",black="#162c30";
  c.translate(size/2,size/2);c.scale(size/span,-size/span);
  function box(x,y,w,h,fill){c.fillStyle=fill;c.fillRect(x,y,w,h)}
  function stroke(width,color){c.lineWidth=width;c.strokeStyle=color;c.stroke()}
  function line(x,y,X,Y,w,color){
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);stroke(w,color);
  }
  function arc(radius,w,color,a=0,b=tau){
    c.beginPath();c.arc(0,0,radius,a,b);stroke(w,color);
  }
  function dot(x,y,r,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
  }
  function around(count,draw){
    for(let i=0;i<count;i++){
      c.save();c.rotate(tau*i/count);draw(i);c.restore();
    }
  }
  function bolt(x,y,r){
    dot(x,y,r*1.46,black);dot(x,y,r,"#a0b3aa");line(x-r*.46,y,x+r*.46,y,.011,black);
  }
  if(rotor){
    box(-4,-4,8,8,"#576d6e");
    for(let j=-5;j<=4;j++){
      box(-4,j*.80,8,.80,["#536d6f","#587174","#586e6f"][(j+6)%3]);
      line(-4,j*.80,4,j*.80,.023,"#304d50");
      line(-4,j*.80+.022,4,j*.80+.022,.012,"#85918a");
      for(let x=-3.9;x<=3.9;x+=.36)bolt(x,j*.80+.063,.017);
    }
    // Inset anti-slip lanes, restrained wheel scuffing and centre targets.
    for(const side of [-1,1]){
      const y=side*.87;
      box(-4,y-.327,8,.654,"#384f52");
      for(let i=-4;i<4;i+=.089)line(i,y-.30,i+.18,y+.30,.024,"#496064");
      for(const j of [-1,1])line(-4,y+j*.325,4,y+j*.325,.032,"#172f32");
      const yy=side*1.46;
      for(const x of [-2.92,2.92]){
        line(x,yy,x-Math.sign(x)*.58,yy,.085,chalk);
        line(x,yy,x,yy-side*.34,.085,chalk);
      }
      for(const x of [-1.8,0,1.8])line(x-.32,yy,x+.32,yy,.067,chalk);
      // Inward pointing indices stay visible to either direction of travel.
      for(const x of [-.42,.42])line(x,side*2.32,0,side*1.93,.119,gold);
      box(-.059,side>0?2.44:-3.55,.118,1.11,gold);
      for(const x of [-1.42,-1.04,-.66,.66,1.04,1.42])
        line(x,side*2.45,x,side*2.70,.044,"#bac7b8");
    }
    arc(.52,.066,gold);arc(.405,.017,chalk);
    line(-.74,0,.74,0,.042,chalk);line(0,-.40,0,.40,.042,chalk);
    dot(0,0,.118,iron);bolt(0,0,.067);
    for(const x of [-3.13,3.13])for(const y of [-.31,.31]){
      line(x,y,x-Math.sign(x)*.30,0,.077,chalk);
    }
    arc(3.86,.276,iron);arc(3.705,.041,chalk);
    around(60,i=>{
      arc(3.874,.151,i%5===0?chalk:gold,-.035,.035);
      bolt(3.874,.197,.032);
    });
    arc(3.985,.027,black);
  }else{
    box(-5.6,-5.6,11.2,11.2,"#475457");
    for(const s of [-1,1])line(-5.6,s*1.865,5.6,s*1.865,.079,chalk);
    arc(4.412,.817,"#8c968d");arc(4.389,.69,"#687c78");
    arc(4.13,.218,black);arc(4.755,.088,gold);
    around(72,i=>{
      arc(4.141,.139,i%3===0?"#d9ad58":"#a6864a",.005,.051);
      if(i%3===0)line(4.27,0,4.8,0,.021,black);
      bolt(4.34,.126,.026);
    });
    for(const s of [-1,1]){
      box(-.067,s===1?4.025:-4.54,.134,.515,gold);
      for(const d of [-1,1])box(d*4.88-.125,s*1.53-.067,.25,.134,chalk);
    }
  }
  // Deterministic aggregate only. The mesh and all lettering remain independent.
  const pixels=c.getImageData(0,0,size,size),bytes=pixels.data;
  let seed=rotor?307:891;
  for(let k=0;k<bytes.length;k+=4){
    seed=Math.imul(seed,1664525)+1013904223>>>0;
    const a=(seed/4294967296-.5)*17;
    bytes[k]+=a;bytes[k+1]+=a;bytes[k+2]+=a;
  }
  c.putImageData(pixels,0,0);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  map.name=rotor?"Turntable · rotation index":"Turntable · fixed datum";
  return map;
}
