import * as T from "three";
import type {Unit} from "../machines/free";
import type {walkMode} from "./walk";
import {makeActor} from "../family/actor";

type Peer={x:number;y:number;z:number;h:number;v:number;active:boolean};
type Reply={peer:Peer|null;ready:boolean;parked:boolean;command:string;done:boolean};

// Standalone localhost practice. Each browser owns one role and paints the
// latest pose of the other. No online frames, save data or room codes.
export async function together(seat:string,scene:T.Scene,root:HTMLElement,truck:()=>Unit,
 walk:Awaited<ReturnType<typeof walkMode>>,available:()=>boolean){
 const guide=seat==="guide",id=crypto.randomUUID();
 const figure=guide?null:await makeActor(0);
 if(figure){scene.add(figure.figure);figure.figure.visible=false}
 if(guide&&!walk.load({who:0,foot:[62,14,0,Math.PI,Math.PI]}))throw Error("Guide spawn occupied");
 const card=document.createElement("div");
 card.id="pairTask";
 card.style.cssText="position:absolute;top:12px;left:50%;transform:translateX(-50%);padding:12px 16px;background:#0b1c2df5;border-top:4px solid #ffd164;border-radius:8px;z-index:12;color:white;width:min(298px,78vw);font:600 14px/1.4 system-ui;pointer-events:auto";
 card.innerHTML='<strong style="font:800 12px system-ui;letter-spacing:2px;color:#ffd164">NORTH ROAD　 /　'+seat.toUpperCase()+'</strong><div role="status">Connecting to the other seat…</div>';
 root.append(card);
 const status=card.querySelector("div")!;
 const ring=new T.Mesh(new T.RingGeometry(1.12,1.3,48),new T.MeshBasicMaterial({color:0xffc046,side:T.DoubleSide}));
 ring.rotation.x=-Math.PI/2;ring.position.set(55,.14,-14);scene.add(ring);
 // The white box spans the rear-axle target. Keep the guide on the shoulder.
 const white=new T.MeshBasicMaterial({color:0xfff0be}),bar=new T.BoxGeometry();
 for(const s of [-1,1])for(const cross of [true,false]){
  const line=new T.Mesh(bar,white);scene.add(line);
  line.scale.set(cross?.09:2.8,.023,cross?3.6:.09);
  line.position.set(58+(cross?s*1.4:0),.13,-10+(cross?0:s*1.8));
 }
 let signal="hold",go=false,sending=false,last=0,done=false;
 const buttons=guide?["go","stop"].map((command,i)=>{
  const b=document.createElement("button");b.textContent=i?"Stop":"Come ahead";
  b.style.cssText="position:static;min-height:44px;width:47%;margin:7px 3px 0 0;color:#071725;background:"+(i?"#ff9b70":"#80e9bc");
  b.disabled=true;b.onclick=()=>{signal=command;if(command==="go")walk.facePoint(63,10);void send()};card.append(b);return b
 }):[];
 let previous:Peer|null=null;
 async function send(){
  if(sending||done)return;
  sending=true;
  try{
   const unit=truck(),{pose,v}=unit.c,p=walk.draw(false);
   const local=guide?{x:p.x,y:p.y,z:p.z,h:p.facing,v:p.speed}:{x:pose.x/1000,y:pose.y/1000,z:0,h:pose.h*Math.PI/180,v:v/1000};
   const active=available()&&walk.active===guide;
   const d=Math.hypot(local.x-55,local.y-14);
   if(guide&&(d>1.3||!active))signal="hold";
   const res=await fetch("/pair",{method:"POST",body:JSON.stringify({...local,seat,id,active,signal}),signal:AbortSignal.timeout(3000)});
   if(!res.ok)throw Error(res.status===409?"Seat taken":"Room unavailable");
   const {peer,command,ready,parked,done:finished}=await res.json() as Reply;
   last=performance.now();done=finished;
   if(figure){
    figure.figure.visible=!!peer?.active;
    if(peer?.active){
     const point=figure.figure.position;point.set(peer.x,peer.z,-peer.y);figure.figure.rotation.y=peer.h+Math.PI/2;
     if(!previous?.active)figure.reset();
     figure.move(previous?.active?Math.hypot(peer.x-previous.x,peer.y-previous.y):0);
     figure.pose(()=>0);
    }
   }else if(peer?.active){
    Object.assign(pose,{x:peer.x*1000,y:peer.y*1000,h:peer.h*180/Math.PI});
    unit.c.v=peer.v*1000;
   }
   previous=peer;
   if(guide&&!ready)signal="hold";
   go=ready&&command==="go"&&!done;
   ring.material.color.setHex(go||done?0x3dd8ab:0xffc046);
   for(const b of buttons)b.disabled=!ready||done;
   const x=guide?peer?.x??73:local.x;
   const distance=x-58,delta=Math.abs(distance).toFixed(1)+" m "+(distance>=0?"ahead":"back");
   const msg=done?"Parked together. Both seats checked in.":!active?"Return to your role to resume.":!peer?.active?"Waiting for the "+(guide?"driver":"guide")+"…":
    !ready?guide?"Walk to the gold circle · "+d.toFixed(1)+" m":"Hold · Guide moving to the circle":
    guide?parked?"In the box! Signal Stop.":go?"Guiding · "+delta+" · Stop in the box":"On the shoulder · Signal Come ahead":
    go?"Come ahead · "+delta+" · Brake with S":command==="stop"?"Stop · Wait for clearance":"Hold · Waiting for the guide";
   if(status.textContent!==msg)status.textContent=msg;
   card.dataset.phase=done?"done":parked?"parked":go?"go":ready?"ready":"hold";
  }catch(err){go=false;signal="hold";status.textContent=String(err);card.dataset.phase="offline"}
  finally{sending=false}
 }
 void send();
 const timer=setInterval(send,125);
 window.addEventListener("pagehide",()=>clearInterval(timer),{once:true});
 return {throttle(input:number){
  const v=truck().c.v;
  if(guide||!go||performance.now()-last>4000)return 0;
  return Math.abs(v)>2400&&input*v>0?0:input;
 }};
}
