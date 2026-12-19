/** SOAK-3: Demo Day over the real Worker, virtual Node/SQLite, no network. */
import assert from "node:assert/strict";
import {Rig,Sock,Upgrade} from "./crew-night";
import {DemoGame} from "../modes/demo-day/game";
import {bank,slot,cutKey,verdict,rivalPlan} from "../modes/demo-day/rivals";
import {catchUp} from "../net/game";
import {pickRoomHighlights} from "../highlights/room";
import {describe,type Play} from "../highlights/tape";
import {reportTicks,type Member,type Frame,type Tape} from "../net/protocol";

type Case="clean"|"side"|"idle"|"fast";
type Message={type:string;round?:number;self?:Member;plan?:Tape["plan"];seq?:number;frame?:Frame;snapshot?:{tick:number};frames?:Frame[];hash?:string;reason?:string;play?:Play};
type Peer={ws:Sock;member:Member;game?:DemoGame;hashes:string[];from?:number;end?:Message};
// The socket handler writes end asynchronously as the virtual clock advances.
const ending=(p:Peer):Message|undefined=>p.end;
const seats=[0,1,2,3,4,5,6,7];
const real={now:Date.now,set:setTimeout,clear:clearTimeout,Response};
const keys=(game:DemoGame,kind:Case,seat:number):Frame["keys"][number]=>{
 const j=game.plan.seats.indexOf(seat),side=bank(j,game.round),id=slot(j),q=game.pair![side];
 let k=0;
 if(kind!=="idle"&&id===0&&!q.finished&&(kind==="fast"||q.tick>=180)){
  const bad=kind==="side"&&side===0&&q.tick===180;
  if(bad)k=256;
  else if(!q.stacks)k=16;
  else if(!q.shed)k=cutKey(q);
  else k=128;
 }
 return [k,0,0];
};
function compare(check:string,local:string[],tape:Tape,offset=0){
 assert.equal(local.length+offset,tape.hashes.length,check+" length");
 const i=local.findIndex((h,j)=>h!==tape.hashes[offset+j]);
 assert.equal(i,-1,check+" first bad tick "+(offset+i+1));
}
function synthetic(seed:number,kind:Case,round=1){
 const g=new DemoGame(rivalPlan(seed,seats,round));
 while(!g.done)g.play({seq:g.tick/3,idle:0,keys:seats.map(s=>keys(g,kind,s))});
 return {seed,adjusted:g.pair!.map(q=>q.finished+q.penalty),result:verdict(g.pair!)};
}
async function main(){
 if(process.argv.includes("--search")){
  for(let seed=5308;seed<5500;seed++){
   const row=synthetic(seed,"clean");
   if(row.result.photo&&!row.result.gap){console.log(JSON.stringify(row));break}
  }
  return;
 }
 const rig=new Rig(),c=rig.clock;
 Date.now=()=>c.now;globalThis.setTimeout=((cb:()=>void,ms=0)=>c.add(c.now+ms,cb)) as unknown as typeof setTimeout;
 globalThis.clearTimeout=((id:number)=>c.timers.delete(id)) as unknown as typeof clearTimeout;
 globalThis.Response=Upgrade as typeof Response;
 Object.assign(globalThis,{WebSocketPair:class{0=new Sock();1=new Sock()}});
 try{
  const results=[];
  for(const [seed,cases] of [[5308,["clean","side","idle"]],[5311,["fast"]]] as const){
   const pass=await rig.open(seed),peers:Peer[]=[];
   let current:Case="clean",round=1;
   async function attach(ticket:string){
    const {ws}=await rig.admit(pass,ticket);
    const p:Peer={ws,member:{id:0,seat:-2,engine:"unknown",signature:""},hashes:[]};peers.push(p);
    const send=(m:unknown)=>rig.wire(pass,ws,m);
    const enqueue=(m:unknown)=>c.add(c.now,()=>send(m));
    const receive=(m:Message)=>{
     if(m.type==="lobby"){p.member=m.self!;return}
     if(m.type==="start"){
      p.game=new DemoGame(m.plan!);p.member=m.self!;p.hashes=[];p.end=undefined;
      if(m.snapshot){
       assert(catchUp(p.game,{snapshot:m.snapshot,frames:m.frames!,hash:m.hash}).matched);
      }
      p.from=p.game.tick;
      if(p.member.seat>=0)enqueue({type:"input",seq:0,keys:keys(p.game,current,p.member.seat)});
      return;
     }
     if(m.type==="end"){p.end=m;return}
     assert.notEqual(m.type,"resync");
     if(m.type!=="frame")return;
     const g=p.game!,f=m.frame!;
     assert.equal(g.tick,f.seq*3);
     p.hashes.push(...g.play(f));
     if(p.member.seat<0)return;
     if(g.tick<g.plan.limit&&!g.done)enqueue({type:"input",seq:f.seq+1,keys:keys(g,current,p.member.seat)});
     if(g.tick%reportTicks===0)enqueue({type:"hash",end:g.tick,hashes:p.hashes.slice(-reportTicks)});
    };
    for(const m of ws.messages.splice(0))receive(m);
    ws.receive=receive;
    return p;
   }
   for(let seat=0;seat<8;seat++)assert.equal((await attach(seat?await rig.redeem(pass):pass.host)).member.seat,seat);
   const viewer=await attach(pass.spectator);assert.equal(viewer.member.seat,-1);
   for(const kind of cases){
    current=kind;
    const started=c.now,host=peers[0]!;
    await rig.wire(pass,host.ws,{type:"start",format:"demo",bots:"steady",round:Math.max(1,round-1)});
    assert.equal(host.game?.round,round);assert.equal(host.game?.plan.seed,seed);
    assert.deepEqual(host.game?.plan.seats,seats);
    const assignment=host.game!.plan.seats.map((_,i)=>[bank(i,round),slot(i)]);
    for(let i=0;i<8;i++)assert.deepEqual(assignment[i],[(i+round-1)%2,Math.floor(i/2)]);
    let elapsed=1000;
    // Join the late viewer once both buildings are down: with DEMO-DAY-4 the silo, deck and
    // portal signature collapses land after the container stacks settle.
    while(!ending(host)&&!host.game!.pair!.every(q=>q.shed)&&elapsed<17000){
     await c.to(started+elapsed);elapsed+=50;
    }
    assert(!ending(host),"fixture did not leave time to add spectator");
    const late=kind==="side"||kind==="clean"?await attach(pass.spectator):undefined;
    if(late){assert.equal(late.member.seat,-1);assert(late.from!>0)}
    while(!ending(host)&&elapsed<=192000){await c.to(started+elapsed);elapsed+=1000}
    const end=ending(host);assert(end,"host did not receive end within 192 seconds");
    const tape=await rig.tape(pass,round);assert.equal(tape.reason,"finish");assert(!tape.split);assert(!tape.unreported?.length);
    assert.equal(tape.transfers?.length??0,0);assert.equal(tape.resyncs?.length??0,0);
    const viewResponse=await rig.route("/room/"+pass.room+"/tape?race="+round,"GET",pass.spectator);
    assert.equal(viewResponse.status,200);
    const viewerTape=await viewResponse.json() as Tape;
    assert.deepEqual(viewerTape,tape);
    const scores=host.game!.pair!,outcome=verdict(scores);
    for(const [i,p] of peers.entries()){
     compare("peer "+i,p.hashes,tape,p.from);
     assert.equal(p.end?.reason,"finish");
     // Quays carry the selected building's pose function (one per game), so compare their data.
     assert.deepEqual(JSON.parse(JSON.stringify(p.game?.pair)),JSON.parse(JSON.stringify(scores)));
     assert.deepEqual(p.end?.play,end.play);
    }
    const picked=pickRoomHighlights(tape)[0];
    if(kind==="idle"){
     assert.equal(tape.hashes.length,10800);
     assert(scores.every(q=>q.finished===0));
     assert.equal(picked,undefined);assert.equal(end.play,undefined);
    }else{
     assert(scores.every(q=>q.finished>0));
     if(kind==="side"){
      assert(scores[0].calls.some(e=>e.text.includes("Haul road blocked")));
      assert(!scores[1].calls.some(e=>e.text.includes("Haul road blocked")));
      assert(scores.every(q=>q.piles.every(p=>p.phase==="clear")&&!q.map.blocked));
     }
     const bank=outcome.winner===1?1:0,winner=scores[bank]!;
     const best=winner.calls.filter(c=>c.kind==="collapse"||c.kind==="drop").sort((a,b)=>b.points-a.points||a.tick-b.tick)[0]!;
     assert(best);
     if(kind==="fast"){
      assert(tape.hashes.length<600);
      assert.equal(picked?.startTick,0);assert.equal(picked?.endTick,tape.hashes.length);
      const changed={...tape,hashes:tape.hashes.slice()};changed.hashes[120]="altered";
      assert.throws(()=>pickRoomHighlights(changed),/differs at tick 121/);
      assert.throws(()=>pickRoomHighlights({...tape,frames:tape.frames.slice(0,-1),hashes:tape.hashes.slice(0,-3)}));
     }
     {
      assert(picked);assert.equal(picked.tick,best.tick);assert.equal(picked.seat,best.seat);
      assert.deepEqual(end.play,describe(picked));assert.deepEqual(viewer.end?.play,describe(picked));
      const observed=picked.fact.sources[0]!.row as {bank:number};
      assert.equal(observed.bank,bank);
      if(late){
       assert(late.from!>best.tick,"late viewer joined before best drop");
       assert.deepEqual(late.end?.play,describe(picked));
      }
      if(kind==="side")assert.equal(outcome.winner,1);
     }
    }
    const row={seed,round,kind,assigned:assignment,finishTicks:scores.map(q=>q.finished),penalty:scores.map(q=>q.penalty),
     firstBlocked:scores.map(q=>q.calls.find(e=>e.text.includes("Haul road blocked"))?.tick??null),
     firstRecovery:scores.map(q=>q.calls.find(e=>e.kind==="clear")?.tick??null),
     sealedTicks:tape.hashes.length,matchedDriverTicks:8*tape.hashes.length,viewerStart:late?.from,firstViewSample:late?.from===undefined?undefined:late.from+3,verifiedPlay:end.play??null,...outcome};
    results.push(row);console.log(JSON.stringify(row));round++;
   }
  }
  assert(results.some(x=>x.photo&&x.gap===0),"no dead heat case");
 }finally{
  Date.now=real.now;globalThis.setTimeout=real.set;globalThis.clearTimeout=real.clear;globalThis.Response=real.Response;
  for(const {db} of rig.slots.values())db.close();
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
