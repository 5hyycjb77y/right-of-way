// A second assignment for the existing Service 07. No new camera, clock,
// controller, animation loop or player vehicle in the Free Drive roster.
import {floorAt,footing} from '../footing';
import {occupied} from '../job-bank';
import {createDrive} from '../high-lift/drive.js';
import {at,bay} from '../high-lift/route.js';
import {mountOperator} from '../high-lift/operator.js';
import {mountProps} from './props.js';
import {ledger} from './ledger.js';
import * as C from './core.js';
import {RIG} from './capacity.js';

const dt=1/60;
const distance=(p,q)=>Math.hypot(p.e-q.e,p.n-q.n);
const notes={
 lift:['Collect the parcel','Take the parcel from the timber skid.','Walk to parcel'],
 carry:['Hand over at receiving','Carry the parcel to the gold pad.','Walk to receiving'],
 service:['Service cassette','Check the full 3 m slide against the screen.','Walk to cassette'],
 return:['Slide clear · 3,000 mm','Stop the cassette at the crossing.'],
 half:['Halfway home','Can the screen cross the rails?'],
 held:['Screen locked','Finish the return before closing.'],
 change:['Change the aisle','Put the screen across the rails.'],
 recheck:['Old check superseded','The screen moved. Check again before sliding.'],
 restore:['Cassette locked','Move the screen off the rails.'],
 open:['Aisle clear','Send the cassette through.'],
 limits:['Slide clear again','How much can the stationary carrier take?'],
 done:['Shift complete','Return Service 07 to the bay.']
};

export function workingSite({scene,root,units,obstacles,surfaceAt,ui,home,finish}){
 const site=C.chooseSite(surfaceAt,obstacles);
 if(!site.ok)return null;
 const p=site.points,side=site.side,n=p.arrival.n,stop=n-at(0).n;
 const corridor={x:-598,y:(n+home.n)/2,w:5,d:home.n-n+7,h:3};
 const shoulder={x:(site.footprint.loE+site.footprint.hiE)/2,y:n+7.5,w:9.6,d:17,h:3};
 const clear=()=>!occupied(units(),corridor)&&!occupied(units(),shoulder);
 const render=mountProps(scene,site),tech=mountOperator(scene);
 tech.root.visible=false;
 const book=ledger(root,()=>ui.clear());
 let storage;try{storage=localStorage}catch{}
 const initial=C.load(storage,site.id);
 let state=initial.state,last=initial.raw,kept=!initial.protected,stale=false;
 let vehicle=home,drive,mode='off',foot,path=[],speed=0,heading=0,warning='',clock=0;
 // Two small trim controls flank the existing action only at the rig.
 const trimBar=document.createElement('div');trimBar.id='shiftTrim';trimBar.hidden=true;
 trimBar.innerHTML=`<style>
 #highLift #shiftTrim{position:absolute;left:50%;transform:translateX(-50%);width:min(95%,338px);bottom:calc(80px + env(safe-area-inset-bottom));display:flex;justify-content:space-between}
 #free #highLift #shiftTrim button{width:clamp(56px,18vw,82px);font-size:13px;pointer-events:auto;padding:3px}
 #highLift #shiftTrim button:disabled{opacity:.52}
 @media(max-height:480px){#highLift #shiftTrim{bottom:65px}}
 </style><button id="shiftNear" aria-label="Move load one step toward near shoe">− Near</button>
 <button id="shiftFar" aria-label="Move load one step toward far shoe">Far +</button>`;
 ui.ui.append(trimBar);
 const [nearer,farther]=trimBar.querySelectorAll('button');
 const frame=()=>({rightUnit:true,follow:0,ready:mode!=='off',paused:book.open,captured:false,
  highLift:{phase:'closed'},walking:!!foot,speed:vehicle.speed,truck:vehicle,foot});
 function current(){
  if(kept)try{if(storage.getItem(C.SAVE_KEY)!==last)stale=true}catch{kept=false}
  if(stale)warning='Shift changed in another tab. Reopen this trip.';
  return !stale;
 }
 function save(){
  if(!kept||!current())return;
  try{
   kept=C.save(storage,state,site.id,last);
   if(kept)last=JSON.stringify(state);
  }catch{kept=false}
 }
 // Persist the physical intermediate pose on suspend, not a future endpoint.
 const checkpoint=()=>{if(mode==='walk'&&C.moving(state))save()};
 window.addEventListener('pagehide',checkpoint);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint()});
 function adjust(step){
  if(trimBar.hidden||mode!=='walk'||book.open||!current()||path.length||!state.load)return;
  if(C.trim(state,frame(),site,C.actionToken(state),state.load.slot+step)){warning='';save()}
 }
 nearer.onclick=()=>adjust(-1);farther.onclick=()=>adjust(1);
 function enter(next){trimBar.hidden=true;mode=next;ui.clear();warning='';path=[]}
 function start(){
  if(!clear())return false;
  // Replaying is an explicit choice. Preserve the completed log on disk
  // until the operator actually takes the new job at the stop.
  if(state.phase==='done')state=C.fresh(site.id);
  drive=createDrive(home,false,stop);vehicle=drive.position();foot=undefined;
  enter('out');return true;
 }
 function hide(){
  checkpoint();
  if(state.phase==='idle'&&kept)state=C.load(storage,site.id).state;
  enter('off');foot=undefined;tech.root.visible=false;render({visible:false});
 }
 const cab=()=>({e:vehicle.e+1.95*side,n:vehicle.n+.87});
 function walkTo(to){
  // Follow the clear side of the skid row and turn onto the cab approach.
  const corner={e:p.load.e,n:cab().n};
  path=to.e===p.load.e?[{e:to.e,n:foot.n},to]:[corner,to];
 }
 function approach(de,dn){
  const q=path[0],dE=q?q.e-foot.e:de,dN=q?q.n-foot.n:dn,d=Math.hypot(dE,dN);
  speed=0;
  if(d<.001){if(q)path.shift();return}
  const k=Math.min(q?1:Infinity,dt*2.75/d),e=foot.e+k*dE,y=foot.n+k*dN;
  const u=footing({x:e,y},{x:foot.e,y:foot.n,z:foot.u});
  const offset=(e-vehicle.e)*side;
  // Keep the operator on the walk side of the skids and slide envelope.
  if(u===null||offset<1.65||offset>(p.load.e-vehicle.e)*side+.36||y<n-2||y>n+15||occupied(units(),{x:e,y,w:.55,d:.55,h:2})){
   path=[];warning='Step back toward the marked aisle.';return;
  }
  warning='';foot={e,n:y,u};heading=Math.atan2(dN,dE);speed=k*d/dt;
  if(q&&distance(q,foot)<.001)path.shift();
 }
 function action(){
  if(book.open||path.length||!current())return;
  warning='';
  if(mode==='out'&&vehicle.s===stop&&!vehicle.speed){
   if(state.phase==='idle'){
    if(C.act(state,frame(),site,C.actionToken(state)))save();
    return;
   }
   const q=cab(),u=floorAt(q.e,q.n);
   if(u===null){warning='Cab exit obstructed.';return}
   foot={...q,u};heading=side>0?0:Math.PI;
   enter('walk');
   if(state.phase==='exit'&&C.tick(state,dt,frame(),site))save();
   return;
  }
  if(mode==='walk'){
   if(C.moving(state))return;
   if(state.phase==='done'){
    if(distance(foot,cab())>.65){walkTo(cab());return}
    foot=undefined;tech.root.visible=false;enter('stow');return;
   }
   const v=C.view(state,frame(),site);
   if(!v.canAct){walkTo(v.target);return}
   if(!C.act(state,frame(),site,v.actionToken))warning='Movement refused. Check the current model.';
   else save();
   return;
  }
  if(mode==='home'&&vehicle.s===bay&&!vehicle.speed){hide();finish()}
 }
 function step(time,stowed){
  clock=time;
  const gas=ui.down('w'),back=ui.down('s'),turn=Number(ui.down('d'))-Number(ui.down('a'));
  if(mode==='out'||mode==='home'){
   vehicle=drive.step(dt,{gas:mode==='home'&&gas,back:mode==='out'&&back,turn:0,stop:ui.down('stop')||gas&&back,assist:true},
    q=>!occupied(units(),{x:q.e,y:q.n,w:2.75,d:6.35,h:2.6}));
   warning=vehicle.refused?'Truck in the lane. Pause and leave the call to move it.':'';
  }else if(mode==='stow'&&stowed)enter('home');
  else if(mode==='walk'){
   if(turn||gas||back)path=[];
   approach(turn,Number(gas)-Number(back));
   if(C.moving(state)&&current()&&C.tick(state,dt,frame(),site)&&!C.moving(state))save();
  }
 }
 function draw(paused){
  const v=C.view(state,frame(),site),done=state.phase==='done',walking=mode==='walk';
  const to=walking?(done?cab():v.target||p.service):mode==='out'?p.arrival:home;
  const trimming=state.phase==='over'||state.phase==='balanced';
  trimBar.hidden=!!(paused||stale||!walking||path.length||!trimming||!v.canAct);
  if(!trimBar.hidden){
   nearer.disabled=state.load.slot===-2;farther.disabled=state.load.slot===2;
  }
  render({visible:true,state,target:walking&&((v.canAct&&v.target===p.service)||state.phase==='transfer')?null:to,foot,heading,atCab:!walking});
  tech.root.visible=walking;
  if(foot){
   tech.update({...foot,heading,speed,held:state.cargo==='carried',time:clock});
   tech.root.position.y=foot.u;
  }
  if(paused)return;
  const show=(title,text,label='',strip='')=>ui.show(title,warning||text+(kept?'':' · Visit only'),label,strip,false);
  if(mode==='out'){
   if(vehicle.s!==stop||vehicle.speed)return show('Back down West Loop',Math.ceil(vehicle.s-stop)+' m · Hold Brake / R to reverse to the marker.','','drive');
   return show('West Loop · parked','Unload at the shoulder, then test the aisle.',state.phase==='idle'?'Take First Shift':'Exit cab');
  }
  if(mode==='stow')return show('Stowing the truck','Waiting for the tray and gate.');
  if(mode==='home')return vehicle.s===bay&&!vehicle.speed?show('Service 07 home','Review the receipts or return the keys.','Park & get out'):
    show('Return to the bay',Math.ceil(bay-vehicle.s)+' m · Hold Gas to drive north.','','drive');
  if(stale)return show('Shift changed','Reopen this trip to resume.');
  const a=state.load;
  const nf=n=>n.toLocaleString('en-US',{maximumFractionDigits:1});
  if(state.phase==='transfer'){
   const stage=state.transfer*10;
   return show(stage<RIG.engage?'Cradle holding':stage<=RIG.release?'Both engaged':'Carrier holding',
    nf(a.forceN)+' N · Transfer '+Math.floor(100*state.transfer)+'%');
  }
  if(state.panel!==Number(state.screen))return show(state.screen?'Closing screen':'Parking screen',Math.round(2500*(state.screen?state.panel:1-state.panel))+' / 2,500 mm');
  if(C.moving(state))return show('Cassette moving',Math.round(state.travel*3000)+' mm along the rails.');
  if(trimming){
   const title=state.phase==='over'?(a.far==='short'?'Far':'Near')+' shoe overloaded':
    (a.slot===0?'Centred':Math.abs(a.offsetMm)+' mm '+(a.slot>0?'far':'near'))+' · within limits';
   const detail=nf(a.forceN)+' N load · '+nf(a.limitN)+' N max. '+
    (state.phase==='over'?nf(Math.max(a.nearN,a.farN))+' / '+nf(a.shoeN)+' N on one shoe.':
     'Shoes '+nf(a.nearN)+' / '+nf(a.farN)+' N.');
   return show(title,detail,path.length?'':v.canAct?v.action:'Walk to cassette','foot');
  }
  const [title,text,go]=done&&a?['Load transferred',nf(a.forceN)+' N · '+nf(a.limitN-a.forceN)+' N static reserve. Return the truck.']:
   notes[state.phase]||['Exit cab','Step clear of the door.'];
  const label=done?(distance(foot,cab())>.65?'Walk to cab':'Board Service 07'):v.canAct?v.action:go||'Walk to cassette';
  const detail=state.hitMm!==null?'First contact at '+state.hitMm.toLocaleString('en-US')+' mm. '+text:text;
  show(title,detail,path.length?'':label,'foot');
 }
 function lens(camera,narrow){
  if(foot){
   if(state.load&&!path.length&&distance(foot,p.service)<1.36){
    // Look down across both shoes. The offset moves away from the operator.
    const x=p.cassetteEnd.e,y=p.cassetteEnd.n;
    camera.position.set(x-side*(narrow?.64:.49),foot.u+(narrow?3.55:2.35),-y+(narrow?1.65:1.15));
    camera.lookAt(x,foot.u+.32,-y);return;
   }
   if(!path.length&&state.phase!=='done'&&distance(foot,p.service)<1.36&&state.cargo==='receiving'){
    // Keep both tracks in view. Look across the operator's shoulder down the aisle.
    const x=p.screenBlock.e,y=p.screenBlock.n+.92;
    camera.position.set(x-side*(narrow?3.5:2.65),foot.u+(narrow?6.8:4.6),-y+(narrow?6.6:4.9));
    camera.lookAt(x-side*.38,foot.u+.45,-y);return;
   }
   const x=foot.e+side*(narrow&&foot.n>=p.service.n-1.5?2.0:1.25),y=foot.n+.65;
   camera.position.set(x-side*2.4,foot.u+(narrow?8.1:6.1),-y+(narrow?7.2:5.7));
   camera.lookAt(x,foot.u+.7,-y);
  }else{
   const dir=mode==='out'?-1:1;
   camera.position.set(vehicle.e-3*side,vehicle.u+5.9,-vehicle.n+dir*9);
   camera.lookAt(vehicle.e+side*1.2,vehicle.u+.9,-vehicle.n-dir*4);
  }
 }
 return {start,hide,action,step,draw,lens,clear,review(){ui.clear();book.show(state,kept)},
  get repeat(){return state.phase==='done'},get reading(){return book.open},get vehicle(){return vehicle},get walking(){return !!foot},
  read:()=>({mode,site:site.id,foot,phase:state.phase,load:state.load,transfer:state.transfer,receipts:state.receipts,travel:state.travel,panel:state.panel,hitMm:state.hitMm,revision:state.revision,kept,stale})};
}
