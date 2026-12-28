import * as T from 'three';
import {batchRigid} from './rig/batch.js';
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

export function seatedParts(){
  const root=new T.Group()
  root.name="Service driver"
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:.035});
  const inventory=[material];
  const part=(p,name,draw)=>makePart(p,name,material,draw,inventory);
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
    limbs.push({side,upper,fore,glove});
  }
  return {root,body,head,limbs,material}
}


// Reuse Access's jacket, gloves, radio, ear defenders and helmet. Only the
// upper body is exposed above the opaque lower cab in the donor vehicle.
export function seatDriver(cab) {
  const {root,head,body,limbs,material}=seatedParts()
  root.position.set(2.206,1.134,.44)
  root.scale.set(.94,.86,.94)
  head.position.set(.034,.475,0)
  body.rotation.z=-.044
  const down=new T.Vector3(0,-1,0)
  function arm(mesh,a,b,length) {
    mesh.position.copy(a)
    const v=b.clone().sub(a)
    mesh.scale.y=v.length()/length
    mesh.quaternion.setFromUnitVectors(down,v.normalize())
  }
  for(const {side,upper,fore,glove} of limbs) {
    const shoulder=new T.Vector3(.024,.445,side*.235)
    const elbow=new T.Vector3(.127,.242,side*.247)
    const grip=new T.Vector3(.312,.414,side*.154)
    arm(upper,shoulder,elbow,.27)
    arm(fore,elbow,grip,.229)
    glove.position.copy(grip)
    glove.rotation.x=side*.32
  }
  // Bake only the fixed seated pose. The neck can still turn independently.
  const parts=root.children.filter(o=>o!==head)
  const geometry=new T.BufferGeometry()
  for(const o of parts) {
    o.updateMatrix()
    o.geometry.applyMatrix4(o.matrix)
  }
  for(const attr of ['position','normal','color']) {
    const buffers=parts.map(m=>m.geometry.attributes[attr].array)
    const data=new Float32Array(buffers.reduce((n,b)=>n+b.length,0))
    let at=0
    for(const b of buffers){data.set(b,at);at+=b.length}
    geometry.setAttribute(attr,new T.BufferAttribute(data,3))
  }
  for(const o of parts){o.removeFromParent();o.geometry.dispose()}
  const seated=new T.Mesh(geometry,material)
  seated.name='Jacket and hands on the wheel'
  seated.receiveShadow=true
  root.add(seated)
  cab.add(root)
  return {root,head}
}


// A parked object is one rigid frame. Retain the material objects for
// emissive lenses and labels so their host-driven state remains independent.
export function park(root) {
  batchRigid({root,wheels:[],update(){}})
  return root
}

export function finish(color,roughness=.49,metalness=.16,extra={}) {
  return new T.MeshStandardMaterial({color,roughness,metalness,...extra})
}

// Chamfered hard-shell panels. The normalized grid is expanded to leave a
// narrow edge band on each side, independent of the panel's aspect ratio.
function softBox(w,h,d,r) {
  const g=new T.BoxGeometry(2,2,2,3,3,3)
  const pos=g.attributes.position,normal=g.attributes.normal
  const p=new T.Vector3(),q=new T.Vector3(),half=[w/2,h/2,d/2]
  r=Math.min(r,...half.map(a=>a*.9))
  for(let i=0;i<pos.count;i++) {
    p.fromBufferAttribute(pos,i)
    for(let j=0;j<3;j++) {
      const value=p.getComponent(j),edge=half[j]-r
      p.setComponent(j,Math.sign(value)*(Math.abs(value)===1?half[j]:edge))
      q.setComponent(j,Math.sign(value)*edge)
    }
    p.sub(q).normalize()
    normal.setXYZ(i,p.x,p.y,p.z)
    p.multiplyScalar(r).add(q)
    pos.setXYZ(i,p.x,p.y,p.z)
  }
  return g
}

export function parts(root) {
  function mesh(g,m,x,y,z,rotation) {
    const object=new T.Mesh(g,m)
    object.position.set(x,y,z)
    if(rotation)object.rotation.set(...rotation)
    object.castShadow=object.receiveShadow=true
    root.add(object)
    return object
  }
  const box=(m,x,y,z,w,h,d,r=0,rotation)=>mesh(
    r>=.006?softBox(w,h,d,r):new T.BoxGeometry(w,h,d),m,x,y,z,rotation)
  function placard(m,x,y,z,w,h,d) {
    const panel=box(m,x,y,z,w,h,d)
    const {normal,uv}=panel.geometry.attributes
    // Use solid background on the thin edges so the print stays on the faces.
    for(let i=0;i<uv.count;i++)if(normal.getZ(i)===0)uv.setXY(i,.012,.012)
    return panel
  }
  function cyl(m,x,y,z,r,len,axis='y',segments=12,top=r) {
    const geo=new T.CylinderGeometry(top,r,len,segments)
    if(axis==='x')geo.rotateZ(-Math.PI/2)
    if(axis==='z')geo.rotateX(Math.PI/2)
    return mesh(geo,m,x,y,z)
  }
  function ring(m,x,y,z,r,t,axis='z',steps=24) {
    const geo=new T.TorusGeometry(r,t,6,steps)
    if(axis==='x')geo.rotateY(Math.PI/2)
    if(axis==='y')geo.rotateX(Math.PI/2)
    return mesh(geo,m,x,y,z)
  }
  return {mesh,box,cyl,ring,placard}
}

export function stencil(text,background,fg,icon=false) {
  if(typeof document==='undefined')return finish(background)
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=144
  const g=canvas.getContext('2d')
  g.fillStyle=background
  g.fillRect(0,0,512,144)
  g.fillStyle=fg
  g.textBaseline='middle'
  g.textAlign='center'
  g.font='900 90px sans-serif'
  if(icon) {
    g.beginPath()
    for(const [i,[x,y]] of [[70,12],[110,12],[79,62],[117,62],[46,134],[63,82],[29,82]].entries()) {
      if(i)g.lineTo(x,y)
      else g.moveTo(x,y)
    }
    g.closePath()
    g.fill()
  }
  g.fillText(text,icon?318:256,76,icon?340:458)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return finish(0xffffff,.45,.08,{map})
}

export function release(root) {
  const resources=new Set()
  root.traverse(o=>{
    if(!o.isMesh)return
    resources.add(o.geometry)
    resources.add(o.material)
    for(const value of Object.values(o.material))if(value?.isTexture)resources.add(value)
  })
  for(const r of resources)r.dispose()
  root.removeFromParent()
}


// Values in the donor pickup's local metres, +X to the grille and +Y up.
export function fitServiceBed(body) {
  const {box,cyl,ring,mesh,placard}=parts(body)
  const petrol=finish(0x163d42),cream=finish(0xf5e8c9,.37,.12)
  const orange=finish(0xdc582d,.43,.16),gold=finish(0xfbb132,.43,.14)
  const rubber=finish(0x142328,.8,.05),steel=finish(0x657e80,.32,.54)
  const bright=finish(0xc1c9c0,.31,.64),foam=finish(0x273b3a,.92,.01)
  const black=finish(0x102023,.68,.11)
  const tag=stencil('REPAIR  07','#173b40','#fff2d3')
  const status=finish(0xffc251,.31,.16,{emissive:0xff9b18,emissiveIntensity:.7})
  // Long depot stripe, wheel-arch accents and split gull-wing lockers on
  // the bed rails. Flashing, trim and hardware read from both sides.
  for(const sign of [-1,1]) {
    const Z=sign*.904
    box(cream,-.125,1.294,sign*.999,2.025,.100,.014)
    box(orange,-.125,1.21,sign*.999,2.025,.043,.016)
    box(petrol,-.1,1.565,Z,1.995,.228,.294,.015)
    box(steel,-.1,1.679,Z,2.023,.032,.312,.006)
    box(orange,-.1,1.467,sign*1.056,1.935,.022,.009)
    for(const x of [-.586,.39]) {
      box(cream,x,1.575,sign*1.055,.934,.168,.020,.006)
      box(rubber,x,1.585,sign*1.070,.155,.061,.014,.004)
      box(bright,x,1.590,sign*1.080,.102,.014,.011)
      for(const h of [-.34,.34])box(steel,x+h,1.507,sign*1.068,.079,.020,.014)
    }
    placard(tag,-.227,1.09,sign*1.004,.566,.138,.009)
    box(cream,3.94,1.271,sign*.984,1.163,.079,.014)
    box(orange,3.94,1.202,sign*.984,1.163,.030,.016)
    // High-visibility rear markers and cab-side pin stripe.
    for(const x of [-.983,-.817,.551,.725])box(gold,x,1.116,sign*1.004,.090,.043,.014)
    box(cream,1.636,.908,sign*1.001,.835,.038,.013)
    for(const x of [1.29,1.434,1.578])
      box(orange,x,1.076,sign*.998,.059,.194,.012,0,[0,0,-.53])
    for(const x of [-.82,.67]) {
      box(steel,x,1.923,sign*.829,.063,.474,.063)
      box(black,x,1.718,sign*.829,.126,.049,.12,.007)
      box(bright,x,1.765,sign*.829,.086,.039,.08)
    }
  }
  for(const x of [-.82,.67,2.42]) {
    box(steel,x,2.177,0,.082,.060,1.835,.009)
    for(const sign of [-1,1]) {
      box(rubber,x,2.178,sign*.92,.088,.068,.051)
      if(x>1) {
        box(rubber,x,1.964,sign*.728,.173,.049,.12,.008)
        box(steel,x,2.065,sign*.728,.065,.19,.060)
      }
    }
  }
  // A lashed extension ladder. Keep the amber bar and the southern work
  // light clear from the incoming player's side.
  for(const z of [.172,.694]) {
    box(gold,.691,2.251,z,3.82,.087,.056,.008)
    box(bright,.691,2.308,z,3.64,.038,.043)
    for(const x of [-1.192,2.574])box(orange,x,2.252,z,.092,.108,.071,.008)
  }
  for(let i=0;i<13;i++) {
    const x=-1.064+i*.292
    cyl(bright,x,2.262,.433,.020,.501,'z',8)
  }
  for(const x of [-.82,2.42]) {
    box(orange,x,2.339,.433,.079,.022,.607)
    for(const z of [.128,.738])box(orange,x,2.254,z,.079,.175,.022)
    box(rubber,x,2.356,.58,.085,.023,.097)
    box(bright,x,2.370,.58,.064,.013,.062)
  }
  // Mobile cable drum with a crank, retaining discs and separate turns
  // of yellow cable. The visible face looks aft over the open gate.
  for(const z of [-.326,.326]) {
    box(steel,.110,1.041,z,.095,.337,.072)
    box(rubber,.110,.896,z,.523,.050,.115)
  }
  cyl(black,.112,1.236,0,.302,.314,'x',22)
  for(let i=0;i<8;i++)ring(gold,-.013+i*.038,1.236,0,.292,.021,'x',24)
  for(const x of [-.072,.294]) {
    cyl(orange,x,1.236,0,.338,.037,'x',24)
    cyl(petrol,x-.021,1.236,0,.269,.024,'x',24)
    ring(bright,x-.038,1.236,0,.252,.010,'x')
    for(let k=0;k<6;k++) {
      const a=k*Math.PI/3
      cyl(steel,x-.036,1.236+.185*Math.cos(a),.185*Math.sin(a),.035,.023,'x',8)
    }
  }
  cyl(steel,-.136,1.236,0,.077,.145,'x')
  box(bright,-.205,1.153,0,.030,.194,.035)
  cyl(rubber,-.264,1.080,0,.024,.123,'x')
  // Two stacked cones at the bulkhead and a secured field extinguisher.
  for(let i=0;i<2;i++) {
    const y=.895+i*.077
    box(rubber,.605,y,.423,.364,.041,.356,.009)
    cyl(orange,.605,y+.321,.423,.139,.608,'y',16,.037)
    cyl(cream,.605,y+.412,.423,.089,.110,'y',16,.070)
  }
  cyl(orange,.573,1.202,-.433,.116,.589,'y',16)
  cyl(steel,.573,1.531,-.433,.086,.077,'y',14,.042)
  for(const y of [1.003,1.358])cyl(rubber,.573,y,-.433,.121,.034,'y',16)
  box(rubber,.568,1.615,-.433,.223,.044,.052,.006)
  box(cream,.448,1.182,-.433,.008,.160,.111)
  // The rear cabinet sits inside the bed. One drawer slides out onto
  // the tailgate and exposes a socket rail, two spanners and a driver.
  // Leave room for the closed gate and the reel crank.
  const cabinetFirst=body.children.length
  box(steel,-.724,1.050,0,.748,.353,1.051,.018)
  box(cream,-.725,1.239,0,.783,.040,1.119,.009)
  box(petrol,-1.107,1.120,0,.025,.164,.995,.009)
  box(bright,-1.136,1.123,0,.035,.028,.345,.008)
  box(status,-1.125,1.139,.388,.017,.045,.081,.004)
  for(const part of body.children.slice(cabinetFirst))part.position.x+=.084
  const trayFirst=body.children.length
  box(steel,-1.338,.937,0,.455,.070,.946,.009)
  box(foam,-1.338,.974,0,.430,.018,.909,.006)
  box(orange,-1.583,.947,0,.049,.102,.984,.007)
  box(rubber,-1.617,.953,0,.031,.041,.339,.005)
  for(let i=0;i<9;i++) {
    const z=-.368+i*.089,r=.021+i*.0018
    cyl(bright,-1.203,1.012,z,r,.069,'y',10)
    cyl(black,-1.203,1.049,z,r*.62,.009,'y',6)
  }
  for(const x of [-1.323,-1.418]) {
    box(bright,x,.996,.125,.029,.019,.383)
    for(const z of [-.077,.331])ring(bright,x,.997,z,.037,.010,'y',10)
  }
  box(gold,-1.413,1.000,-.280,.088,.039,.205,.012)
  cyl(bright,-1.413,.999,-.148,.011,.089,'z',8)
  const tray=new T.Group()
  tray.name='Sliding service drawer'
  for(const part of body.children.slice(trayFirst))tray.add(part)
  body.add(tray)
  // Protective boot and a tall, ribbed amber beacon on the near rail.
  const lens=finish(0xf9a122,.25,.12,{emissive:0xff8207,emissiveIntensity:1.3})
  cyl(rubber,.669,2.230,-.727,.116,.061,'y',18)
  cyl(lens,.669,2.346,-.727,.091,.173,'y',20,.084)
  mesh(new T.SphereGeometry(.084,16,5,0,2*Math.PI,0,Math.PI/2),lens,.669,2.432,-.727)
  for(const y of [2.277,2.394])ring(steel,.669,y,-.727,.092,.006,'y',20)
  return {lens,status,tray}
}


// Host attaches the grip 296 mm above the bottom centre. The tool case is
// never added to the truck, preventing a duplicate when it changes hands.
export function makeKit() {
  const root=new T.Group()
  root.name='Restart kit · 8 kg'
  root.userData={massKg:8,sizeM:[.5,.32,.25],grip:[0,.296,0]}
  const {box,cyl,placard}=parts(root)
  const shell=finish(0xed5b24,.42,.15),rubber=finish(0x142c31,.8,.03)
  const golden=finish(0xffba38,.43,.1),metal=finish(0xb6c4bd,.32,.59)
  const tag=stencil('8 kg','#17383a','#ffefc7',true)
  box(shell,0,.100,0,.480,.169,.230,.022)
  box(rubber,0,.174,0,.490,.020,.244,.007)
  box(shell,0,.201,0,.481,.045,.238,.012)
  box(golden,0,.214,0,.424,.025,.196,.009)
  for(const sign of [-1,1]) {
    for(const end of [-1,1]) {
      const x=end*.226,z=sign*.102
      box(rubber,x,.030,z,.048,.060,.046,.007)
      box(rubber,x,.195,z,.048,.059,.046,.006)
      box(rubber,end*.235,.109,sign*.111,.021,.137,.026,.004)
      box(metal,end*.153,.175,sign*.118,.054,.069,.010,.003)
      box(rubber,end*.153,.181,sign*.123,.034,.022,.004)
      cyl(metal,end*.153,.196,sign*.120,.005,.055,'x',8)
      cyl(rubber,end*.153,.152,sign*.122,.004,.004,'z',8)
      box(shell,end*.099,.101,sign*.116,.013,.103,.013,.004)
    }
    placard(tag,0,.111,sign*.118,.178,.057,.006)
    box(rubber,sign*.092,.252,0,.030,.088,.033,.007)
    box(metal,sign*.092,.234,0,.055,.016,.052,.005)
    cyl(rubber,sign*.091,.296,0,.021,.032,'x')
    for(let k=-1;k<=1;k++)box(shell,sign*.171,.226,k*.056,.080,.014,.014,.004)
  }
  cyl(rubber,0,.296,0,.024,.138,'x',16)
  for(const x of [-.074,.074])cyl(metal,x,.296,0,.0238,.012,'x',16)
  return park(root)
}
