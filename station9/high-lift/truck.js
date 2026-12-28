import * as T from 'three'
import {createRig} from './rig/pickup.js'
import {batchRigid} from './rig/batch.js'
import {fitServiceBed} from './equipment.js'
import {finish,parts,release,stencil} from './equipment.js'
import {seatDriver} from './equipment.js'
export {makeKit} from './equipment.js'

// Body frame is +X forward, +Y up, +Z right. The game passes a world pose
// for the centre of the closed body at ground level, not the donor axle.
export const geometry=Object.freeze({
  rear:-1.7215,front:1.9585,wheelbase:3.68,track:1.74,radius:.41,maxSteer:.62,
  halfWidth:1.316,halfLength:3.0715,doorForward:.8685,exitForward:.87,exitRight:1.95,
  rearWithGate:-3.50
})
export const truckLoad=Object.freeze({
  baseKg:3050,lockersAndRackKg:91,ladderKg:24,reelKg:36,toolsAndSuppliesKg:47,
  equipmentKg:198,parkedKg:3248,separateKitKg:8
})
export const stowSeconds=1.20
const clamp=T.MathUtils.clamp
const trim=truckLoad.equipmentKg/660
const peak=geometry.maxSteer

function groundShade(root) {
  const size=64,texels=new Uint8Array(4*size*size)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const u=(x+.5)/size*2-1,v=(y+.5)/size*2-1
    const fade=Math.max(0,1-u**6-v**4)
    texels.set([255,255,255,Math.round(255*fade*fade)],4*(y*size+x))
  }
  const map=new T.DataTexture(texels,size,size)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  const mesh=new T.Mesh(new T.PlaneGeometry(5.98,2.40),
    new T.MeshBasicMaterial({color:0x071d1e,map,transparent:true,opacity:.44,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  mesh.name='Road contact shade'
  mesh.rotation.x=-Math.PI/2
  mesh.position.y=.010
  root.add(mesh)
}

function rearDetails(rig,status) {
  const {body,tailgatePivot}=rig.joints
  const rubber=finish(0x172c32),tape=finish(0xffc127),red=finish(0xde3826)
  const top=parts(body)
  top.box(rubber,.895,2.025,0,.065,.084,.541)
  top.box(rig.brake,.855,2.024,0,.020,.051,.476).castShadow=false
  const {box}=parts(tailgatePivot)
  // The tailgate is the main surface seen by the chase camera.
  for(const side of [-1,1]) {
    box(rubber,-.045,.310,side*.474,.014,.203,.497)
    for(let i=0;i<4;i++) {
      box(i%2?red:tape,-.056,.310,side*(.297+i*.115),.015,.192,.089,
        0,[side*.41,0,0])
    }
  }
  const label=stencil('07','#163d42','#fff2d3')
  const badge=new T.Mesh(new T.PlaneGeometry(.30,.137),label)
  badge.position.set(-.047,.287,0)
  badge.rotation.y=-Math.PI/2
  tailgatePivot.add(badge)
  // The locked cabinet hides the original status lamp. Repeat the same
  // circuit at the rack so the repaired state stays legible on return.
  top.box(rubber,-.858,1.860,-.831,.072,.112,.096)
  top.box(status,-.900,1.860,-.831,.017,.076,.064).castShadow=false
}

function hardware(rig,tray) {
  const steel=finish(0x9caeab,.33,.66),charcoal=finish(0x172c32),gold=finish(0xfbb132)
  const slides=parts(tray)
  for(const side of [-1,1]) {
    slides.box(steel,-1.083,.928,.452*side,.268,.031,.026)
    slides.box(charcoal,-1.058,.939,.448*side,.213,.017,.031)
  }
  // The lug and spoke faces now clear the rim drum. A single painted
  // index at the valve makes both low speed and reverse easy to read.
  for(const [i,wheel] of rig.wheels.entries()) {
    const {box,cyl}=parts(wheel),side=i%2?1:-1
    box(gold,0,.187,side*.115,.023,.044,.013).castShadow=false
    cyl(charcoal,0,.179,side*.127,.009,.026,'z',7).castShadow=false
  }
}

// Exact critically damped response. The moving body tilts about the axle
// midpoint and the mirror line, leaving the four road contacts unsprung.
function spring(frequency) {
  let x=0,v=0
  return (target,dt,reset)=>{
    if(reset){x=0;v=0}
    if(dt>0) {
      const d=x-target,c=v+frequency*d,k=Math.exp(-frequency*dt)
      x=target+(d+c*dt)*k
      v=(v-frequency*c*dt)*k
    }
    return x
  }
}

export function mountTruck(scene) {
  const root=new T.Group(),rig=createRig()
  root.name='Service 07 · vehicle centre'
  root.visible=false
  const {body,flSteer,frSteer,axles,mudflaps}=rig.joints
  const {lens,status,tray}=fitServiceBed(body)
  rearDetails(rig,status)
  hardware(rig,tray)
  // Probe every joint before batching. Folding cables, drawer, steer
  // pivots, wheels and suspension remain separate transforms.
  batchRigid({root:rig.root,wheels:[...rig.wheels,...axles,...mudflaps],update(q) {
    rig.update(q)
    tray.position.x=.581*(1-(q.tailgate||0))
  }})
  const driverMesh=seatDriver(body)
  const [left,right]=rig.flash
  rig.root.position.set(geometry.rear,.0018,0)
  root.add(rig.root)
  groundShade(root)
  root.userData={massKg:truckLoad.parkedKg,geometry,role:'service-truck'}
  scene.add(root)
  let previousTime,previousSpeed=0,previousDistance=0,previousSteer=0
  let bedClock=0,wasParked=false,mode=-1,disposed=false,completed=false
  const foreAft=spring(13),lateral=spring(11)
  const roadState={load:trim,steer:0,tailgate:0}
  const joints={...rig.joints,tray,driver:driverMesh.root,head:driverMesh.head,wheels:rig.wheels}
  const signals={left,right,beacon:lens,drawer:status,brake:rig.brake,reverse:rig.reverse}
  const state={pitch:0,roll:0,steer:0,extension:0,gate:0,readyToDrive:true,
    stowRemaining:0,bed:'stowed',delivered:false}
  function update({e=0,n=0,u=0,h=0,pitch=0,roll=0,steer=0,distance=0,v=0,speed=v,
                   driver=true,time=0,held=false,delivered=completed,brake=false,service=true,
                   supported=true,suspension,contacts,flapAngles,support}={}) {
    if(disposed)return
    if(!supported||support?.supported===false||![e,n,u,h,pitch,roll].every(Number.isFinite))return state
    root.visible=true
    const reset=previousTime===undefined||time<previousTime
    const dt=reset?0:Math.min(.2,time-previousTime)
    root.position.set(e,u,-n)
    // Yaw, grade, then bank. Positive bank lifts the left side (local -Z).
    root.rotation.set(roll,h,pitch,'YZX')
    const s=clamp(steer,-peak,peak)
    const moving=Math.abs(speed)>=.035
    const parked=service&&!driver&&!moving
    // One reversible timeline. First lower the gate, then extend the tray.
    // On boarding, retract the tray before raising the gate. A stopped
    // command is held for the final latch before motion is permitted.
    if(reset)bedClock=parked?stowSeconds:0
    else if(moving||!service)bedClock=0
    else if(parked===wasParked)
      bedClock=clamp(bedClock+(time-previousTime)*(parked?1:-1),0,stowSeconds)
    if(bedClock<1e-8)bedClock=0
    if(bedClock>stowSeconds-1e-8)bedClock=stowSeconds
    wasParked=parked
    const gate=T.MathUtils.smoothstep(bedClock,.08,.76)
    const extension=T.MathUtils.smoothstep(bedClock,.78,stowSeconds)
    const closing=driver&&bedClock>0
    state.readyToDrive=!!driver&&bedClock===0
    state.stowRemaining=bedClock
    state.bed=closing?'closing':parked?(bedClock===stowSeconds?'open':'opening'):'stowed'
    state.delivered=completed=!!delivered
    roadState.steer=s
    roadState.tailgate=gate
    rig.update(roadState)
    // The steering pivots own front wheel translation. Rear wheel spin
    // groups own their own translation. Native order is RL, RR, FL, FR.
    const springs=suspension??support?.suspension
    rig.wheels[2].position.y=geometry.radius+(springs?.[0]??0)
    rig.wheels[3].position.y=geometry.radius+(springs?.[1]??0)
    flSteer.position.y=geometry.radius+(springs?.[2]??0)
    frSteer.position.y=geometry.radius+(springs?.[3]??0)
    for(let i=0;i<2;i++) {
      const a=springs?.[2*i]??0,b=springs?.[2*i+1]??0
      axles[i].position.y=geometry.radius+(a+b)*.5
      axles[i].rotation.x=Math.atan2(a-b,geometry.track)
    }
    const angles=flapAngles??support?.flapAngles
    for(let i=0;i<4;i++)mudflaps[i].rotation.z=-(angles?.[i]??0)
    state.contacts=contacts??support?.contacts
    state.suspension=springs
    state.flapAngles=angles
    tray.position.x=.581*(1-extension)
    // Exactly honour the virtual steer angle at the donor's full lock.
    const curvature=Math.tan(s)/geometry.wheelbase,halfTrack=geometry.track*.5
    flSteer.rotation.y=Math.atan2(geometry.wheelbase*curvature,1-halfTrack*curvature)
    frSteer.rotation.y=Math.atan2(geometry.wheelbase*curvature,1+halfTrack*curvature)
    // Treat signed distance as centre travel. Integrate the four path
    // lengths separately, so reversing along the same arc unwinds them.
    const delta=reset?distance:distance-previousDistance
    const k=Math.tan(reset?s:(s+previousSteer)*.5)/geometry.wheelbase
    const centreFactor=Math.hypot(1,geometry.rear*k)
    for(let i=0;i<4;i++) {
      const wheel=rig.wheels[i],offset=1+(i%2?1:-1)*halfTrack*k
      const factor=i<2?Math.hypot(offset,geometry.wheelbase*k):offset
      wheel.rotation.z=(reset?0:wheel.rotation.z)-delta*factor/(geometry.radius*centreFactor)
    }
    // A bounded visual load-transfer response, independent of the supplied
    // road plane. Retain the donor's static squat from the equipment load.
    const accel=dt>.0001?clamp((speed-previousSpeed)/dt,-9,6):0
    const pitchResponse=foreAft(accel*.0021,dt,reset)
    const bank=lateral(clamp(speed*speed*curvature,-8,8)*.0026,dt,reset)
    body.rotation.set(bank,0,body.rotation.z+pitchResponse,'ZXY')
    body.position.x=0
    body.position.y-=pitchResponse*geometry.wheelbase*.5
    body.position.z=-1.55*Math.sin(bank)
    driverMesh.root.visible=!!driver
    driverMesh.head.rotation.y=.38*s
    const phase=.5+.5*Math.sin(time*3.9)
    const next=delivered?2:held?1:0
    if(next!==mode) {
      mode=next
      status.color.set(delivered?0x79ffc9:held?0xffecae:0xffb331)
      status.emissive.set(delivered?0x0de391:held?0xffd16d:0xff850b)
    }
    const strength=delivered?.16:held?1.45:1.04
    left.emissiveIntensity=.25+strength*phase**3*2.5
    right.emissiveIntensity=.25+strength*(1-phase)**3*2.5
    lens.emissiveIntensity=.44+strength*(.20+phase**2)*2.1
    status.emissiveIntensity=delivered?1.6:held?1.35:.61+phase*.56
    rig.brake.emissiveIntensity=brake||closing?4.9:driver?.38:.10
    rig.reverse.emissiveIntensity=speed<-.035?2.8:.055
    previousDistance=distance
    previousTime=time
    previousSpeed=speed
    previousSteer=s
    state.pitch=pitchResponse
    state.roll=bank
    state.steer=s
    state.extension=extension
    state.gate=gate
    return state
  }
  function dispose() {
    if(disposed)return
    disposed=true
    release(root)
  }
  return {root,update,dispose,joints,indicators:signals,state,geometry,load:truckLoad}
}
