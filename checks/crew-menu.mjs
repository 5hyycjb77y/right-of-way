// Check real pointer events and the Web Audio envelope independently of room creation.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {startServer,withChrome} from "./web.mjs";
const server=await startServer(),dir="checks/out/crew-menu";
mkdirSync(dir,{recursive:true});
try{
 await withChrome(async({call,waitFor,evaluate,pause,product})=>{
  await call("Page.addScriptToEvaluateOnNewDocument",{source:`
   const ramp=AudioParam.prototype.exponentialRampToValueAtTime;
   window.confirms=0;window.opens=0;
   AudioParam.prototype.exponentialRampToValueAtTime=function(v,t){
    if(v===780)window.confirms++;
    return ramp.call(this,v,t);
   };
   const real=window.fetch;
   window.fetch=(url,opt)=>{
    if(url==="/api/rooms"){window.opens++;return new Promise(()=>{})}
    return real(url,opt);
   };`});
  const click=async id=>{
   const {x,y}=await evaluate("(()=>{const r=document.getElementById("+JSON.stringify(id)+").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
   for(const type of ["mousePressed","mouseReleased"])await call("Input.dispatchMouseEvent",{type,x,y,button:"left",clickCount:1});
  };
  const snap=async name=>writeFileSync(dir+"/"+name+".png",Buffer.from((await call("Page.captureScreenshot",{format:"png"})).data,"base64"));
  await call("Page.navigate",{url:server.origin+"/?intro=0&tier=low"});
  await waitFor("window.row?.ready && document.getElementById('menuStage').width>320");
  await pause(1300);await click("net-create");await pause(500);
  assert.equal(await evaluate("window.opens"),0);
  assert.equal(await evaluate("window.confirms"),1);
  assert(await evaluate("document.querySelector('#modeGrid [aria-pressed=true]').id==='net-create'"));
  await snap("selected");await click("solo");await waitFor("window.opens===1");
  await click("solo");await pause(200);
  assert.equal(await evaluate("window.opens"),1);assert.equal(await evaluate("window.confirms"),1);
  await snap("opening");console.log(product,"One confirm envelope, zero creates on selection, one create on double confirm. Request held for Opening screenshot.");
 });
}finally{await server.close()}
