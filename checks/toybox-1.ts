// zsh heavy.sh zsh checks/run.sh toybox-1
import assert from "node:assert/strict";
import {survey,type Survey} from "../prix/course";
import {Race,Key,elapsed,type Runner} from "../prix/race";
import {validKey} from "../net/protocol";
import {driveBits,isActionKey,raceAction,raceKeys} from "../web/actions";
import {GP_TOY_SPECS,type GpToyboxSnapshot} from "../toybox/gp";
import {toyboxGpPlan,validateToyboxGpPlan,type ToyboxGpPlan,type ToyboxRule} from "../toybox/rules";

const wire=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
const worksFit=survey(false);
const bellFit=survey(true);

// 1. Omitted toys field is strictly today's game; invalid rule throws.
{
 const base={seed:11000,human:true,pick:"flatbed",round:1,items:true,bots:"fast" as const};
 const a=new Race(base,worksFit),b=new Race({...base,toys:undefined},worksFit);
 assert.equal(a.toybox,undefined);
 assert.equal(b.toybox,undefined);
 assert.throws(()=>new Race({...base,toys:"toybox-99" as ToyboxRule},worksFit),/Incompatible/);
 for(let i=0;i<1200&&!a.done;i++){a.step(Key.Gas);b.step(Key.Gas)}
 assert.equal(a.fingerprint(),b.fingerprint());
 assert.deepEqual(a.events,b.events);
}

// 2. One A button contract for all 6 toys (solo and room).
{
 const race=new Race({seed:11000,human:true,pick:"flatbed",round:1,bots:"fast",toys:"toybox-1"},worksFit);
 const tb=race.toybox!;
 const r=race.runners[0];
 assert.equal(GP_TOY_SPECS.length,6);
 const placements:[string,number,number,number][]=[
  ["toy-swing-bridge",tb.swing.gate,tb.swing.lane,tb.swing.apronStart+5000],
  ["toy-hangar-door",tb.hangar.gate,tb.hangar.lane,tb.hangar.apronStart+5000],
  ["toy-gantry-crane",tb.gantry.gate,tb.gantry.lane,tb.gantry.apronStart+5000],
  ["toy-drop-zone",tb.drop.gate,tb.drop.lane,tb.drop.apronStart+5000],
  ["toy-scissor-lift",tb.scissor.gate,tb.scissor.lane,tb.scissor.apronStart+5000],
  ["toy-belt-boost",tb.belt.gate,tb.belt.lane,tb.belt.apronStart+5000],
 ];
 for(const [actionId,gate,lane,mm] of placements){
  const spec=GP_TOY_SPECS.find(s=>s.actionId===actionId)!;
  assert(spec,"missing spec "+actionId);
  assert(/^[A-Z]+$/.test(spec.label),"label must be one uppercase word: "+spec.label);
  assert(spec.decisionSec<=2.0,"decision window must be <=2s: "+spec.id);
  r.gate=gate;r.route=lane;r.mm=mm;r.finish=0;r.pit=false;r.service=false;r.miss=0;
  for(const room of [false,true]){
   const act=raceAction(race,0,room,false);
   assert.equal(act.actionId,actionId);
   assert.equal(act.label,spec.label);
   assert(isActionKey(act.code),"A button must use stock action key");
   const bit=raceKeys[act.code];
   assert.equal(bit,Key.Order);
   assert(validKey(driveBits(true,false,0)|bit),"room key must pass validKey");
  }
  assert.equal(tb.press(r),true,actionId+" press failed");
 }
}

// 3. Per-toy timing and state assertions.
{
 const race=new Race({seed:11005,human:true,pick:"flatbed",round:1,bots:"fast",toys:"toybox-1"},worksFit);
 const tb=race.toybox!;
 const r=race.runners[0];

 // Hangar Door: starts closed, SIGNAL opens for 15 s (900 ticks after 15-tick roll-up).
 assert.equal(tb.hangar.blocked,true);
 r.gate=tb.hangar.gate;r.route=tb.hangar.lane;r.mm=tb.hangar.apronStart+2000;
 assert.equal(tb.press(r),true);
 const openReady=tb.hangar.openReady,openUntil=tb.hangar.openUntil;
 assert.equal(openUntil-openReady,900);

 // Drop Zone: shadow warning lasts 60 ticks (1.0 s >= 0.5 s) before blocked.
 let warnTicks=0,blockedTicks=0;
 for(let t=0;t<600;t++){
  race.tick=t;
  tb.begin();
  if(tb.drop.warn)warnTicks++;
  if(tb.drop.blocked)blockedTicks++;
 }
 assert.equal(warnTicks,60,"drop shadow warning must be 1.0 s (60 ticks)");
 assert.equal(blockedTicks,180,"drop lowered duration must be 3.0 s (180 ticks)");

 // Scissor-Lift: RIDE elevates pose.z to 3600 mm and locks cooldown for 300 ticks.
 race.tick=1000;
 r.gate=tb.scissor.gate;r.route=tb.scissor.lane;r.mm=tb.scissor.apronStart+1000;
 assert.equal(tb.press(r),true);
 r.mm=tb.scissor.boardMm+15000;
 const elevated=race.pose(r);
 assert.equal(elevated.z,3600,"scissor gallery must elevate pose.z to 3600 mm");
 assert.equal(tb.scissor.ready,1300);
 // Trailing runner cannot board immediately while rider is on deck.
 const r2=race.runners[1];
 r2.gate=tb.scissor.gate;r2.route=tb.scissor.lane;r2.mm=tb.scissor.apronStart+1000;
 assert.equal(tb.actionFor(r2),undefined);
}

// 4. Determinism & room agreement (plan wire transfer + 3-tick lockstep frames + snapshot/restore).
class ToyboxRoomPeer{
 readonly race:Race;
 private readonly controls=new Map<number,number>();
 constructor(readonly plan:ToyboxGpPlan,fit:Survey){
  validateToyboxGpPlan(plan);
  const controls=this.controls;
  this.race=new class extends Race{
   override wantsPit(){return false}
   override bot(r:Runner){return controls.get(r.i)??super.bot(r)}
  }({seed:plan.seed,human:false,pick:"flatbed",round:1,bots:plan.rules.bots,toys:plan.rules.toys},fit,"","last-gate",plan.seats);
 }
 play(frame:{seq:number;keys:[number,number,number][]}){
  const out:string[]=[];
  for(let k=0;k<3;k++){
   this.plan.seats.forEach((seat,j)=>{
    const key=frame.keys[j][k];
    assert(validKey(key),"room frame key invalid: "+key);
    this.controls.set(seat,key);
   });
   this.race.step();
   this.race.sync();
   out.push(this.race.fingerprint()+":"+this.race.toybox!.fingerprint());
  }
  return out;
 }
 snapshot(){
  const r=this.race;
  return {
   tick:r.tick,done:r.done,events:r.events.length,next:r.nextEntry,
   signals:r.signals.map(s=>({...s})),
   runners:r.runners.map(p=>Object.fromEntries(Object.entries(p).filter(([,v])=>typeof v!=="object"))),
   toybox:r.toybox!.snapshot(),
  };
 }
 restore(s:{tick:number;done:boolean;events:number;next:number;signals:Race["signals"];runners:Record<string,unknown>[];toybox:GpToyboxSnapshot}){
  const r=this.race;
  r.tick=s.tick;r.done=s.done;r.events.length=s.events;r.nextEntry=s.next;
  r.signals=s.signals.map(x=>({...x}));
  s.runners.forEach((p,i)=>Object.assign(r.runners[i],p));
  r.toybox!.restore(s.toybox);
  r.sync();
 }
}

{
 const plan=wire(toyboxGpPlan({seed:11000,seats:[0,1],limit:720},"toybox-1","fast"));
 validateToyboxGpPlan(plan);
 assert.equal(plan.version,"row-gp/4");
 assert.equal(plan.rules.toys,"toybox-1");
 for(const bad of [
  {...plan,rules:{items:"last-gate",toys:"unknown"}},
  {...plan,rules:{items:"last-gate"}},
  {...plan,rules:{items:"last-gate",toys:"toybox-1",extra:1}},
  {...plan,version:"row-gp/3"},
 ]){
  assert.throws(()=>validateToyboxGpPlan(bad),/Incompatible/);
 }

 const peerA=new ToyboxRoomPeer(wire(plan),worksFit);
 const peerB=new ToyboxRoomPeer(wire(plan),worksFit);
 let restored:ToyboxRoomPeer|undefined;
 let frames=0;
 while(!peerA.race.done&&frames<9000){
  const keys:[number,number,number][]=[0,1].map(seatIdx=>{
   const seat=plan.seats[seatIdx];
   const k0=Key.Gas|(peerA.race.toybox!.actionFor(peerA.race.runners[seat])?Key.Order:0);
   return [k0,Key.Gas,Key.Gas] as [number,number,number];
  });
  const frame=wire({seq:frames++,keys});
  const hA=peerA.play(frame);
  const hB=peerB.play(frame);
  assert.deepEqual(hA,hB,"room peers diverged at frame "+frame.seq);
  if(restored){
   const hR=restored.play(frame);
   assert.deepEqual(hR,hA,"restored peer diverged at frame "+frame.seq);
  }
  if(frames===300){
   restored=new ToyboxRoomPeer(wire(plan),worksFit);
   restored.restore(wire(peerA.snapshot()));
   assert.equal(restored.race.fingerprint(),peerA.race.fingerprint());
   assert.equal(restored.race.toybox!.fingerprint(),peerA.race.toybox!.fingerprint());
  }
 }
 assert(peerA.race.done&&peerB.race.done&&restored?.race.done);
 assert.equal(peerA.race.fingerprint(),peerB.race.fingerprint());
 assert.equal(peerA.race.toybox!.fingerprint(),peerB.race.toybox!.fingerprint());
 assert.equal(peerA.race.fingerprint(),restored!.race.fingerprint());
}

// 5. Full 200-seed sweep (11000-11199) on Works + 20-seed sweep (11000-11019) on First Bell.
const totalUses:Record<string,number>={};
const totalCaught:Record<string,number>={};
for(const s of GP_TOY_SPECS){totalUses[s.id]=0;totalCaught[s.id]=0}
const toyFinishSecs:number[]=[],baseFinishSecs:number[]=[];
let maxTicks=0;

for(let seed=11000;seed<=11199;seed++){
 const race=new Race({seed,human:true,pick:"flatbed",round:1,grid:0,items:true,bots:"fast",toys:"toybox-1"},worksFit);
 while(!race.done&&race.tick<36000){
  // Human presses A when a toy prompts on even seeds, holds pure gas on odd seeds to exercise both paths.
  const prompt=seed%2===0?race.toybox!.actionFor(race.runners[0]):undefined;
  race.step(Key.Gas|(prompt?Key.Order:0));
  race.sync();
 }
 assert(race.done,"Works toybox-1 did not finish on seed "+seed);
 assert(race.runners.every(r=>r.verified===worksFit.gates.length),"Unverified runner on seed "+seed);
 maxTicks=Math.max(maxTicks,race.tick);
 toyFinishSecs.push(elapsed(race.standings()[0])/60);
 for(const s of GP_TOY_SPECS){
  totalUses[s.id]+=race.toybox!.uses[s.id]??0;
  totalCaught[s.id]+=race.toybox!.caught[s.id]??0;
 }
 if(seed<11020){
  const ctrl=new Race({seed,human:true,pick:"flatbed",round:1,grid:0,items:true,bots:"fast"},worksFit);
  while(!ctrl.done&&ctrl.tick<36000){ctrl.step(Key.Gas);ctrl.sync()}
  assert(ctrl.done);
  baseFinishSecs.push(elapsed(ctrl.standings()[0])/60);
 }
}

// Also verify First Bell (20 seeds 11000-11019) finishes cleanly with all 6 toys active.
let bellFinished=0;
for(let seed=11000;seed<11020;seed++){
 const race=new Race({seed,human:true,pick:"flatbed",round:2,grid:0,bell:true,items:true,bots:"fast",toys:"toybox-1"},bellFit);
 while(!race.done&&race.tick<36000){
  const prompt=race.toybox!.actionFor(race.runners[0]);
  race.step(Key.Gas|(prompt?Key.Order:0));
  race.sync();
 }
 assert(race.done,"First Bell toybox-1 did not finish on seed "+seed);
 assert(race.runners.every(r=>r.verified===bellFit.gates.length));
 bellFinished++;
}

// Every toy must be used by bots/drivers across the 200 seeds, and traps must catch rigs without stalling.
for(const s of GP_TOY_SPECS){
 assert(totalUses[s.id]>0,"Toy never used across 200 seeds: "+s.id);
 assert(totalCaught[s.id]>0,"Toy never caught/contested a rig across 200 seeds: "+s.id);
}

const avg=(a:number[])=>Number((a.reduce((x,y)=>x+y,0)/a.length).toFixed(2));
console.log(JSON.stringify({
 check:"toybox-1",
 seeds:"11000-11199",
 worksFinished:200,
 bellFinished,
 maxTicks,
 avgWinnerSecWorks200:avg(toyFinishSecs),
 avgWinnerSecControl20:avg(baseFinishSecs),
 avgWinnerSecToys20:avg(toyFinishSecs.slice(0,20)),
 uses:totalUses,
 caught:totalCaught,
 roomAgreement:"row-gp/4 verified (2 peers + mid-race snapshot restore)",
}));
