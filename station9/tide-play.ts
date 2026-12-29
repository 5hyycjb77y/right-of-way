import {dockProof,drumTurns,limitKgf} from "./tide-hoist";
import {invert} from "./creek-grade";
import * as T from "three";
import type {Doorkeeper} from "./doorkeeper";
import type {FX} from "../voice/xl-bank";
import {jamb,openingWidth,wallLine} from "./bay-door";

type Action=[string,()=>void];
type Point={x:number;y:number};
type Stop=Point&{name:string;reach:number;start:()=>void;stop:()=>void;step:(n:number)=>void};
export function midway(root:HTMLElement,scene:T.Scene,doors:Doorkeeper|undefined,fx:(id:FX)=>void,stream:()=>{depth:number[];flow:number[]} | undefined=()=>undefined){
 const stops:Stop[]=[],panel=document.createElement("section"),style=document.createElement("style");
 style.textContent=`
 #free #tidetable{position:absolute;z-index:9;top:16%;left:50%;transform:translateX(-50%);pointer-events:auto;text-align:center;font:600 14px/1.3 system-ui;color:white;max-width:96vw}
 #free #tidetable:not([hidden]){display:grid;gap:5px;background:#071f2ef5;border-top:3px solid #ffb540;padding:6px 9px 8px;box-sizing:border-box;border-radius:9px}
 #free #tidetable strong{color:#ffcf78;letter-spacing:.05em;font-size:12px}
 #free #tidetable div{display:flex;justify-content:center;gap:4px;flex-wrap:wrap}
 #free #tidetable button{font:bold 14px system-ui;min-height:44px;min-width:44px;background:#134356;color:#fff;touch-action:manipulation;border:1px solid #56a5ad;padding:3px 9px;border-radius:6px}
 #free #tidetable button:is(:active,.lit){background:#ffd072;color:#102134}
 #free #tidetable button:last-child{color:#a6f8ec}
 #free #tidetable:not(.active){top:29%;padding:0;border:0}
 #free:is(.paused,.clean) #tidetable{display:none}
 @media(max-width:700px){#free #tidetable{width:96vw;top:24%;font-size:12px;padding:4px}#free #tidetable button{padding:2px 6px}}
 `;
 panel.id="tidetable";panel.hidden=true;root.append(style,panel);
 const title=document.createElement("strong"),message=document.createElement("output"),row=document.createElement("div");
 let current:Stop|undefined,live=false,t=0;
 function say(s:string){if(message.textContent!==s)message.textContent=s}
 function buttons(...actions:Action[]){
  row.replaceChildren();
  for(const [label,act] of actions){
   const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=()=>{act();b.blur()};row.append(b);
  }
 }
 function open(){
  if(!current)return;
  live=true;t=0;panel.classList.add("active");panel.replaceChildren(title,message,row);current.start()
 }
 function close(){
  if(live)current?.stop();live=false;panel.classList.remove("active");panel.replaceChildren(row);
  if(current)buttons([current.name+"  ›",open]);else panel.hidden=true;
 }
 const done:Action=["Exit",close];
 function box(parent:T.Object3D,x:number,y:number,z:number,w:number,d:number,h:number,color:number){
  const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}));
  m.position.set(x,z,-y);parent.add(m);return m;
 }
 // #16 Cam Organ. A timed follower sends each real door a short opening request.
 if(doors){
  const lamps=Array.from({length:5},(_,i)=>box(scene,(jamb(i)+openingWidth/2)/1000,wallLine/1000-.24,4.34,2.8,.11,.18,0x29414a));
  const beats:FX[]=["knock-wood","knock-steel","knock-glass","reach-lock","roll-door-stop"];
  let score:number[]=[],cursor=0,round=0,show=0,pulse=0,selected=-1;
  function release(){
   if(selected>=0){
    lamps[selected].material.color.setHex(0x29414a);
    if(doors!.doors[selected].hold==="open"&&owned)doors!.command(selected,"auto");
    row.children[selected]?.classList.remove("lit");selected=-1
   }
  }
  let owned=false;
  function strike(i:number){
   release();selected=i;pulse=30;owned=doors!.doors[i].hold==="auto";
   if(owned)doors!.command(i,"open");
   lamps[i].material.color.setHex(0xffc252);row.children[i]?.classList.add("lit");fx(beats[i])
  }
  function echo(){
   release();cursor=0;show=score.length*54;
   say("Watch the gold lights, then play them back")
  }
  function game(){
   title.textContent="16   /   CAM ORGAN     ·     STATION 9";
   score=Array.from({length:3+round%3},(_,i)=>([0,2,4,1,3][i]+round)%5);
   buttons(...lamps.map((_,i):Action=>[String(i+1),()=>{
    if(show||cursor===score.length)return;
    strike(i);
    if(score[cursor]!==i){cursor=0;say("Try again from the first light");return}
    cursor++;
    if(cursor===score.length){round++;say("All bays answered · Next for a new pattern")}
    else say("Your turn   "+cursor+" / "+score.length)
   }]),["Replay",echo],["Next",game],done);echo()
  }
  stops.push({name:"Door orchestra",x:73,y:37,reach:17,start:game,stop:release,step(){
   if(pulse&&!--pulse)release();
   if(show){if(show%54===0)strike(score[score.length-show/54]);if(!--show)say("Your turn · Tap the bays in order")}
  }})
 }
 // #69 The Indexer. Eight detents, with a line of sight to the existing lantern.
 {
  const g=new T.Group();scene.add(g);g.visible=false;
  const dial=box(g,486,-778,-3.75,.92,.09,.73,0x92f4ff);
  box(g,486,-778,-4.4,.11,.11,.88,0x92502c);
  const lamp=box(g,553,-633,10.9,4.1,4.1,3,0xfffcca);
  const beam=box(g,519.5,-705.5,3.57,.14,.14,160.4,0xfff7bb);
  beam.lookAt(553,10.9,633);beam.rotateX(Math.PI/2);
  let index=0,echo=0,round=0,count=0;
  function aim(d:number){
   index=(index+d+8)%8;dial.rotation.y=(index-1)*Math.PI/4-.43;
   fx("reach-lock");say(["N · One right","NE · Lantern lined up","E · One left","SE · Two left","S · Three left","SW · Four clicks","W · Three right","NW · Two right"][index]);
  }
  function send(){
   if(echo)return;
   if(index!==1){say("Find the lantern · Aim NE");return}
   count=2+round%4;echo=count*48+36;round++;
  }
  stops.push({x:486,y:-783.5,reach:12,name:"Signal mirror",start(){
   title.textContent="69   /   THE INDEXER     ·     MALAHAT";
   g.visible=true;lamp.visible=beam.visible=false;aim(0);
   buttons(["↶ Left",()=>aim(-1)],["Flash",send],["Right ↷",()=>aim(1)],done)
  },stop(){g.visible=false;echo=0},step(){
   if(!echo)return;
   const t=count*48+36-echo--,answer=t>=count*24+36,k=answer?t-count*24-36:t;
   const on=k<count*24&&k%24<11;
   lamp.visible=answer&&on;beam.visible=on;
   dial.material.color.setHex(on&&!answer?0xfffbab:0x92f4ff);
   if(on&&k%24===0){fx(answer?"knock-glass":"reach-lock");say((answer?"Lighthouse replies  ":"Sending  ")+(1+Math.floor(k/24))+" / "+count)}
   if(!echo)say("Matched "+count+" flashes · Send another")
  }})
 }
 // #75 The Alarm Paddle. Height and flow from the creek, lane boosts are arcade rules.
 {
  const g=new T.Group();scene.add(g);g.visible=false;
  const corks=[0xffa624,0x23ffd4].map(color=>{
   const body=new T.Group();g.add(body);
   box(body,0,0,.08,.49,.71,.27,color);box(body,0,0,.27,.24,.26,.18,0xffffff);
   return body;
  });
  const flags=corks.map((_,i)=>box(g,-114+(i?1:-1)*.9,156,0,.68,.14,.65,0xffd89d));
  let race=false,gate=0,age=0,lap=0;
  const distance=[0,0];
  function draw(){
   const depth=stream()?.depth[2]??0;g.visible=depth>.01;
   corks.forEach((o,i)=>{
    const y=178-distance[i];
    o.position.set(-114+(i?1:-1)*(.9+.15*Math.sin(age/21)),invert(y)+depth,-y);
    o.rotation.z=Math.sin(age/11+i)*.09;
    flags[i].position.y=invert(156)+depth+.39;
    flags[i].rotation.x=distance[i]>=22?1.4:0
   })
  }
  function reset(){race=false;age=gate=distance[0]=distance[1]=0;draw();say("Drop both corks · Choose a lane to boost")}
  stops.push({x:-114,y:175,reach:23,name:"Float race",start(){
   title.textContent="75   /   THE ALARM PADDLE     ·     CREEK";reset();
   buttons(["Drop",()=>{reset();race=true}],["Amber",()=>gate=-1],["Mint",()=>gate=1],["Reset",reset],done)
  },stop(){race=false;g.visible=false},step(){
   const water=stream();
   if(!water){say("Start Free Drive with creek and weather on");return}
   if(water.depth[2]<=.01){g.visible=false;say("Waiting for water · Start the storm");return}
   if(!race){draw();return}
   age++;
   for(let i=0;i<2;i++){
    const pace=.037+.021*Math.tanh(water.flow[2])+.007*Math.sin(age/32+i*3+lap)+(i?1:-1)*gate*.012;
    distance[i]=Math.min(22,distance[i]+pace)
   }
   say("Amber "+Math.floor(distance[0])+" m   ·   Mint "+Math.floor(distance[1])+" m   /   22 m");
   if(Math.max(...distance)>=22){
    race=false;lap++;fx("knock-glass");
    say((distance[0]===distance[1]?"Tie":distance[0]>distance[1]?"Amber wins":"Mint wins")+" · Drop to race again")
   }
   draw()
  }})
 }
 // #47 Tower Crane. A training rail under T07, 3 m line, fixed 60 Hz.
 {
  const rig=new T.Group();scene.add(rig);rig.position.set(-224,0,-153);rig.visible=false;
  box(rig,0,0,4.15,7,.24,.19,0xffae22);
  for(const x of [-3.4,3.4])box(rig,x,0,2.04,.15,.15,4.08,0x34506a);
  const trolley=box(rig,0,0,4,.51,.39,.26,0x182738);
  const lines=[-.15,-.05,.05,.15].map(offset=>({offset,rope:box(rig,0,0,0,.018,.018,3,0x192435)}));
  const sheaves=[-.2,0,.2].map(()=>box(rig,0,-.2,4,.092,.025,.092,0xf8be42));
  const slings=[-.31,.31].map(d=>box(rig,1.5+d,0,.45,.045,.819,.81,0xf1d089));
  const meter=document.createElement("div");
  meter.style.cssText="font:600 12px/1.45 ui-monospace,monospace;background:#03151c;padding:5px;border-radius:4px";
  const cache=new Map<boolean,ReturnType<typeof dockProof>>();
  const hook=box(rig,0,0,0,.42,.42,.27,0xff7722);
  const nest=box(rig,1.5,0,.04,1.42,1,.08,0xffc841);
  const load=box(rig,1.5,0,.45,.87,.8,.8,0x1bb99a);
  let x=0,goal=0,angle=0,omega=0,v=0,up=0,locked=false;
  let worn=false,age=0;
  function testLine(){
   if(!cache.has(worn))cache.set(worn,dockProof(worn));
   const proof=cache.get(worn);
   meter.style.color=proof?.allow?"#94efc9":"#ffbf73";
   meter.textContent="500 kg · "+(worn?"Worn":"Fresh")+" · "+(proof?
    "Start pull ≤ "+Math.ceil(proof.pull[1])+" / "+limitKgf+" kgf":"Pull unknown");
   const toggle=row.querySelectorAll("button")[5];
   toggle.textContent=worn?"Fit new sheaves":"Try worn";
   toggle.disabled=locked;
   for(const s of sheaves)s.material.color.setHex(worn?0xc35b36:0xf8be42);
  }
  function reset(){
   worn=false;age=0;
   x=goal=-1.5;angle=omega=v=up=0;locked=false;testLine();
   nest.material.color.setHex(0xffc841);say("Move 0.5 m at a time · Settle over the crate")
  }
  function nudge(d:number){if(!locked)goal=Math.max(-3,Math.min(3,goal+d))}
  function ready(){return goal===1.5&&Math.abs(x-goal)<.01&&Math.abs(omega)<.025&&Math.abs(v)<.02&&Math.abs(angle)<.01}
  function lift(){
   if(locked)return;
   if(!ready()){say("Line up over gold and wait for green");return}
   if(!cache.get(worn)?.allow){say("Lift held · Check the line");return}
   locked=true;x=goal;v=angle=omega=0;testLine();fx("reach-lock");say("Magnet locked · Lifting")
  }
  stops.push({x:-224,y:153,reach:16,name:"Pendulum dock",start(){
   title.textContent="47   /   TOWER CRANE     ·     T07";rig.visible=true;panel.insertBefore(meter,message);
   buttons(["←",()=>nudge(-.5)],["→",()=>nudge(.5)],["Lift",lift],["Reset",reset],done,
    ["Try worn",()=>{if(!locked){worn=!worn;testLine()}}]);reset()
  },stop(){rig.visible=false},step(){
   const acc=Math.max(-3,Math.min(3,9*(goal-x)-6*v));
   v+=acc/60;x+=v/60;
   if(locked&&age<200){
    // One second ramps at 0.836 m/s², bounded by the starting pull test's 0.1 g.
    const t=++age/60,end=200/60;
    up=1.95*(t<1?t*t/2:t>end-1?end-1-(end-t)**2/2:t-.5)/(end-1);
    if(age===200)up=1.95;
    if(age%6===0)say("Hoisting · "+(up*drumTurns/1.95).toFixed(1)+" turns · "+up.toFixed(2)+" m");
   }
   const length=3-up;
   omega+=((-9.81*Math.sin(angle)-acc*Math.cos(angle))/length-1.18*omega)/60;
   angle+=omega/60;
   const dx=length*Math.sin(angle),dy=length*Math.cos(angle);
   trolley.position.x=x;
   sheaves.forEach((s,i)=>s.position.x=x+(i-1)*.2);
   for(const {offset,rope} of lines){
    rope.position.set(x+offset+dx/2,4-dy/2,0);rope.rotation.z=angle;rope.scale.y=length/3;
   }
   for(const band of slings)band.position.y=.45+up;
   hook.position.set(x+dx,4-dy,0);load.position.set(locked?x+dx:1.5,.45+up,0);
   nest.material.color.setHex(ready()?0x4fff9f:0xffc841);
   if(!locked)say(ready()?(cache.get(worn)?.allow?"Settled · Lift now":worn?"Lift held · Fit new sheaves":"Lift held · Check unavailable"):"Hook "+(hook.position.x-1.5).toFixed(2)+" m from gold · Use arrows");
   if(up>=1.95)say("Cargo up · 1.95 m · "+drumTurns.toFixed(1)+" turns")
  }})
 }
 // #67 The Strike. Set a count on a quay repeater and answer from the ferry.
 {
  const g=new T.Group();scene.add(g);g.visible=false;
  const bulbs=Array.from({length:4},(_,i)=>box(g,497+i*2,-550,1,.88,.85,.75,0x214052));
  let timer=0,count=0,sent=0;
  function reset(){
   count=sent=timer=0;for(const b of bulbs)b.material.color.setHex(0x214052);
   say("Tap 1–4 calls · Ring back to hear the ferry")
  }
  function add(){
   if(timer)return;
   if(count===4)reset();
   bulbs[count++].material.color.setHex(0xffb940);fx("knock-steel");say(count+" calls · Ring back")
  }
  function answer(){
   if(!timer&&count){timer=count*90;sent=0;say("Listening for the ferry")}
  }
  stops.push({x:500,y:-549,reach:23,name:"Ferry horn",start(){
   title.textContent="67   /   THE STRIKE     ·     KLITSA";g.visible=true;reset();
   buttons(["Tap",add],["Ring back",answer],["Reset",reset],done)
  },stop(){g.visible=false},step(){
   if(!timer)return;
   if(timer%90===0){bulbs[sent++].material.color.setHex(0x4fffd8);fx("ferry-horn");say("Reply "+sent+" / "+count)}
   if(!--timer){say("Answered "+sent+" · Tap to start again");count=4}
  }})
 }
 // STATIONS
 return {step(p:Point,enabled:boolean){
   const near=enabled?stops.find(o=>Math.hypot(o.x-p.x,o.y-p.y)<o.reach):undefined;
   if(current!==near){close();current=near;panel.hidden=!near;close()}
   if(live)current?.step(++t)
 }};
}
