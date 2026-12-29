// Adapted from the Transport 12 yard/Rigs/skid.js geometry for the XL rig helpers.
// The game supplies joint travel, wheel distances and the cab occupant.
import * as THREE from "three";
import {batchRigid} from "../high-lift/rig/batch.js";
import {
  clamp01, lerp, createPalette, addMesh, addBox, addCyl,
  createExtrudedProfile, createWheelAssembly, createPinJoint,
  createHydraulicCylinder,
} from "../high-lift/rig/rig-helpers.js";

const WHEELBASE=1.12, TRACK=1.46, WHEEL_R=.4;
const ARM_PIVOT=[-.32,1.48], BKT_LOCAL=[2.18,-1.24];
const LIFT_BASE=[-.26,.56], LIFT_ARM=[.72,-.18], TILT_ARM=[1.43,-.42], TILT_BKT=[.14,.22];
const paint=(color,roughness=.55,metalness=.14)=>new THREE.MeshStandardMaterial({color,roughness,metalness});

/** A detailed compact track loader. Origin is the rear axle centre at ground. */
export function makeSkid(){
  const root=new THREE.Group();root.name="Skid 01";
  const pal=createPalette({
    whitePaint:paint(0xd9e2e3,.48,.1), amberOrange:paint(0x176979,.4,.16),
    utilityTeal:paint(0x176979,.4,.16), safetyYellow:paint(0xe5ad42,.42,.13),
    darkSlate:paint(0x26343c,.64,.31), chassisSteel:paint(0x34434a,.64,.4),
    meshSteel:paint(0x526269,.72,.24), gunmetal:paint(0x505b60,.52,.48),
    rubberDark:paint(0x161b1d,.9,.02), rubberTread:paint(0x111719,.93,.015),
  });
  const chassis=new THREE.Group();chassis.name="Teal chassis";root.add(chassis);
  const tub=createExtrudedProfile([
    [-.58,.44],[-.42,.22],[1.28,.22],[1.44,.38],[1.42,.72],[.22,.74],[-.66,.72],[-.68,.56],
  ],1.04,{bevelSize:.018,bevelThickness:.018});
  addMesh(chassis,tub,pal.utilityTeal,{name:"ChassisTub"});
  for(const side of [-1,1]){
    addBox(chassis,1.82,.06,.12,pal.darkSlate,{pos:[.46,.73,side*.52]});
    addBox(chassis,.14,.05,.02,pal.amberLens,{pos:[1.14,.56,side*.535],castShadow:false});
    addBox(chassis,.18,.18,.12,pal.chassisSteel,{pos:[LIFT_BASE[0],LIFT_BASE[1],side*.5]});
    addCyl(chassis,.045,.045,.06,10,pal.gunmetal,{axis:"z",pos:[-.67,.48,side*.34]});
  }
  addBox(chassis,.14,.22,1.12,pal.chassisSteel,{pos:[-.66,.56,0]});
  addBox(chassis,.018,.09,.94,pal.safetyYellow,{pos:[-.735,.56,0],castShadow:false});
  addBox(chassis,.16,.04,.66,pal.gunmetal,{pos:[1.44,.38,0]});
  addBox(chassis,.14,.012,.62,pal.diamondPlate,{pos:[1.44,.405,0],castShadow:false});
  addBox(chassis,.018,.055,.58,pal.safetyYellow,{pos:[1.52,.38,0],castShadow:false});

  const wheels=[], wheelSpecs=[[0,"WheelRL",-1],[0,"WheelRR",1],[WHEELBASE,"WheelFL",-1],[WHEELBASE,"WheelFR",1]];
  for(const [wx,name,side] of wheelSpecs){
    addCyl(chassis,.11,.12,.18,12,pal.chassisSteel,{axis:"z",pos:[wx,WHEEL_R,side*.55]});
    const wheel=createWheelAssembly(pal,{radius:WHEEL_R,width:.28,rimRadius:.21,treadCount:20,lugCount:8,
      rimMat:pal.gunmetal,hubMat:pal.darkSlate,sideSign:side,treadStyle:"chevron",name});
    wheel.position.set(wx,WHEEL_R,side*TRACK*.5);root.add(wheel);wheels.push(wheel);
  }

  const hood=createExtrudedProfile([
    [-.68,.7],[.22,.72],[.2,1.48],[-.14,1.48],[-.58,1.24],[-.7,.92],
  ],.92,{bevelSize:.02,bevelThickness:.02});
  addMesh(chassis,hood,pal.darkSlate,{name:"Rear power hood"});
  addBox(chassis,.035,.4,.66,pal.meshSteel,{pos:[-.67,.95,0],rot:[0,0,-.24],castShadow:false,name:"Radiator grille"});
  for(const side of [-1,1]){
    addBox(chassis,.04,.07,.14,pal.darkSlate,{pos:[-.63,1.18,side*.36],rot:[0,0,-.25]});
    addBox(chassis,.02,.045,.07,pal.taillight,{pos:[-.65,1.18,side*.38],rot:[0,0,-.25],castShadow:false});
    const tower=createExtrudedProfile([[-.5,.72],[-.14,.72],[-.22,1.58],[-.42,1.58]],.12,{bevelSize:.01,bevelThickness:.01});
    addMesh(chassis,tower,pal.darkSlate,{pos:[0,0,side*.53]});
    addBox(chassis,.18,.14,.03,pal.safetyYellow,{pos:[-.32,1.24,side*.595],castShadow:false});
    createPinJoint(chassis,{pos:[ARM_PIVOT[0],ARM_PIVOT[1],side*.53],radius:.034,length:.16,pinMat:pal.zincPin,capMat:pal.gunmetal});
    const badge=new THREE.Group();badge.name="Fleet 01 / side "+side;badge.position.set(.04,.92,side*.586);if(side<0)badge.rotation.y=Math.PI;
    const ink=paint(0xd9e2e3,.56,.06), bar=(x,y,w,h)=>addBox(badge,w,h,.009,ink,{pos:[x,y,0],castShadow:false});
    bar(-.11,.055,.075,.012);bar(-.11,-.055,.075,.012);bar(-.145,0,.012,.105);bar(-.075,0,.012,.105);
    bar(-.014,0,.012,.11);bar(-.026,.05,.036,.012);bar(-.014,-.055,.06,.012);
    chassis.add(badge);
  }

  const cab=new THREE.Group();cab.name="FOPS / ROPS";root.add(cab);
  const roofY=1.98,sideX=.43;
  addBox(cab,.96,.06,.86,pal.darkSlate,{pos:[.58,.74,0]});
  addBox(cab,.88,.07,.9,pal.darkSlate,{pos:[.52,roofY,0]});
  addBox(cab,.82,.035,.86,pal.safetyYellow,{pos:[.5,roofY+.048,0]});
  addBox(cab,.42,.014,.62,pal.gunmetal,{pos:[.56,roofY+.01,0],castShadow:false});
  for(let i=0;i<6;i++)addBox(cab,.018,.02,.66,pal.meshSteel,{pos:[.37+i*.075,roofY+.03,0],castShadow:false});
  for(const side of [-1,1]){
    addBox(cab,.07,1.26,.07,pal.darkSlate,{pos:[.13,1.35,side*sideX]});
    addBox(cab,.07,1.3,.07,pal.darkSlate,{pos:[.99,1.34,side*sideX],rot:[0,0,.13]});
    addBox(cab,.94,.18,.045,pal.darkSlate,{pos:[.58,.83,side*sideX]});
    for(let i=0;i<5;i++)addCyl(cab,.004,.004,.94,6,pal.meshSteel,{pos:[.25+i*.15,1.43,side*(sideX+.008)],castShadow:false});
    for(let j=0;j<4;j++)addCyl(cab,.004,.004,.7,6,pal.meshSteel,{axis:"x",pos:[.56,1.08+j*.18,side*(sideX+.008)],castShadow:false});
    addBox(cab,.065,.055,.1,pal.darkSlate,{pos:[.93,roofY+.055,side*.3]});
    addBox(cab,.012,.04,.075,pal.headlight,{pos:[.97,roofY+.055,side*.3],castShadow:false});
  }
  addBox(cab,.015,.44,.72,pal.glass,{pos:[.15,1.72,0],castShadow:false});
  addBox(cab,.017,1.18,.72,pal.glass,{pos:[1.01,1.36,0],rot:[0,0,.13],castShadow:false});
  const beacon=new THREE.Group();
  addCyl(beacon,.055,.064,.075,12,pal.amberLens,{pos:[0,.07,0],castShadow:false});
  addMesh(beacon,new THREE.SphereGeometry(.054,10,6,0,Math.PI*2,0,Math.PI*.5),pal.amberLens,{pos:[0,.105,0],castShadow:false});
  beacon.position.set(.24,roofY+.065,0);cab.add(beacon);
  addBox(cab,.38,.1,.42,pal.seatFabric,{pos:[.46,1.04,0]});
  addBox(cab,.1,.44,.4,pal.seatFabric,{pos:[.28,1.28,0],rot:[0,0,.16]});
  addBox(cab,.36,.24,.38,pal.interiorDark,{pos:[.44,.88,0]});
  addCyl(cab,.018,.018,.62,8,pal.safetyYellow,{axis:"z",pos:[.68,1.26,0],castShadow:false});
  for(const side of [-1,1]){
    addCyl(cab,.012,.014,.26,8,pal.darkSlate,{pos:[.74,1.16,side*.26],rot:[0,0,-.2],castShadow:false});
    addBox(cab,.04,.07,.036,pal.safetyYellow,{pos:[.78,1.29,side*.26],castShadow:false});
  }
  const operator=new THREE.Group();operator.name="Skid operator";cab.add(operator);
  addBox(operator,.32,.37,.3,pal.utilityTeal,{pos:[.36,1.45,0]});
  addBox(operator,.23,.18,.235,pal.safetyYellow,{pos:[.36,1.53,.012]});
  const skin=paint(0xb77e5c,.86,.02);addMesh(operator,new THREE.SphereGeometry(.105,10,8),skin,{pos:[.48,1.69,0]});
  addMesh(operator,new THREE.SphereGeometry(.13,12,8,0,Math.PI*2,0,Math.PI*.5),pal.safetyYellow,{pos:[.48,1.77,0],scale:[1,.48,1.08]});
  addBox(operator,.24,.026,.255,pal.darkSlate,{pos:[.48,1.765,0]});
  for(const side of [-1,1])addCyl(operator,.012,.012,.25,7,pal.utilityTeal,{axis:"x",pos:[.57,1.53,side*.12],rot:[0,0,-.25]});

  const arms=new THREE.Group();arms.name="Lift arms";arms.position.set(ARM_PIVOT[0],ARM_PIVOT[1],0);root.add(arms);
  const armProfile=createExtrudedProfile([[-.1,.09],[1.9,-.24],[2.25,-1.2],[2.14,-1.32],[1.76,-.44],[-.1,-.09]],.075,{bevelSize:.01,bevelThickness:.01});
  for(const side of [-1,1]){
    addMesh(arms,armProfile,pal.whitePaint,{pos:[0,0,side*.53]});
    addBox(arms,.14,.12,.09,pal.whitePaint,{pos:[LIFT_ARM[0],LIFT_ARM[1]+.03,side*.53]});
    addBox(arms,.14,.12,.14,pal.darkSlate,{pos:[TILT_ARM[0],TILT_ARM[1],side*.48]});
    addBox(arms,.24,.06,.01,pal.safetyYellow,{pos:[1.76,-.34,side*.575],rot:[0,0,-.18],castShadow:false});
    addCyl(arms,.01,.01,1.56,8,pal.gunmetal,{axis:"x",pos:[.9,-.07,side*.485],rot:[0,0,-.18],castShadow:false});
    createPinJoint(arms,{pos:[BKT_LOCAL[0],BKT_LOCAL[1],side*.53],radius:.028,length:.16,pinMat:pal.zincPin,capMat:pal.gunmetal});
  }
  addCyl(arms,.052,.052,1.08,12,pal.whitePaint,{axis:"z",pos:[1.96,-1.16,0]});
  for(const side of [-1,1])addMesh(arms,new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(.04,-.04,side*.47),new THREE.Vector3(.22,-.18,side*.46),new THREE.Vector3(.55,-.12,side*.48),
  ]),10,.012,6,false),pal.hoseBlack,{castShadow:false});

  const bucket=new THREE.Group();bucket.name="Bucket";bucket.position.set(BKT_LOCAL[0],BKT_LOCAL[1],0);arms.add(bucket);
  const bktW=1.76;
  addBox(bucket,.72,.032,bktW,pal.darkSlate,{pos:[.36,-.215,0]});
  addBox(bucket,.1,.024,bktW+.02,pal.gunmetal,{pos:[.75,-.22,0],rot:[0,0,-.08]});
  addBox(bucket,.035,.58,bktW,pal.darkSlate,{pos:[-.015,.07,0],rot:[0,0,.08]});
  addBox(bucket,.06,.035,bktW,pal.safetyYellow,{pos:[.02,.36,0]});
  for(let i=-3;i<=3;i++)addBox(bucket,.022,.09,.022,pal.darkSlate,{pos:[-.01,.41,i*.22],castShadow:false});
  addBox(bucket,.028,.028,bktW*.92,pal.darkSlate,{pos:[-.01,.455,0],castShadow:false});
  const cheek=createExtrudedProfile([[0,-.23],[.78,-.23],[.75,-.17],[.16,.35],[-.04,.35]],.028,{bevelSize:.005,bevelThickness:.005});
  for(const side of [-1,1]){
    addMesh(bucket,cheek,pal.darkSlate,{pos:[0,0,side*(bktW*.5-.014)]});
    addBox(bucket,.06,.28,.08,pal.chassisSteel,{pos:[-.05,.05,side*.53]});
    addBox(bucket,.18,.12,.06,pal.chassisSteel,{pos:[TILT_BKT[0]-.03,TILT_BKT[1],side*.44]});
    addCyl(bucket,.014,.014,.14,8,pal.safetyRed,{pos:[-.06,.24,side*.28],rot:[.3*side,0,0],castShadow:false});
  }
  const soilGroup=new THREE.Group();soilGroup.name="Visible bucket load";soilGroup.position.set(.36,-.2,0);bucket.add(soilGroup);
  const mound=new THREE.SphereGeometry(.46,12,8,0,Math.PI*2,0,Math.PI*.5);mound.scale(.74,.88,1.78);
  addMesh(soilGroup,mound,pal.woodCrate);
  for(const [x,y,z,r] of [[-.08,.28,-.34,.13],[.1,.22,.26,.12],[.02,.34,.04,.14],[.18,.14,-.12,.1]])
    addMesh(soilGroup,new THREE.DodecahedronGeometry(r,0),pal.clay,{pos:[x,y,z],castShadow:false});

  const liftCyls=[-1,1].map(side=>{
    const c=createHydraulicCylinder(pal,{barrelRadius:.042,rodRadius:.024,barrelLength:.86,rodLength:.82,clevisWidth:.075,name:side<0?"LiftCylL":"LiftCylR"});
    root.add(c.group);return {c,side,base:new THREE.Vector3(LIFT_BASE[0],LIFT_BASE[1],side*.53),rod:new THREE.Vector3()};
  });
  const tiltCyls=[-1,1].map(side=>{
    const c=createHydraulicCylinder(pal,{barrelRadius:.036,rodRadius:.02,barrelLength:.78,rodLength:.74,clevisWidth:.068,name:side<0?"TiltCylL":"TiltCylR"});
    arms.add(c.group);return {c,side,base:new THREE.Vector3(TILT_ARM[0],TILT_ARM[1],side*.44),rod:new THREE.Vector3()};
  });
  const liftTip=new THREE.Vector3(),tiltTip=new THREE.Vector3();
  function draw(q={}){
    const lift=clamp01(q.lift),curl=clamp01(q.curl),load=clamp01(q.load);
    arms.rotation.z=lerp(0,1.1,lift);
    const bucketWorld=lerp(0,.76,curl),bucketLocal=bucketWorld-arms.rotation.z;
    bucket.rotation.z=bucketLocal;
    const ca=Math.cos(arms.rotation.z),sa=Math.sin(arms.rotation.z);
    liftTip.set(ARM_PIVOT[0]+LIFT_ARM[0]*ca-LIFT_ARM[1]*sa,ARM_PIVOT[1]+LIFT_ARM[0]*sa+LIFT_ARM[1]*ca,0);
    for(const item of liftCyls){item.rod.set(liftTip.x,liftTip.y,item.side*.53);item.c.update(item.base,item.rod)}
    const cb=Math.cos(bucketLocal),sb=Math.sin(bucketLocal);
    tiltTip.set(BKT_LOCAL[0]+TILT_BKT[0]*cb-TILT_BKT[1]*sb,BKT_LOCAL[1]+TILT_BKT[0]*sb+TILT_BKT[1]*cb,0);
    for(const item of tiltCyls){item.rod.set(tiltTip.x,tiltTip.y,item.side*.44);item.c.update(item.base,item.rod)}
    soilGroup.visible=load>0;soilGroup.scale.set(lerp(.76,1,load),lerp(.16,1,load),lerp(.86,1,load));
    const left=Number.isFinite(q.left)?q.left:0,right=Number.isFinite(q.right)?q.right:0;
    for(let i=0;i<wheels.length;i++)wheels[i].rotation.z=-(wheelSpecs[i][2]>0?right:left)/WHEEL_R;
    operator.visible=!!q.occupied;
  }
  draw({});
  // Include the two Skid-only joints in the existing rigid assembly probes.
  batchRigid({root,wheels,update:q=>draw({...q,curl:q.lift,occupied:!!q.lift})});
  draw({});
  const texels=new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const u=(x-31.5)/32,v=(y-31.5)/32;
    const contact=Math.max(0,1-u**4-v**4);
    texels.set([255,255,255,Math.round(97*contact*contact)],(64*y+x)*4);
  }
  const map=new THREE.DataTexture(texels,64,64);
  map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(3.26,2.63),
    new THREE.MeshBasicMaterial({map,color:0x1a110a,transparent:true,depthWrite:false}));
  shade.rotation.x=-Math.PI/2;shade.position.set(.57,.017,0);root.add(shade);
  return {root,draw};
}
