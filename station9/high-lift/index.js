import * as T from 'three';
import {barrier,occupied,touches} from '../job-bank';
import {at,bay} from './route.js';
import {createDrive,createReverse} from './drive.js';
import {mountTruck,makeKit} from './truck.js';
import {mountRoad} from './road.js';
import {mountOperator,move,route,exitPoint,canBoard} from './operator.js';
import {mountDeck} from './deck.js';
import {mountLift} from './lift.js';
import {base,ground,panelMove,liftMove,rotaryMove} from './moves.js';
import {controls} from './controls.js';
import {workingSite} from '../working-site/index.js';

const key='row.xl.high-lift.1';
function record(){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
function remember(){
  try{
    if(record()?.version>1)return false;
    localStorage.setItem(key,JSON.stringify({version:1,repaired:true}));
    return true;
  }catch{return false}
}

const home={...at(bay),speed:0,distance:0};
const stall={x:home.e,y:home.n,w:2.64,d:6.2,h:2.51};
const approach={...stall,y:456,w:4,d:28};
const dt=1/60;
const distance=(p,q)=>Math.hypot(p.e-q.e,p.n-q.n);
const pickup={e:-12.5,n:-9.7},cabinet={e:-5.65,n:-6.9};

export function mount({root,scene,walk,units,obstacles,surfaceAt,available,release,back,bakery,arrive}){
  const local=new T.Group();
  local.name='High Lift · west ridge';
  local.position.set(base.e,base.u,-base.n);scene.add(local);
  const road=mountRoad(scene),truck=mountTruck(scene),tech=mountOperator(local);
  const deck=mountDeck(local,ground),lift=mountLift(local,ground),kit=makeKit();
  let phase='idle',time=0,paused=false,placed=false,vehicle=home,drive,reverse,angle=0;
  let feet,parked,heading=0,speed=0,path=[],held=false,delivered=false,task='kit';
  let panel=0,gap=250,soffit=14000,travel=0,warning='',saved=true;
  let received=false,showRidge=false;
  const prior=record();
  let checks=[],repaired=prior?.version===1&&prior.repaired===true;
  const active=()=>phase!=='idle'&&phase!=='home';
  const foot=()=>phase==='deck';
  const beside=()=>{
    if(!walk.active||!available())return false;
    const p=walk.draw(false);
    return Math.abs(p.x-stall.x)<10&&Math.abs(p.y-stall.y)<14&&p.climb==='ground'&&!p.lift;
  };
  function board(){
    if(phase!=='idle'||!placed||!beside()||occupied(units(),approach))return false;
    const p=walk.person();
    return Math.hypot(Math.abs(p.x-home.e)-1.95,p.y-home.n-.87)<1.35;
  }
  // A legacy save can occupy the bay. Never displace a walker or invalidate a
  // vehicle save. Wait for the bay to be vacated before placing the service rig.
  function place(){
    if(placed||occupied(units(),stall))return;
    const p=walk.active&&walk.person();
    if(p&&touches(stall,p.x,p.y))return;
    obstacles.push(barrier('service-truck',stall));placed=true;
  }
  function change(next){
    phase=next;ui.clear();warning='';
    root.classList.toggle('servicing',active());
  }
  function pause(){
    if(!active())return;
    paused=!paused;ui.clear();draw();
  }
  function quit(){
    if(!paused)return;
    if(back){back();return}
    west?.hide();paused=false;vehicle=home;angle=0;path=[];held=delivered=showRidge=received=false;
    task='kit';panel=travel=0;gap=250;soffit=14000;checks=[];
    release();change('idle');draw();
  }
  const ui=controls(root,active,board,act,pause,quit,back);
  const west=workingSite({scene,root:ui.ui,units,obstacles,surfaceAt,ui,home,finish(){
    vehicle=home;release();change('idle');
  }});
  function firstShift(){
    if(!board()||!west?.start())return;
    release();vehicle=west.vehicle;change('west');draw();
  }
  const target=()=>task==='kit'?pickup:task==='return'?exitPoint(parked):cabinet;
  const reached=()=>task==='return'?canBoard(feet,parked):distance(feet,target())<=.62;
  function check(name,result,expected){
    const obstacle=result.contacts?.[0]?.obstacleId;
    checks.push({name,state:result.state,obstacle,mm:result.firstContactMm});
    if(result.state==='clear')return true;
    if(result.state==='blocked'&&obstacle===expected&&expected)task=expected;
    else warning='Clearance unconfirmed. Movement locked.';
    return false;
  }
  function act(){
    if(paused)return;
    if(phase==='west'){
      west.action();draw();return;
    }
    if(board()){
      release();drive=createDrive(home);vehicle=drive.position();change('up');
    }else if(phase==='up'&&vehicle.ready){
      parked={e:vehicle.e-base.e,n:vehicle.n-base.n,h:vehicle.h,speed:vehicle.speed};
      feet=exitPoint(parked);
      if(!feet){warning='Realign with the landing.';return}
      change('deck');
    }else if(foot()&&!path.length){
      showRidge=false;
      if(!reached()){
        const p=target();
        path=route(feet.e,feet.n,p.e,p.n+(task==='kit'?.56:0),gap,panel,parked);
        warning=path.length?'':'Path blocked. Step clear and try again.';
      }else if(task==='kit'){held=true;task='drop'}
      else if(task==='drop'){held=false;delivered=true;task='panel'}
      else if(task==='panel'){
        if(check('panel',panelMove(gap),'crate'))task='opening';
      }else if(task==='crate')task='sliding';
      else if(task==='test'||task==='send'){
        if(check('car',liftMove(soffit),'beam'))task='running';
      }else if(task==='beam')task='raising';
      else if(task==='return'){reverse=createReverse(vehicle);change('stow')}
    }else if(phase==='rotary'&&check('rotary',rotaryMove(vehicle)))change('turn');
    else if(phase==='down'&&vehicle.remaining<.01&&vehicle.speed===0){
      release();change('home');
    }else if(phase==='home'&&back)back();
    draw();
  }
  function onDeck(turn,forward){
    const moving=['sliding','opening','raising','running'].includes(task);
    speed=0;
    if(moving){
      if(task==='sliding'){gap=Math.min(900,gap+10);if(gap===900)task='panel'}
      if(task==='opening'){panel=Math.min(1,panel+dt);if(panel===1)task='test'}
      if(task==='raising'){soffit=Math.min(15200,soffit+10);if(soffit===15200)task='send'}
      if(task==='running'){
        travel=Math.min(39000,travel+65);
        if(travel===39000){
          repaired=true;task='return';
          received=arrive();showRidge=true;
          saved=remember();
        }
      }
      return;
    }
    if(turn||forward)path=[];
    const q=path[0],de=q?q.e-feet.e:-turn,dn=q?q.n-feet.n:forward;
    const d=Math.hypot(de,dn),scale=Math.min(q?1:Infinity,2.7*dt/(d||1));
    if(!d){if(q)path.shift();return}
    const next=move(feet.e,feet.n,de*scale,dn*scale,gap,panel,parked);
    speed=distance(feet,next)/dt;feet=next;heading=Math.atan2(dn,de);
    if(q&&distance(q,feet)<.001)path.shift();
    else if(q&&speed<.001){path=[];warning='Step around the obstruction.'}
  }
  function step(){
    if(paused)return;
    time+=dt;
    if(phase==='west'){
      west.step(time,truck.state.readyToDrive);
      vehicle=west.vehicle;updateTruck();return;
    }
    const {down}=ui,gas=down('w'),backpedal=down('s'),turn=Number(down('a'))-Number(down('d'));
    if(gas||backpedal||turn)showRidge=false;
    if(phase==='up'||phase==='down'){
      vehicle=drive.step(dt,{gas,back:backpedal,assist:true,turn,stop:down('stop')});
    }else if(foot())onDeck(turn,Number(gas)-Number(backpedal));
    else if(phase==='stow'&&truck.state.readyToDrive)change('reverse');
    else if(phase==='reverse'){
      vehicle=reverse(dt,backpedal&&!gas&&!down('stop'));
      if(vehicle.locked)change('rotary');
    }else if(phase==='turn'){
      angle=Math.min(Math.PI,angle+Math.PI/270);vehicle.h=angle;
      if(angle===Math.PI){drive=createDrive(vehicle,true);vehicle=drive.position();change('down')}
    }
    // Stowage is a physical interlock. Advance it even between rendered frames.
    if(phase==='stow'||foot())updateTruck();
  }
  function updateTruck(){
    truck.update({...vehicle,time,driver:active()&&!foot()&&!west?.walking,service:active(),held,delivered});
    truck.root.visible=placed;
  }
  const jobs={
    kit:['Collect the restart kit','Orange case at the far rail','Pick up kit'],
    drop:['Carry the kit to the panel','8 kg  ·  Lower landing','Set down kit'],
    panel:['Check the cabinet swing','Mutiny checks the full 90° sweep.','Open panel'],
    crate:['Blocked by the crate','Only 250 mm clear. Slide it back 650 mm.','Move crate'],
    sliding:['Moving the crate','Clearing the hinge side…',''],
    opening:['Panel clear','Opening the cabinet…',''],
    test:['Test the lift','Check the entire 39 m incline before starting.','Test travel'],
    beam:['Crossbeam in the way','Raise the supports 1.2 m.','Raise beam'],
    raising:['Raising the beam','Adjusting both supports…',''],
    send:['Check the new clearance','Dispatch only if the whole route clears.','Check & dispatch'],
    running:['Lift in motion','', ''],
    return:['High Lift restored','Board the same truck for the descent.','Board Service 07']
  };
  function hud(){
    const on=phase==='west';
    ui.work(!!west&&board()&&west.clear(),on,on&&!paused,firstShift,()=>west.review(),west?.repeat);
    if(on){west.draw(paused);if(!paused)return}
    const show=(title,note,label='',mode='')=>ui.show(title,warning||note,label,mode,paused);
    if(paused)return show('Service paused','Resume here or leave the call.',back?'Back to the trip':'Leave call');
    if(!active()){
      if(!beside())return ui.show('');
      if(phase==='home')return show('Service 07 parked',saved?'High Lift is running.':'Repaired for this visit only.',back?'Back to the trip':'');
      if(!placed||occupied(units(),approach))return show('Service bay occupied','Move clear of the access lane.');
      const call=west?(west.clear()?'Board for High Lift or take First Shift.':'West Loop occupied · High Lift available.'):'West ridge  ·  Lift call';
      return show('Service 07',board()?call:'Walk up beside the cab.',board()?'Board Service 07':'');
    }
    if(foot()){
      const [title,detail,action]=jobs[task];
      const {stock,kept}=bakery();
      if(showRidge){
        const note=stock===null?'Stock unavailable. Trip record protected.':
          (received?'3 sacks arrived · 4 → 7 in stock':'Already received · 7 in stock')+
          (!kept?' · Flour not saved':!saved?' · Repair not saved':' · Trip saved');
        return show('Ridge Bakery',note,reached()?action:'Walk to cab','foot');
      }
      const hint=task==='beam'?'Blocked at '+(checks.at(-1).mm/1000).toFixed(2)+' m. '+detail:
        task==='return'&&!saved?'Repair lasts this visit only.':detail;
      if(task==='running')return show(stock===4?'Flour for Ridge Bakery':'High Lift test run',
        (travel/1000).toFixed(1)+' / 39 m  ·  '+(stock===4?'3 sacks aboard':'Empty cabin'));
      if(!action)return show(title,hint);
      const go=task==='kit'?'Walk to kit':task==='return'?'Walk to cab':'Walk to cabinet';
      return show(title,hint,path.length?'':reached()?action:go,'foot');
    }
    if(phase==='stow')return show('Securing the truck','Retracting the tray and latching the gate.');
    if(phase==='reverse')return show('Back onto the turntable','Hold Brake / R to reverse onto the plate.','','drive');
    if(phase==='rotary')return show('On the turntable','Check the truck against the rails through 180°.','Check & turn');
    if(phase==='turn')return show('Turning for home',Math.round(angle*180/Math.PI)+'°  /  180°');
    const up=phase==='up',stop=up?vehicle.ready:vehicle.remaining<.01&&vehicle.speed===0;
    if(stop)return show(up?'Lower landing':'West loop',up?'Parked  ·  Take the call on foot.':'High Lift restored. Return the keys.',up?'Get out':'Park & get out');
    show(up?'Climb to High Lift':'Return to the west loop',
      Math.ceil(vehicle.remaining)+' m  ·  '+Math.round(Math.abs(vehicle.speed)*3.6)+' km/h  ·  '+(vehicle.edge?'Road edge':'Steering assist'),'','drive');
  }

  // The native XL walk renderer owns the camera, sky and frame. Leave the
  // original walker at the door for the duration of the call.
  scene.userData.serviceLens=camera=>{
    if(!active())return false;
    const narrow=camera.aspect<.85,p=vehicle;
    camera.near=.12;camera.fov=narrow?68:53;
    if(phase==='west'){west.lens(camera,narrow);return true}
    const frame=(e,n,z,x,y,u)=>{
      camera.position.set(base.e+e,base.u+z,-base.n-n);
      camera.lookAt(base.e+x,base.u+u,-base.n-y);
    };
    if(foot()&&showRidge){
      frame(31,narrow?-11:-7,22.7,35.8,1.2,20.9);
    }else if(foot()&&['test','beam','raising','send','running'].includes(task)){
      const u=travel/39000;
      const x=task==='running'?36*u:14;
      frame(x-13,narrow?-32:-21,14+12*u,x+2,0,task==='running'?6+15*u:11);
    }else if(foot()){
      const x=feet.e,n=feet.n;
      frame(x-.7,n-(narrow?7:6),narrow?11:9,x,n+1,4.9);
    }else if(['rotary','turn','reverse','stow'].includes(phase)){
      frame(-28,narrow?-19:-15,14,-21,-3,4.6);
    }else if(phase==='up'&&p.remaining<9){
      frame(-21,narrow?-20:-14,10,-8,-3,5.4);
    }else{
      const d=narrow?11:9,c=Math.cos(p.h),s=Math.sin(p.h);
      camera.position.set(p.e-d*c+1.5*s,p.u+(narrow?5.7:4.8),-p.n+d*s+1.5*c);
      camera.lookAt(p.e+3*c,p.u+1.1,-p.n-3*s);
    }
    return true;
  };
  function draw(){
    if(!active())place();
    updateTruck();
    const done=repaired&&!active(),moving=travel>0||done;
    road.update({time,angle,armed:phase==='rotary',rotating:phase==='turn'});
    deck.update({gapMm:done?900:gap,panel,delivered:done||delivered});
    lift.update({travelMm:done?39000:travel,soffitMm:done?15200:soffit,time,
      loaded:received||(!done&&bakery().stock===4),
      state:moving?'clear':task==='beam'?'blocked':'not-proven'});
    tech.root.visible=foot();
    if(foot())tech.update({...feet,heading,speed,time,held});
    if(held){
      if(kit.parent!==tech.hand)tech.hand.add(kit);
      kit.position.set(0,-.296,0);
    }else{
      if(kit.parent!==local)local.add(kit);
      kit.position.set(delivered?-5:pickup.e,4.01,delivered?6: -pickup.n);
    }
    hud();
  }
  draw();
  return {get active(){return active()},get paused(){return paused||!!west?.reading},blocks:(x,y)=>placed&&touches(stall,x,y,.32),
    pause:()=>{if(!paused)pause()},step,draw,
    read:()=>({phase,work:west?.read(),task,vehicle,truck:truck.root.uuid,checks,feet,held,delivered,travel,
      angle,placed,paused,board:board(),repaired,saved,bakery:bakery(),received,bed:truck.state.bed})};
}
