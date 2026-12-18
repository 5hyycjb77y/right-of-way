import assert from "node:assert/strict";
import {actions,applyDriveLatch,bindingConflict,defaults,direction,effectiveFov,keyboard,readOptions,translateKey,verdictOf} from "../access/settings";
import {signal} from "../access/cues";

const checks:string[]=[];
function check(name:string,fn:()=>void){fn();checks.push(name)}

check("35 defaults include transfers, lasers and Works shortcuts",()=>{
 const cfg=defaults();
 assert.equal(actions.length,35);
 assert.deepEqual([cfg.bindings.board,cfg.bindings.board2,cfg.bindings.laser,cfg.bindings.laser2],["KeyE","Slash","Space","Comma"]);
 assert.equal(new Set(Object.values(cfg.bindings)).size,35);
 for(const action of actions)assert.equal(translateKey(cfg,cfg.bindings[action]),keyboard[action][1],action);
 assert.deepEqual({crossing:cfg.bindings.crossing,bay:cfg.bindings.bay,batch:cfg.bindings.batch,ladle:cfg.bindings.ladle,forgePower:cfg.bindings.forgePower},
  {crossing:"KeyX",bay:"KeyO",batch:"KeyP",ladle:"KeyY",forgePower:"KeyU"});
 assert.ok(keyboard.mains[0].includes("Works tower pick"));
 assert.ok(keyboard.dig[0].includes("Works trench"));
 assert.ok(keyboard.shield[0].includes("Works transfer"));
 assert.deepEqual({forward:cfg.bindings.forward,back:cfg.bindings.back,left:cfg.bindings.left,right:cfg.bindings.right,
  mains:cfg.bindings.mains,dig:cfg.bindings.dig,shield:cfg.bindings.shield},
  {forward:"KeyW",back:"KeyS",left:"KeyA",right:"KeyD",mains:"KeyB",dig:"KeyG",shield:"KeyT"});
});

check("Bindings reject collisions and reserved keys without changing defaults",()=>{
 const cfg=defaults();
 assert.ok(bindingConflict(cfg,"forward","KeyS")?.includes("already uses S"));
 assert.ok(bindingConflict(cfg,"forward","Escape"));
 assert.ok(bindingConflict(cfg,"forward","Tab"));
 assert.equal(bindingConflict(cfg,"forward","KeyZ"),undefined);
 cfg.bindings.forward="KeyZ";
 assert.equal(translateKey(cfg,"KeyZ"),"KeyW");
 assert.equal(translateKey(cfg,"KeyW"),undefined);
});

check("Stored preferences round-trip and malformed bindings fail safely",()=>{
 const cfg=defaults();
 cfg.bindings.forward="KeyZ";cfg.toggleDrive=true;cfg.toggleCrank=true;cfg.fov=9;
 cfg.captions=false;cfg.soundEnabled=false;cfg.alternatePalette=true;cfg.textScale=170;
 assert.deepEqual(readOptions(JSON.parse(JSON.stringify(cfg))),cfg);
 assert.deepEqual(readOptions({bindings:{forward:"KeyS"}}).bindings,defaults().bindings);
 assert.equal(readOptions({fov:Infinity,lookX:-30,lookY:400}).fov,0);
 assert.equal(readOptions({lookX:-30}).lookX,25);
 assert.equal(readOptions({lookY:400}).lookY,200);
});

check("Driving latches replace opposing inputs and release on a second press",()=>{
 const state=new Set<string>();
 assert.equal(applyDriveLatch(state,"KeyF"),false);
 applyDriveLatch(state,"KeyW");applyDriveLatch(state,"ArrowUp");
 assert.deepEqual([...state],["KeyW","ArrowUp"]);
 applyDriveLatch(state,"KeyS");assert.deepEqual([...state],["ArrowUp","KeyS"]);
 applyDriveLatch(state,"KeyS");assert.deepEqual([...state],["ArrowUp"]);
});

check("Camera FOV keeps the original single and split defaults",()=>{
 assert.equal(effectiveFov(false,0),61);assert.equal(effectiveFov(true,0),76);
 assert.equal(effectiveFov(false,-20),41);assert.equal(effectiveFov(true,20),96);
});

check("Verdicts describe existing calls without promoting sampled counts",()=>{
 assert.equal(verdictOf({text:"Door stopped by a flatbed"}),"blocked");
 assert.equal(verdictOf({text:"Bridge follows proved step"}),"clear");
 assert.equal(verdictOf({text:"Lift accepted a checked step"}),"clear");
 assert.equal(verdictOf({text:"Movement under named proof",detail:{answer:{state:"clear"}}}),"clear");
 assert.equal(verdictOf({text:"Held at the door · passage not proven",detail:{state:"blocked"}}),"not-proven");
 assert.equal(verdictOf({text:"Boxed: 0 of 18 checked moves clear",basis:"sampled"}),undefined);
 assert.equal(verdictOf({text:"Escape check: 16 of 18 checked moves clear",basis:"sampled"}),undefined);
 assert.equal(verdictOf({text:"Safety reverse",basis:"game-rule"}),undefined);
});

check("Directional captions pair arrow and word relative to the first seat",()=>{
 assert.equal(direction(0,0,0,100,0),"↑ ahead");
 assert.equal(direction(0,0,0,0,100),"← left");
 assert.equal(direction(0,0,0,0,-100),"→ right");
 assert.equal(direction(0,0,0,-100,0),"↓ behind");
 assert.equal(direction(0,0,0,0,0),"here");
 const m={crews:[{id:"amber-1",pose:{x:0,y:0,h:0}},{id:"teal-1",pose:{x:0,y:100,h:0}}],model:{elements:{}}};
 const cue=signal(m,{call:{basis:"game-rule",text:"Safety reverse · bay",detail:{door:"bay"}}},["amber-1"],new Map([["bay",{x:-50,y:0}]]));
 assert.deepEqual(cue,{kind:"alarm",source:"Bay alarm",label:"Safety reverse · bay",where:"↓ behind"});
 assert.equal(signal(m,{crew:"teal-1",call:{basis:"game-rule",text:"Beacon delivered"}},["amber-1"])?.where,"← left");
});

console.log(JSON.stringify({checks,passed:checks.length},null,2));
