import assert from "node:assert/strict";
import {wetWell,layouts,faults,waterSlice,atPanel,atBay,type Crew,type Well} from "../station9/ternwater";
import {createUnit} from "../machines/free";

const forecast=()=>({start:540,duration:1740});
const fresh=()=>wetWell(forecast);
function advance(w:Well,t:number){
 while(w.now<t){const {seconds,wet}=waterSlice(w.now,forecast);w.step(w.now,seconds,wet)}
}
function reopen(w:Well){
 const a=fresh();a.restore(JSON.parse(JSON.stringify(w.save())),w.now);
 assert(!a.blocked);assert.deepEqual(a.save(),w.save());return a;
}
const unit=createUnit("flatbed",0);
Object.assign(unit.c.pose,{x:-60681,y:30754,h:90});
const truck:Crew={units:[unit],truck:unit.c.id,flatbed:true,stopped:true,driving:true,x:-60.681,y:30.754,heading:Math.PI/2};
const foot={x:-56.01,y:29.82,z:0,heading:0,climb:"ground",lift:0};
const onSite={...truck,driving:false,foot};
assert(atBay(truck)&&!atPanel(truck)&&atPanel(onSite));
const other=createUnit("pickup",9);
Object.assign(other.c.pose,{x:-55500,y:28000,h:90});
const crossing=createUnit("pickup",9);
Object.assign(crossing.c.pose,{x:-55150,y:28000,h:90});
const refused=[truck,{...onSite,truck:"Teal"},{...onSite,flatbed:false},{...onSite,stopped:false},
 {...onSite,x:-58},{...onSite,y:36},{...onSite,units:[unit,other]},
 {...onSite,units:[unit,crossing],foot:{...foot,x:-56.72}},
 ...[{x:-53.6},{x:-57},{y:25},{lift:.1},{climb:"wing"},{z:4}].map(p=>({...onSite,foot:{...foot,...p}}))];
for(const [i,c] of refused.entries())assert(!atPanel(c),"Unexpected access for case "+i);
const w=fresh();
for(const c of [onSite,{...truck,truck:"Teal"},{...truck,stopped:false},{...truck,flatbed:false}])assert(!w.send("east","west",c));
assert(w.send("east","west",truck));assert(!w.arm("east","west"));assert(!w.send("east","west",truck));
assert(reopen(w).cancel());assert(w.cancel());assert.equal(w.save(),undefined);
for(const name of layouts)for(const fault of faults){
 const a=fresh();
 assert(a.send(name,fault,{...truck,x:73,y:10}));
 advance(a,7200*4+1200);assert(!a.run);
 const b=reopen(a);
 for(const c of refused)assert(!b.attend(c));
 assert(b.attend(onSite));assert(!b.cancel());assert(!b.request());
 const d=reopen(b);
 for(const c of refused)assert(!d.request(c));
 assert.equal(d.run!.pressed,-1);
 advance(d,d.now+120);
 const supplied=d.row!.status[2]==="connected";
 assert.equal(d.request(onSite),supplied);
 assert(!d.request(onSite));assert.equal(d.run!.pressed,d.now);
 const e=reopen(d);assert.equal(e.running,supplied);
 const second=e.now+7200;advance(e,e.now+4500);assert(e.run!.finished>=0);
 assert.equal(e.run!.inlet,e.run!.pumped+e.run!.spill+e.run!.litres);
 assert(reopen(e).arm("east","west"));
 const live=reopen(e);advance(live,second);
 assert.equal(live.water!.storms,2);assert.equal(live.run!.finished,-1);
 assert.equal(live.run!.pressed,-1);assert(!live.request());assert(reopen(live).field);
}
const v=fresh();v.send("east","west",truck);const pending=v.save() as object;
assert(v.attend(onSite));assert(!v.request(onSite));advance(v,720);assert(v.request(onSite));advance(v,840);
const state=v.save() as object;
for(const corrupt of [{...pending,truck:"Teal"},{...pending,model:"changed"},{...pending,version:3},
 {...state,name:"west"},{...state,call:{...v.run,pressed:-1}},{...state,extra:1}]){
 const a=fresh();a.restore(corrupt,v.now);assert(a.blocked);assert(!a.request(onSite));assert(!a.cancel());
 assert.deepEqual(a.save(),corrupt);
}
// Actual pre-hydraulics desk and field payloads from the parent build.
const legacy={"version":2,"truck":"Amber","name":"east","fault":"west","model":"22116b2277ce4db3d8d2b9ec8ac33cdb402541e94a409ed1850d2eb496eec8ae","call":null};
const call={"version":1,"model":"22116b2277ce4db3d8d2b9ec8ac33cdb402541e94a409ed1850d2eb496eec8ae","name":"east","fault":"west","accepted":0,"trip":540,"pressed":1410,"inlet":36200,"pumped":25440,"litres":10760,"peak":12000,"spill":0,"finished":-1};
for(const old of [legacy,call,{...legacy,call}]){
 const a=fresh();a.restore(old,1590);assert(!a.blocked);assert.deepEqual(a.save(),old);
 if(!a.run){assert(a.attend(onSite));assert.equal(reopen(a).run!.version,3);continue}
 assert.equal(a.reading(),undefined);advance(a,2280);assert.equal(a.run!.litres,6000);
 const b=reopen(a);advance(b,6000);assert(b.arm("east","west"));assert.equal(b.run!.version,3);
}
const small=fresh();assert(small.send("east","west",truck,200));
const onsite=reopen(small);assert(onsite.attend(onSite));advance(onsite,1410);
assert(onsite.request(onSite));assert(reopen(onsite).reading()!.net>0);
const prior=fresh();prior.arm("east","west");advance(prior,5100);
const priorCopy=reopen(prior);assert(prior.send("west","east",truck,200));assert(!prior.run);
const pendingAgain=reopen(prior);assert(!pendingAgain.attend(truck));advance(pendingAgain,6000);
advance(priorCopy,6000);assert(pendingAgain.cancel());assert.deepEqual(pendingAgain.save(),priorCopy.save());
const changed=reopen(prior);assert(changed.attend(onSite));assert.equal(changed.run!.bore,200);
advance(changed,7740);assert(changed.run!.opening!>0);assert(!changed.request());assert(reopen(changed).request(onSite));
advance(prior,7800);assert(prior.field);assert.equal(prior.run!.bore,200);
assert(!prior.request(truck));assert(reopen(prior).request(onSite));
console.log("Dispatch, 15 circuits, cab identity, parked envelope, on-foot access, obstructed panel, delayed arrival, cancellation, replay and held records passed");
