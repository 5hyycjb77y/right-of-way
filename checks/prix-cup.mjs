// Three complete solo races in isolated DOMs, with the WebGL host and audio stubbed.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
const deps=resolve("../../moves-answer/node_modules");
const require=createRequire(resolve(deps,"../package.json"));
const {build}=require("esbuild"),{JSDOM}=require("jsdom");
const {outputFiles}=await build({entryPoints:["prix/screen.ts"],bundle:true,write:false,format:"iife",globalName:"modulePrix",target:"es2022",nodePaths:[deps],loader:{".glb":"binary"},
 plugins:[{name:"cup-view",setup(api){
  api.onResolve({filter:/^\.\/film$/},a=>({path:a.path,namespace:"clip"}));
  api.onLoad({filter:/.*/,namespace:"clip"},()=>({contents:"export const film=async()=>undefined"}));
  api.onResolve({filter:/^\.\.\/(crew-assets|view)$/},a=>({path:a.path,namespace:"host"}));
  api.onLoad({filter:/.*/,namespace:"host"},()=>({contents:"export const createView=()=>({draw(){},dispose(){},focus(){}}),loadMatchKit=async()=>{}"}));
 }}]});
const key="row/works-dual/1";
let prior;
for(let round=1;round<=3;round++){
 const {window:w}=new JSDOM('<canvas id="scene"></canvas><div id="lobby"></div><div id="hud"></div>',{url:"https://cup.invalid/",runScripts:"outside-only"});
 if(prior)w.localStorage.setItem(key,JSON.stringify(prior));
 Object.assign(w,{TextEncoder,TextDecoder,structuredClone});
 const dummy=new Proxy({},{get:(object,k)=>object[k]??(()=>{})});
 w.HTMLCanvasElement.prototype.getContext=function(){dummy.canvas=this;return dummy};
 let frame;w.requestAnimationFrame=fn=>{frame=fn;return 1};
 w.cancelAnimationFrame=()=>{frame=undefined};
 w.eval(outputFiles[0].text+"\nwindow.modulePrix=modulePrix;");
 const score={play(){},fire(){},streamScene(){},pause(){},resume(){},stop(){}};
 await w.modulePrix.launchPrix("constrained",false,"telehandler",false,{score,wrench(){},wake(){},quiet(){},signal(){},safety(){},update(){}},{cup:true,skipBriefing:false});
 assert(w.document.getElementById("stage").textContent.includes("Cup race "+round));
 assert(w.document.getElementById("stage").textContent.includes(round===2?"First Bell":"Works Grand Prix"));
 assert(w.document.getElementById("stage").textContent.includes("Grid "+(round-1)*3));
 const chief=round===1;
 const enter=[...w.document.querySelectorAll("#actions button")].find(b=>b.textContent==="Yard Cup · "+round+"/3");
 assert(enter,"Cup launch action");enter.click();
 const tap=code=>{w.dispatchEvent(new w.KeyboardEvent("keydown",{code}));w.dispatchEvent(new w.KeyboardEvent("keyup",{code}))};
 if(chief)tap("KeyP");
 w.dispatchEvent(new w.KeyboardEvent("keydown",{code:"KeyW"}));
 const start=w.performance.now();
 for(let n=1;n<2500&&!w.document.querySelector("#stage:not([hidden])");n++){
  if(chief&&n===80)tap("Digit1");
  if(chief&&n===110)tap("Enter");
  frame(start+n*170);
 }
 for(let j=0;j<2000&&w.document.getElementById("stage").hidden;j++)await new Promise(resolve=>setTimeout(resolve,10));
 const state=JSON.parse(w.localStorage.getItem(key));
 assert.equal(state.round,round);assert.equal(state.totals.reduce((a,b)=>a+b),29*round);
 const table=[...w.document.querySelectorAll("#stage tr")].slice(1);
 assert.equal(table.length,8);
 assert.deepEqual(table.map(row=>+row.cells[4].textContent),[8,6,5,4,3,2,1,0]);
 assert.equal(w.modulePrix.cupLabel().includes("Cup complete"),round===3);
 console.log("Round",round,state,w.modulePrix.cupLabel());
 prior=state;w.dispatchEvent(new w.Event("pagehide"));assert(!w.document.getElementById("gp"));w.close();
}
