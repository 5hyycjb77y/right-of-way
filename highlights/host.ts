import {XLRoom} from "../works-xl/room";
import {observeXL,xlLog} from "../works-xl/observations";
import type {RoomGame} from "../net/game";
import type {Tape} from "../net/protocol";
import {Grid} from "../net/race";
import {Rolling} from "../net/rolling";
import {DemoGame} from "../modes/demo-day/game";
import type {Event} from "../prix/race";
import {demoLog,observeDemo} from "./demo";
import {observe,roomLog} from "./room";
import {pick,type Observation} from "./pick";
import {describe} from "./tape";

// A GP snapshot keeps only the event count. Retain the two event kinds the
// picker consumes across a host restart, outside simulation and tape state.
export class HostHighlights{
 private samples:Observation[]=[];
 private order:number[]=[];
 private events:Event[]=[];
 private seen=0;
 private last=0;
 private disabled=false;
 sample(game:RoomGame){
  if(this.disabled||this.last===game.tick)return;
  try{
   this.last=game.tick;
   if(game instanceof XLRoom)observeXL(game,this.samples,this.order);
   if(game instanceof Grid||game instanceof Rolling)observe(game,this.samples,this.order);
   else if(game instanceof DemoGame)observeDemo(game,this.samples);
   if(game instanceof Grid){
    while(this.seen<game.events.length){
     const row=game.events[this.seen++];
     if(row.kind==="finish"||row.kind==="contact"&&row.proof?.state==="blocked")this.events.push(row);
    }
   }
  }catch{this.disabled=true}
 }
 snapshot(){
  return {samples:this.samples.slice(),order:this.order.slice(),events:this.events.slice(),seen:this.seen,last:this.last,disabled:this.disabled};
 }
 restore(saved?:ReturnType<HostHighlights["snapshot"]>){
  if(saved)Object.assign(this,saved);
  else this.disabled=true;
 }
 result(game:RoomGame,tape:Tape){
  if(this.disabled||tape.reason!=="finish"||tape.split)return;
  if(tape.hashes.length<600&&!(game instanceof DemoGame&&game.done&&game.tick===tape.hashes.length))return;
  try{
   if(!(game instanceof Grid||game instanceof Rolling||game instanceof DemoGame||game instanceof XLRoom))return;
   const log=game instanceof XLRoom?xlLog(game,this.samples):game instanceof DemoGame?demoLog(game,this.samples):roomLog(game,this.samples);
   if(game instanceof Grid)log.gp=this.events;
   const first=pick(log)[0];
   return first&&describe(first);
  }catch{return}
 }
}
