// Run after a hosted build with real recordings. Observe the Web Audio graph without changing playback.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {startServer,withChrome} from "./web.mjs";

const read=path=>JSON.parse(readFileSync(path,"utf8"));
const {lines}=read("voice-lines.json");
const manifest=read("dist/web/manifest.json");
const {clips}=read("dist/web/"+manifest.assets["voice-clips/voice.json"]);
assert(new Set(clips.map(c=>c.ogg)).size>1,"use the recorded build for this check");
function observe(){
  const urls=new WeakMap(),edges=new WeakMap(),gains=[],playing=new Map(),media=[];
  wrap(AudioContext.prototype,"createMediaElementSource",(_,next,el)=>{
    const source=next(el);media.push([el,source]);return source;
  });
  const evidence=window.voiced=[],failures=window.failures=[];
  function wrap(proto,name,fn){
    const original=proto[name];
    proto[name]=function(...args){return fn(this,original.bind(this),...args)};
  }
  wrap(Response.prototype,"arrayBuffer",async(r,next,...args)=>{
    const b=await next(...args);urls.set(b,r.url);return b;
  });
  wrap(AudioContext.prototype,"decodeAudioData",(ctx,next,bytes,...args)=>{
    const url=urls.get(bytes);
    return next(bytes,...args).then(b=>{urls.set(b,url);return b});
  });
  wrap(AudioNode.prototype,"connect",(node,next,to,...args)=>{
    edges.set(node,to);
    if(node instanceof GainNode)gains.push(node);
    return next(to,...args);
  });
  wrap(AudioBufferSourceNode.prototype,"stop",(node,next,...args)=>{
    for(const [key,v] of playing)if(v===node)playing.delete(key);
    return next(...args);
  });
  wrap(AudioBufferSourceNode.prototype,"start",(node,next,...args)=>{
    const url=urls.get(node.buffer);
    if(!url?.includes("/voice-"))return next(...args);
    const caption=[...document.querySelectorAll("#voiceCaptions [data-clip]")].find(el=>url.includes(el.dataset.clip+"-"));
    if(!caption){failures.push("No matching caption for "+url);return next(...args)}
    const {voice,clip,line,variant}=caption.dataset;
    if(playing.has(voice))failures.push("overlap "+voice);
    playing.set(voice,node);
    node.addEventListener("ended",()=>{if(playing.get(voice)===node)playing.delete(voice)});
    const path=[];
    for(let n=edges.get(node);n;n=edges.get(n))path.push(n instanceof BiquadFilterNode?n.frequency.value:n.constructor.name);
    const entry={time:+node.context.currentTime.toFixed(2),clip,line,variant,voice,path,caption:caption.textContent,url};
    evidence.push(entry);
    setTimeout(()=>{
      const dipped=n=>n instanceof GainNode&&Math.abs(n.gain.value-10**(-8/20))<.002;
      entry.duck=gains.some(dipped);
      for(const [el,source] of media)if(!el.paused&&/radio-/.test(el.src)){
        for(let n=edges.get(source);n;n=edges.get(n))if(dipped(n))entry.radioDuck=true;
      }
    },220);
    return next(...args);
  });
}
const server=await startServer();
try{
  for(const [shift,voices,voicePack] of [["prix",true,"engineer"],["prix",false,"engineer"],["certified-time-trial",true,"chump"]]){
    await withChrome(async({call,evaluate,waitFor,product,pause})=>{
      const prefs={voices,voicePack,cleanFilter:true};
      await call("Page.addScriptToEvaluateOnNewDocument",{source:
        "localStorage.setItem('row.menu.v1',"+JSON.stringify(JSON.stringify(prefs))+");("+observe.toString()+")()"});
      await call("Page.navigate",{url:server.origin+"/?map=works&mode=solo&tier=low&intro=0&pick=flatbed&shift="+shift});
      const gp=shift==="prix";
      await waitFor(gp?"document.getElementById('gp') && document.getElementById('stage')?.hidden":"window.row?.ready && !document.getElementById('hud').hidden");
      await call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyW",key:"w",windowsVirtualKeyCode:87});
      await evaluate("window.dispatchEvent(new PointerEvent('pointerdown'))");
      await pause(voices?8500:3500);
      const rows=await evaluate("window.voiced");
      console.log(product,shift,prefs,rows);
      assert.deepEqual(await evaluate("window.failures"),[]);
      if(!voices){
        assert.equal(rows.length,0);
        assert.equal(await evaluate("performance.getEntriesByType('resource').filter(r=>/voice-.*(ogg|m4a)$/.test(r.name)).length"),0);
        return;
      }
      assert(rows.length>0);
      for(const row of rows){
        const c=clips.find(c=>c.id===row.clip);
        assert(c&&c.line===row.line&&c.variant===row.variant&&[c.ogg,c.m4a].some(p=>row.url.endsWith(p)));
        const l=lines.find(l=>l.id===c.line);
        assert(!l.explicit||c.variant==="clean");
        const copy=c.variant==="clean"?l.clean:l;
        const name=c.value==="amber"?"Amber":c.value==="teal"?"Teal":undefined;
        if(name)assert.equal(row.caption,copy.caption.replace("{crew}",name));
        else if(!copy.caption.includes("{"))assert.equal(row.caption,copy.caption);
        assert.deepEqual(row.path,row.voice==="spotter"?[300,3400,"WaveShaperNode","GainNode","AudioDestinationNode"]:["GainNode","AudioDestinationNode"]);
      }
      assert(rows.some(row=>row.duck));
    });
  }
  await withChrome(async({call,evaluate,waitFor})=>{
    await call("Page.addScriptToEvaluateOnNewDocument",{source:"("+observe.toString()+")()"});
    await call("Network.enable");
    await call("Network.setBlockedURLs",{urls:["*voice-*.ogg"]});
    const click=id=>evaluate("document.getElementById("+JSON.stringify(id)+").click()");
    await call("Page.navigate",{url:server.origin+"/"});
    await waitFor("window.row?.ready");
    await click("moreBtn");
    await waitFor("document.getElementById('voicePack') && voiced.some(r=>r.line.includes('garage.enter'))");
    await evaluate(`for(const [id,value] of [["voices",0],["voicePack",1],["cleanFilter",1],["voices",1]]){
      const el=document.getElementById(id);el.selectedIndex=value;el.dispatchEvent(new Event("change"));
    }`);
    await call("Page.reload");
    await waitFor("window.row?.ready && !document.getElementById('voicePack')");
    await click("moreBtn");
    await waitFor("document.getElementById('voicePack')");
    assert.deepEqual(await evaluate("['voices','voicePack','cleanFilter'].map(id=>document.getElementById(id).selectedIndex)"),[1,1,1]);
    await click("closeMore");await click("gearBtn");
    await waitFor("!document.getElementById('chump-fm').disabled && !document.getElementById('fm').hidden");
    await click("chump-fm");
    await waitFor("voiced.some(r=>r.voice==='dj' && r.radioDuck)");
    await click("guide");
    await waitFor("voiced.some(r=>r.line.includes('tutorial.welcome'))");
    await click("voiceLesson");
    await waitFor("voiced.some(r=>r.line.includes('tutorial.look'))");
    const rows=await evaluate("window.voiced");
    assert(rows.every(r=>r.url.endsWith(".m4a")));
    assert.deepEqual(await evaluate("window.failures"),[]);
    console.log("Menu reload, radio duck and AAC fallback",rows.map(r=>r.clip));
  });
  // Exercise an explicit clock edge without waiting 150 seconds in each trial.
  // Isolate this player from the game. Use the same source, real manifest and audio graph.
  const esbuild=createRequire(resolve("../../moves-answer/package.json"))("esbuild");
  const test=esbuild.buildSync({entryPoints:["voice/player.ts"],bundle:true,format:"iife",globalName:"probe",write:false});
  await withChrome(async({call,evaluate,waitFor,pause})=>{
    await call("Page.addScriptToEvaluateOnNewDocument",{source:"("+observe.toString()+")()"});
    await call("Page.navigate",{url:server.origin+"/"});
    await waitFor("window.row?.ready");
    await evaluate(test.outputFiles[0].text+"\nvoid 0");
    await evaluate(`(async()=>{
      const player=probe.voice,ctx=new AudioContext();
      player.configure({voicePack:"chump",voices:true,cleanFilter:true});
      window.music=player.connect(ctx);await ctx.resume();
      player.spine({tick:9000,modeState:{mode:"certified-time-trial"},log:[],crews:[]},{over:false},"amber-1");
    })()`);
    await waitFor("window.voiced[0]?.duck");
    const [row]=await evaluate("window.voiced");
    assert.equal(row.clip,"caster.match.final-30.chump.01.clean");
    assert.equal(row.caption,"Thirty seconds! Move it!");
    await evaluate("probe.voice.safety(.3)");
    await pause(100);
    const gain=await evaluate("probe.voice.dialogue.node.gain.value");
    assert(Math.abs(gain-10**(-12/20))<.002);
    await waitFor("music.gain.value>.999 && probe.voice.dialogue.node.gain.value>.999");
    assert.deepEqual(await evaluate("window.failures"),[]);
    console.log("Filtered final-30, safety and recovery",row,gain);
    await evaluate(`probe.voice.spine({tick:120,modeState:{mode:"certified-time-trial"},log:[
      {modeEvent:{kind:"gate",gate:3,crew:"Ash",basis:"certified"}},
      {call:{text:"Trench ahead",basis:"game-rule"}}
    ]},{over:false})`);
    await waitFor("document.querySelector('#voiceCaptions [data-line*=gate]')?.textContent.includes('Ash')");
    assert.equal(await evaluate("document.querySelectorAll('#voiceCaptions [data-voice=spotter]').length"),0);
    assert.equal(await evaluate("window.voiced.length"),1,"unknown name should be caption only");
  });
}finally{await server.close()}
