// Site sampling adapted from Dot's First Shift. Service 07 owns the live poses.
import {order,ORDER_PIN} from './moves.js';
import {capacity} from './capacity.js';
const OLD_PIN='west-loop-level-slide-1',PREVIOUS='west-loop-order-2/'+ORDER_PIN,PIN='west-loop-load-3/'+ORDER_PIN;
const SAVE_KEY='row.xl.working-site.1';
const oldPhases=["idle","exit","lift","carry","service","return","change","recheck","restore","limits","done"];
const phases=[...oldPhases.slice(0,6),'half','held','change','recheck','restore','open','limits','over','balanced','transfer','done'];
const copy=s=>JSON.parse(JSON.stringify(s));
let runCounter=0;const nextEpoch=()=>Date.now().toString(36)+"-"+(++runCounter).toString(36);
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const validPoint=p=>p&&finite(p.e)&&finite(p.n)&&finite(p.u);
const surfaceValue=(surface,e,n)=>{try{return surface(e,n)}catch{return null}};
const withXY=(surface,e,n)=>{const u=surfaceValue(surface,e,n);return finite(u)?{e,n,u}:null};
function near(a,b,r=2.75,z=1.5){return validPoint(a)&&validPoint(b)&&Math.hypot(a.e-b.e,a.n-b.n)<=r&&Math.abs(a.u-b.u)<=z}
function bounds(o){
 if(!o||o.kind!=="box"||!Array.isArray(o.x)||!Array.isArray(o.y)||o.x.length!==2||o.y.length!==2||!o.x.every(finite)||!o.y.every(finite)||o.x[1]<o.x[0]||o.y[1]<o.y[0])return null;
 const theta=(o.rotDeg??0)*Math.PI/180;if(!finite(theta))return null;
 const e=(o.x[0]+o.x[1])/2000,n=(o.y[0]+o.y[1])/2000,a=(o.x[1]-o.x[0])/2000,b=(o.y[1]-o.y[0])/2000;
 const dx=Math.abs(Math.cos(theta))*a+Math.abs(Math.sin(theta))*b,dy=Math.abs(Math.sin(theta))*a+Math.abs(Math.cos(theta))*b;
 return {loE:e-dx,hiE:e+dx,loN:n-dy,hiN:n+dy,id:String(o.id??"unnamed")};
}
function overlap(a,b,margin=.25){return a.loE-margin<=b.hiE&&a.hiE+margin>=b.loE&&a.loN-margin<=b.hiN&&a.hiN+margin>=b.loN}
function chooseSite(surface,obstacles){
 if(typeof surface!=="function"||!Array.isArray(obstacles)||!obstacles.length)return {ok:false,reason:"Native terrain/obstacle inventory unavailable"};
 const rectangles=obstacles.map(bounds);
 if(rectangles.some(x=>!x))return {ok:false,reason:"Unbounded world obstacle inventory; illustrative props not placed"};
 for(const n of [370,355,385,362,378]){
  for(const side of [1,-1]){
   const e=-600+9.5*side;const footprint={loE:Math.min(e-2*side,e+6.8*side),hiE:Math.max(e-2*side,e+6.8*side),loN:n-.5,hiN:n+15.6};
   if(rectangles.some(b=>overlap(footprint,b,.35)))continue;
   // Guard the actual authored road approach and intended visual prop slab with real host height samples; not a continuous clearance solver.
   const coords={arrival:[-598,n],load:[e,n+1.5],loadProp:[e+1.25*side,n+2],receive:[e,n+6],receiveProp:[e+1.25*side,n+6.6],service:[e,n+11],cassetteStart:[e+1.5*side,n+11.5],cassetteEnd:[e+4.5*side,n+11.5],screenPark:[e+3*side,n+14],screenBlock:[e+3*side,n+11.5]};
   const points=Object.fromEntries(Object.entries(coords).map(([k,[x,y]])=>[k,withXY(surface,x,y)]));
   if(Object.values(points).some(p=>!p))continue;
   let ground=[];for(const x of [footprint.loE,(footprint.loE+footprint.hiE)/2,footprint.hiE])for(const y of [footprint.loN,n+5,n+10,footprint.hiN])ground.push(surfaceValue(surface,x,y));
   if(!ground.every(finite)||Math.max(...ground)-Math.min(...ground)>.65)continue;
   // Truck stop stays on existing West Loop road; no geometry blocks the driving lane.
   return {ok:true,id:"west-loop-first-shift-"+n+"-"+(side>0?"east":"west"),side,points,footprint,source:{layout:PIN,sampleCount:ground.length+Object.keys(points).length,knownObstacles:rectangles.length}};
  }
 }
 return {ok:false,reason:"No clear sampled shoulder footprint in the pinned West Loop candidates; no props placed"};
}
function fresh(siteId){
 return {schema:3,pin:PIN,load:null,transfer:0,panel:0,basis:null,hitMm:null,siteId,epoch:nextEpoch(),phase:"idle",revision:1,cargo:"truck",screen:false,travel:0,target:0,receipts:[]};
}
const history=[
 ["arrival","Recorded","Stopped at the West Loop marker.","Service 07","arrival",1],
 ["handover","Recorded","Carried the parcel to receiving.","Transfer only","handover",1],
 ["service-1","Clear","Screen parked. Full slide checked.","Mutiny · 3,000 mm","service",1],
 ["service-2","Blocked","Screen in the aisle. Cassette remains parked.","Mutiny · first contact 850 mm","service",2],
 ["service-3","Clear","Screen restored. Checked the full slide again.","Mutiny · 3,000 mm","service",3],
 ["capacity","Not evaluated","No rated load path, carrier, traction or bearing evidence.","Capacity unknown","capacity",3]
];
function receipt(i,revision,siteId){
 const [id,status,reason,witness,dependency,sceneRevision]=history[i];
 const evidence=i===3&&siteId?'Mutiny · first contact '+order(sideOf(siteId),'restore')?.hitMm+' mm':witness;
 return {id,status,reason,witness:evidence,dependency,sceneRevision,stale:dependency==='service'&&sceneRevision<revision,scope:'West Loop'};
}
// The original offset refusal remains in the shift log. Tuning is a preview.
// A successful transfer is only recorded after the handover finishes.
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:1});
function loadReceipt(i,selected){
 const a=i===5?capacity(2):selected;
 if(!a)return null;
 return {id:i===5?'capacity-test':'capacity',status:i===5?'Blocked':'Transferred',
  reason:i===5?'Far shoe '+fmt(a.farN)+' N exceeds '+fmt(a.shoeN)+' N. Cradle retained the load.':
   'Carrier took '+fmt(a.forceN)+' N at '+a.offsetMm+' mm offset.',
  witness:'Mutiny · '+fmt(a.limitN)+' N static limit',dependency:'capacity',sceneRevision:3,
  stale:false,scope:'West Loop',key:a.key};
}
function hostAvailable(f){
 return f?.rightUnit===true&&f.follow===0&&f.paused===false&&f.captured===false&&f.ready===true&&
  (f.highLift?.phase==='closed'||f.highLift?.phase==='free'&&f.highLift.accepted===false);
}
function validDriver(f,p){return hostAvailable(f)&&f.walking===false&&finite(f.speed)&&Math.abs(f.speed)<=.45&&near(f.truck,p,3.8,2)}
function validFoot(f,p,r=1.25){return hostAvailable(f)&&f.walking===true&&near(f.foot,p,r,1.5)}
function moving(s){return s.phase==='transfer'||s.travel!==s.target||s.panel!==Number(s.screen)}
function tick(s,dt,f,site){
 if(!site?.ok||!validate(s,site.id)||!hostAvailable(f)||!finite(dt)||dt<0)return false;
 if(s.phase==='exit'&&validFoot(f,site.points.arrival,2.8)){s.phase='lift';return true}
 if(!moving(s)||dt===0)return false;
 if(s.phase==='transfer'){
  s.transfer=Math.min(1,s.transfer+Math.min(dt,.1)/3);
  if(s.transfer===1){s.phase='done';s.receipts.push(loadReceipt(6,s.load))}
  return true;
 }
 const key=s.panel!==Number(s.screen)?'panel':'travel';
 const end=key==='panel'?Number(s.screen):s.target;
 const delta=end-s[key],speed=key==='panel'?1:1.4;
 const amount=Math.min(dt,.1)*speed;
 s[key]=Math.abs(delta)<=amount?end:s[key]+Math.sign(delta)*amount;
 return true;
}
function actionToken(s){return [s.epoch,s.phase,s.revision,s.receipts.length,s.load?.key].join('|')}
const actions={
 idle:['Take First Shift','arrival'],exit:['Exit cab','arrival'],lift:['Pick up parcel','load'],
 carry:['Hand over parcel','receive'],service:['Check & slide','service'],return:['Return halfway','service'],half:['Test screen','service'],held:['Finish return','service'],
 change:['Place screen','service'],recheck:['Recheck aisle','service'],restore:['Park screen','service'],open:['Slide again','service'],
 limits:['Check load capacity','service'],over:['Centre load','service'],balanced:['Transfer load','service'],
 transfer:['','service'],done:['','service']
};
function view(s,f,site){
 if(!site?.ok||!hostAvailable(f))return {visible:false,canAct:false};
 const [action,key]=actions[s.phase],target=site.points[key];
 const canAct=!moving(s)&&!!action&&s.phase!=='exit'&&(s.phase==='idle'?validDriver(f,target):validFoot(f,target));
 return {visible:true,action,target,canAct,actionToken:actionToken(s)};
}
function trim(s,f,site,token,slot){
 if(!site?.ok||site.side!==sideOf(site.id)||!validate(s,site.id)||token!==actionToken(s)||
    !['over','balanced'].includes(s.phase)||!view(s,f,site).canAct||slot===s.load.slot)return false;
 const next=capacity(slot);
 if(!next)return false;
 s.load=next;s.phase=next.verdict==='met'?'balanced':'over';return true;
}
// Only a complete native answer for the declared two-part assembly admits
// movement. The separate historical North Yard witnesses never drive a slide.
function act(s,f,site,token){
 if(!site?.ok||site.side!==sideOf(site.id)||!validate(s,site.id)||token!==actionToken(s)||!view(s,f,site).canAct)return false;
 const add=()=>s.receipts.push(receipt(s.receipts.length,s.revision,s.siteId));
 const revise=screen=>{s.revision++;s.screen=screen;s.receipts=s.receipts.map((_,i)=>receipt(i,s.revision,s.siteId))};
 const admit=phase=>{
  const a=order(site.side,phase);
  if(!a)return false;
  s.basis=a.key;s.hitMm=a.hitMm;s.target=a.travel;s.phase=phase;
  if(a.screen!==s.screen)revise(a.screen);
  return true;
 };
 switch(s.phase){
 case 'idle':add();s.phase='exit';break;
 case 'lift':s.cargo='carried';s.phase='carry';break;
 case 'carry':s.cargo='receiving';add();s.phase='service';break;
 case 'service':if(!admit('return'))return false;add();break;
 case 'return':return admit('half');
 case 'half':return admit('held');
 case 'held':return admit('change');
 case 'change':return admit('recheck');
 case 'recheck':
  if(!admit('restore'))return false;
  add();break;
 case 'restore':return admit('open');
 case 'open':
  if(!admit('limits'))return false;
  add();break;
 case 'limits':{
  const first=capacity(2);
  if(!first||first.far!=='short'||first.verdict!=='short')return false;
  s.load=first;s.phase='over';s.receipts.push(loadReceipt(5,first));break;
 }
 case 'over':return trim(s,f,site,token,0);
 case 'balanced':
  if(s.load.verdict!=='met')return false;
  s.phase='transfer';break;
 default:return false;
 }
 return true;
}
function exact(o,fields){return !!o&&typeof o==='object'&&Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k))}
function legacy(s,siteId){
 if(!exact(s,['schema','pin','siteId','epoch','phase','revision','cargo','screen','travel','target','receipts'])||
  s.schema!==1||s.pin!==OLD_PIN||s.siteId!==siteId||typeof s.epoch!=='string'||!/^[-a-z0-9]{3,60}$/.test(s.epoch)||
  !finite(s.travel)||s.travel<0||s.travel>1||!Array.isArray(s.receipts))return false;
 const k=oldPhases.indexOf(s.phase);
 if(k<0||s.receipts.length!==[0,1,1,1,2,3,3,3,4,5,6][k]||s.revision!==(k<=6?1:k<=8?2:3)||
  s.screen!==(k===7||k===8)||s.cargo!==(k<=2?'truck':k===3?'carried':'receiving')||
  s.target!==[0,0,0,0,0,1,0,0,0,1,1][k]||(![5,6,9].includes(k)&&s.travel!==s.target))return false;
 for(let i=0;i<s.receipts.length;i++){
  const expected=receipt(i,s.revision),keys=Object.keys(expected),r=s.receipts[i];
  if(!exact(r,keys)||!keys.every(key=>r[key]===expected[key]))return false;
 }
 return true;
}
// Validate an old log in its own format first. Never infer a new receipt from
// position alone. Old returns above halfway continue to the interlock stop.
function sideOf(id){return id.endsWith('-east')?1:-1}
function proofFor(s){
 return order(sideOf(s.siteId),['over','balanced','transfer','done'].includes(s.phase)?'limits':s.phase);
}
function upgrade(s,id){
 if(!legacy(s,id))return null;
 const next={...s,schema:3,pin:PIN,panel:Number(s.screen),basis:null,hitMm:null,load:null,transfer:0};
 if(s.phase==='change'&&s.travel>.5){next.phase='half';next.target=.5}
 const q=proofFor(next);
 if(q){next.basis=q.key;next.hitMm=q.hitMm}
 return next;
}
function upgradeOrder(s){
 if(!s||s.pin!==PREVIOUS||['over','balanced','transfer'].includes(s.phase)||
    Object.hasOwn(s,'load')||Object.hasOwn(s,'transfer'))return null;
 return {...s,schema:3,pin:PIN,load:null,transfer:0};
}
function same(actual,expected){
 return !!expected&&exact(actual,Object.keys(expected))&&Object.keys(expected).every(k=>actual[k]===expected[k]);
}
function validate(s,siteId){
 if(!exact(s,['schema','pin','siteId','epoch','phase','revision','cargo','screen','travel','target','receipts','basis','hitMm','panel','load','transfer'])||
  s.schema!==3||s.pin!==PIN||s.siteId!==siteId||typeof siteId!=='string'||
  typeof s.epoch!=='string'||!/^[-a-z0-9]{3,60}$/.test(s.epoch)||!Array.isArray(s.receipts)||
  !finite(s.panel)||s.panel<0||s.panel>1||!finite(s.travel)||s.travel<0||s.travel>1)return false;
 const k=phases.indexOf(s.phase),oldDone=s.phase==='done'&&s.load===null;
 if(k<0||s.receipts.length!==(oldDone?6:[0,1,1,1,2,3,3,3,3,3,4,4,5,6,6,6,7][k])||
   s.cargo!==(k<=2?'truck':k===3?'carried':'receiving')||s.revision!==(k<=8?1:k<=10?2:3))return false;
 if(k<13||oldDone){
  if(s.load!==null||s.transfer!==0)return false;
 }else{
  const current=capacity(s.load?.slot);
  if(!current||!same(s.load,current)||current.verdict!==(s.phase==='over'?'short':'met'))return false;
  if(s.phase==='transfer'?(!finite(s.transfer)||s.transfer<0||s.transfer>=1):s.transfer!==(s.phase==='done'?1:0))return false;
 }
 const q=k>=5?proofFor(s):null;
 if((k>=5&&!q)||(k>=10&&!order(sideOf(siteId),'restore'))||s.basis!==(q?.key??null)||s.hitMm!==(q?.hitMm??null)||
    s.target!==(q?.travel??0)||s.screen!==(q?.screen??false))return false;
 // Only one physical degree of freedom can be in flight. Bound it by the
 // previous and admitted endpoints, including the two halves of the return.
 if(!['recheck','open'].includes(s.phase)&&s.panel!==Number(s.screen))return false;
 const from=({return:0,half:1,change:.5,limits:0})[s.phase]??s.target;
 if(s.travel<Math.min(from,s.target)||s.travel>Math.max(from,s.target))return false;
 return s.receipts.every((r,i)=>same(r,i>=5&&!oldDone?loadReceipt(i,s.load):receipt(i,s.revision,s.siteId)));
}
function load(storage,id){
 try{
  const raw=storage.getItem(SAVE_KEY);
  if(raw===null)return {state:fresh(id),raw};
  const data=JSON.parse(raw);
  const s=data?.schema===1?upgrade(data,id):data?.schema===2?upgradeOrder(data):data;
  if(validate(s,id))return {state:s,raw};
 }catch{}
 return {state:fresh(id),protected:true};
}
function save(storage,s,id,expected){
 if(!validate(s,id))return false;
 try{
  const existing=load(storage,id);
  if(existing.protected||expected!==undefined&&existing.raw!==expected)return false;
  storage.setItem(SAVE_KEY,JSON.stringify(s));return true;
 }catch{return false}
}
function reset(storage,id){
 try{if(!load(storage,id).protected)storage.removeItem(SAVE_KEY)}catch{}
 return fresh(id);
}
export {PIN,SAVE_KEY,moving,actionToken,chooseSite,bounds,near,hostAvailable,validDriver,validFoot,fresh,view,tick,act,trim,validate,load,save,reset,copy,phases};
