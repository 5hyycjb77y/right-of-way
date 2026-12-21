import {readFileSync,writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import assert from "node:assert/strict";
import {Vector3} from "three";
import {partBoxes,responseTypes,dimensions,crewPlate,responseHardware as H,type ResponseType} from "../machines/spec";
import {tools,vehicle,transforms,specs,isWheel,cut,rad,coil,bays,type Joints} from "../machines/rig";
import {receipts} from "../machines/links";
import {advance,createUnit,locked,low,gunBay,needle,practice,solid,testGate,site,sweepJoint} from "../machines/free";
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {crewBoxes} from "../mech/bodies";
import {figures} from "../machines/muse/spec";
import {digest} from "../spine/history";
const report:any={method:"Both LOD buffers decoded, pivot and vertex containment checked before posing. Moving convex boxes are enclosed by the transformed eight corners for every affine pose. Wheels use axial limits and radial distance for arbitrary spin and steering. Samples below independently recheck posed vertices.",vehicles:{}};
const moves:any[]=[];
assert.equal(figures.length,191);
for(const [label,count] of Object.entries({sourced:154,derived:17,"suggested game rule":7,"not found":13}))assert.equal(figures.filter(r=>r[4]===label).length,count);
const world=site();
function decode(t:ResponseType,suffix:string){
  const file="machines/art/"+t+suffix+".glb",b=readFileSync(file);
  assert.equal(b.toString("ascii",0,4),"glTF");assert.equal(b.readUInt32LE(8),b.length);assert.equal(b.readUInt32LE(4),2);
  const end=20+b.readUInt32LE(12),json=JSON.parse(b.toString("utf8",20,end));
  assert(!json.extensionsRequired?.length&&!JSON.stringify(json).includes("draco"));
  assert(json.images.every((a:any)=>a.bufferView!=null&&!a.uri));
  const boxes=partBoxes(t),points:Record<string,Vector3[]>={};
  for(const node of json.nodes){
    const id:string=node.name;
    assert(!points[id]&&boxes[id]&&!node.rotation&&!node.scale&&!node.children&&!node.matrix);
    const [p,lo,hi]=boxes[id];
    node.translation.forEach((a:number,k:number)=>assert(Math.abs(a*1000-p[k])<.00001));
    const verts:Vector3[]=points[id]=[];
    for(const part of json.meshes[node.mesh].primitives){
      const acc=json.accessors[part.attributes.POSITION],view=json.bufferViews[acc.bufferView];
      assert(acc.componentType===5126&&acc.type==="VEC3"&&!view.byteStride);
      const offset=end+8+(view.byteOffset??0)+(acc.byteOffset??0);
      for(let i=0;i<acc.count;i++){
        const a=[0,1,2].map(k=>b.readFloatLE(offset+i*12+4*k)*1000);
        for(let k=0;k<3;k++)assert(lo[k]<=a[k]&&a[k]<=hi[k],id+" rest box");
        if(isWheel(id))assert(Math.hypot(a[0],a[1])<=p[1]+.001,id+" outside spin radius");
        verts.push(new Vector3(...a));
      }
    }
  }
  assert.deepEqual(Object.keys(points).sort(),Object.keys(boxes).sort());
  return {points,bytes:b.length};
}
for(const t of responseTypes){
  const s=specs[t],lock=s.maxSteerDeg-1;
  const poses:Joints[]=[{}];
  for(const id of tools[t]){
    for(let step=1;step<=16;step++)poses.push({[id]:step/16});
  }
  for(let n=0;n<=32;n++)poses.push(Object.fromEntries(tools[t].map((k,i)=>[k,((n*7+i*3)%33)/32])));
  const result:any=report.vehicles[t]={poses:poses.length,assets:[],links:[],worstMm:0};
  for(const suffix of ["","-lod1"]){
    const {points,bytes}=decode(t,suffix);
    let worst=0,verified=0,where="";
    const temp=new Vector3();
    for(const [j,q] of poses.entries()){
      const steering=lock*((j%33)/16-1),matrices=transforms(t,q,steering,j*475.7),def=vehicle(t,q);
      for(const {id,x,y,z} of def.layers){
        const m=matrices[id];
        for(const p of points[id]){
          const a=temp.copy(p).applyMatrix4(m);
          const over=Math.max(x[0]-a.x,a.x-x[1],y[0]+a.z,-a.z-y[1],z[0]-a.y,a.y-z[1]);
          if(over>worst){worst=over;where=id+" pose "+j}
          verified++;
        }
      }
    }
    assert(worst<=10,t+" overshoot "+worst);
    const asset={file:t+suffix+".glb",bytes,nodes:Object.keys(points).length,vertices:verified/poses.length,posedVertices:verified,worstMm:worst,where};
    result.assets.push(asset);result.worstMm=Math.max(result.worstMm,worst);
  }
  assert(result.assets[1].bytes<result.assets[0].bytes);
  assert(result.assets[0].bytes+result.assets[1].bytes<=2500000);
  const rest=vehicle(t,{}).layers;
  const mirrorSpan=rest.find(l=>l.id==="mirrorL")!.y[1]-rest.find(l=>l.id==="mirrorR")!.y[0];
  const expected=dimensions(t).mirror_span[0];
  assert(mirrorSpan>=expected&&mirrorSpan<=expected+2.01);
  result.mirrors={boxSpanMm:mirrorSpan,source:dimensions(t).mirror_span};
  const body=rest.find(l=>l.id==="body")!;
  const [x,y,z]=t==="ambulance"?[460,1124,1770]:t==="pumper"?[2160,1280,1290]:[3600,1281,3210];
  for(const p of crewPlate(x,y,z))for(const k of ["x","y","z"] as const)assert(body[k][0]<=p.bounds[k][0]&&body[k][1]>=p.bounds[k][1]);
  for(const id of [...tools[t],"steerL","steerR"]){
    const proof=receipts(t,id);
    const unit=createUnit(t,t==="ambulance"?0:1);
    const states=[];
    if(!id.startsWith("steer")){
      if(id==="cot"){unit.q={doorL:1,doorR:1};unit.c.def=vehicle(t,unit.q)}
      for(const set of id.startsWith("door")?[1/3,1,0]:[1,0]){
        for(let i=0;i<240;i++){
          advance(unit,i?{}:{use:[id],set},world.obstacles,i);
          if(!Object.keys(unit.targets).length)break;
        }
        assert.equal(unit.q[id],set,t+" "+id+" "+unit.notice);
        states.push({value:set,layers:unit.c.def.layers,driveLocked:locked(unit)});
      }
    }else for(const v of [-lock,0,lock])states.push({bicycle:v,cut:cut(t,v,id==="steerL")});
    const record={type:t,id,proof,states};
    moves.push(record);result.links.push({id,segments:proof.map(p=>p.segments.length),receipt:digest(record)});
  }
  const radius=s.wheelbase/Math.tan(lock*rad),tyre=dimensions(t).tyre_w[0];
  const outside=2*Math.hypot(s.wheelbase,radius+s.track/2)+tyre;
  const full=checkSweptPath({vehicle:vehicle(t,{}),start:{x:0,y:0,headingDeg:0},segments:[{kind:"arc",side:"left",radius,deg:360}],obstacles:[]});
  assert.equal(full.state,"clear");
  result.turn={inside:cut(t,lock,true),outside:cut(t,lock,false),bicycle:lock,radius,curbDiameterMm:outside,curbFt:outside/304.8,
    boxWallFt:2*Math.max(...vehicle(t,{}).layers.map(l=>Math.hypot(Math.max(...l.x.map(Math.abs)),radius-l.y[0])))/304.8,fullCircle:full.state};
  if(t==="pumper"){
    assert(Math.abs(result.turn.inside-45)<1e-8);
    const lift=(q:number)=>vehicle(t,{ladder:q}).layers.find(l=>l.id==="ladder")!.z[1];
    result.rackDropMm=lift(0)-lift(1);assert(Math.abs(result.rackDropMm-1092)<=1);
    const height=(v:number)=>Math.max(...vehicle(t,{elevation:v}).layers.map(l=>l.z[1]));
    result.gunHeightsMm=[height(0),height(1)];
  }
  if(t==="ambulance"){
    assert(Math.abs(outside-16611.6)<.001);
    for(const pace of ["legacy","quick"] as const){
    const sim=practice(["ambulance","pumper"],world,pace),a=sim.units[0].c,start={...a.pose};
    for(let i=0;i<45;i++)sim.step([{steer:1},{}]);
    let error=0,total=0;
    for(let i=0;i<445;i++){
      const h0=a.pose.h;sim.step([{steer:1,throttle:1},{}]);total+=(a.pose.h-h0+360)%360;
      const dx=a.pose.x-start.x,dy=a.pose.y-start.y-radius;
      const x=dx+s.wheelbase*Math.cos(a.pose.h*rad)+s.track/2*Math.sin(a.pose.h*rad);
      const y=dy+s.wheelbase*Math.sin(a.pose.h*rad)-s.track/2*Math.cos(a.pose.h*rad);
      error=Math.max(error,Math.abs(2*Math.hypot(x,y)+tyre-outside));
    }
    assert(error<.1);assert(!sim.match.log.length);assert(total>=360);
    if(pace==="legacy"){result.turn.measuredHeading=total;result.turn.driveDiameterErrorMm=error}
    else console.log("Quick turn",total,error);
    }
  }
}
for(const [id,g,q] of [["Low Bay",low,{mast:1}],["Needle",needle,{slideA:1}]] as const){
  const pair=[testGate(vehicle("hazmat",{}),g),testGate(vehicle("hazmat",q),g)];
  assert.deepEqual(pair,["clear","blocked"]);report[id]=pair;
}
assert.equal(testGate(vehicle("pumper",{}),gunBay),"clear");
assert.equal(testGate(vehicle("pumper",{elevation:1}),gunBay),"blocked");
report["Gun Bay"]=["clear","blocked"];
const pin=(id:string,x:number,y:number):PathObstacle=>({id,kind:"post",at:[x,y],radius:42,z:[800,1600]});
function block(t:ResponseType,id:string,obstacle:PathObstacle[]){
 const u=createUnit(t,0);u.c.pose.x=u.c.pose.y=0;
 for(let i=0;i<150;i++)advance(u,i?{}:{use:[id]},obstacle,i);
 assert((u.q[id]??0)<1&&u.notice.includes("held"),JSON.stringify([id,u.notice,u.q]));
 return {id,notice:u.notice,stopped:u.q[id]??0};
}
const other=createUnit("ambulance",1);other.c.pose.x=-3900;other.c.pose.y=-2400;other.c.pose.h=180;
report.refusals=[block("ambulance","doorL",[pin("bollard",-2600,740)]),
  block("pumper","ladder",[{kind:"box",id:"wall",x:[-2400,1700],y:[-2020,-1800],z:[0,3200]}]),
  block("ambulance","doorR",crewBoxes(other.c))];
report.coils=bays.map(s=>({bay:s,closed:2*coil("shutter"+s,0),open:2*coil("shutter"+s,1),limit:H.maxCoilDiameter[0]}));
for(const u of report.coils)assert(u.closed<u.open&&u.open<=u.limit);
for(const [t,k] of [["pumper","tilt"],["hazmat","mast"]] as const){
  const sim=practice([t,"ambulance"],world),u=sim.units[0],initial={...u.c.pose};
  for(let i=0;i<240;i++)sim.step([{use:i?[]:[k],throttle:1},{}]);
  assert.equal(u.q[k],1);assert.deepEqual(u.c.pose,initial);assert.equal(u.c.v,0);
}
writeFileSync("proof/joints.json.gz",gzipSync(JSON.stringify(moves)));
writeFileSync("proof/fit.json",JSON.stringify(report,null,2));
console.log(moves.length,"joint receipts and all interval witnesses rechecked");
for(const [name,r] of Object.entries<any>(report.vehicles))console.log(name,r.worstMm,r.turn);
console.log(report.refusals);
