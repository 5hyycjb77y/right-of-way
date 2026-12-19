import {SpotLight,Object3D,HemisphereLight} from "three";
import {second,stationNames} from "./second";
import {instrument,organ} from "./instruments";
import {forge} from "./forge";
import {loadMatchKit} from "../crew-assets";
import {createView} from "../view";
import type {QualityPreset} from "../render/quality";
import type {YardRadio} from "../sound";
import {ids,site,type Plan,type Toy} from "./plant";
import {barrier,save,restore} from "./timeline";
import {Seat,sample,names,fallback,trip} from "./seat";
import {studio} from "./client";
import {trial,stats} from "./trial";

const ink="#091b27f2",paper="#fff9ed",mint="#8df1d5",gold="#ffb343",red="#ff846b",grey="#bed2d9";
export async function launchToys(tier:QualityPreset|"auto",test:boolean,radio:YardRadio){
 let batch=false,peak=0,miss=0;
 const music=organ(),all:readonly Toy[]=[...ids,...second],titles=[...names,...stationNames];
 const params=new URLSearchParams(location.search),count=params.get("crew")==="8"?8:2,seed=5308;
 const kit=loadMatchKit(),{game,m}=await site(count,seed);await kit;
 const scene=document.getElementById("scene") as HTMLCanvasElement,view=createView(scene,tier,m);
 for(const id of ["hud","lobby"])document.getElementById(id)!.hidden=true;
 const spot=view.mount(new SpotLight(0xffda89,2600,52,.54,.48,1.6)),aim=view.mount(new Object3D()),fill=view.mount(new HemisphereLight(0xa5ceff,0x61452e,.75));
 spot.target=aim;
 const root=document.createElement("section");document.body.append(root);root.id="signals";
 root.innerHTML=`<style>
 #signals{position:fixed;inset:0;z-index:49;display:grid;place-items:center;color:#fff9ed}
 #signals canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:manipulation}
 #signals article{position:relative;width:min(680px,94vw);max-height:94vh;overflow:auto;background:#091b27f7;border-top:6px solid #ffb343;padding:clamp(16px,3.3vw,38px);box-shadow:0 25px 80px #0008}
 #signals h2{font:italic 900 clamp(30px,4.7vw,59px)/1 Helvetica;letter-spacing:-.045em;margin:14px 0;text-transform:uppercase}
 #signals p{max-width:none;font-size:16px;line-height:1.4;margin:12px 0}
 #signals small{color:#8df1d5;font:bold 13px Menlo,monospace}#signals label{color:inherit;display:flex;gap:8px;align-items:center;margin:8px 0;cursor:pointer}
 #signals input{width:18px;height:18px;accent-color:#ffb343}
 #signals .panel{display:grid;grid-template-columns:1fr 1fr;margin:14px 0;border-block:1px solid #60808a88;padding:10px 0}
 #signals button{margin:4px 4px 0 0;font-size:15px;padding:11px 14px}#signals button:first-of-type{background:#ffb343;color:#091b27}
 #signals [hidden]{display:none}
 </style><canvas width="1440" height="900"></canvas><article>
 <small>THE WORKS  /  SIGNAL DESK  /  LOCAL ONLY  •  ${count} CREWS</small><h2>Ring the bell.</h2>
 <p>Call a pour while the spotter closes the East Ring. Send the mixer the long way for one ticket, or hold for backfill and earn two. The truck stays at the gate while you dispatch.</p>
 <div class="panel">${all.map((id,i)=>'<label><input type="checkbox" checked value="'+id+'">'+(i<6?"I":"II")+" / "+(i%6+1)+' · '+titles[i]+'</label>').join("")}</div>
 <p>B switches batches. All stations start <b>Not proven</b>. Use 1–6 to call enabled stations once. Call 6 again to box, then backfill. Space holds or resumes. R reserves the lane until the last axle clears. P cuts or restores power. X withdraws the last waiting call.</p>
 <label>Resume a local shift <input type="file" accept=".json" style="width:auto"></label><small id="signal-status">Opening the Works…</small><br>
 <button disabled>Forge + Dirt ↗</button><button disabled>Open desk</button><button>Use ${count===2?8:2} crews</button><button>Lobby</button>
 </article>`;
 const hud=root.querySelector("canvas")!,g=hud.getContext("2d")!,menu=root.querySelector("article")!,status=menu.querySelector("small#signal-status")!;
 const buttons=menu.querySelectorAll("button"),checks=[...menu.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
 let b=new Seat(m),prepared:Plan|undefined;
 const cladding=forge(view),renders:number[]=[],turns:number[]=[],prep:number[]=[];
 let worker:Awaited<ReturnType<typeof studio>>,busy=0,cycle=0,running=false,duet=false,far=false,prev=0,debt=0,notice="",until=0;
 const say=(s:string)=>{notice=s;until=b.tick+150};
 const exit=()=>{location.href=location.pathname+"?map=works"};
 buttons[2].onclick=()=>{params.set("crew",count===2?"8":"2");location.search=params.toString()};buttons[3].onclick=exit;
 function signal(label:string){music.alarm();radio.signal({kind:"alarm",label,source:"Game rule"})}
 async function recover(){
  const token=++cycle;prepared=undefined;worker.close();busy=-1;
  try{
   const next=await studio(count,seed,[...b.done,...(b.active?[b.active.plan.job]:[])]);
   if(token!==cycle){next.close();return}worker=next;busy=0;say("Desk ready");pump();
  }catch{say("Worker unavailable · reload desk");b.brake=true}
 }
 async function pump(){
  const o=b.pending[0];if(!o||busy||b.ready||prepared||!b.acquire(o))return;
  const token=cycle;busy=o.n;const start=performance.now();
  try{
   const plan=await worker.post(o);if(token!==cycle)return;
   const dt=performance.now()-start;sample(prep,dt);
   if(dt>3000||b.pending[0]?.n!==o.n)throw Error("Late or stale preparation");
   prepared=plan;busy=0;
  }catch(e){
   if(token!==cycle)return;const reason=String(e).slice(0,84);b.withdraw(o.n,reason);say(reason);void recover();
  }
 }
 function ask(id:Toy,min=0){
  if(b.request(id,id==="T01"&&far,min)){if(id==="T12")music.wake();else signal("Stand clear");void pump()}
  else say(!b.enabled.has(id)?"Station off":b.pending.length===4?"Queue full · X to withdraw":"Already called");
 }
 function start(pair:boolean){
  if(running)return;
  b.enabled=new Set(checks.filter(a=>a.checked).map(a=>a.value as Toy));
  if(!b.enabled.size){exit();return}
  duet=pair;menu.hidden=true;running=true;radio.wake();prev=performance.now();
  if(pair){ask("T01");ask("T03",840)}
  if(!test)requestAnimationFrame(animate);
 }
 function key(k:string){
  if(!running)return;
  if(k==="b1"||k==="b2"){batch=k==="b2";duet=false}
  if(k==="b"){batch=!batch;duet=false}
  if(k>="1"&&k<="6"&&k.length===1)ask((batch?second:ids)[Number(k)-1]);
  if(k==="s"){
   const link=document.createElement("a");link.href=URL.createObjectURL(new Blob([JSON.stringify(save(b,seed))],{type:"application/json"}));
   link.download="Signal-desk.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);say("Saved current shift");
  }
  if(k==="x"){
   const o=b.pending.at(-1);
   if(o){const reset=busy===o.n||o.n===b.ready?.n||!!prepared&&o.n===b.pending[0].n;b.withdraw(o.n);if(reset)void recover()}
  }
  if(k==="p"||k===" "||k==="r")b.control(k==="p"?"power":k==="r"?"reserve":"brake");
  if(k==="f"&&!b.active&&!b.pending.length){far=!far;say(far?"Far casting bed selected":"Near casting bed selected")}
  if((k==="a"||k==="d")&&b.world.terrain.stage!=="open"){if(b.decide(k==="d")===false)say(b.last);void pump()}
  if(k==="n"){music.stop();radio.setEnabled(!radio.enabled);say(radio.enabled?"Sound on":"Sound off")}
  if(k==="Escape")location.reload();
 }
 window.addEventListener("keydown",e=>{if(running){e.stopImmediatePropagation();if(e.repeat)return;key(e.key.length===1?e.key.toLowerCase():e.key);if(e.key===" ")e.preventDefault()}},true);
 window.addEventListener("pagehide",()=>{music.close();worker?.close();view.dispose();game.close()});
 window.addEventListener("blur",()=>{if(running&&!test&&!b.brake)b.control("brake")});
 const hits:{x:number,y:number,w:number,h:number,k:string}[]=[];
 hud.onpointerdown=e=>{const x=e.clientX*1440/innerWidth,y=e.clientY*900/innerHeight;
  const hit=hits.find(a=>x>=a.x&&x<a.x+a.w&&y>=a.y&&y<a.y+a.h);if(hit)key(hit.k)};
 function box(x:number,y:number,w:number,h:number,c=ink){g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,9);g.fill()}
 function line(x:number,y:number,s:string,size=18,c=paper,w=1320,bold=false){
  g.fillStyle=c;g.font=bold?"italic 900 "+size+"px Helvetica":"bold "+size+"px Menlo,monospace";g.fillText(s,x,y,w)
 }
 function btn(x:number,y:number,w:number,label:string,k:string,col=paper){
  box(x,y,w,44,"#122f40f5");line(x+13,y+29,label,17,col,w-26);hits.push({x,y,w,h:44,k});
 }
 function map(){
  const net=b.world.network,path=trip(net),cut=net.blocked.length>0;
  box(1050,32,355,266);line(1072,66,"FORGE  →  DIG",17,grey);line(1300,66,path.lengthM+" m",17,mint);
  const X=(x:number)=>1212+x*.74,Y=(y:number)=>205-y*.67;
  const road=(points:number[][],col:string,w:number)=>{
   g.strokeStyle=col;g.lineWidth=w;g.lineJoin="round";g.lineCap="round";g.beginPath();
   points.forEach(([x,y],i)=>i?g.lineTo(X(x),Y(y)):g.moveTo(X(x),Y(y)));g.stroke();
  };
  road([[-145,150],[145,150],[145,10],[-145,10],[-145,150]],"#3a5464",7);
  road([[145,10],[145,-68],[-145,-68],[-145,10]],"#3a5464",5);
  road(path.pathM,mint,6);if(!cut)line(X(145)-7,Y(60)+2,"↑",26,mint);
  line(X(145)-12,Y(132)+8,cut?"×":"•",28,cut?red:gold);
  line(X(190)-4,Y(150)+5,"D",17,paper);line(X(190)-4,Y(10)+5,"F",17,paper);
  if(cut)line(1180,net.bridgeDown?187:243,"←",33,mint);
  line(1072,280,cut?"EAST CLOSED  /  "+(net.bridgeDown?"WEST RING":"CAUSEWAY"):"EAST RING  /  OPEN",16,cut?gold:mint);
 }
 function draw(camera?:[number,number,number][]){
  const time=performance.now(),w=b.world,a=b.active,o=a??b.pending[0],f=w.frame,sec=b.tick/60,
   id=o?.id??b.done.at(-1)?.id??"T01",cut=w.terrain.stage!=="open",choice=cut&&!b.decision;
  m.tick=b.tick;m.model=w.model;m.state.worksYard={...m.state.worksYard,actors:w.actors};m.state.worksTrench=w.terrain;
  cladding(b);
  if(f)for(const [key,value] of [["d10-bridge-leaf",f.bridge],["d10-scissor-platform",f.lift],["d10-scissor-gate-yard",+f.gates[0]],["d10-scissor-gate-mezz",+f.gates[1]]] as const){
   const joint=m.mech.get(key);if(joint)joint.value=value;
  }
  const crane=(w.actors["forge-trolley-upper"]?.x??204000)/1000;
  const truck=()=>view.focus([175+Math.min(sec,3.7)*.75,1.5,4.1],[187,10,2.2]);
  if(id==="T07"){
   const hook=w.actors["d15-hook"],x=(hook?.x??-202000)/1000,y=(hook?.y??160000)/1000;
   const z=Math.min(1,sec/5);
   view.focus([x+21-9*z,y-24+10*z,14-7*z],[x-3,y,5]);
  }else if(id==="T08")view.focus([-270,176,9],[-284,193,3]);
  else if(id==="T09")view.focus([233,-144,10],[224,-125,3]);
  else if(id==="T10")view.focus([-260,150,9],[-283,170,1]);
  else if(id==="T11")view.focus([-8,-52,9],[-25.5,-39,1]);
  else if(id==="T12")view.focus([-185,125,16],[-220,155,10]);
  else if(duet&&(sec<3.7||(b.cutAt&&b.tick-b.cutAt>135&&sec<21)))truck();
  else if(id==="T01"||(duet&&sec<13.5)){
   if(!a&&sec<8)view.focus([190+sec*.82,-3,5.5],[201,5,4.4]);
   else view.focus([crane+4.4,-.5,5.7],[crane+.35,5,3.3]);
  }else if(id==="T03")view.focus([137,120,10],[145,131,.3]);
  else if(id==="T04")view.focus([18,-14,16],[-7,10,5]);
  else if(id==="T05")view.focus([-188,-186,15],[-207,-164,2]);
  else if(id==="T06")view.focus([-287,169.8,1.58+(f?.lift??0)/1000],[-284,169.75,.65+(f?.lift??0)/1000]);
  else if(f?.stage==="arrived"||f?.stage==="delivered")view.focus([205,-17,7],[222,-8,2]);
  else view.focus([216,-130,4.8],[222,-135,2.1]);
  if(camera)view.focus(camera[0],camera[1]);
  const night=id==="T07";spot.visible=fill.visible=night;
  if(night){const h=w.actors["d15-hook"];if(h){spot.position.set(h.x/1000+4,17,-h.y/1000+6);aim.position.set(h.x/1000,0,-h.y/1000)}}
  view.draw(m,[m.crews[0].id],night,false);hits.length=0;g.clearRect(0,0,1440,900);
  const hold=b.spotter||!b.power||b.brake||b.reserved||b.occupied(),tone=hold?red:(a||!o)?mint:gold;
  box(34,32,415,78);box(34,32,8,78,tone);
  line(59,64,"LOCAL ONLY   /   "+count+" CREWS    S  SAVE",18,grey);
  line(59,93,(b.tick/60).toFixed(1)+" s    "+(hold?"HOLD":a?"IN MOTION":o?"STAND CLEAR":"DISPATCH")+"    "+b.points+" TIX",18,tone);
  map();
  btn(1050,312,172,"BATCH 1","b1",batch?grey:gold);btn(1230,312,175,"BATCH 2","b2",batch?gold:grey);
  if(all.indexOf(id)>=6)instrument(g,b,id);
  const chute=w.actors["works-as6-mixer-chute/chute-carrier"];
  if(id==="T02"&&chute&&a){
   box(34,130,323,216);line(55,164,"CHUTE  /  PLAN",17,grey);
   g.save();g.translate(198,242);g.strokeStyle="#587b88";g.lineWidth=2;
   g.beginPath();g.arc(0,0,92,Math.PI,2*Math.PI);g.stroke();
   g.translate((chute.x-222500)*.048,-(chute.y+135000)*.048);
   g.rotate(-chute.h*Math.PI/180);box(-43.2,-14.4,86.4,28.8,gold);g.restore();
   line(55,319,chute.h.toFixed(0)+"°   /   "+(f?.load??0).toFixed(1)+" m³   "+f?.stage,16,mint,278);
  }
  const bar=g.createLinearGradient(0,534,0,900);bar.addColorStop(0,"#06131d00");bar.addColorStop(.46,"#06131df4");bar.addColorStop(1,"#06131d");g.fillStyle=bar;g.fillRect(0,534,1440,366);
  const remain=o?Math.max(0,Math.max(o.due,(id==="T01"||id==="T02")?b.cooldown:0)-b.tick)/60:0;
  const caption=b.spotter?"Spotter hold · R when the last axle is clear · West route open":!b.power?"Power off · P to restore, then Space":b.brake?"Operator hold · Space resumes":b.reserved?"Lane reserved · R after rear clears":b.occupied()?"Occupancy changed · motion held":
   choice?"Route changed · choose the mixer’s line":b.decision&&!o?(b.decision==="DETOUR"?"Mixer dispatched · "+trip(w.network).lengthM+" m westbound":b.decision==="HOLD"?"Hold for backfill · call 6":"East Ring restored · short line"):
   a&&f?(id==="T02"&&f.stage==="charging"?"Chute stowed · charging":f.label)+(id==="T01"?"   /   "+(f.travel/1000).toFixed(2)+" m    "+f.tilt.toFixed(1)+"°":id==="T05"?"   /   "+f.phase:id==="T06"?"   /   "+f.lift+" mm":id==="T04"?"   /   "+f.bridge+"°":id==="T02"?"   /   "+f.stage:""):
   o?(b.ready?"Waiting for lane":"Preparing")+(remain>0?"   /   "+remain.toFixed(1)+" s":"")+"    "+fallback[id]:b.last;
  line(42,610,(duet&&sec<13.5?"T01   /   FORGE GATE":id+"   /   SIGNAL DESK")+"     •     "+(b.pending.length?"NEXT  "+b.pending.map(p=>p.id).join("   "):"QUEUE CLEAR"),18,gold);
  line(38,672,choice?"EAST RING CLOSED":duet&&sec<13.5?"THE FORGE BELL":titles[all.indexOf(id)].toUpperCase(),61,paper,980,true);
  line(42,711,b.tick<until?notice:caption,22,tone,1310);
  if(duet&&sec<13.5&&!cut){box(1010,615,394,65);line(1027,641,"SPOTTER  /  DIG REQUEST",16,gold);line(1027,666,"North edge may close • West open",16,paper,355)}
  if(choice){btn(935,613,225,"A  Detour +1","a",mint);btn(1170,613,230,"D  Hold +2","d",gold)}
  for(const [i,t] of (batch?second:ids).entries()){
   const x=36+229*i,n=b.done.filter(j=>j.id===t).length,hot=o?.id===t;
   box(x,743,221,70,hot?"#295364":"#102939");
   line(x+12,771,(i+1)+"  "+(batch?["Night Pick","Wrong Way","Hopper","Dock","Pressure","Cam organ"]:["Forge","Bridge","Freight","Chute","Lift","Trench"])[i],20,hot?gold:paper);
   line(x+12,798,!b.enabled.has(t)?"Off":a?.id===t?"Active":b.pending.some(q=>q.id===t)?"Pending":n?(t==="T03"?w.terrain.stage+" · "+n+"/3":all.indexOf(t)<6?"Receipt ✓":b.receipts[t]?(t==="T07"?"D15 slew ✓":"Bench ✓"):t==="T12"?"Ambient":"Not proven"):"Not proven",15,n?mint:grey);
   hits.push({x,y:743,w:221,h:70,k:String(i+1)});
  }
  btn(36,830,196,b.brake?"Space  Resume":"Space  Hold"," ",gold);
  btn(241,830,177,b.power?"P  Cut power":"P  Restore","p");
  btn(427,830,209,b.spotter||b.reserved?"R  Rear clear":"R  Reserve","r");
  btn(645,830,176,"X  Withdraw","x");btn(830,830,196,far?"F  Far bed":"F  Near bed","f");
  btn(1035,830,168,radio.enabled?"N  Mute":"N  Sound","n");btn(1212,830,183,"Esc  Reset","Escape");
  sample(renders,performance.now()-time);
 }
 function advance(){
  const t=performance.now(),old=b.world.terrain.stage;
  if(!barrier(b,prepared)){
   if(prepared){b.withdraw(b.pending[0].n,"Invalid plan");void recover()}
   return;
  }
  if(b.ready)prepared=undefined;
  const prev=b.world;b.step();
  if(!b.power||b.brake||b.reserved||!radio.enabled)music.stop();
  else if(b.world!==prev&&b.world.frame?.panel?.id==="T12"&&b.world.frame.panel.value<360)music.play(b.world.frame.panel.value/60);
  if(b.world.terrain.stage!==old)signal("Route changed");
  if(b.decision==="HOLD"&&old==="cut"&&b.world.terrain.stage==="boxed")ask("T03");
  if(b.pending.length&&!busy&&!b.ready)void pump();
  const ms=performance.now()-t;sample(turns,ms);peak=Math.max(peak,ms);if(ms>4)miss++;
 }
 function animate(now:number){
  debt+=Math.min(.25,(now-prev)/1000);prev=now;
  while(debt>=1/60){advance();debt-=1/60}
  draw();requestAnimationFrame(animate);
 }
 draw();
 try{worker=await studio(count,seed)}catch(e){status.textContent="Desk held · "+String(e);return}
 status.textContent="Choose stations   /   Esc resets the shift";buttons[1].disabled=false;
 function toggled(){buttons[0].disabled=!checks[0].checked||!checks[5].checked;buttons[1].textContent=checks.some(x=>x.checked)?"Open desk":"Return to races"}
 checks.forEach(c=>c.onchange=toggled);toggled();
 buttons[0].onclick=()=>start(true);buttons[1].onclick=()=>start(false);
 async function resume(tape:ReturnType<typeof save>){
  if(running)return;
  buttons[0].disabled=buttons[1].disabled=true;
  try{
   await restore(b,seed,tape,o=>worker.post(o),async()=>{worker.close();worker=await studio(count,seed,[...b.done])});
   checks.forEach(c=>c.checked=b.enabled.has(c.value as Toy));start(false);void pump();
  }catch(e){status.textContent="Cannot resume · "+String(e)+" · reload to retry"}
 }
 const file=menu.querySelector<HTMLInputElement>("input[type=file]")!;
 file.onchange=async()=>{try{await resume(JSON.parse(await file.files![0].text()))}catch{status.textContent="Invalid shift file"}};
 if(!test)return;
 const combined=document.createElement("canvas");combined.width=1440;combined.height=900;
 const out=combined.getContext("2d")!;
 (window as any).row={start,key,resume,save:()=>save(b,seed),info:()=>({tick:b.tick,receipts:b.receipts,high:b.high,peak,miss,events:b.events,done:b.done,decision:b.decision,prep,render:stats(renders,16.67),turns:stats(turns,4),last:b.last,notice}),
  sample:async(t:number,camera?:[number,number,number][])=>{
   while(b.tick<t){
    if(busy&&b.tick>=b.pending[0]?.due-1)await new Promise(r=>setTimeout(r,10));
    else advance();
   }
   draw(camera);out.drawImage(scene,0,0,1440,900);out.drawImage(hud,0,0);
   return combined.toDataURL("image/jpeg",.93).split(",")[1];
  },
  trial:async(n:number)=>{const seed=n===2?5308:5319,client=await studio(n,seed);
   try{return await trial(n,seed,client.post)}finally{client.close()}}
 };
}
