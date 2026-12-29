// Only First Shift uses #3943. Keep its model, complete link inventory and solver together.
import {DEFAULT_SETTINGS} from '../../checks/out/order-07d7566d3/packages/bim-kernel/src/types';
import {checkMoveSequence,linkedMoveBounds} from '../../checks/out/order-07d7566d3/packages/bim-moves/src/index';

export const ORDER_PIN='07d7566d310e067aa579b6d90d82e20920c49f75';
export const SHOE_MM=370;
// One level local assembly. Nothing here rates the carrier or admits a person or vehicle.
function assembly(side){
  const elements={};
  const add=(id,kind,data)=>elements[id]={id,kind,version:1,authoredRev:{},...data};
  add('floor','level',{name:'Cassette datum',elevationMm:0});
  const box=(center,size)=>({kind:'box',center,size});
  function part(id,x,y,geometry){
    const typeId=id+'-type';
    add(typeId,'part_type',{definition:{familyName:'First Shift',typeName:id,category:'generic',
      typeParams:[],typeValues:{},instanceParams:[],symbol:[],connectors:[],tagFields:[],
      source:{kind:'builtin',libraryVersion:'1'},geometry}});
    add(id,'part',{typeId,levelId:'floor',position:{x,y},offsetMm:0,rotationDeg:0,values:{},mark:id});
  }
  part('cassette',0,0,[
    box([0,0,130],[900,1050,200]),box([0,0,450],[700,500,580]),
    ...[-SHOE_MM,SHOE_MM].map(y=>box([0,y,100],[1100,90,90]))
  ]);
  part('screen',1500*side,2500,[
    box([0,0,800],[200,1600,1500]),
    ...[-650,650].map(y=>box([0,y,80],[600,230,160]))
  ]);
  return {modelId:'first-shift-cassette',revision:2,settings:DEFAULT_SETTINGS,elements,connections:[]};
}

// Rebuild each request from the same parked model. Refused attempts are observations,
// never part of the prefix used to admit a later step. Units here are millimetres.
const outward=['cassette',3000],half=['cassette',-1500],close=['screen',-2500],park=['screen',2500];
const home=[outward,half,half],across=[...home,close],restored=[...across,park];
const plans={
 return:[outward],half:[outward,half],held:[outward,half,close],change:home,
 recheck:across,restore:[...across,outward],open:restored,limits:[...restored,outward]
};
// Both assemblies and their ordered inputs are immutable here. Cache the small checked
// result, not the engine model or a mutable answer. A reload always proves it again.
const answers=new Map();
export function order(side,phase){
 if(side!==1&&side!==-1)return null;
 const key=side+'/'+phase;
 if(answers.has(key))return answers.get(key);
 const plan=plans[phase];
 if(!Array.isArray(plan))return null;
 const steps=plan.map(([partId,byMm])=>({kind:'slide',partId,byMm,
  localAxis:partId==='screen'?[0,1,0]:[side,0,0]}));
 const q=checkMoveSequence(assembly(side),{kind:'sequence',steps},linkedMoveBounds([],true));
 const last=steps.length-1,block=phase==='held'?'cassette':phase==='restore'?'screen':null;
 if(q.steps.length!==steps.length||q.steps.slice(0,last).some(a=>a?.state!=='clear'))return null;
 const end=q.steps[last],contact=end?.contacts?.[0];
 if(block){
  if(q.state!=='blocked'||q.blockedAt!==last||q.firstNotClear!==last||end?.state!=='blocked'||
     contact?.obstacleId!==block||!Number.isFinite(contact.enterMm)||contact.enterMm<=0||
     contact.enterMm>Math.abs(steps[last].byMm))return null;
 }else if(q.state!=='clear'||q.firstNotClear!==null||q.blockedAt!==null||end?.state!=='clear')return null;
 // Sum only completed steps. In particular a refused screen must stay parked.
 const accepted=steps.slice(0,block?last:steps.length);
 const offset=id=>accepted.reduce((n,s)=>s.partId===id?n+s.byMm:n,0);
 const proof=Object.freeze({travel:offset('cassette')/3000,screen:-offset('screen')/2500===1,
  key:[q.basis.moveKey,q.basis.geometryKey].join('/'),
  hitMm:block?contact.enterMm:null,obstacle:block});
 answers.set(key,proof);
 return proof;
}
