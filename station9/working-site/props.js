import * as T from "three";
import {loadArt} from './load-art.js';
import {SHOE_MM} from './moves.js';

// One atlas and four opaque batches. All construction coordinates are east, north, up in metres.
const ink=0x102f39, steel=0x365960, zinc=0xa8bfbc, ice=0xdef5e9, mint=0x50e9ce,
  orange=0xf06532, gold=0xffbd49, dark=0x182e33, navy=0x174854, white=0xffffff;

function lettering(){
  const paper=document.createElement("canvas");
  paper.width=paper.height=1024;
  const c=paper.getContext("2d");
  c.fillStyle="#fff";c.fillRect(0,0,1024,1024);
  const label=(i,text,number,bg="#103941",fg="#ecfff5",band="#56e7c6")=>{
    c.save();c.translate(i%2*512,Math.floor(i/2)*128);
    c.fillStyle=bg;c.fillRect(0,0,512,128);
    c.fillStyle=band;c.fillRect(0,0,108,128);
    c.fillStyle="#102f39";c.font="900 60px sans-serif";c.textAlign="center";c.textBaseline="middle";
    c.fillText(number,54,68,92);
    c.fillStyle=fg;c.font="900 54px sans-serif";c.fillText(text,308,68,367);
    c.restore();
  };
  label(0,"FIRST SHIFT","W");
  label(1,"PICKUP","01");
  label(2,"RECEIVING","02");
  label(3,"SERVICE","03");
  label(4,"SCREEN","S1","#742f22","#fff3d9","#ffcc54");
  label(5,"CASSETTE","C1","#1f4953","#fff9db","#ffc155");
  label(6,"WEST LOOP","XL","#fff3cf","#102f39","#ffbe4a");
  label(7,"PARK HERE","P");
  // Stencil, freight slip and alternating safety tape. Keep the bottom-right texel white.
  c.fillStyle="#ffb938";c.fillRect(0,512,512,128);
  c.fillStyle="#192e32";
  for(let x=0;x<=512;x+=86){
    c.beginPath();c.moveTo(x,512);c.lineTo(x+38,512);c.lineTo(x-23,640);c.lineTo(x-61,640);c.fill();
  }
  c.fillStyle="#fff5db";c.fillRect(512,512,512,128);
  c.fillStyle="#173844";c.font="bold 47px monospace";c.textAlign="left";c.fillText("WL / 02",532,578);
  c.fillRect(532,594,194,9);
  for(let i=0;i<33;i++)c.fillRect(754+i*7,532,2+(i*7%5),80);
  // Square panels keep the same lettering proportions as the wider roadside signs.
  const rect=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h)};
  for(let i=0;i<3;i++){
    c.save();c.translate(320*i,672);
    if(i===0){
      rect(0,0,320,320,"#622f29");rect(8,8,304,304,"#f76d39");
      for(let y=24;y<302;y+=21){
        rect(17,y,286,5,"#b74222");rect(17,y+5,286,2,"#ff9954");
      }
      for(const x of [15,282]){
        rect(x,8,23,304,"#912f20");
        for(const y of [25,253])rect(x+4,y,15,42,"#f9e4bd");
      }
      c.drawImage(paper,0,256,512,128,35,91,250,63);
      c.drawImage(paper,0,512,512,128,14,263,292,31);
    }else if(i===1){
      rect(0,0,320,320,"#244752");rect(10,10,300,300,"#a2b9b6");
      rect(22,22,276,275,"#59797b");rect(27,27,266,265,"#a6bfbd");
      c.drawImage(paper,512,256,512,128,42,42,236,59);
      for(let y=129;y<=239;y+=21){
        rect(49,y,173,12,"#2a4951");rect(49,y+12,173,4,"#d9e4d7");
      }
      rect(244,119,28,143,"#496064");rect(248,136,20,56,"#ffc252");
      for(const x of [16,293])for(const y of [16,293])rect(x,y,11,11,"#162e36");
    }else{
      rect(0,0,320,320,"#c78a46");rect(5,5,310,310,"#edb76e");
      rect(0,142,320,43,"#d99d54");rect(0,162,320,3,"#996436");
      c.drawImage(paper,512,512,512,128,75,57,171,69);
      for(const x of [126,189]){
        rect(x,215,8,53,"#704226");
        for(let j=0;j<16;j++)rect(x+3-j,207+j,j*2+2,1,"#704226");
      }
      rect(99,272,125,7,"#704226");
    }
    c.restore();
  }
  const tex=new T.CanvasTexture(paper);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

function batch(parent,material,name){
  const xyz=[],rgb=[],uv=[],color=new T.Color();
  function face(a,b,c,d,tint,tile){
    color.setHex(tint);
    const square=tile>=10,x=square?(tile-10)*320:(tile%2)*512,y=square?672:Math.floor(tile/2)*128;
    for(const i of [0,1,2,0,2,3]){
      const p=[a,b,c,d][i];xyz.push(p[0],p[2],-p[1]);rgb.push(color.r,color.g,color.b);
      if(tile==null)uv.push(.98,.035);
      else uv.push((x+(i===1||i===2?(square?316:508):4))/1024,1-(y+(i<2?(square?316:124):4))/1024);
    }
  }
  // Optional graphics are printed on the solid faces, preserving the measured outside dimensions.
  function box(e,n,u,w,d,h,tint,print={}){
    const l=e-w/2,r=e+w/2,s=n-d/2,t=n+d/2,b=u-h/2,z=u+h/2;
    const a=[l,s,b],v=[r,s,b],k=[r,t,b],q=[l,t,b],A=[l,s,z],V=[r,s,z],K=[r,t,z],Q=[l,t,z];
    const side=(a,b,c,d,id)=>face(a,b,c,d,id==null?tint:white,id);
    side(a,v,V,A,print.s);side(v,k,K,V,print.e);side(k,q,Q,K,print.n);side(q,a,A,Q,print.w);
    side(A,V,K,Q,print.top);face(q,k,v,a,tint);
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
    g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
    const m=new T.Mesh(g,material);m.name=name;m.receiveShadow=true;parent.add(m);return m;
  }
  return {box,face,finish};
}

export function mountProps(scene,site){
  if(!site?.ok)return ()=>{};
  const p=site.points,sign=site.side,origin=p.arrival;
  const base=Math.max(p.cassetteStart.u,p.cassetteEnd.u,p.screenBlock.u,p.screenPark.u)+.025;
  const root=new T.Group();root.name="West Loop · First Shift";root.visible=false;
  root.position.set(origin.e,0,-origin.n);scene.add(root);
  const atlas=lettering(),mat=new T.MeshLambertMaterial({map:atlas,vertexColors:true});
  const make=name=>batch(root,mat,name);
  const put=(obj,e,n,u)=>obj.position.set(e-origin.e,u,origin.n-n);
  const fixed=make("West Loop · receiving and service pads");
  const box=(e,n,...a)=>fixed.box(e-origin.e,n-origin.n,...a);
  // A pair of painted stop brackets and a dashed centre mark lead to the shoulder.
  for(const j of [-1,1]){
    for(const k of [-1,1]){
      box(origin.e+1.7*j,origin.n+2.55*k,origin.u+.009,.12,1.52,.012,mint);
      box(origin.e+1.23*j,origin.n+3.25*k,origin.u+.009,1.03,.12,.012,mint);
    }
    box(origin.e+j*1.7,origin.n,origin.u+.009,.12,1.6,.012,ice);
  }
  function post(e,n,u,h){
    box(e,n,u+.048,.32,.32,.096,dark);
    box(e,n,u+h/2,.092,.092,h,steel);
    box(e,n,u+.41,.104,.104,.13,gold);
    box(e,n,u+.59,.104,.104,.11,ice);
  }
  // Roadside sign reads from either direction. The numbered boards face across the road.
  const entry=p.loadProp.e+sign*.95;
  for(const j of [-1,1])post(entry+j*.93,origin.n+.18,p.loadProp.u,2.68);
  box(entry,origin.n+.18,2.42,2.88,.15,.72,ink,{s:0,n:0});
  box(entry,origin.n+.18,1.82,1.82,.14,.455,gold,{s:6,n:6});
  box(entry,origin.n+.18,2.807,2.96,.23,.055,mint);
  for(const [pin,i] of [[p.loadProp,1],[p.receiveProp,2],[p.service,3]]){
    const e=pin.e+sign*(i===3?5.75:1.14),n=pin.n+(i===3?.5:0);
    post(e,n,pin.u,1.77);
    box(e,n,pin.u+1.65,.095,1.68,.42,ink,{w:i,e:i});
    box(e,n,pin.u+1.886,.15,1.73,.048,i===3?gold:mint);
  }
  // Ribbed dock plates and painted edges sit just above the sampled floor.
  for(const [pin,accent] of [[p.loadProp,mint],[p.receiveProp,gold]]){
    const {e,n,u}=pin;
    box(e,n,u+.019,1.3,1.25,.038,dark);
    for(let i=-4;i<=4;i++)box(e+.132*i,n,u+.041,.124,1.13,.012,i%2?steel:navy);
    for(const j of [-1,1]){
      box(e+.623*j,n,u+.042,.05,1.25,.015,accent);
      box(e,n+.598*j,u+.042,1.2,.05,.015,accent);
    }
  }
  const lane=(p.cassetteStart.e+p.cassetteEnd.e)/2,axis=p.cassetteStart.n;
  // Top of paint is below the lowest moving steel (base + .030).
  box(lane,axis,base-.018,4.18,1.3,.038,steel);
  for(const j of [-1,1]){
    box(lane,axis+j*SHOE_MM/1000,base+.009,4.12,.105,.014,zinc);
    box(lane,axis+j*.595,base+.006,4.14,.082,.008,gold,{top:8});
    for(let k=-4;k<=4;k++)box(lane+k*.46,axis+j*.477,base+.011,.041,.041,.016,ink);
  }
  for(const j of [-1,1]){
    const e=p.screenPark.e+j*.34;
    box(e,p.screenPark.n,base-.012,.054,1.84,.03,gold);
  }
  fixed.finish();

  // These four boxes and the three screen boxes mirror the move model without cosmetic overhangs.
  const unit=make("Service cassette C1");
  unit.box(0,0,.13,.9,1.05,.20,steel,{s:8,n:8});
  unit.box(0,0,.45,.70,.50,.58,zinc,{w:11,e:11,top:11,s:11,n:11});
  for(const j of [-1,1])unit.box(0,j*SHOE_MM/1000,.10,1.1,.09,.09,dark);
  const cassette=unit.finish(),drawLoad=loadArt(T,root,cassette);
  const panel=make("Temporary screen S1");
  panel.box(0,0,.80,.20,1.6,1.5,orange,{w:10,e:10,top:8});
  for(const j of [-1,1])panel.box(0,j*.65,.08,.6,.23,.16,dark,{top:8});
  const screen=panel.finish();
  // The translucent outline is a prediction. The solid meshes stay at their
  // admitted positions. Reuse the measured geometry, including the screen feet.
  const ghostMat=new T.MeshBasicMaterial({color:0xff4827,transparent:true,opacity:.32,toneMapped:false,depthWrite:false});
  const edgeMat=new T.LineBasicMaterial({color:0xffda7b,toneMapped:false});
  function witness(mesh){
    const ghost=new T.Mesh(mesh.geometry,ghostMat);
    ghost.add(new T.LineSegments(new T.EdgesGeometry(mesh.geometry),edgeMat));
    ghost.name=mesh.name+' · proposed contact';root.add(ghost);return ghost;
  }
  const stoppedScreen=witness(screen),stoppedCassette=witness(cassette);
  // High-contrast stop marks on the projected leading face, legible at phone scale.
  const stops=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  function stripe(parent,x,y,width,depth,z){
    const b=batch(parent,stops,"First contact · C1 / S1");
    b.box(x,y,z,width,depth,.075,0x6a2117);
    for(let i=-2;i<=2;i++)b.box(x+i*width/5,y+i*depth/5,z+.015,
      width>depth?width/6:width+.004,depth>width?depth/6:depth+.004,.063,i%2?0xff572e:0xffeda7);
    b.finish();
  }
  stripe(stoppedScreen,0,-.8,.20,.026,1.54);
  stripe(stoppedScreen,0,-.8,.20,.026,.3);
  stripe(stoppedCassette,sign*.45,0,.026,1.05,.22);
  const cargo=make("West Loop · bound parcel");
  cargo.box(0,0,.19,.44,.60,.38,0xd7a35e,{e:12,w:12,top:12,n:12,s:12});
  for(const j of [-1,1])cargo.box(0,j*.21,.191,.446,.035,.388,navy);
  const parcel=cargo.finish();

  const markerMat=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const guide=batch(root,markerMat,"First Shift · active stop");
  for(let i=0;i<64;i++){
    const pt=(j,r)=>[r*Math.cos(j*Math.PI/32),r*Math.sin(j*Math.PI/32),0];
    guide.face(pt(i,.78),pt(i,.89),pt(i+1,.89),pt(i+1,.78),i%16<3?ice:mint);
  }
  const marker=guide.finish();
  const flagMap=atlas.clone();flagMap.repeat.set(.4921875,.1171875);
  const flag=new T.Sprite(new T.SpriteMaterial({map:flagMap,depthWrite:false,toneMapped:false}));
  flag.name="First Shift · destination";root.add(flag);
  let shown=-1;
  return function draw({visible,target,state,foot,heading,atCab}){
    root.visible=!!visible;
    drawLoad(state,foot);
    if(!visible)return;
    const travel=state.travel;
    put(cassette,p.cassetteStart.e+(p.cassetteEnd.e-p.cassetteStart.e)*travel,axis,base);
    const parked=p.screenPark;
    put(screen,parked.e,parked.n+(axis-parked.n)*state.panel,base);
    stoppedScreen.visible=!!foot&&state.phase==='held';
    stoppedCassette.visible=!!foot&&state.phase==='restore';
    if(stoppedScreen.visible)put(stoppedScreen,parked.e,parked.n-state.hitMm/1000,base);
    if(stoppedCassette.visible)put(stoppedCassette,p.cassetteStart.e+sign*state.hitMm/1000,axis,base);
    const carrying=state.cargo==="carried";
    parcel.visible=!carrying||!!foot&&!atCab;
    if(carrying&&foot){
      const h=Number.isFinite(heading)?heading:0;parcel.rotation.y=h;
      put(parcel,foot.e+.51*Math.cos(h),foot.n+.51*Math.sin(h),foot.u+.79);
    }else{
      const a=state.cargo==="receiving"?p.receiveProp:p.loadProp;
      parcel.rotation.y=0;put(parcel,a.e,a.n,a.u+.049);
    }
    marker.visible=flag.visible=!!target;
    if(!target)return;
    const i=atCab?7:state.phase==="carry"?2:state.phase==="lift"||state.phase==="exit"?1:3;
    if(i!==shown){
      shown=i;flagMap.offset.set((i%2)*.5+.00390625,1-(Math.floor(i/2)+1)*.125+.00390625);
      flag.scale.set(atCab?3.6:1.88,atCab?.9:.47,1);
      marker.scale.setScalar(atCab?1.55:.85);
    }
    put(marker,target.e,target.n,target.u+.035);
    put(flag,target.e,target.n,target.u+(atCab?3.7:2.27));
  };
}
