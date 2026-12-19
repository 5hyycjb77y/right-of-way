import type {Race,Runner} from "../prix/race";
import {storageKey} from "../access/settings";

// Everything here is downstream of the referee. Use race time for decay so
// pausing, switching drivers and seeking never create a second hit.
export function raceFeedback(scene:HTMLCanvasElement){
 const layer=document.createElement("canvas"),g=layer.getContext("2d")!;
 layer.setAttribute("aria-hidden","true");
 layer.style.cssText="position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2";
 scene.after(layer);
 const motion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 let reduced=false;
 try{reduced=!!JSON.parse(localStorage.getItem(storageKey)??"null")?.reduceMotion}catch{}
 let last=-1,who=-1,seen=0,hit=-100,rank=0,pass=-100,message="",speed=0,painted=false;
 function draw(race:Race,r:Runner,calm:boolean){
  const t=race.tick,quiet=calm||motion?.matches||reduced;
  const position=race.standings().indexOf(r)+1;
  if(who!==r.i||t<last||t-last>60){
   who=r.i;hit=pass=-100;seen=race.events.length;rank=position;speed=0;
  }
  for(;seen<race.events.length;seen++){
   const e=race.events[seen];
   if(e?.i!==r.i)continue;
   if(e.kind==="contact"||e.kind==="scatter"||e.kind==="tag"){
    if(e.tick-hit>18&&!quiet&&r.c.human)navigator.vibrate?.(28);
    hit=e.tick;
   }
  }
  if(position>rank)pass=-100;
  if(t>100&&rank>position&&!r.finish&&!r.pit&&r.speed>3000&&t-pass>75){
   pass=t;message=position===1?"IN THE LEAD":"UP TO P"+position;
  }
  const dt=Math.min(8,Math.max(0,t-last));last=t;rank=position;
  const target=quiet||r.finish?0:Math.min(1,Math.max(0,(r.speed-6500)/10500));
  speed=quiet?0:speed+(target-speed)*(1-Math.pow(.92,dt));
  const impact=quiet?0:Math.max(0,1-(t-hit)/21);
  const tutorial=t>84&&r.gate===0&&r.mm===0&&r.speed===0&&!r.pit&&r.c.human&&!r.service;
  const label=tutorial?(navigator.maxTouchPoints?"RELEASE TO DRIVE":"HOLD W TO DRIVE"):t-pass<59&&!r.finish?message:"";
  if(painted)g.clearRect(0,0,layer.width,layer.height);
  painted=!!(speed>.12||impact||label);
  if(painted){
   const w=Math.min(1440,scene.clientWidth),h=Math.round(w*scene.clientHeight/Math.max(1,scene.clientWidth));
   if(w!==layer.width||h!==layer.height){layer.width=w;layer.height=h}
   if(speed>.12){
    // Glints along the edges of the windscreen. Leave the road and HUD clear.
    g.strokeStyle="rgba(216,248,255,"+(.28*speed)+")";g.lineWidth=1.6;g.beginPath();
    for(const side of [-1,1])for(let i=0;i<12;i++){
     const u=(t*.029+i*.38197)%1,x=side*w*(.35+u*.23),y=h*(.07+(i*7%12)*.038)*(.75+u*.55);
     g.moveTo(w*.5+x,h*.36+y);g.lineTo(w*.5+x*(1+.12*speed),h*.36+y*(1+.12*speed));
    }
    g.stroke();
   }
   if(impact){
    g.lineWidth=1+impact*2;g.strokeStyle="rgba(255,192,87,"+impact+")";g.beginPath();
    for(let i=0;i<26;i++){
     const a=i*2.4,u=1-impact,dx=Math.cos(a)*w*(.12+.06*(i%4)),dy=Math.sin(a)*h*.21;
     const x=w*.5+Math.sign(dx)*Math.min(w*.13,h*.12)+dx*u,y=h*.67+dy*u+h*.12*u*u;
     g.moveTo(x,y);g.lineTo(x+dx*.09,y+dy*.09);
    }
    g.stroke();
   }
   if(label){
    const size=Math.round(Math.max(15,Math.min(22,w*.036)));
    g.font="italic 900 "+size+"px Helvetica,Arial";g.textAlign="center";
    const width=g.measureText(label).width+32,y=h*.68;
    g.fillStyle=tutorial?"#ffb65c":"#75edce";g.fillRect((w-width)/2,y,width,size+16);
    g.fillStyle="#081b29";g.fillText(label,w/2,y+size+5);
   }
  }
  return {pull:speed,kick:impact*impact*Math.sin((t-hit)*1.24)};
 }
 return {draw,clear(){g.clearRect(0,0,layer.width,layer.height)},dispose(){layer.remove()}};
}
