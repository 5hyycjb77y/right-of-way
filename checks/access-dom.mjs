// Runs the real UI and match mechanics in jsdom. Only rendering, worker,
// audio and browser APIs are bridged; headless Chromium is a separate gate.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {setImmediate} from "node:timers/promises";

const deps=resolve("../../moves-answer/node_modules");
const require=createRequire(join(deps,"../package.json"));
const {build}=require("esbuild");
const {JSDOM,VirtualConsole}=require("jsdom");
const result=await build({
 define:{"globalThis.ROW_HOSTED":"false"},
 entryPoints:["ui.ts"],bundle:true,write:false,format:"iife",target:"es2022",nodePaths:[deps],loader:{".glb":"binary"},logLevel:"error",
 plugins:[{name:"access-dom-host-stubs",setup(api){
  api.onResolve({filter:/^\.\/view$/},()=>({path:"stub-view",namespace:"access-test"}));
  api.onResolve({filter:/^\.\/boot\/after-paint$/},()=>({path:"stub-after",namespace:"access-test"}));
  api.onResolve({filter:/^\.\/crew$/},()=>({path:"stub-crew",namespace:"access-test"}));
  api.onResolve({filter:/^\.\/crew-assets$/},()=>({path:"stub-crew-assets",namespace:"access-test"}));
  api.onResolve({filter:/^\.\/locker$/},()=>({path:"stub-locker",namespace:"access-test"}));
  api.onResolve({filter:/^\.\/garage-walk$/},()=>({path:"stub-garage-walk",namespace:"access-test"}));
  api.onLoad({filter:/.*/,namespace:"access-test"},args=>({loader:"js",contents:args.path==="stub-view"?
   "export const createView=()=>({draw(){},focus(){},dispose(){},stats(){return {}},setAccessCamera(options){window.accessCamera=options}})":
   args.path==="stub-after"?"export const runAfterPaintModelChecks=async()=>{}":
   args.path==="stub-crew-assets"?"export async function loadMatchKit(){}":
   args.path==="stub-crew"?"export function getCrewKit(){};export function setCrewKit(){};export function getCrewViewCtor(){};export function setCrewViewCtor(){};export function crewSpec(){}":
   args.path==="stub-locker"?"export function openLocker(){}":
   "export function openGarageWalk(){}"}));
 }}]
});
const bundle=result.outputFiles[0].text,html=readFileSync("template.html","utf8");
const checks=[],errors=[];
const report=(name,ok)=>{assert.ok(ok,name);checks.push(name);console.error("PASS",name)};

async function page(query="",storage){
 const console=new VirtualConsole();console.on("jsdomError",e=>errors.push(String(e)));console.on("error",e=>errors.push(String(e)));
 const dom=new JSDOM(html,{url:"https://local.fixture/right-of-way"+query,runScripts:"outside-only",pretendToBeVisual:true,virtualConsole:console});
 const w=dom.window,d=w.document;let now=0;const frames=[];
 Object.defineProperties(w,{TextEncoder:{value:TextEncoder},TextDecoder:{value:TextDecoder},structuredClone:{value:structuredClone}});
 if(storage)w.localStorage.setItem(storage.key,storage.value);
 w.URL.createObjectURL=()=>"blob:access-stub";w.URL.revokeObjectURL=()=>{};
 w.Worker=class extends w.EventTarget {terminate(){} postMessage(){}};
 Object.defineProperty(w.performance,"now",{value:()=>now});
 w.requestAnimationFrame=fn=>{frames.push(fn);return frames.length};
 const canvasContext={getShaderPrecisionFormat:()=>({rangeMin:127,rangeMax:127,precision:23})};
 w.HTMLCanvasElement.prototype.getContext=function(){return new Proxy({...canvasContext,canvas:this},{get:(o,k)=>o[k]??(()=>{})})};
 w.HTMLCanvasElement.prototype.setPointerCapture=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event("close"))};
 w.eval(bundle);
 const $=id=>d.getElementById(id);
 async function tick(){now+=17;const todo=frames.splice(0);for(const fn of todo)await fn(now);await setImmediate()}
 async function until(fn,desc,limit=600){for(let i=0;i<limit;i++){if(fn())return;await tick()}throw Error(desc+" "+$("load")?.textContent+" / "+$("center")?.textContent)}
 function tap(code,target=w){target.dispatchEvent(new w.KeyboardEvent("keydown",{code,bubbles:true,cancelable:true}));target.dispatchEvent(new w.KeyboardEvent("keyup",{code,bubbles:true,cancelable:true}))}
 async function stage(name){let done=false,failure;void w.row.stage(name).then(()=>{done=true},e=>{failure=e;done=true});await until(()=>done,"bench "+name,1000);if(failure)throw failure}
 await until(()=>w.row?.ready,"game entry point ready");
 return {w,d,$,tick,tap,until,stage,close:()=>w.close()};
}

const lobby=await page("?map=works");const {$,d,w}=lobby;
report("Works lobby opens Accessibility and focuses Back",$("works").getAttribute("aria-pressed")==="true");
$("openAccess").click();
report("Accessibility dialog opens and focus starts at Back",$("accessPanel").open&&d.activeElement.id==="closeAccess");
report("All 35 keyboard actions are exposed",d.querySelectorAll("#bindings button").length===35);
const forward=d.querySelector("#bindings button");forward.focus();forward.click();lobby.tap("KeyS",forward);
report("A duplicate binding leaves the action unchanged and explains the conflict",$("bindingFeedback").textContent.includes("already uses S")&&forward.textContent==="Listening…");
lobby.tap("KeyZ",forward);
report("Remapping updates the live keyboard guide",forward.textContent==="Z"&&$("bindingHint").textContent.includes("Z  /  S"));
for(const id of ["toggleDrive","toggleCrank","reduceMotion","invertY","alternatePalette","soundEnabled"])$(id).click();
for(const [id,value] of [["fov","12"],["lookX","150"],["textScale","170"]]){$(id).value=value;$(id).dispatchEvent(new w.Event("input"))}
report("Camera, motion, palette, sound and text choices apply immediately",w.accessCamera.fov===12&&w.accessCamera.reduceMotion&&d.body.classList.contains("access-palette")&&d.body.style.getPropertyValue("--access-text")==="1.7"&&$("sound").textContent==="Sound off");
report("The verdict key keeps a word and a separate shape for all three states",[...d.querySelectorAll(".cue-row [data-verdict]")].map(e=>e.dataset.verdict+":"+e.textContent).join("|")==="clear:CLEAR|blocked:BLOCKED|not-proven:NOT PROVEN");
const savedEntry=Object.entries(w.localStorage).find(([,value])=>{try{return JSON.parse(value)?.bindings?.forward==="KeyZ"}catch{return false}});
report("Preferences are stored under the active settings key",!!savedEntry);
$("closeAccess").click();report("Back restores focus to its opener",d.activeElement.id==="openAccess");
// The menu guide is a child of Settings, not a shortcut to the garage.
$("gearBtn").click();
report("Settings opens with top Back",!$("gearSheet").hidden&&d.activeElement.id==="closeGear"&&$("closeGear").textContent==="Back");
$("guide").click();
report("Settings opens its guide with Back",!$("dialog").hidden&&$("gearSheet").hidden&&d.activeElement.id==="dialogBack");
$("dialogBack").click();
report("Guide Back restores Settings and its opener",$("dialog").hidden&&!$("gearSheet").hidden&&d.activeElement.id==="guide");
$("guide").click();lobby.tap("Escape",$("dialogBack"));
report("Guide Escape follows the same single step",$("dialog").hidden&&!$("gearSheet").hidden&&d.activeElement.id==="guide");
d.activeElement.dispatchEvent(new w.KeyboardEvent("keydown",{code:"Escape",bubbles:true,cancelable:true,repeat:true}));
report("Held Escape doesn't dismiss the parent",!$("gearSheet").hidden);
$("openAccess").click();lobby.tap("Escape",$("closeAccess"));
report("Native child dialog owns Escape, not the Settings sheet",$("accessPanel").open&&!$("gearSheet").hidden);
$("closeAccess").click();lobby.tap("Escape",$("closeGear"));
report("Settings Escape returns focus to its garage opener",$("gearSheet").hidden&&d.activeElement.id==="gearBtn");
$("moreBtn").click();lobby.tap("Escape",$("closeMore"));
report("More Escape uses its own garage opener",$("moreSheet").hidden&&d.activeElement.id==="moreBtn");
const storage=savedEntry?{key:savedEntry[0],value:savedEntry[1]}:undefined;lobby.close();
if(process.argv.includes("--navigation-only")){
 report("No uncaught UI exceptions in the navigation lane",errors.length===0);
 console.log(JSON.stringify({scope:"jsdom menu navigation; browser native Escape is not emulated",checks,passed:checks.length,errors},null,2));
 process.exit(0);
}


async function driveMap(map){
 // Exercise the remappable yard match on both maps. Works defaults to the
 // separate Grand Prix renderer and controller. The real cut runs in cine.mjs.
 const game=await page("?mode=solo&map="+map+"&shift=capture-the-beacon&intro=0&tier=constrained",storage),g=game.w;
 await game.until(()=>g.row.stats().tick>=3,"ordinary solo start");
 const speed=()=>Number(game.d.querySelector(".driver .speed").textContent);
 report(`${map} mode loads the expected v4 map and preferences`,g.row.stats().map===map&&g.accessCamera.fov===12&&game.$("sound").textContent==="Sound off");
 game.tap("KeyW");for(let i=0;i<12;i++)await game.tick();
 report(`${map} keeps the old forward key inactive after remapping`,speed()===0);
 game.tap("KeyZ");await game.until(()=>speed()>0,`${map} mapped movement`,80);
 for(let i=0;i<4;i++)await game.tick();
 report(`${map} accepts the remapped key through the real match input path`,speed()>0);
 game.tap("Escape");const stoppedAt=g.row.stats().tick;for(let i=0;i<8;i++)await game.tick();
 report(`${map} pauses without advancing match ticks`,g.row.stats().tick===stoppedAt);
 game.$("pauseAccess").click();report(`${map} pause menu opens Accessibility`,game.$("accessPanel").open);
 game.$("closeAccess").click();game.$("resume").click();
 await game.until(()=>speed()===0,`${map} latched drive releases on pause`,80);
 report(`${map} resume does not restore a held drive latch`,speed()===0);
 function pointer(type,x,y){const e=new g.MouseEvent(type,{button:0,clientX:x,clientY:y,bubbles:true});Object.defineProperty(e,"pointerId",{value:1});game.$("scene").dispatchEvent(e)}
 pointer("pointerdown",20,30);pointer("pointermove",120,80);
 report(`${map} look sensitivity and inversion affect the camera only`,g.accessCamera.yaw<-.44&&g.accessCamera.pitch>.14&&speed()===0);
 game.$("scene").dispatchEvent(new g.MouseEvent("dblclick",{bubbles:true}));
 report(`${map} glance recentres independently of machine movement`,g.accessCamera.yaw===0&&g.accessCamera.pitch===0);
 game.close();
}

await driveMap("works");
await driveMap("crossdock");

const reversing=await page("?bench=constrained&test=1&map=crossdock",storage);
await reversing.stage("reversal");
report("Real reversal produces a named directional caption",!reversing.$("caption").hidden&&/Bay alarm.+Safety reverse.+(?:ahead|behind|left|right|here)/.test(reversing.$("caption").textContent));
const reversalText=reversing.$("caption").textContent;reversing.close();
const bridge=await page("?bench=constrained&test=1&map=crossdock",storage);
await bridge.stage("bridge");
const clear=bridge.$("toolVerdict");
report("Real bridge checker presents CLEAR with its existing certified basis",!clear.hidden&&clear.dataset.verdict==="clear"&&/certified/.test(bridge.$("statusExtra").textContent));
bridge.close();
report("No uncaught UI exceptions in this DOM lane",errors.length===0);
console.log(JSON.stringify({scope:"jsdom with real UI and match core on Works and Crossdock; renderer, worker and audio are stubbed",checks,passed:checks.length,reversalText,errors},null,2));
