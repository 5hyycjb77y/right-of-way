import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {Contraction,starts} from "../works-xl/contraction";
import {chairCab} from "../works-xl/chair-cab";
import {ROLE_POOL,type Options} from "../works-xl/foot-pilot";
import {Key} from "../works-xl/track";
const site={d17Trench:"off"} as const;
// Re-use the published Q7 held validation range. Port rules were fixed before running.
const seeds=Array.from({length:256},(_,i)=>11312+i);
const arms={matchedController:{},nearKiosk:{near:true,kiosk:true},chairAsChair:{near:true,kiosk:true,chairOnly:true}} as const;
function play(o:Options){
 const m=new Contraction(site,true,"walker",o);
 const spawn=m.crews.map(c=>[c.job,c.node]);
 while(!m.done)m.step();
 const winner=m.crews[m.winner];
 assert.equal(m.tick,19800);assert.equal(m.events.filter(e=>e[1]==="close").length,5);
 const chair=m.crews.find(c=>c.job==="chair")!;
 if(o.chairOnly){assert.equal(chair.finishRole,"chair");assert.equal(chair.shuttle,false)}
 if(o.near){assert.deepEqual(spawn.find(c=>c[0]==="walker")?.[1],starts[0]);assert.equal(spawn.find(c=>c[0]==="chair")?.[1],starts[1]);}
 assert.equal(new Set(spawn.map(c=>c[1])).size,8);
 return {winner:m.winner,winnerRole:winner?.job??null,finishRole:winner?.finishRole??null,chairOut:chair.ko,
  chairRole:chair.finishRole,chairScore:chair.score,chairKioskUse:chair.kioskUsed,
  events:m.events.filter(e=>["kiosk-begin","kiosk-issued","kiosk-spent"].includes(String(e[2]))),spawn};
}
const rows=seeds.map(seed=>({seed,arms:Object.fromEntries(Object.entries(arms).map(([name,rule])=>[name,play({seed,...rule})]))}));
const table=Object.fromEntries(Object.keys(arms).map(name=>{
 const arm=rows.map(r=>r.arms[name]),wins=Object.fromEntries(ROLE_POOL.map(r=>[r,arm.filter(m=>m.winnerRole===r).length]));
 const decisions=arm.filter(m=>m.winnerRole!==null).length,rankShare=Object.fromEntries(ROLE_POOL.map(r=>[r,wins[r]/decisions]));
 return [name,{decisions,draws:arm.length-decisions,wins,rankShare,passed6to20:decisions>0&&Object.values(rankShare).every(x=>x>=.06&&x<=.20),
             chairStillChairAtFinish:arm.filter(m=>m.chairRole==="chair").length,chairAliveAtFinish:arm.filter(m=>!m.chairOut).length,
             chairWinsAsChair:arm.filter(m=>m.winnerRole==="chair"&&m.finishRole==="chair").length,
             kioskServices:arm.reduce((n,m)=>n+m.events.filter(e=>e[2]==="kiosk-issued").length,0),
             kioskUsedToAvoidKOTimeout:arm.reduce((n,m)=>n+m.events.filter(e=>e[2]==="kiosk-spent").length,0)}];
}));
const paired={nearKioskNamedFlips:rows.filter(r=>r.arms.matchedController.winner!==r.arms.nearKiosk.winner).length,
 chairOnlyNamedFlips:rows.filter(r=>r.arms.nearKiosk.winner!==r.arms.chairAsChair.winner).length};
const trip=chairCab(site);assert.equal(trip.status,"sampled");assert(trip.keepsRole&&trip.slack>0);
const negatives=[chairCab(site,{widthMm:3_000}),chairCab(site,{stepMm:14}),chairCab(site,{grade:.12}),chairCab(site,{blocked:true}),chairCab(site,{movingAtBoard:true})];
assert(negatives.every(r=>r.status==="Not proven"));
assert.throws(()=>chairCab({d17Trench:"cut"}),/D17/);
const locked=new Contraction(site,false,"chair",{seed:1,chairOnly:true});
for(let i=0;i<601;i++)locked.step(Key.Pickup|Key.Gas);
assert.equal(locked.crews[0].board,0);assert.equal(locked.crews[0].finishRole,"chair");
writeFileSync("proof/xl-foot.json",JSON.stringify({seeds:[seeds[0],seeds.at(-1)],table,paired,trip,negatives,rows},null,2));
console.log("XL foot pilot held",seeds.length,"per arm",JSON.stringify(table));
console.log("Native inward",trip.edge,trip.boarded,trip.crossed,trip.alighted,trip.departed,trip.close,trip.slack,"ticks");
console.log("Five refusal controls plus D17 stale; keyboard exchange locked.");
