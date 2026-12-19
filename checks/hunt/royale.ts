// EXPLOIT-HUNT · Royale Classic (Match) and Driven harness.
// Classic: orders are choose(i,button) calls at one-second steps. Driven: Gas and Brake held,
// Left/Right/Cab/Safe sent as edge bits, exactly as the Rolling room adapter delivers them.
import {Match,rank} from "../../royale/match";
import {Driven,Input} from "../../royale/driven";
import {R,final} from "../../royale/rules";
import type {BotPace} from "../../bot-pace";

export type RPolicy={
 pick:number[];    // per wave: -1 leave the default, 0..2 an offer, 4 refuge (Safe)
 cab:number[];     // per wave: 1 send Cab once (depot detour before 85 s, kiosk in the last wave)
 delay:number;     // seconds after the wave notice before orders go out
 spam:number;      // 0 none, 1 Left every tick, 2 Right every tick, 3 Cab every tick, 4 Safe every tick, 5 alternate Left/Right, 6 Left+Right same tick
 brake:number;     // Driven only: 0 gas, 1 hold brake after the first receipt (camp), 2 never press gas
};
export const quiet=():RPolicy=>({pick:[-1,-1,-1,-1,-1],cab:[0,0,0,0,0],delay:0,spam:0,brake:0});
export type RRun={seed:number;seat:number;role:number;win:boolean;score:number;best:number;margin:number;alive:boolean;ko:string;t:number;bad:string[];hash:string;orders:number};

function outcome(m:Match,i:number,orders:number,bad:string[]):RRun{
 const c=m.crews[i],others=m.crews.filter(x=>x.i!==i),best=Math.max(...others.map(x=>x.score));
 if(!m.finished)bad.push("match did not finish");
 if(m.t>R.end)bad.push("match ran past its end");
 if(m.crews.some(x=>!Number.isFinite(x.score)))bad.push("score not finite");
 if(m.winner>=0&&m.crews[m.winner].ko)bad.push("a knocked-out crew won");
 const alive=m.live;
 if(alive.length>1&&m.winner>=0&&rank(alive.find(x=>x.i===m.winner)!,alive.filter(x=>x.i!==m.winner).sort(rank)[0])>=0)bad.push("winner not strictly first");
 return {seed:m.seed,seat:i,role:c.role,win:m.winner===i,score:c.score,best,margin:c.score-best,alive:!c.ko,ko:c.ko,t:m.t,bad,hash:m.hash(),orders};
}
export function classic(seed:number,seat:number,p:RPolicy,bots?:BotPace):RRun{
 const m=new Match(seed,[seat],true,false,bots),bad:string[]=[];let orders=0,sent=-1;
 while(!m.finished&&m.t<R.end+5){
  const k=m.wave,since=k>=0?m.t-R.phases[k][0]:-1;
  if(k>=0&&since>=p.delay&&sent!==k){
   sent=k;
   if(p.cab[k]&&m.choose(seat,3))orders++;
   if(p.pick[k]>=0&&m.choose(seat,p.pick[k]))orders++;
  }
  if(p.spam&&k>=0){
   const b=p.spam===4?4:p.spam===3?3:(m.t%3);
   if(m.choose(seat,b))orders++;
  }
  m.step();
 }
 return outcome(m,seat,orders,bad);
}
// Keys for one Driven tick: [held, edges]. Edges are applied with order() before tick(), as in Rolling.record.
export function driven(seed:number,seat:number,p:RPolicy,bots?:BotPace,tape?:number[]):RRun{
 const m=new Driven(seed,[seat],true,bots),bad:string[]=[];let orders=0,sent=-1,banked=false;
 const hz=R.driven.hz;
 while(!m.finished&&m.frame<=(R.end+5)*hz){
  const k=m.wave,since=k>=0?m.frame/hz-R.phases[k][0]:-1,c=m.crews[seat];
  let edges=0;
  if(k>=0&&since>=p.delay&&sent!==k){
   sent=k;
   if(p.cab[k])edges|=Input.Cab;
   const want=p.pick[k];
   if(want===4)edges|=Input.Safe;
   else if(want>=0&&c.offers.length){const n=c.offers.length,cur=c.pick>=n?0:c.pick;if(want<n&&want!==cur)edges|=((cur+1)%n===want?Input.Right:Input.Left)}
  }
  if(p.spam===1)edges|=Input.Left;else if(p.spam===2)edges|=Input.Right;else if(p.spam===3)edges|=Input.Cab;
  else if(p.spam===4)edges|=Input.Safe;else if(p.spam===5)edges|=(m.frame&1)?Input.Left:Input.Right;else if(p.spam===6)edges|=Input.Left|Input.Right;
  // A wanted pick that needs two steps gets its second step on the next tick.
  if(k>=0&&sent===k&&p.pick[k]>=0&&p.pick[k]<4&&c.offers.length&&!c.done){const n=c.offers.length,cur=c.pick>=n?0:c.pick;if(p.pick[k]<n&&p.pick[k]!==cur&&!(edges&(Input.Left|Input.Right)))edges|=((cur+1)%n===p.pick[k]?Input.Right:Input.Left)}
  if(c.done)banked=true;
  let held=Input.Gas;
  if(p.brake===2||p.brake===1&&banked)held=Input.Brake;
  for(const bit of [Input.Left,Input.Right,Input.Cab,Input.Safe])if(edges&bit){m.order(seat,bit);orders++}
  tape?.push(held|edges);
  m.tick([held]);
 }
 return outcome(m,seat,orders,bad);
}
export function replayDriven(seed:number,seat:number,keys:number[],bots?:BotPace){
 const m=new Driven(seed,[seat],true,bots);
 for(const k of keys){if(m.finished)break;for(const bit of [Input.Left,Input.Right,Input.Cab,Input.Safe])if(k&bit)m.order(seat,bit);m.tick([k&(Input.Gas|Input.Brake)])}
 return m.hash();
}
export {final};
