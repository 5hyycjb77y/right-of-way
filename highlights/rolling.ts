import type {BotPace} from "../bot-pace";
import type {ToyboxRule} from "../toybox/rules";
import {Driven,type Input} from "../royale/driven";
import {mapView} from "../royale/map";
import {R} from "../royale/rules";
import {observeRolling} from "./observe";
import {pick,type Observation} from "./pick";
import {yieldFrame,type Highlight} from "./player";

// Use the Dispatch map's playfield, standings and knockout call, without the live controls.
export function rollingView(canvas:HTMLCanvasElement,m:Driven,seat:number){
 const board=document.createElement("canvas");
 board.width=1440;board.height=660;
 const chart=mapView(board),ctx=canvas.getContext("2d")!;
 canvas.style.padding="calc(3dvh + 48px) 0 calc(4dvh + 88px)";
 canvas.style.objectFit="contain";canvas.style.background="#091621";
 return ()=>{
  chart(m,seat,m.frame/R.driven.hz-m.t,false,1);
  // Stack Dispatch's two panels on phones. On short displays keep the map
  // and scores between the replay controls and caption.
  const portrait=canvas.clientHeight>canvas.clientWidth*1.25;
  const w=portrait?600:1440,h=portrait?1080:canvas.clientHeight<540?481:660;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  if(portrait){
   ctx.drawImage(board,0,0,600,114,0,0,600,114);
   ctx.drawImage(board,32,118,958,481,0,114,600,301);
   ctx.drawImage(board,1008,118,400,481,30,428,540,649);
  }else ctx.drawImage(board,0,h===481?-118:0);
 };
}

// Pedals are sampled once per tick for up to two local seats. Discrete orders
// can repeat between ticks, so keep the original sequence instead of a bitmask.
export function recordRolling(result:Driven,bots?:BotPace,toys?:ToyboxRule){
 const pedals=new Uint8Array(R.end*R.driven.hz);
 const orders=new Map<number,[number,Input][]>();
 const fresh=()=>new Driven(result.seed,result.seats.slice(),result.renewalWorks,bots,toys);
 async function advance(m:Driven,until:number,signal:AbortSignal,rows?:Observation[]){
  signal.throwIfAborted();
  let slice=performance.now();
  while(m.frame<until){
   if(m.finished)throw Error("Rolling highlight ended early");
   orders.get(m.frame)?.forEach(([seat,key])=>m.order(seat,key));
   const keys=pedals[m.frame];
   m.tick([keys&15,keys>>4]);
   if(rows)observeRolling(m,rows);
   if(m.frame<until&&performance.now()-slice>=10){await yieldFrame(signal);slice=performance.now()}
  }
 }
 return {
  order(seat:number,key:Input){
   if(!orders.has(result.frame))orders.set(result.frame,[]);
   orders.get(result.frame)!.push([seat,key]);
   result.order(seat,key);
  },
  tick(keys:number[]){
   pedals[result.frame]=keys[0]|(keys[1]<<4);
   result.tick(keys);
  },
  async highlight(signal:AbortSignal):Promise<Highlight|undefined>{
   if(!result.finished)return;
   const checked=fresh(),observations:Observation[]=[];
   await advance(checked,result.frame,signal,observations);
   if(checked.hash()!==result.hash())throw Error("Rolling highlight differs from the result");
   const moment=pick({mode:"rolling",seed:checked.seed,endTick:checked.frame,rigs:checked.crews.map(c=>R.roles[c.role]),
    rolling:checked.log,observations})[0];
   if(!moment)return;
   return {moment,async open(canvas,signal){
    const replay=fresh();
    await advance(replay,moment.startTick,signal);
    const paint=rollingView(canvas,replay,moment.seat);
    return {async draw(tick){await advance(replay,tick,signal);paint()},close(){}};
   }};
  }
 };
}
