import * as T from "three";

// Geometry is authored in east, north, up metres. Each rigid assembly is one draw.
const steel=0x163d42, dark=0x102c33, edge=0x406267, red=0xdc582d, rust=0x9a3822;
const gold=0xffb846, cream=0xffe7b0, white=0xfff0cf, wood=0xc48a54, shadow=0x785039;
const glass=0x416e77, stone=0xa7ada3, ink=0x162f33;
const vec=p=>new T.Vector3(...p);
const colors=new Map();
function batch(material) {
  const pos=[],rgb=[];
  function tri(a,b,c,color) {
    if (!colors.has(color)) colors.set(color,new T.Color(color));
    const col=colors.get(color);
    for (const p of [a,b,c]) { pos.push(p[0],p[2],-p[1]);rgb.push(col.r,col.g,col.b); }
  }
  function quad(a,b,c,d,color) { tri(a,b,c,color); tri(c,d,a,color); }
  function box(e,n,h,w,d,t,color) {
    const x=e-w/2,X=e+w/2,y=n-d/2,Y=n+d/2,z=h-t/2,Z=h+t/2;
    const a=[x,y,z],b=[X,y,z],c=[X,Y,z],f=[x,Y,z];
    const A=[x,y,Z],B=[X,y,Z],C=[X,Y,Z],F=[x,Y,Z];
    quad(a,f,c,b,color);quad(A,B,C,F,color);quad(a,b,B,A,color);
    quad(b,c,C,B,color);quad(c,f,F,C,color);quad(f,a,A,F,color);
  }
  function tube(a,b,r,color,k=10,R=r) {
    const z=vec(b).sub(vec(a)).normalize(),u=z.clone().cross(Math.abs(z.z)<.9?vec([0,0,1]):vec([0,1,0])).normalize();
    const v=z.clone().cross(u);
    let A,B;
    for(let i=0;i<=k;i++) {
      const t=2*Math.PI*i/k,q=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t));
      const p=vec(a).addScaledVector(q,r).toArray(),s=vec(b).addScaledVector(q,R).toArray();
      if(i) {quad(A,p,s,B,color);tri(a,p,A,color);tri(b,B,s,color);}
      A=p; B=s;
    }
  }
  function finish(name) {
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
    geo.computeVertexNormals(); geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,material);
    mesh.name=name; mesh.castShadow=true; mesh.receiveShadow=true;
    return mesh;
  }
  return {tri,quad,box,tube,finish};
}

const letters={
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30],
  D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31],
  F:[31,16,16,30,16,16,16], G:[14,17,16,23,17,17,14],
  I:[31,4,4,4,4,4,31], K:[17,18,20,24,20,18,17],
  L:[16,16,16,16,16,16,31], O:[14,17,17,17,17,17,14],
  R:[30,17,17,30,20,18,17], U:[17,17,17,17,17,17,14],
  Y:[17,17,10,4,4,4,4], 0:[14,17,19,21,17,17,14], 2:[14,17,1,2,4,8,31]
};
function paint(g,text,x,n,h,size,color) {
  let offset=x-(text.length*6-1)*size/2;
  for(const letter of text) {
    const rows=letters[letter];
    if(rows)for(let j=0;j<7;j++) {
      for(let i=0;i<5;) {
        if(!(rows[j]&(16>>i))) {i++;continue;}
        const start=i++;
        while(i<5&&(rows[j]&(16>>i)))i++;
        const left=offset+start*size,right=offset+i*size,z=h+(2.5-j)*size;
        g.quad([left,n,z],[right,n,z],[right,n,z+size],[left,n,z+size],color);
      }
    }
    offset+=6*size;
  }
}
function carBody(g) {
  const {box,tube}=g;
  box(0,0,.065,3,1.8,.13,dark);
  box(0,0,.17,2.96,1.76,.09,wood);
  box(0,0,2.285,2.98,1.78,.15,rust);
  box(0,0,2.359,3,1.8,.078,red);
  for(let j=0;j<12;j++){
    const x=-1.5+.25*j;
    g.quad([x,-.9,2.40],[x+.224,-.9,2.40],[x+.224,.9,2.40],[x,.9,2.40],j%2?0xe46a39:red);
    g.quad([x+.224,-.9,2.40],[x+.25,-.9,2.40],[x+.25,.9,2.40],[x+.224,.9,2.40],rust);
  }
  for(const i of [-1,1]) {
    const x=i*1.405;
    for(const j of [-1,1]) {
      box(x,j*.797,1.19,.16,.18,2.18,red);
      box(x,j*.797,1.98,.185,.195,.17,cream);
    }
    box(x,0,.45,.153,1.69,.54,red);
    box(x,0,.78,.158,1.74,.1,cream);
    box(x,0,2.09,.154,1.72,.31,red);
    tube([x,-.72,.83],[x,.72,1.95],.029,steel);
    tube([x,.72,.83],[x,-.72,1.95],.029,steel);
    box(0,i*.83,.425,2.98,.13,.58,red);
    box(0,i*.83,.72,2.99,.135,.105,cream);
    box(0,i*.83,.82,2.99,.13,.07,steel);
    box(0,i*.83,2.1,2.98,.13,.31,red);
    box(0,i*.83,1.937,2.99,.135,.055,gold);
    box(i*1.13,-.893,.35,.31,.012,.12,white);
    box(i*1.30,-.894,.53,.09,.01,.09,steel);
  }
  box(0,.77,1.33,2.68,.075,1.24,glass);
  for(const x of [-.46,.46])box(x,.74,1.4,.066,.12,1.27,dark);
  box(0,-.897,2.095,1.88,.002,.244,steel);
  paint(g,"FLOUR 02",0,-.8996,2.097,.0255,white);
  for(const s of [-1,1]){
    for(const z of [1.03,1.78])tube([s*1.412,-.899,z],[s*1.412,-.877,z],.044,cream,7);
    for(const x of [.34,.86])box(s*x,-.897,.423,.032,.004,.389,rust);
    for(const j of [0,1,2])box(s*(1.04+j*.088),-.898,2.098,.04,.003,.18,gold);
    box(s*1.404,-.884,1.42,.033,.023,.42,dark);
  }
  tube([0,-.897,.43],[0,-.875,.43],.228,cream,24);
  for(let j=0;j<3;j++)for(const sign of [-1,1]){
    const y=-.8998,z=.33+j*.066;
    g.quad([0,y,z],[sign*.071,y,z+.026],[sign*.101,y,z+.096],[sign*.033,y,z+.066],rust);
  }
  box(0,-.899,.427,.021,.001,.282,rust);
}
function freight(g) {
  const {tube,box}=g;
  for(const x of [-.88,0,.88]) {
    box(x,0,.285,.81,1.23,.14,shadow);
    box(x,0,.39,.84,1.28,.09,wood);
    for(const y of [-.335,.34]) {
      tube([x,y,.42],[x,y,.91],.26,0xc4985f,10,.36);
      tube([x,y,.91],[x,y,1.45],.36,0xe9c685,10,.31);
      tube([x,y,1.45],[x,y,1.62],.31,cream,10,.087);
      tube([x,y,1.62],[x,y,1.67],.095,rust,9);
      tube([x,y,1.67],[x,y,1.78],.075,cream,8,.16);
      tube([x,y,1.07],[x,y,1.16],.354,0xb05333,10,.347);
      if(y<0) {
        const n=y-.329;
        g.quad([x-.085,n,1.24],[x,n,1.19],[x+.085,n,1.24],[x,n,1.39],0x8b512f);
        g.tri([x-.042,n-.003,1.25],[x,n-.003,1.34],[x+.042,n-.003,1.25],cream);
      }
    }
  }
}
function sheave(g) {
  const {tube}=g;
  for(let i=0;i<24;i++) {
    const rim=(j,r,n)=>[r*Math.cos(j*Math.PI/12),n,r*Math.sin(j*Math.PI/12)];
    for(const n of [-.092,.092])tube(rim(i,.69,n),rim(i+1,.69,n),.068,steel,7);
    if(i%3===0)tube([0,0,0],rim(i,.675,0),.061,gold,7);
    if(i%3===0)tube(rim(i,.577,-.117),rim(i,.577,-.043),.046,cream,7);
  }
  tube([0,-.19,0],[0,.19,0],.218,dark,16);
  tube([0,-.233,0],[0,-.18,0],.115,red,12);
}
function rearGrip(g) {
  // A visible rope fitting behind the cabin. Its full side projection stays
  // inside the car's x/up silhouette, and it belongs to the rope, not the box.
  const {box,tube}=g;
  const guide=(x,upper)=>1.14+(upper?1:-1)*.69*13/12+x*5/12;
  for(const upper of [true,false]) {
    const h=guide(0,upper);
    box(0,.966,h,.60,.25,.29,steel);
    if(!upper) {
      // The other rope returns downhill. It runs beneath a free idler.
      g.box(0,1.023,idlerUp,.30,.15,.32,edge);
      g.tube([0,1.06,idlerUp],[0,1.39,idlerUp],.037,ink,10);
      continue;
    }
    tube([-.27,1.24,guide(-.27,upper)],[.27,1.24,guide(.27,upper)],.112,dark,10);
    for(const x of [-.175,.175]) {
      const z=guide(x,upper);
      box(x,1.166,z,.093,.385,.228,gold);
      tube([x,1.35,z],[x,1.39,z],.053,ink,6);
    }
  }
  for(const side of [-1,1]) {
    box(side*.255,.969,1.14,.08,.156,1.63,edge);
    tube([side*.25,.985,.49],[-side*.25,.985,1.77],.04,steel,6);
  }
}
const idlerRadius=.135;
const idlerUp=1.14-.69*13/12+(idlerRadius+.04)*13/12;
function idlerWheel(g) {
  g.tube([0,-.071,0],[0,.071,0],idlerRadius,gold,14);
  for(const s of [-1,1])g.tube([0,s*.071,0],[0,s*.098,0],.164,edge,14);
  for(const x of [-.096,.096])g.tube([x,.097,0],[x,.104,0],.024,cream,6);
  g.tube([0,.1,0],[0,.127,0],.057,red,8);
}
function beamBox(g) {
  // Diagonal bands terminate on the checked box instead of projecting past it.
  function bands(width,height,point,step) {
    const slope=.58;
    for(let i=-2;i<=Math.ceil(width/step);i++) {
      const a=i*step,b=a+step,c=height*slope;
      let polygon=[[a,0],[b,0],[b+c,height],[a+c,height]];
      for(const bound of [0,width]){
        const keep=p=>bound?p[0]<=bound:p[0]>=bound;
        const out=[];
        for(let j=0;j<polygon.length;j++) {
          const p=polygon[j],q=polygon[(j+1)%polygon.length];
          if(keep(p))out.push(p);
          if(keep(p)!==keep(q))out.push([bound,p[1]+(q[1]-p[1])*(bound-p[0])/(q[0]-p[0])]);
        }
        polygon=out;
      }
      const pts=polygon.map(p=>point(...p));
      for(let j=1;j<pts.length-1;j++)g.tri(pts[0],pts[j],pts[j+1],i%2?ink:gold);
    }
  }
  for(const s of [-1,1]){
    bands(4.4,.53,(u,v)=>[s*.3,u-2.2,v],.23);
    bands(.6,.53,(u,v)=>[u-.3,s*2.2,v],.17);
  }
  bands(4.4,.6,(u,v)=>[v-.3,u-2.2,0],.23);
  g.box(0,0,.565,.6,4.4,.07,red);
}

function stations(g,ground) {
  const {box,tube}=g;
  const n=1.24, xs=[-2.45,38.45];
  const height=x=>5.14+x*5/12;
  const ends=xs.map(x=>[x,n,height(x)]);
  for(const sign of [-1,1]) {
    const cable=ends.map(([x,y,h])=>[x-sign*.69*5/13,y,h+sign*.69*12/13]);
    tube(cable[0],cable[1],.04,dark,8);
  }
  function pier(x,n,top,r=.22) {
    const h=ground(x,n);
    if(h>=top)return;
    const half=r*1.15;
    const bottom=Math.min(h-.30,...[-half,half].flatMap(dx=>
      [-half,half].map(dn=>ground(x+dx,n+dn)-.06)));
    const cap=h+.35;
    box(x,n,(cap+bottom)/2,2*half,2*half,cap-bottom,stone);
    box(x,n,(top+h)/2,r,r,top-h,steel);
    box(x,n,h+.39,r*1.35,r*1.35,.16,gold);
  }
  for(const [x,y,h] of ends) {
    const tangent=Math.atan2(12,-5);
    const wrap=j=>{
      const angle=tangent+(x<0?1:-1)*Math.PI*j/14;
      return [x+.69*Math.cos(angle),y,h+.69*Math.sin(angle)];
    };
    for(let j=0;j<14;j++)tube(wrap(j),wrap(j+1),.041,dark,6);
    for(const i of [-1,1]) pier(x+i*.48,1.72,h+.18,.26);
    box(x,1.72,h+.14,1.54,.43,.28,red);
    tube([x,1.18,h],[x,1.86,h],.14,steel,12);
    tube([x-.46,1.72,h-2],[x+.46,1.72,h],.075,edge);
    tube([x+.46,1.72,h-2],[x-.46,1.72,h],.075,edge);
  }
  for(const n of [2.08,3.4]) pier(18.3,n,15.98,.25);
  for(let h=ground(18.3,2.08)+.42;h<14;h+=1.8) {
    tube([18.3,2.08,h],[18.3,3.4,h+1.76],.058,edge,7);
    tube([18.3,3.4,h],[18.3,2.08,h+1.76],.058,edge,7);
  }
  box(18.3,2.74,16.02,.46,1.77,.18,gold);
  box(18.3,2.05,14.47,.16,.22,2.5,red);
  // Upper public face is open to the south, with the landing entirely north
  // of the moving freight box.
  for(const x of [32.35,35.5,39.2])for(const y of [1.85,4.2,7.42])pier(x,y,18.92,.33);
  box(35.8,4.79,18.79,7.94,6.48,.32,steel);
  box(35.8,4.79,18.97,7.96,6.49,.06,0xc6b899);
  box(35.8,1.58,18.88,7.94,.07,.12,gold);
  for(const x of [32.3,35.6,39.2]) {
    tube([x,1.85,18.15],[x,4.2,16.5],.11,edge);
  }
  // Handrails stop short of the unloading bay. Keep the return cable clear.
  const rail=(a,b,count)=>{
    for(let i=0;i<=count;i++) {
      const f=i/count;
      box(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,19.505,.065,.065,1.01,steel);
    }
    for(const h of [19.48,20.02])tube([...a,h],[...b,h],.04,h>20?gold:steel,7);
  };
  rail([31.95,1.7],[34.32,1.7],2);
  rail([31.95,1.7],[31.95,7.85],5);
  rail([31.95,7.85],[39.68,7.85],6);
  rail([39.68,2.12],[39.68,7.85],4);
  for(const e of [32.35,35.5,39.2]){
    box(e,1.85,18.44,.48,.53,.17,edge);
    box(e,1.85,18.57,.56,.64,.12,steel);
  }
  for(let j=0;j<11;j++)box(34.5+j*.3,1.72,19.008,.16,.29,.015,j%2?steel:gold);
  for(const x of [32.35,35.5]){
    const next=x===32.35?35.5:39.2;
    tube([x,1.88,16.37],[next,1.88,18.46],.073,steel,7);
    tube([x,1.88,18.46],[next,1.88,16.37],.073,edge,7);
  }
  // Counterweight guide, service rungs and an etched-looking height ladder.
  for(let j=0;j<14;j++)box(18.3,2.743,10.12+j*.41,.066,1.2,.06,edge);
  for(let j=0;j<=12;j++)box(18.154,2.077,14+j*.1,.048,j%5===0?.20:.11,.027,j%5===0?gold:cream);
  box(18.3,3.41,15.04,.43,.46,1.28,edge);
  box(18.3,3.41,15.57,.46,.48,.12,red);
  return ends;
}
function bakery(g) {
  const {box,tri,quad,tube}=g;
  const x=35.15,y=5.48;
  box(x,y,20.58,5.3,4.4,3.16,cream);
  box(x,y,19.23,5.42,4.48,.45,shadow);
  for(const k of [-1,1]) {
    const n=y+k*2.2;
    tri([x-2.65,n,22.16],[x+2.65,n,22.16],[x,n,23.92],cream);
    const side=x+k*3.04;
    quad([x,y-2.59,24.08],[side,y-2.59,22.01],[side,y+2.6,22.01],[x,y+2.6,24.08],rust);
    tube([x,y-2.59,24.08],[side,y-2.59,22.01],.12,red,6);
    box(x+k*1.58,y-2.23,20.47,1.14,.11,1.48,steel);
    box(x+k*1.58,y-2.31,20.47,.98,.08,1.25,gold);
    box(x+k*1.58,y-2.36,20.47,.08,.05,1.32,dark);
  }
  box(x,y-2.255,20.05,1.15,.15,2.1,steel);
  box(x,y-2.35,20.47,.83,.1,.96,glass);
  box(x,y-2.32,21.79,4.62,.22,.98,steel);
  for(const h of [21.37,22.21])box(x,y-2.432,h,4.53,.028,.046,gold);
  paint(g,"RIDGE BAKERY",x,y-2.45,21.79,.059,white);
  box(x+1.65,y+.86,23.37,.64,.59,2.05,red);
  const front=y-2.2;
  tube([x,y-2.67,24.085],[x,y+2.65,24.085],.098,red,8);
  box(x,front-.044,22.36,4.64,.11,.12,shadow);
  box(x,front-.05,23.07,.13,.14,1.6,shadow);
  for(const k of [-1,1]) {
    box(x+2.57*k,front-.043,20.76,.145,.125,2.93,shadow);
    tube([x+2.2*k,front-.056,22.40],[x,front-.056,23.87],.078,shadow,6);
    tube([x+1.34*k,front-.056,22.38],[x+.34*k,front-.056,23.53],.06,shadow,6);
    for(let j=0;j<10;j++){
      const n=y-2.52+j*.56;
      tube([x,n,24.10],[x+k*3.04,n,22.035],.034,0xcf5834,5);
    }
    const cx=x+1.58*k;
    for(let j=0;j<7;j++) {
      const a=cx-.735+j*.21,b=a+.211,colour=j%2?white:red;
      quad([a,front-.14,21.30],[b,front-.14,21.30],[b,front-.71,21.08],[a,front-.71,21.08],colour);
      box((a+b)/2,front-.71,21.022,.211,.048,.12,colour);
    }
    box(cx,front-.178,20.56,1.17,.072,.078,steel);
    box(cx,front-.137,19.74,1.38,.32,.104,wood);
    for(const side of [-1,1]) {
      const ix=x+2.66*k,iy=y+side*1.01;
      box(ix,iy,20.78,.10,1.04,1.24,steel);
      box(ix+k*.062,iy,20.78,.055,.86,1.06,0xe5af59);
      box(ix+k*.098,iy,20.78,.042,.076,1.08,steel);
      box(ix+k*.097,iy,20.88,.042,.89,.074,steel);
      box(ix+k*.12,iy,20.13,.29,1.21,.10,wood);
    }
  }
  // Hand-painted bread crest on the timber gable.
  tube([x,front-.19,22.96],[x,front-.11,22.96],.52,red,20);
  tube([x,front-.205,22.96],[x,front-.19,22.96],.448,cream,20);
  tube([x-.19,front-.22,22.96],[x+.19,front-.22,22.96],.15,wood,10);
  for(const s of [-1,1])tube([x+.17*s,front-.22,22.96],[x+.30*s,front-.22,22.96],.151,wood,10,.048);
  for(const u of [-.125,0,.125])tube([x+u-.044,front-.359,23.03],[x+u+.042,front-.359,22.93],.019,cream,5);
  for(const z of [23.23,23.51,23.79,24.07,24.31])box(x+1.65,y+.86,z,.656,.606,.038,0x913820);
  box(x+1.65,y+.86,24.57,.49,.52,.23,shadow);
  box(x+1.65,y+.86,24.73,.69,.69,.12,rust);
  box(x,front-.28,19.12,1.34,.56,.19,stone);
  tube([x+.38,front-.235,19.93],[x+.38,front-.16,19.93],.057,gold,9);
  for(const side of [-1,1]) {
    const e=x+.69*side;
    box(e,front-.15,20.73,.14,.21,.38,dark);
    box(e,front-.24,20.73,.145,.16,.23,0xffcd6d);
    box(e,front-.24,20.89,.24,.29,.075,steel);
  }
  box(x+1.65,y+.86,24.41,.78,.75,.17,dark);
}

export function mountLift(parent,heightAt) {
  const root=new T.Group();
  root.name="High Lift | Cascade";
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.08,side:T.DoubleSide});
  const draw=(name,build,host=root)=>{
    const g=batch(material);build(g);
    const mesh=g.finish(name);host.add(mesh);return mesh;
  };
  const cabin=draw("Upright cargo cabin",carBody);
  const cargo=draw("Flour sacks",freight,cabin);
  const grip=draw("Rear cable grip",rearGrip);
  const idler=draw("Return rope idler",idlerWheel,grip);
  idler.position.set(0,idlerUp,-1.24);
  const beam=draw("Crossbeam",beamBox);
  const collar=draw("Adjusting collar",g=>{
    g.box(0,2.19,.3,.74,.41,.74,steel);
    for(const z of [.01,.59])g.box(0,2.19,z,.81,.46,.09,red);
    g.box(0,2.47,.3,.48,.19,.49,dark);
    for(const x of [-.37,.37])for(const n of [2.094,2.28]){
      g.tube([x,n,.17],[x*1.16,n,.17],.053,gold,6);
      g.tube([x,n,.43],[x*1.16,n,.43],.053,gold,6);
    }
  });
  const lightMat=new T.MeshBasicMaterial({color:gold});
  const signal=new T.Mesh(new T.CylinderGeometry(.117,.133,.24,9),lightMat);
  signal.name="Motion result lamp";
  // The collar's procedural boxes use east, north, up. Mesh axes use east, up, south.
  signal.position.set(0,.755,-2.04);
  collar.add(signal);
  const ground=(x,n)=>{
    const value=heightAt(x,n);
    if(!Number.isFinite(value))throw new Error("Expected finite local terrain height");
    return value;
  };
  let axles;
  draw("Track and stations",g=>{axles=stations(g,ground);bakery(g);});
  const sheaves=axles.map(([e,n,h],i)=>{
    const wheel=draw(i?"Ridge sheave":"Mill sheave",sheave);
    wheel.position.set(e,h,-n);return wheel;
  });
  function update({travelMm=0,soffitMm=14000,time=0,loaded=true,state="not-proven"}={}) {
    const distance=T.MathUtils.clamp(travelMm,0,39000)/1000;
    cabin.position.set(distance*12/13,4+distance*5/13,0);
    grip.position.copy(cabin.position);
    idler.rotation.z=-2*distance/idlerRadius;
    beam.position.set(18.3,soffitMm/1000,0);
    collar.position.copy(beam.position);
    lightMat.color.setHex(state==="clear"?0x70f5bd:state==="blocked"?0xf73816:0xffbb3b);
    if(state!=="clear")lightMat.color.multiplyScalar(.83+.16*Math.cos(time*3.2));
    cargo.visible=!!loaded;
    for(const wheel of sheaves) wheel.rotation.z=-distance/.69;
  }
  function dispose() {
    root.removeFromParent();
    root.traverse(obj=>{if(obj.isMesh)obj.geometry.dispose();});
    material.dispose();
    lightMat.dispose();
  }
  update();
  parent.add(root);
  return {root,cabin,car:cabin,beam,cargo,sheaves,grip,idler,signal,update,dispose};
}
