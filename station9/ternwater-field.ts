import * as T from "three";
import {atBay,atPanel,bay,cabinet,type Crew,type Well} from "./ternwater";

// Dispatch is a waypoint, never a second driver or an independent storm clock.
export function fieldGuide(root:HTMLElement,scene:T.Scene,well:Well,crew:()=>Crew,open:()=>void,flush:()=>void,face?:(x:number,y:number)=>void){
 const card=document.createElement("div");
 card.id="twGuide";card.hidden=true;
 card.innerHTML=`<style>
 #free #twGuide{position:absolute;z-index:12;left:50%;top:clamp(67px,12vh,116px);transform:translateX(-50%);display:flex;align-items:center;gap:10px;width:max-content;max-width:94%;background:#0c2830f5;color:#f2fcfa;border:1px solid #83c8c37d;border-radius:13px;box-shadow:0 4px 18px #00263148;font:14px/1.28 system-ui;text-align:left;padding:8px 12px;pointer-events:none}
 #free #twGuide[hidden],#free #twGuide [hidden],#free.paused #twGuide,#free.plantSurvey #twGuide,#free.ternOpen #twGuide{display:none!important}
 #twGuide .twArrow{width:36px;height:36px;flex:none;border-radius:50%;background:#14474c;display:grid;place-items:center;color:#8effdb}
 #twGuide svg{width:24px;height:24px}
 #twGuide small{display:block;font:750 10px/1.5 system-ui;letter-spacing:1.3px;color:#88e4d5;text-transform:uppercase}
 #free #twGuide button{position:static;min-height:44px;max-width:135px;display:block;transform:none;border:0;pointer-events:auto;touch-action:manipulation;background:#ffcb74;color:#122d33;border-radius:8px;font:750 14px/1.15 system-ui;padding:7px 12px;flex:none}
 #free #twGuide button:active{background:#98f6d7}
 @media(max-width:670px){#free #twGuide{font-size:12px;gap:7px;top:13%;padding:7px 9px}#twGuide small{font-size:9px}#free #twGuide button{font-size:13px;max-width:102px}}
 @media(max-width:670px) and (orientation:portrait){#free.walking #twGuide{top:max(165px,21vh)}}
 @media(max-height:520px){#free #twGuide{top:5px;padding:4px 8px;font-size:12px}}
 </style><div class="twArrow"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 1 22 22 12 17 2 22Z"/></svg></div>
 <div><small></small><b></b></div><button type="button"></button>`;
 root.append(card);
 const line=card.querySelector("b")!,label=card.querySelector("small")!,arrow=card.querySelector("svg")!,button=card.querySelector("button")!;
 const marker=new T.Group();scene.add(marker);marker.name="Ternwater / field dispatch";
 const gold=new T.MeshBasicMaterial({color:0xffc257}),mint=new T.MeshBasicMaterial({color:0x68ffe0});
 const ring=new T.Mesh(new T.RingGeometry(.85,1,48),mint);
 ring.rotation.x=-Math.PI/2;marker.add(ring);
 const pointer=new T.Mesh(new T.ConeGeometry(.45,.78,4),gold);
 pointer.rotation.z=Math.PI;marker.add(pointer);
 const led=new T.Mesh(new T.SphereGeometry(.078,12,8),new T.MeshBasicMaterial());
 led.position.set(cabinet.x-.14,1.12,-cabinet.y);scene.add(led);
 const format=new Intl.NumberFormat("en-CA",{maximumFractionDigits:0});
 let last="";
 function draw(){
  if(!well.field){card.hidden=true;marker.visible=false;led.material.color.setHex(0x324b4c);return}
  const r=well.run,c=crew(),p=c.foot,parked=atBay(c),here=atPanel(c);
  const done=!!r&&r.finished>=0,pressed=!!r&&r.pressed>=0;
  card.hidden=done&&(!p||!parked||Math.hypot(p.x-cabinet.x,p.y-cabinet.y)>5)||root.querySelector<HTMLDetailsElement>("#creek")!.open;
  marker.visible=!card.hidden&&!pressed&&!done;
  pointer.visible=!here;
  led.material.color.setHex(well.running?0x54ffb3:well.field&&!done?pressed?0xff5537:0xffb633:0x324b4c);
  if(card.hidden)return;
  const target=parked?cabinet:bay;
  const a=p??c,dx=target.x-a.x,dy=target.y-a.y;
  const distance=Math.ceil(Math.hypot(dx,dy));
  marker.position.set(parked?-55.8:bay.x,.07,-target.y);
  pointer.position.y=(parked?2.65:5.1)+.13*Math.sin(well.now/12);
  arrow.style.transform="rotate("+(a.heading-Math.atan2(dy,dx))+"rad)";
  let title="Ternwater  /  "+distance+" m",hint="",act="";
  if(pressed||done){
   title=(well.running?"S online":done?"Shift report":"Start refused")+"  /  "+format.format(r!.litres)+" L";
   hint=done?r!.litres?"Water held at plant":pressed&&well.row?.status[2]==="connected"?"Well drained · Return to truck":"Shift ended · Return to truck":
    well.running?"Spare running · Return to truck":well.row?.status[2]==="unknown"?"No supply cable":"Supply lost · S offline";
   if(c.driving)hint=well.running?"Spare running · Drive on":"Spare unavailable · Drive on";
   const d=well.reading();
   if(well.running&&d&&!c.driving)hint="Spare running · "+(d.net>0?"Rising":d.net<0?"Falling":"Holding")+" · "+d.out.toFixed(1)+" L/s";
   act=c.stopped?"Report":"";
  }else if(!parked){
   hint=!c.driving?"Return to the dump truck":Math.abs(dx)<3&&c.y>=21&&c.y<=35?"Stop in the amber bay":
    c.y<16&&c.x>bay.x+15?"West on North Road · Turn right at 01":
    c.y<16&&c.x<bay.x-15?"East on North Road · Turn left at 01":"Enter plant · Park in amber bay";
  }else if(!p)hint=c.driving?"Exit truck · Walk to 01":"Walk to screen house 01";
  else if(!here)hint="Walk to 01 · West wall";
  else if(!r){hint="Screen house 01";act="Check panel"}
  else if(well.now<r.trip){title="01  /  On watch";hint="Storm in "+Math.ceil((r.trip-well.now)/60)+" s"}
  else{
   title="01  /  "+format.format(r.litres)+" L";
   hint=(r.fault==="main"?"Main board":r.fault==="west"?"West feeder":"East feeder")+" tripped";
   act="Start spare pump";
  }
  const key=[title,hint,act,here].join("/");
  if(last!==key){
   last=key;label.textContent=title;line.textContent=hint;
   button.hidden=!act;button.textContent=act;
   arrow.parentElement!.hidden=!!act||here;
  }
 }
 button.onclick=()=>{
  const c=crew();
  if(!well.field||root.classList.contains("paused"))return;
  if(well.run&&(well.run.pressed>=0||well.run.finished>=0)){open();return}
  if(!atPanel(c))return;
  if(!well.run){
   if(well.attend(c))face?.(cabinet.x,cabinet.y);
  }else well.request(c);
  flush();draw();
 };
 return {draw,dispose(){
  card.remove();marker.removeFromParent();led.removeFromParent();
  for(const mesh of [ring,pointer,led]){mesh.geometry.dispose();mesh.material.dispose()}
 }};
}
