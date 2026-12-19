import {markedCut,selection,type Selection,type Site} from "./sites";
import type {DemoPlan} from "../../net/protocol";
import type {Yard} from "./game";

export type RivalPlan=DemoPlan & {rivals:"quays/1",round:number,building?:Selection};
export const rivalPlan=(seed=5308,seats=[0],round=1,site:Site="shed"):RivalPlan=>
 ({version:"row-demo/1",seed,seats,limit:10800,rivals:"quays/1",round,...selection(site)});

// Roster indices follow the host, then admission order, even if a seat was vacated.
export const bank=(index:number,round:number)=>(index+round-1)%2;
export const slot=(index:number)=>Math.floor(index/2);
export const crewName=(side:number)=>side===0?"Amber":"Tide";
export const variant=(seed:number,side:number)=>((Math.imul(seed,1664525)+1013904223)^(side?0x9e3779b9:0))>>>0;
export type Quay=Yard & {seed:number,penalty:number,incidents:number};
export type Pair=[Quay,Quay];
export const elapsed=(q:Quay)=>(q.finished||q.tick)+q.penalty;
export function verdict([a,b]:Pair){
 const both=!!a.finished&&!!b.finished;
 const first=a.finished&&(!b.finished||elapsed(a)<=elapsed(b))?a:b;
 // Let the challenger beat a penalized time and keep the photo window open.
 const done=both||a.tick>=10800||!!first.finished&&a.tick>=elapsed(first)+180;
 const gap=both?Math.abs(elapsed(a)-elapsed(b)):0;
 const winner=!done||!first.finished||both&&!gap?-1:first===a?0:1;
 return {done,winner,gap,photo:both&&gap<=180};
}
// Each crew strips two port and two starboard catches. The opposite
// latches are marked on the rival quay, so copying their cuts is unsafe.
export function cutKey(q:Quay){
 if(q.buildingId!=="shed")return markedCut(q)?.key??0;
 const roof=q.bays.find(b=>b.start<0&&!(b.removed&256));
 return roof&&((roof.id+q.seed)%2)?256:16;
}
export function rivalBot(q:Quay,id:number):number{
 if(q.finished)return 0;
 const t=q.tick,seed=q.seed;
 // Both pilots use the same reaction and cadence distributions.
 if(id===0)return q.piles[0].phase==="up"&&t>=((seed>>>8)%48)?1:0;
 if(id===1&&q.shed&&(t-q.shed+1)%(60+(seed>>>16)%26)===0)return 128;
 if(id===2&&q.shed&&!q.map.blocked&&q.machines[2].x<15)return 1;
 if(id===3&&q.stacks&&!q.shed&&(t-q.stacks+1)%(45+(seed>>>5)%12)===0)return cutKey(q);
 if(id===3&&!q.stacks&&t>455&&t%100===0&&!q.piles.some(p=>p.phase==="tip"))return 16;
 return 0;
}
export const completed=(q:Yard)=>q.finished?3:q.shed?2:q.stacks?1:0;
export function progress(q:Yard){
 if(q.finished)return 3;
 if(q.shed)return 2+q.piles.filter(p=>p.phase==="clear").length/q.piles.length;
 if(q.stacks)return 1+q.bays.reduce((n,b)=>n+(b.settled?1:b.start>=0?.75:b.removed&256?.4:0),0)/q.bays.length;
 return q.piles.reduce((n,p)=>n+(p.phase==="settled"?1:p.phase==="tip"?.5:0),0)/q.piles.length;
}
