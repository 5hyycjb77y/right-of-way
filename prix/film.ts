import {itemHud} from "../items/visual";
import {itemSound} from "../items/calls";
import {Race,elapsed} from "./race";
import {edit,title,type Change} from "./decision";
import type {YardRadio} from "../sound";
import {caption} from "./score";

export async function film(live:Race,inputs:number[],choice:Change,names:string[],
  render:(sim:Race,index:number)=>HTMLCanvasElement,screen:HTMLCanvasElement,radio:YardRadio,won:boolean,part=0){
 const canvas=document.createElement("canvas");canvas.width=1280;canvas.height=800;
 const c=canvas.getContext("2d")!,output=screen.getContext("2d")!;
 const event=choice.event;
 const features=live.items?["tag","wall","reload"].flatMap(kind=>{
  const e=live.events.find(e=>e.kind===kind&&e.tick>240&&e.tick<live.runners[e.i].finish-200);
  return e?[{i:e.i,start:e.tick-155,span:320,kind,text:e.text}]:[];
 }):[];
 const cuts=[...features,...edit(choice,live)],duration=cuts.reduce((n,c)=>n+c.span,0);
 const {winner,rival}=choice,margin=(choice.gap/60).toFixed(2);
 const stamp=event.kind==="adjust"?live.events.find(e=>e.i===event.i&&e.kind==="flip"&&e.tick===event.tick+84):event;
 const call=stamp&&caption(stamp);
 let sim=new Race(live.config,live.fit,"",live.itemPolicy),shot=-1;
 const chunks:Blob[]=[];
 let mix:Awaited<ReturnType<YardRadio["recording"]>>;
 let recorder:MediaRecorder|undefined,stream:MediaStream|undefined;
 let resolveFile:(b:Blob|undefined)=>void;
 const ready=new Promise<Blob|undefined>(resolve=>resolveFile=resolve);
 try{
  if(typeof MediaRecorder!=="undefined"&&MediaRecorder.isTypeSupported("video/webm;codecs=vp8")){
   stream=canvas.captureStream(24);
   const audio="video/webm;codecs=vp8,opus",video="video/webm;codecs=vp8";
   if(MediaRecorder.isTypeSupported(audio)){
    try{
     mix=await radio.recording();
     if(mix?.track){
      stream.addTrack(mix.track);
      recorder=new MediaRecorder(stream,{mimeType:audio,videoBitsPerSecond:4700000});
     }
    }catch{if(mix){stream.removeTrack(mix.track);mix.close();mix=undefined}}
   }
   recorder??=new MediaRecorder(stream,{mimeType:video,videoBitsPerSecond:4700000});
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   recorder.onstop=()=>{stream?.getTracks().forEach(t=>t.stop());resolveFile(chunks.length?new Blob(chunks,{type:"video/webm"}):undefined)};
   recorder.onerror=()=>resolveFile(undefined);
  }
 }catch{recorder=undefined}
 function label(x:number,y:number,s:string,size:number,color="#fff8e7",bold=false){
  c.fillStyle=color;c.font=bold?"italic 900 "+size+"px Helvetica":"bold "+size+"px Menlo, monospace";c.fillText(s,x,y,1160);
 }
 function plate(x:number,y:number,w:number,h:number,ink="#081826f5"){
  c.fillStyle=ink;c.beginPath();c.roundRect(x,y,w,h,9);c.fill();
 }
 const mint="#71f0cc",gold="#ffb245";
 let spotted="",safety="",spotUntil=-1,safeUntil=-1,lastTarget=-1;
 function paint(at:number){
  let n=0,local=at;
  while(n<cuts.length-1&&local>=cuts[n].span)local-=cuts[n++].span;
  const chapter=n-features.length,feature=features[n];
  const cut=cuts[n],target=Math.min(live.tick,cut.start+local);
  if(target<sim.tick)sim=new Race(live.config,live.fit,"",live.itemPolicy);
  while(sim.tick<target&&!sim.done){sim.step(inputs[sim.tick]);sim.sync()}
  const source=render(sim,cut.i);c.drawImage(source,0,0,1280,800);
  const p=sim.runners[cut.i];
  radio.update(p.speed,0,[],[]);
  const changed=shot!==n,from=changed?target-1:lastTarget;
  if(changed){spotUntil=safeUntil=-1;if(chapter===3)radio.score.fire(won?"match.end.win":"match.end.lose","game-rule")}
  for(const e of sim.events){
   if(e.tick<=from-(changed?150:0)||e.tick>target)continue;
   const fresh=e.tick>from;
   if(fresh&&sim.items)itemSound(radio,e,p.i,names,true);
   if(e.kind==="warning"||e.i===p.i&&["miss","hold"].includes(e.kind)){
    safety=e.text;safeUntil=at+132;
    if(fresh)radio.signal({kind:"alarm",label:e.text,source:"Game rule"});
   }
   if(e.i!==p.i)continue;
   if(fresh&&e.kind==="adjust")radio.wrench();
   const spoken=caption(e);
   if(spoken){
    spotted=spoken.text;spotUntil=at+150;
    if(fresh){radio.score.fire(spoken.event,spoken.basis);if(spoken.event==="travel.blocked")radio.score.safety()}
   }
  }
  lastTarget=target;
  if(sim.items)itemHud(c,sim,p.i,["Q","R","T"],names,true);
  if(at<spotUntil){plate(28,519,1222,44);label(50,549,"SPOTTER   /   "+spotted,20,mint)}
  if(at<safeUntil||p.service||p.speed<0){
   plate(28,571,1222,44);
   label(50,601,"SAFETY   /   "+(at<safeUntil?safety:p.service?"Pit service · drive locked":"Reversing"),20,gold);
  }
  plate(28,26,414,96);label(48,55,"▰▰▰   THE WORKS   /   FINISH REPLAY",15,mint);
  label(46,99,names[cut.i]+"   /   "+p.c.def.type.toUpperCase(),28,"#ffffff",true);
  plate(982,26,268,96);label(1000,56,String(n+1).padStart(2,"0")+"   "+(feature?({tag:"SURVEY",wall:"FOAM",reload:"RELOAD"} as Record<string,string>)[feature.kind]:["THE CALL","THE RIVAL","WINNER","THE GAP"][chapter]),16,gold);
  label(1000,98,(sim.tick/60).toFixed(2)+" s",31,"#ffffff",true);
  plate(28,632,1222,139);
  if(feature){
   label(52,665,"RACE ITEMS   /   "+Math.round(p.speed*.0036)+" km/h",16,mint);
   const desc=feature.kind==="tag"?["Survey hold","Half a second to see the dot. The tagged machine brakes to 20 km/h."]:
    feature.kind==="wall"?["Foam on the road","The referee checked a path beside it. A broom can clear it."]:
    ["Drive through to reload","P5 to P8 refill. The pad returns in eight seconds."];
   label(50,712,names[p.i]+"   ·   "+desc[0],34,"#fff8e7",true);label(52,746,desc[1],17,gold);
  }else if(chapter===0){
   const verified=call&&stamp&&sim.tick>stamp.tick;
   label(52,665,verified?(call.basis==="certified"?"CERTIFIED  /  ":"HOLD  /  ")+call.text:"DECISION   /   "+(sim.tick<=event.tick?"APPROACH":"GAME RULE"),16,mint);
   label(50,712,names[event.i]+"   ·   "+title(event),34,"#fff8e7",true);
   label(52,746,verified&&stamp.kind==="flip"?stamp.text+"   /   geometry only, signals still apply":p.service?"Machine seated   /   drive locked":"Race clock running",17,gold);
  }else{
   const fork=sim.events.slice().reverse().find(e=>e.i===p.i&&["outside","shortcut"].includes(e.kind));
   const line=fork?.gate===sim.fit.fork?(fork.kind==="outside"?"Causeway":"Bridge"):fork?.text??"Approach";
   label(52,665,chapter===1?"LIVE ROUTE   /   "+line:"AT THE FLAG   /   ADJUSTED TIME",16,mint);
   label(50,712,chapter===1?names[p.i]+"   ·   "+line:names[winner]+" leads "+names[rival]+" by "+margin+" s",34,"#fff8e7",true);
   const info=choice.changedWinner?"Without the decision, "+names[choice.without[0]]+" wins.":choice.shift?"Largest change: "+choice.shift+" place"+(choice.shift===1?"":"s")+".":"Finishing order unchanged.";
   label(52,746,"GAME RULE   /   "+info,17,gold);
  }
  c.fillStyle=gold;c.fillRect(29,764,1220*at/duration,6);
  output.drawImage(canvas,0,0);shot=n;
 }
 try{
 const span=part?duration/3:duration,offset=part?(part-1)*span:0;
 paint(offset);
 try{recorder?.start()}catch{recorder=undefined}
 radio.score.play("cue.reel-a",offset/60);
 const start=performance.now();
 await new Promise<void>((resolve,reject)=>{
  let last=-1;
  function frame(now:number){
   try{
    const at=Math.min(span-1,Math.floor((now-start)*.06));
    if(at>=last+2){paint(at+offset);last=at}
    if(now-start<span*1000/60)requestAnimationFrame(frame);else resolve();
   }catch(e){reject(e)}
  }
  requestAnimationFrame(frame);
 });
 if(recorder&&recorder.state!=="inactive")recorder.stop();else return;
 const blob=await ready;
 return {blob,sound:!!mix?.track};
 }finally{mix?.close();radio.quiet();radio.score.stop();stream?.getTracks().forEach(t=>t.stop())}
}
