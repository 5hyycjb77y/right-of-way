import {DemoGame} from "../modes/demo-day/game";
import {bank,slot,crewName} from "../modes/demo-day/rivals";
import type {Member} from "../net/protocol";

const rigs=["Wheel loader","Reach stacker","Flatbed","Telehandler"];

export function assignments(members:Member[],host:number,round:number){
 const order=members.filter(m=>m.seat>=0).sort((a,b)=>Number(b.id===host)-Number(a.id===host)||a.id-b.id);
 const seats=order.map(m=>m.seat);
 for(let i=0;i<8;i++)if(!seats.includes(i))seats.push(i);
 return Array.from({length:8},(_,seat)=>{
  const index=seats.indexOf(seat);
  return crewName(bank(index,round))+" · "+rigs[slot(index)];
 });
}

// Room presentation, input and verified highlights live in night/demo.
export const quays={DemoGame,assignments};
