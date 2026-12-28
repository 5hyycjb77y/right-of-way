import * as T from "three";
export {move,route,exitPoint,boardPoint,canBoard} from "./walk.js";

// All coordinates below are local metres, +x is forward and +z is the right hand.
// Static details on each joint share a single vertex-coloured draw call.
const palette={
  shell:0xe85b26, orange:0xff8533, ochre:0xffb326, hat:0xffcf43, brim:0xf5aa24,
  cream:0xf9f3d6, silver:0xd6e4d8, lime:0xe4ec65, blue:0x193e47, denim:0x25535a,
  rubber:0x17292f, black:0x0c1b22, glove:0x394e52, leather:0x744a33, skin:0xa9603c,
  face:0xc47c50, hair:0x39271f, lens:0x17576b, glint:0x87dfd5, white:0xffffff
};
const tau=Math.PI*2;
function makePart(parent,name,material,draw,inventory){
  const pos=[],norm=[],cols=[];
  function add(g,color,x,y,z,rz=0,rx=0,ry=0){
    if(rx)g.rotateX(rx);
    if(ry)g.rotateY(ry);
    if(rz)g.rotateZ(rz);
    g.translate(x,y,z);
    const t=new T.Color(palette[color]??color),index=g.index;
    const p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<(index?index.count:p.count);i++){
      const j=index?index.getX(i):i;
      pos.push(p.getX(j),p.getY(j),p.getZ(j));
      norm.push(n.getX(j),n.getY(j),n.getZ(j));
      cols.push(t.r,t.g,t.b);
    }
    g.dispose();
  }
  const box=(color,x,y,z,w,h,d,rz=0,rx=0,ry=0)=>add(new T.BoxGeometry(w,h,d),color,x,y,z,rz,rx,ry);
  // Dimensions describe the full oval. The taper is the top to bottom ratio.
  function oval(color,x,y,z,w,h,d,taper=1,rz=0,rx=0,segments=10){
    const g=new T.CylinderGeometry(.5*taper,.5,1,segments,1,false,Math.PI/segments);
    add(g.scale(w,h,d),color,x,y,z,rz,rx);
  }
  function dome(color,x,y,z,w,h,d){
    add(new T.SphereGeometry(.5,12,5,0,tau,0,Math.PI/2).scale(w,h*2,d),color,x,y,z);
  }
  draw({box,oval,dome});
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute("normal",new T.Float32BufferAttribute(norm,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(cols,3));
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
  inventory.push(geometry);
  return mesh;
}

export function mountOperator(parent){
  const root=new T.Group(); root.name="Landing operator";
  const hand=new T.Group(); hand.name="Upright case grip";
  parent.add(root); root.add(hand);
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:.035});
  const inventory=[material];
  const part=(p,name,draw)=>makePart(p,name,material,draw,inventory);
  const hips=part(root,"Work belt",({oval,box})=>{
    oval("blue",0,0,0,.285,.17,.385,1.01);
    oval("rubber",0,.058,0,.306,.073,.407);
    box("silver",.156,.055,0,.022,.048,.087);
    for(const s of [-1,1]){
      box("leather",-.045,.022,s*.196,.113,.118,.044);
      box("rubber",-.042,.061,s*.203,.12,.037,.051);
    }
  });
  const body=part(root,"Reflective jacket",({oval,box})=>{
    oval("blue",-.006,.094,0,.292,.138,.402,1.03);
    oval("shell",0,.267,0,.303,.402,.405,1.105);
    oval("orange",0,.438,0,.335,.116,.445,.84);
    oval("blue",0,.504,0,.251,.089,.295,.91);
    oval("lime",0,.166,0,.326,.083,.432,1.02);
    oval("silver",0,.166,0,.329,.043,.436,1.02);
    for(const s of [-1,1]){
      // Double vertical harness strips and a dark shoulder yoke.
      oval("shell",0,.424,s*.216,.165,.142,.137,1,0,Math.PI/2);
      for(const face of [-1,1]){
        box("lime",face*.153,.325,s*.108,.025,.255,.057,-face*.055);
        box("cream",face*.167,.325,s*.108,.008,.252,.029,-face*.055);
      }
      box("lime",0,.477,s*.108,.277,.032,.057);
      box("cream",0,.493,s*.108,.279,.007,.029);
    }
    box("rubber",.162,.31,0,.017,.376,.017,-.073);
    box("blue",.178,.345,-.104,.055,.108,.098);
    box("rubber",.197,.424,-.129,.016,.096,.016);
    box("glint",.209,.365,-.103,.008,.027,.064);
    for(let i=0;i<3;i++)box("black",.209,.334-.012*i,-.103,.007,.006,.061);
    box("cream",.17,.385,.082,.017,.044,.089);
    box("blue",.18,.385,.082,.008,.012,.061);
    // Back patch with chevrons visible from the uphill camera.
    box("blue",-.17,.355,0,.026,.107,.164);
    for(const s of [-1,1])box("cream",-.185,.356,s*.032,.007,.018,.083,0,s*.55);
  });
  const head=part(root,"Hard hat, goggles and hearing protection",({oval,box,dome})=>{
    oval("skin",0,.008,0,.132,.124,.139);
    oval("face",.025,.126,0,.215,.205,.195,1.075);
    oval("hair",-.006,.177,0,.218,.149,.225,1.01);
    box("hair",-.061,.083,0,.087,.095,.165);
    oval("hair",.041,.046,0,.178,.048,.181,1.013);
    box("face",.132,.111,0,.045,.042,.038,.16);
    box("skin",.121,.072,0,.026,.015,.062);
    oval("rubber",.008,.159,0,.248,.058,.22);
    box("black",.127,.155,0,.039,.077,.191,-.08);
    for(const s of [-1,1]){
      box("lens",.15,.156,s*.045,.014,.052,.079,-.08,0,s*.07);
      box("glint",.159,.172,s*.045,.004,.009,.068,-.08,0,s*.07);
      box("rubber",-.004,.156,s*.115,.084,.125,.043,-.11);
      box("ochre",-.004,.156,s*.137,.063,.095,.023,-.11);
      box("rubber",-.008,.222,s*.124,.022,.079,.016);
    }
    oval("brim",.031,.226,0,.349,.035,.29,.965,0,0,12);
    dome("hat",.002,.237,0,.288,.121,.275);
    oval("ochre",.002,.262,0,.283,.031,.272,.966,0,0,12);
    box("hat",.008,.353,0,.165,.023,.061);
    box("rubber",.139,.267,0,.044,.059,.091,.10);
    box("cream",.166,.269,0,.016,.041,.064,.10);
    box("white",.176,.27,0,.006,.028,.041,.10);
  });
  const limbs=[];
  for(const side of [-1,1]){
    const name=side>0?"Right ":"Left ";
    const thigh=part(root,name+"thigh",({oval,box})=>{
      oval("blue",0,-.194,0,.204,.416,.18,.84);
      box("denim",-.003,-.225,.085*side,.13,.151,.044);
      box("blue",.002,-.183,.106*side,.143,.047,.019);
    });
    const calf=part(root,name+"knee and shin",({oval,box})=>{
      oval("denim",0,-.179,0,.153,.429,.141,1.196);
      oval("blue",0,-.025,0,.184,.144,.163);
      box("rubber",.073,-.018,0,.051,.143,.136,-.04);
      oval("lime",0,-.239,0,.178,.074,.159,1.015);
      oval("silver",0,-.239,0,.181,.041,.162,1.015);
      oval("rubber",0,-.358,0,.17,.081,.153);
    });
    const boot=part(root,name+"boot",({box,oval})=>{
      box("black",.035,-.080,0,.277,.042,.139);
      box("leather",.034,-.036,0,.256,.068,.136);
      box("rubber",.121,-.034,0,.105,.069,.142);
      oval("leather",-.014,.007,0,.154,.111,.14);
      for(let i=0;i<3;i++)box("ochre",.065,.004+.015*i,0,.014,.009,.092,.15);
    });
    const upper=part(root,name+"sleeve",({oval,dome})=>{
      oval("shell",0,-.122,0,.13,.305,.131,1.166);
      dome("orange",0,.007,0,.155,.078,.152);
      oval("lime",0,-.145,0,.148,.074,.15,1.018);
      oval("cream",0,-.145,0,.15,.037,.153,1.018);
      oval("blue",0,-.27,0,.14,.088,.136);
    });
    const fore=part(root,name+"cuff",({oval})=>{
      oval("blue",0,-.116,0,.102,.275,.104,1.235);
      oval("shell",0,-.095,0,.123,.143,.122,1.07);
      oval("rubber",0,-.222,0,.119,.066,.118);
      oval("silver",0,-.205,0,.12,.017,.12);
    });
    const glove=part(root,name+"glove",({oval,box})=>{
      oval("glove",0,0,0,.122,.126,.097,1.03);
      box("rubber",.018,-.021,-.026*side,.082,.071,.057);
      box("ochre",.014,.018,.042*side,.076,.041,.015);
      box("glove",.05,.013,-.03*side,.043,.06,.048,-.35);
    });
    limbs.push({side,thigh,calf,boot,upper,fore,glove});
  }
  // A small contact ellipse grounds the boots when the host disables shadow maps.
  const shadeGeo=new T.CircleGeometry(1,22),shadeMat=new T.MeshBasicMaterial({
    color:0x10252b,transparent:true,opacity:.19,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  });
  inventory.push(shadeGeo,shadeMat);
  const shade=new T.Mesh(shadeGeo,shadeMat); shade.rotation.x=-Math.PI/2;
  shade.name="Boot contact"; shade.scale.set(.315,.25,1);shade.position.y=.009;root.add(shade);
  // Two-bone planar chain, measured from the downward vertical. Knees bend
  // toward the toe and elbows bend behind the hand.
  function chain(first,second,x,y,z,tx,ty,l1,l2,bend){
    const dx=tx-x,dy=ty-y,d=Math.max(.0001,Math.hypot(dx,dy));
    const angle=Math.atan2(dx,-dy);
    const a=angle+bend*Math.acos(T.MathUtils.clamp((d*d+l1*l1-l2*l2)/(2*d*l1),-1,1));
    first.position.set(x,y,z);first.rotation.z=a;
    const kx=x+l1*Math.sin(a),ky=y-l1*Math.cos(a);
    second.position.set(kx,ky,z);second.rotation.z=Math.atan2(tx-kx,ky-ty);
    second.scale.y=Math.hypot(tx-kx,ty-ky)/l2;
  }
  let phase=0,priorTime,weight=0;
  function update({e=-12.5,n=-9,heading=0,speed=0,held=false,time=0}={}){
    root.position.set(e,4,-n);root.rotation.y=heading;
    const dt=priorTime==null||time<priorTime?0:Math.min(.12,time-priorTime);
    const moving=Math.min(1,Math.abs(speed)/1.15);
    weight=priorTime==null?moving:weight+(moving-weight)*(1-Math.exp(-dt*17));
    priorTime=time;
    // During stance a boot travels back at the character's forward speed.
    // The returning foot rises in a smooth arc. Cap cadence for fast dashes.
    const reach=.295+.05*T.MathUtils.clamp((Math.abs(speed)-2.45)/.85,0,1);
    const frequency=Math.min(2.4,Math.abs(speed)/(4*reach*Math.max(weight,.2)));
    phase=(phase+dt*tau*frequency)%tau;
    const bob=-.024*weight*Math.cos(phase*2),breath=.004*Math.sin(2.7*time);
    const hipY=.892+bob,lean=.045*weight;
    hips.position.set(0,hipY,0);
    body.position.set(0,hipY+breath,0);body.rotation.z=-lean;
    body.rotation.y=-.075*weight*Math.sin(phase);
    head.position.set(.022+lean*.49,hipY+.552+breath,0);
    head.rotation.y=.08*Math.sin(1.47*time)*(1-weight);
    head.rotation.z=.022*Math.sin(time*1.8)-.026*weight;
    for(const {side,thigh,calf,boot,upper,fore,glove} of limbs){
      const cycle=(phase/tau+(side>0?0:.5))%1,u=2*cycle-1;
      const stride=(u<0?1-4*cycle:-1+2*u*u*(3-2*u))*weight;
      const lift=u<0?0:Math.sin(Math.PI*u)**2*weight;
      const ankleX=reach*stride-.012,ankleY=.103+.126*lift;
      const z=.11*side;
      chain(thigh,calf,0,hipY,z,ankleX,ankleY,.401,.407,1);
      boot.position.set(ankleX,ankleY,z);
      boot.rotation.z=-.28*lift;
      const carry=held&&side>0,armZ=(carry ? .326 : .272)*side;
      const gx=carry ? .078-.022*stride : .053-.252*stride;
      const gy=hipY+(carry?-.021+.008*lift:-.047+.064*Math.abs(stride))+breath;
      chain(upper,fore,.012+lean*.4,hipY+.424+breath,armZ,gx,gy,.275,.282,-1);
      glove.position.set(gx,gy,armZ);
      glove.rotation.z=carry?0:fore.rotation.z*.5;
      if(side>0)hand.position.copy(glove.position);
    }
    shade.scale.x=.315+.08*weight;
  }
  update();
  return {root,hand,update,dispose(){
    root.removeFromParent();
    for(const resource of inventory)resource.dispose();
  }};
}
