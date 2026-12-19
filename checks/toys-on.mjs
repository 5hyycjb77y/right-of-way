import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {startServer,withChrome} from "./web.mjs";

const server=await startServer();
const drive=process.argv.includes("--drive");
try{
 await withChrome(async({call,evaluate,waitFor,product,pause})=>{
  await call("Emulation.setDeviceMetricsOverride",{width:375,height:812,deviceScaleFactor:1,mobile:true});
  await call("Emulation.setTouchEmulationEnabled",{enabled:true});
  const click=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+").click()");
  const menu=async(search="")=>{
   await call("Page.navigate",{url:server.origin+"/"+search});
   await waitFor("window.row?.ready && !document.getElementById('solo').disabled");
  };
  const param=()=>evaluate("new URLSearchParams(location.search).get('toys')");
  await menu(drive?"?intro=0&tier=low":"?intro=0");
  assert.equal(await evaluate("document.querySelector('[data-toys=on]').ariaPressed"),"true");
  if(drive){
   // Advance the frame clock faster between prompts. Keep normal frame steps
   // around a toy so the screenshot and touch land within its decision window.
   await evaluate(`(()=>{
    const raf=requestAnimationFrame.bind(window);
    let now=performance.now(),prev=now;
    window.requestAnimationFrame=cb=>raf(t=>{
     const slow=/^(SWING|SIGNAL|JOG|HOLD|RIDE|ENGAGE)$/.test(document.querySelector("#touchPad .action span")?.textContent);
     if(t>prev)now+=slow?t-prev:167;
     prev=t;cb(now);
    });
   })()`);
   await click("#moreBtn");await click("[data-bots=steady]");await click("#closeMore");
   for(let i=0;i<8&&await evaluate("document.querySelector('#pick').value")!=="telehandler";i++)await click("#cardNext");
   assert.equal(await evaluate("document.querySelector('#pick').value"),"telehandler");
  }
  await click("#solo");
  await waitFor("!document.querySelector('#cineHud') && document.querySelector('#gp') && document.querySelector('#touchPad')?.hidden===false");
  assert.deepEqual(await evaluate("document.querySelector('#gp').dataset.toys.split(' ').sort()"),
   ["belt-boost","drop-zone","gantry-crane","hangar-door","scissor-lift","swing-bridge"]);
  assert.equal(await param(),"toybox-1");
  console.log(product,"375×812 GP PLAY, six toys");
  if(drive){
   // Auto drive, no steering or keyboard. Use orders to take the swing bypass.
   const effects={SWING:"deck latched",SIGNAL:"Hangar Door",JOG:"bogie held",HOLD:"hoist held",RIDE:"riding gallery",ENGAGE:"overdrive engaged"};
   const toys=Object.keys(effects),used=new Set();
   const until=Date.now()+330000;
   let last=0,previous="";
   while(Date.now()<until&&used.size<6){
    const [label,x,y,gate,note]=await evaluate(`(()=>{
     const b=document.querySelector("#touchPad .action"),r=b.getBoundingClientRect();
     return [b.querySelector("span").textContent,r.x+r.width/2,r.y+r.height/2,
      document.querySelector(".meter small").textContent,document.querySelector("#touchPad .note").textContent];
    })()`);
    if(note!==previous){console.log(gate,note);previous=note}
    if(gate==="FLAG")break;
    const toy=toys.includes(label)&&!used.has(label);
    if(toy||(!used.size&&["BRIDGE","TRAIN","BAY","ORDER"].includes(label)&&Date.now()-last>=65)){
     if(toy){
      const shot=await call("Page.captureScreenshot",{format:"png"});
      writeFileSync("checks/out/"+label+".png",Buffer.from(shot.data,"base64"));
      assert.equal(await evaluate("document.querySelector('#touchPad .action span').textContent"),label);
     }
     await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
     await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
     last=Date.now();
     if(toy){
      await waitFor("document.querySelector('#touchPad .note').textContent.includes("+JSON.stringify(effects[label])+")",1500);
      used.add(label);console.log("Confirmed A",label,gate);
     }
    }
    await pause(25);
   }
   assert.deepEqual([...used].sort(),toys.sort());
   return;
  }
  await menu("?intro=0");
  await click("[data-mode-tile=driven]");
  assert.equal(await param(),"toybox-2");
  await click("#solo");
  await waitFor("document.querySelector('#drive')?.dataset.toys==='toybox-2'");
  await menu("?intro=0");
  await click("#moreBtn");await click("[data-toys=off]");
  assert.equal(await param(),"off");
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('row.menu.v1')).toys"),false);
  await menu("?intro=0");
  assert.equal(await evaluate("document.querySelector('[data-toys=off]').ariaPressed"),"true");
  await click("#solo");await waitFor("document.querySelector('#gp')!==null");
  assert.equal(await evaluate("document.querySelector('#gp').hasAttribute('data-toys')"),false);
  await menu("?toys=toybox-2&intro=0");
  await click("#solo");await waitFor("document.querySelector('#gp')?.dataset.toys");
  assert.equal(await param(),"toybox-1");
  console.log("Rolling PLAY, saved Off, URL override and mode switch passed");
 });
}finally{await server.close()}
