// zsh checks/run.sh xl-sound. Log names instead of loading the masters.
import assert from "node:assert/strict";
import {practice} from "../machines/free";
import {pose,site,spawn} from "../station9/site";
import {wholeFleet} from "../station9/rides";
import {Climb,routes} from "../station9/climb";
import {tread} from "../station9/footing";
import {Gait} from "../station9/gait";
import {under} from "../station9/steps";
import {Stage,warningFor,attenuation,type Frame} from "../voice/xl-stage";
import {bank,lines,type Line,type FX} from "../voice/xl-bank";
const ref="bim-lint/src/geometry/swept-path.ts:1040";
const blocked={basis:"certified",ref,detail:{state:"blocked"},text:"Blocked · mast"} as const;
assert.match(warningFor(blocked)!,/drive-blocked/);
assert.match(warningFor({...blocked,basis:"game-rule",detail:{state:"not-proven"},text:"Not proven · mast"})!,/drive-not-proven/);
for(const call of [{...blocked,detail:undefined},{...blocked,ref:"other"},{...blocked,basis:"game-rule" as const},
 {...blocked,detail:{state:"clear"}},{...blocked,detail:{state:"unresolved"}}])assert.equal(warningFor(call),undefined);
assert.match(warningFor({basis:"game-rule",text:"60 mm buffer · ramp"})!,/proximity/);
assert(attenuation(0)>attenuation(8)&&attenuation(8)>attenuation(20));
const spoke:Line[]=[],queue=new Stage({speak:id=>spoke.push(id),fx(){},loops(){}});
const tip="narrator.tutorial.look.both.01";
queue.say(tip,0);queue.call(blocked,1);assert(!queue.say("narrator.tutorial.radio.both.01",2));
assert(!queue.say(tip,299.999));assert(queue.say(tip,300));
assert.deepEqual(spoke,[tip,warningFor(blocked),tip]);
queue.call(blocked,302);queue.reset();assert(queue.say("spotter.call.door-stopped.both.01",302.1,true));
assert(!queue.say(tip,302.2));
let tick=0,playing=new Set<FX>(),end=0,urgent=false;
const heard=new Set<FX>(),said=new Map<Line,number>();
function print(...words:unknown[]){console.log((tick/60).toFixed(2),...words)}
const stage=new Stage({
 fx(id){assert(bank[id][0]);heard.add(id);print("FX",id)},
 loops(next){
  for(const id of playing)if(!next.has(id))print("stop",id);
  for(const id of next.keys())if(!playing.has(id)){assert(!bank[id][0]);heard.add(id);print("loop",id)}
  playing=new Set(next.keys());
 },
 speak(id,warning){
  if(tick<end)assert(warning&&!urgent);
  assert(tick-(said.get(id)??-Infinity)>=18000);
  said.set(id,tick);end=tick+(lines[id][1]+.25)*60;urgent=warning;
  print(warning?"warning":"voice",id,lines[id][0]);
 }
});
function step(f:Frame){stage.frame(f,tick/60);tick++}
const tools={ambulance:"doorL",pumper:"ladder",hazmat:"mast",flatbed:"stake",tender:"doorL",
 broom:"spin",reach:"lift",telehandler:"lift",mixer:"drum"};
const game=spawn(practice(wholeFleet(["flatbed","pumper"]),{...site(),obstacles:[],surface:undefined,doors:undefined}));
assert.equal(game.units.length,9);
for(const [i,u] of game.units.entries()){
 print("drive",u.t);let moved=false;
 for(let n=0;n<55*60;n++){
  const action=n%660,throttle=action>=10&&action<80?1:action>=200&&action<270?-1:0;
  const use=n===10||n===300?[tools[u.t]]:undefined;
  game.step(game.units.map((_,j)=>i===j?{throttle:n<660?0:throttle,use,set:n===10?1:0}:{}));
  const speed=u.c.v/1000;if(speed)moved=true;
  step({...pose(u),speed,q:u.q,ride:u.t,rain:n>2000,radio:i===1&&n>850,station:"site-radio"});
 }
 assert(moved,u.t);
}
const gait=new Gait(),clear=()=>false,climb=new Climb(clear);
let pos:import("../station9/footing").Foot=routes[0].foot;
print("walk");
function walk(n:number){
 gait.steer(Math.cos(n/80),Math.sin(n/80),false);
 pos=tread(pos,gait.vx/60,gait.vy/60,null,clear)??pos;
 if(n%30===0)print("procedural + boot",under(pos));
 step({...pos,climb:"ground",speed:gait.speed});
}
for(let n=0;n<600;n++)walk(n);
print("mount crane at ladder foot");
let p=climb.step(routes[0].foot,0,false,{grab:true})!;
while(tick<36000&&climb.progress<1){
 p=climb.step(p.pos,p.heading,false,{travel:1})!;
 step({...p.pos,speed:0,climb:climb.phase});
}
assert.equal(climb.phase,"deck");
p=climb.step(p.pos,p.heading,false,{wing:true})!;
assert.equal(climb.phase,"wing");
while(tick<36000&&climb.phase==="wing"){
 step({...p.pos,speed:8,climb:climb.phase});
 p=climb.step(p.pos,p.heading,false,{side:0})!;
}
pos=p.pos;
while(tick<36000)walk(tick);
stage.reset();
for(const id of ["ambulance-door","pumper-ladder","hazmat-mast","flatbed-stake","tender-door","broom-brush",
 "reach-boom","telehandler-extend","mixer-drum","ladder-step","glide-wind","land-soft","reverse-beep"] as const)assert(heard.has(id),id);
assert(!heard.has("ambulance-siren")&&!heard.has("pumper-pump"));
assert.equal(tick,36000);print("PASS",tick,"ticks, 9 rides, walking, climbing, flying,",heard.size,"effects,",said.size,"different captions");
