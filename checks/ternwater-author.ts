// Ternwater screen-house wet well. Electrical reachability only.
// New fictional pump loads. This is an electrical model, not a pump performance model.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {planCommit,applyChangeset,canonicalJson,DEFAULT_SETTINGS,validateModel} from '@permitzip/bim-kernel';
import {installFirstPartyPacks} from '@permitzip/bim-kernel/packs';
import {ELECTRICAL_PACK} from '@permitzip/bim-pack-electrical/host';
import {outageFrom} from './packages/bim-pack-electrical/src/connections/outage';
import {TYPES,loadType} from './packages/bim-kernel/__tests__/fixtures/electrical-building';
installFirstPartyPacks([ELECTRICAL_PACK]);
const source='28bf30fe6f1f22e54c02895608502aad4ce53496';
const motors=['A','B','S'];
const arrangements={east:['PA','PB','PB'],west:['PA','PB','PA'],direct:['PA','PB','MS'],absent:['PA','PB',null],swapped:['PB','PA','PA']};
const rows=[];
for (const [name,wiring] of Object.entries(arrangements)) {
 let m:any={modelId:'screen-house-'+name,revision:0,elements:{},connections:[],settings:DEFAULT_SETTINGS};
 const log:any[]=[];
 function issue(command:any){
  const p=planCommit(m,[],{baseRevision:m.revision,idempotencyKey:'pump-'+log.length,actor:{kind:'human',id:'designer',name:'Designer'},command},()=>'2026-12-28T00:00:00.000Z',log);
  if (!p.ok) throw Error(JSON.stringify(p).slice(0,600));
  assert.equal(canonicalJson(applyChangeset(m,p.changeset)),canonicalJson(p.model));
  m=p.model;log.push(p.changeset);
 }
 issue({type:'create_level',levelId:'screens',name:'Screen house',elevationMm:0});
 function place(id:string,x:number,y:number,partType:any,values:any){
  issue({type:'place_part',partId:id,typeId:'type-'+id,partType,levelId:'screens',position:{x,y},mark:id,values});
 }
 const odd=[1,3,5],even=[2,4,6];
 function wire(linkId:string,sourceId:string,elementId:string,positions:number[]){
  issue({type:'create_service_link',linkId,sourceId,positions,members:[{elementId}]});
 }
 for (const [i,id] of ['MS','PA','PB'].entries()) place(id,-51500+i*3500,32000,i?TYPES.panel480:TYPES.switchboard,{panel_name:id});
 wire('west','MS','PA',odd);wire('east','MS','PB',even);
 for (const [i,id] of motors.entries()){
  place(id,-51000+i*3000,28400,loadType('Fictional wet well pump','mechanical_equipment',3),{voltage:460,load_va:12000});
  if (wiring[i]) wire('feed-'+id,wiring[i]!,id,i<2?odd:wiring[i]==='MS'?[7,9,11]:even);
 }
 assert.deepEqual(validateModel(m),[]);
 const es=m.elements;
 const hash=createHash('sha256').update(canonicalJson(m)).digest('hex');
 // Explicit single-input fixture. A missing service is never proof of power.
 function trace(id:string){
  const route:string[]=[];
  while(id!=='MS'){
   if(route.includes(id)) throw Error('cycle');
   route.push(id);
   const l=es[es[id]?.served?.[motors.includes(id)?'power':'feeder']];
   if (l?.kind!=='service_link') return null;
   id=l.source.elementId;
  }
  return [...route,'MS'];
 }
 const routes=motors.map(trace);
 for(const fault of ['west','east','main']){
  const report=outageFrom(es,(fault==='main'?{partId:'MS'}:{linkId:fault}) as any);
  assert(report);
  const lost=report.lost.map(x=>x.id);
  const status=motors.map((id,i)=>!routes[i]?'unknown':lost.includes(id as any)?'lost':'connected');
  for(const [i,panel] of wiring.entries()){
   const expected=!panel?'unknown':fault==='main'||panel===(fault==='west'?'PA':'PB')?'lost':'connected';
   assert.equal(status[i],expected,name+'/'+fault+'/'+motors[i]);
  }
  rows.push({name,hash,changesets:log.length,fault,routes,status});
 }
}
console.log(JSON.stringify({source,motors,rows},null,2));
