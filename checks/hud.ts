// zsh heavy.sh zsh checks/run.sh hud
import assert from "node:assert/strict";
import {Race,Key} from "../prix/race";
import {survey} from "../prix/course";
import {Driven,Input} from "../royale/driven";
import {R,final} from "../royale/rules";
import {validKey} from "../net/protocol";
import {rules} from "../items/rules";
import {driveBits,raceAction,raceKeys,RaceAssist,rollingAction,rollingKeys,yardAction,isActionKey} from "../web/actions";
import {defaults,translateKey} from "../access/settings";

assert(isActionKey("Space")&&isActionKey("Enter")&&!isActionKey("KeyA"));
const fit=survey(false);
const config={seed:5308,human:true,pick:"flatbed",round:1};
const race=new Race({...config,items:true},fit), r=race.runners[0];
const tested=new Set<string>();
function check(label:string,key:Key|number,room=false,braking=false){
 const action=raceAction(race,0,room,braking);
 assert.equal(action.label,label);
 const bit=action.code==="KeyQ"?rules.keys.laser:raceKeys[action.code];
 const drive=driveBits(true,braking,0);
 assert.deepEqual([drive,drive|bit,drive],braking?[2,2|key,2]:[1,1|key,1]);
 if(room)assert(validKey(bit|drive));
 tested.add(label);
}
r.pit=true;check("BOARD",Key.Cab);r.pit=false;
r.service=true;check("RELEASE",Key.Leave);r.service=false;
r.gate=3;check("SWAP",Key.Cab);r.gate=0;
r.miss=1;check("RESET",Key.Brake);r.miss=0;
check("DRILL",Key.Miss,false,true);
r.item=3;check("ORDER",Key.Order);check("ORDER",Key.Order,true);
r.item=-1;
for(const room of [false,true]){
 for(const [i,name] of ["BRIDGE","TRAIN","BAY"].entries()){
  r.gate=fit.switches[i];check(name,Key.H<<i,room);
 }
}
r.gate=10;check("LASER",rules.keys.laser);check("DRIVE",Key.Gas,true);
race.items!.kits[0].laser=0;r.gate=0;
for(const s of race.signals)s.ready=999;
check("PIT",Key.Box);r.queued=true;check("CANCEL",Key.Box);
assert.equal(driveBits(true,false,-1),Key.Gas|Key.Inside);
assert.equal(driveBits(true,false,1),Key.Gas|Key.Wide);
assert.equal(driveBits(false,false,0,Key.Brake),Key.Brake);
assert.equal(driveBits(true,true,0),Key.Brake);

const match=new Driven(384,[0]),crew=match.crews[0];
function rolling(label:string,expected:number){
 const a=rollingAction(match,0,R.driven.stockWindow);
 assert.equal(a.label,label);
 assert.deepEqual([1,1|rollingKeys[a.code],1],[Input.Gas,Input.Gas|expected,Input.Gas]);
 tested.add("Rolling "+label);
}
crew.rig=0;rolling("BOARD",Input.Cab);
crew.rig=2;rolling("SWAP",Input.Cab);
crew.detour=true;rolling("CANCEL",Input.Cab);
crew.detour=false;crew.checked=true;crew.pick=0;rolling("REFUGE",Input.Safe);
crew.pick=4;rolling("POST",Input.Right);
match.wave=final;crew.last=10;rolling("KIOSK",Input.Cab);
crew.job={kind:"scan",end:20};rolling("DRIVE",Input.Gas);

const cfg=defaults();
const yard={x:0,y:0,boarding:false,canBoard:false,canExit:false,pouring:false,nearby:[]};
for(const [key,label] of [["KeyH","BRIDGE"],["KeyX","TRAIN"],["KeyO","BAY"],["KeyG","DIG"],["KeyG","FILL"],["KeyG","BOX"],["KeyK","GATE"],["KeyJ","LIFT"],["KeyB","PICK"],["KeyY","LADLE"],["KeyP","MIXER"],["KeyF","USE"]]){
 const a=yardAction({...yard,nearby:[{x:8,y:0,radius:10,label:"OTHER",code:"KeyQ"},{x:0,y:1,radius:3,label,code:key}]});
 assert.equal(a.label,label);
 assert.deepEqual([[],[a.code],[]],[[],[translateKey(cfg,key)],[]]);
 tested.add("Yard "+label);
}
for(const [state,key] of [[{canBoard:true},"KeyE"],[{boarding:true},"KeyE"],[{canExit:true},"KeyE"],[{pouring:true},"KeyP"],[{},"Space"]] as const){
 const a=yardAction({...yard,...state});assert.equal(a.code,translateKey(cfg,key));tested.add("Yard "+a.label);
}

// Full live race from a foot start. Independently key in the same cab, order,
// missed gate, recovery and bypass. Compare every input, then both final states.
const human={...config,pick:"walker"};
const a=new Race(human,fit),b=new Race(human,fit),helper=new RaceAssist();
let boarded=false,ordered=false,drilled=false,recovered=false,swiped=false,wide=false;
while(!a.done&&a.tick<42000){
 const driver=a.runners[0],other=b.runners[0];
 let key=0,expected=other.miss?Key.Brake:Key.Gas;
 if(!boarded){key=raceKeys[raceAction(a,0).code];expected|=Key.Cab;boarded=true}
 else if(!ordered&&!other.pit&&other.item>=0){key=raceKeys[raceAction(a,0).code];expected|=Key.Order;ordered=true}
 else if(!drilled&&other.mm>10000){helper.drill=driver.gate;drilled=true}
 if(other.miss)recovered=true;
 if(drilled&&!recovered)expected|=Key.Miss;
 if(!swiped&&other.gate===1){helper.swipe(1);swiped=wide=true}
 if(wide){expected|=Key.Wide;if(other.route<0&&fit.gates[other.gate].routes.length===2&&other.held<=b.tick)wide=false}
 const mask=helper.sample(a,0,driveBits(true,false,0),key,true);
 assert.equal(mask,expected,"first unequal input at tick "+a.tick);
 a.step(mask);b.step(expected);
}
assert(boarded&&ordered&&drilled&&recovered&&swiped&&a.done&&b.done);
assert.equal(a.fingerprint(),b.fingerprint());assert.deepEqual(a.events,b.events);
assert.equal(a.runners[0].verified,fit.gates.length);
console.log(tested.size,"action contexts;",a.tick,"equal input ticks;",a.runners[0].verified,"gates, event log and final fingerprint matched");
