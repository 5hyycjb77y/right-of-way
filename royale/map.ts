import {R,final} from "./rules";
import {type Match,position,rank,type Crew} from "./match";
import {nodes,roads,radius,center,posts,path,kiosk,depots,eta,refuge,inward,tree} from "./roads";
import site from "../works/works-map.v3.json";
import {paintRollingToybox2D} from "../toybox/rolling-visual";
export const colors=["#ffb951","#8ad9ff","#ff8394","#81ebc0","#c5a6ff","#f9e480","#6fc9ce","#fcb8e4"];
const ink="#091621",paper="#f6f3e8",muted="#a4bbc5",mint="#6aebc0",gold="#ffb44f",red="#ff8d78";
export const clock=(s:number)=>Math.floor(Math.max(s,0)/60)+":"+String(Math.max(0,Math.ceil(s))%60).padStart(2,"0");
export const keys=["12345","QWERT","ASDFG","ZXCHB"];
export const crewName=(c:Crew)=>String(c.i+1).padStart(2,"0")+"  "+R.roles[c.rig];
export function mapView(canvas:HTMLCanvasElement){
 const g=canvas.getContext("2d")!;
 const rect=(x:number,y:number,w:number,h:number,color:string,r=0)=>{
  g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
 };
 function label(x:number,y:number,s:string,size=14,color=paper,width=1400,style="mono",align:CanvasTextAlign="left"){
  g.textAlign=align;g.fillStyle=color;
  g.font=style==="mono"?"bold "+size+"px Menlo,monospace":(style==="title"?"italic 900 ":"700 ")+size+"px Helvetica,Arial";
  g.fillText(s,x,y,width);
 }
 function line(x:number,y:number,X:number,Y:number,w:number,color:string,dash:number[]=[]){
  g.lineWidth=w;g.strokeStyle=color;g.setLineDash(dash);g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();g.setLineDash([]);
 }
 function dot(x:number,y:number,r:number,color:string){g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
 function chip(x:number,y:number,text:string,fg:string,bg=ink){
  const w=text.length*8.6+24;rect(x-w/2,y-16,w,28,bg,5);label(x,y+3,text,14,fg,w-12,"mono","center");
 }
 return function paint(m:Match,focus:number,frac:number,paused:boolean,rate:number){
  const time=m.t+frac,who=m.crews[focus],k=m.wave,last=k===final,[ann,cut,next]=R.phases[k],inside=m.limit;
  const limit=m.active===final?R.horn:cut,remain=Math.max(0,limit-m.t);
  rect(0,0,1440,900,ink);
  for(let i=0;i<3;i++)line(40+i*11,40,50+i*11,19,6,gold);
  label(90,36,"THE WORKS   /   DISPATCH    05",14,gold);
  label(34,91,"LAST CREW ROLLING",49,paper,548,"title");
  label(662,37,"WAVE   "+(k+1)+" / 5",15,mint);
  for(let j=0;j<5;j++)rect(662+46*j,55,39,10,j<=k?mint:"#314858",3);
  label(662,92,m.live.length+" CREWS IN",15);
  label(928,37,m.active===final?"TICKET HORN":"NEXT EDGE   "+next+" m",15,gold);
  label(925,88,clock(remain),46,remain<=10?red:paper,210,"bold");
  label(1180,37,"SHIFT CLOCK",15,muted);
  label(1178,88,clock(m.t)+" / 5:30",33,paper,226,"bold");
  rect(32,118,958,481,"#142936",12);
  g.save();g.beginPath();g.roundRect(32,118,958,481,12);g.clip();
  const anchor=position(who,time),scale=[1.83,2.08,2.28,3.38,6.0][k]+(last?Math.min(1,Math.max(0,(time-ann-15)/30))*5.3:0);
  const cx=(k<3?0:-28),cy=k<3?-69:-68;
  const offX=Math.max(-365,Math.min(365,(anchor.x-cx)*scale)),offY=Math.max(-128,Math.min(128,(anchor.y-cy)*scale));
  const X=(x:number)=>511+(x-cx)*scale-((anchor.x-cx)*scale-offX);
  const Y=(y:number)=>363-(y-cy)*scale+((anchor.y-cy)*scale-offY);
  const px=(n:number)=>X(nodes[n].x),py=(n:number)=>Y(nodes[n].y);
  const drawEdge=(a:number,b:number,w:number,col:string,dash:number[]=[])=>line(px(a),py(a),px(b),py(b),w,col,dash);
  for(let j=-450;j<450;j+=10){
   line(X(j),118,X(j),599,1,j%50===0?"#284250":"#1a3442");
   line(32,Y(j),990,Y(j),1,j%50===0?"#284250":"#1a3442");
  }
  for(const d of site.districts){
   const {x,y}=d.boundsM;
   rect(X(x[0]),Y(y[1]),(x[1]-x[0])*scale,(y[1]-y[0])*scale,"#223c49",4);
   label(X((x[0]+x[1])/2),Y((y[0]+y[1])/2),d.name,12,"#7996a3",160,"mono","center");
  }
  const rw=last?30:14;
  g.lineCap="round";
  for(const {a,b} of roads)drawEdge(a,b,rw+6,"#0b1a23");
  for(const {a,b} of roads){
   const outside=Math.min(radius[a],radius[b])>inside;
   const cured=m.cured(a,b);
   drawEdge(a,b,rw,cured?"#53616b":outside?"#a86345":"#597584");
   if(outside&&!cured){
    const fill=Math.min(1,(time-R.phases[m.active][1])/R.cure);
    line(px(a),py(a),px(a)+(px(b)-px(a))*fill,py(a)+(py(b)-py(a))*fill,rw,"#a3a395");
   }
   if(cured)drawEdge(a,b,rw-2,"#35434c",[2,7]);
   else if(!outside)drawEdge(a,b,1.5,"#b0c4ca",[5,7]);
  }
  // Clip the mint forecast at the fractional edge, including the fractional approach to Boundary.
  for(const l of roads){
   let {a,b}=l;if(radius[a]>radius[b])[a,b]=[b,a];
   if(radius[a]>next)continue;
   const f=Math.min(1,(next-radius[a])/l.len),x=px(a)+(px(b)-px(a))*f,y=py(a)+(py(b)-py(a))*f;
   line(px(a),py(a),x,y,rw-3,"#338977");
   line(px(a),py(a),x,y,2,mint,[6,7]);
   if(f<1){
    const vertical=px(a)===px(b),u=vertical?18:0,v=vertical?0:18;
    line(x-u,y-v,x+u,y+v,5,mint);
    if(last)label(x,y+54,"EDGE",13,mint,58,"mono","center");
   }
  }
  const a=who.trip?.b??who.at,p=who.offers[who.pick],safe=refuge(a,k),goal=who.renew?kiosk:who.detour?who.depot:who.escape?inward:who.pick===4?safe:p?.id;
  if(goal!=null&&!who.ko&&(!who.done||who.escape)){
   const route=path(a,goal);
   for(let i=1;i<route.length;i++)drawEdge(route[i-1],route[i],5,colors[focus]);
  }
  if(!last){
   if(m.t<R.depotUntil)depots.forEach((id,i)=>{
    rect(px(id)-9,py(id)-9,18,18,gold,2);label(px(id),py(id)+5,m.stock[i]<0?"+":"D",15,ink,18,"mono","center");
   });
   who.offers.forEach((o,i)=>{
    const x=px(o.id),y=py(o.id),col=who.pick===i?gold:muted;
    line(x,y,x,y-36,2,col);rect(x-13,y-53,26,24,col,3);label(x,y-35,"ABC"[i],15,ink,22,"mono","center");
   });
   if(p&&!who.done)chip(Math.max(112,Math.min(910,px(p.id))),Math.max(196,py(p.id)-88),"SCAN "+clock(m.deadline-m.t),gold);
  }else{
   const bx=px(posts[2].id),ex=px(inward),y=py(inward),back=eta(posts[2].id,inward,who.rig,who.skill,0);
   for(const [i,o] of posts.entries()){
    const x=px(o.id),dx=i===1?-53:i===2?66:0,h=i===1?114:81,col=i===2?gold:mint;
    line(x,y-21,x+dx,y-h+16,2,col);
    chip(x+dx,y-h,o.name.toUpperCase()+" +"+o.points,col);
    label(x+dx,y-h-24,m.t<o.open?"OPENS "+clock(o.open-m.t):"SCAN "+o.hold+"s",13,paper,148,"mono","center");
   }
   line(bx,y+89,ex,y+89,4,gold);line(ex,y+89,ex+11,y+81,4,gold);line(ex,y+89,ex+11,y+97,4,gold);
   chip((bx+ex)/2,y+135,"RETURN TO EAST  "+back.toFixed(1)+"s",gold);
   line(ex,y+16,ex-70,y+52,2,mint);chip(ex-136,y+54,"KIOSK  +"+R.recovery+"s",mint);
  }
  g.lineCap="butt";
  if(m.toybox)paintRollingToybox2D(g,m,X,Y);
  const spots:{x:number,y:number}[]=[];
  for(const c of m.live.slice().sort((a,b)=>Number(b===who)-Number(a===who))){
   const pos=position(c,time),x=X(pos.x),y=Y(pos.y);
   let dy=0;
   while(spots.some(l=>Math.abs(l.x-x)<30&&Math.abs(l.y-y-dy)<30))dy=dy<=0?32-dy:-dy;
   spots.push({x,y:y+dy});
   if(dy)line(x,y,x,y+dy,1,colors[c.i]);
   if(c===who)dot(x,y+dy,21,paper);
   dot(x,y+dy,17,c.out?red:ink);dot(x,y+dy,13,colors[c.i]);
   label(x,y+dy+6,String(c.i+1),17,ink,20,"bold","center");
  }
  rect(48,136,330,32,ink,4);label(62,158,(m.seats.includes(focus)?"DISPATCH":"OBSERVER")+"    /    "+crewName(who).toUpperCase(),15,colors[focus]);
  label(962,158,"N ↑",15,muted,50,"mono","right");
  const wet=m.active>=0?Math.max(0,R.phases[m.active][1]+R.cure-m.t):0;
  rect(48,550,925,34,ink,5);
  label(63,572,m.active===final?"━━  SAFE ROAD":"━━  NEXT SAFE ROAD",14,mint);
  label(276,572,m.active<0?"D  SPARE    +  KIOSK":wet?"▧  CURING IN "+wet+"s":"▧  CURED ROAD",14,gold);
  label(958,572,"SAFE ROUTE   /   GAME RULE   /   EMPTY LANES",13,muted,385,"mono","right");
  g.restore();
  rect(1008,118,400,481,"#122734",12);
  label(1028,150,"CREW",14,muted);label(1195,150,"STATUS",14,muted);label(1386,150,"PTS",14,muted,50,"mono","right");
  const rows=m.crews.slice().sort((a,b)=>Number(!!a.ko)-Number(!!b.ko)||rank(a,b));
  rows.forEach((c,i)=>{
   const y=189+51*i,col=c.ko?muted:colors[c.i];
   if(c===who)rect(1018,y-23,380,46,"#263f50",6);
   label(1028,y,crewName(c),18,col,161,"bold");
   label(1028,y+16,(m.seats.includes(c.i)?"P"+(m.seats.indexOf(c.i)+1)+"  ":"")+R.skills[c.skill].toUpperCase(),11,muted);
   const d=c.offers[c.pick],status=c.ko?"OUT · "+c.ko:c.job?c.job.kind+" "+Math.ceil(c.job.end-m.t)+"s":c.out?"OUTSIDE "+Math.max(0,m.grace(c)-c.out)+"s":c.done?"Banked":c.renew?"Kiosk":c.detour?"Depot":c.queued?"Waiting":last?d?.name??"Refuge":d?"Ticket "+"ABC"[c.pick]:"Refuge";
   label(1195,y,status.toUpperCase(),14,c.ko||c.out?red:paper,139);
   const from=c.trip?.b??c.at,near=refuge(from,k),start=Math.ceil(c.trip?.end??m.t);
   const hint=eta(from,near,c.rig,c.skill,start)-m.t;
   label(1195,y+16,c.ko?"GAME RULE":c.voucher?"+9s READY":c.extra?"RENEWED":hint>0?"SAFE "+hint.toFixed(1)+"s":"INSIDE NEXT",11,mint,135);
   label(1386,y+6,String(c.score),25,c.ko?muted:paper,50,"bold","right");
  });
  const news=m.log.slice().reverse().find(e=>m.t-e.t<7&&["knockout","redeemed","receipt","first","renewal"].includes(e.action));
  const message=m.finished?(m.winner<0?"DRAW":"WINNER   /   "+crewName(m.crews[m.winner]).toUpperCase()):news?
   crewName(m.crews[news.i])+"   /   "+(news.action==="knockout"?news.detail+" knockout · game rule":news.action==="redeemed"?"Kiosk renewal used · +9s":news.action==="renewal"?"Kiosk renewal earned":news.detail+" "+news.action+"  +"+news.points+"  ·  "+news.t.toFixed(2)+"s"):
   last?"Boundary pays 5. Return to East before grace runs out.":"Choose a flag or take refuge. Dispatch drives the route.";
  label(36,641,message,22,news?.action==="knockout"?red:paper,880,"bold");
  label(1405,641,paused?"PAUSED   /   PLAN TOGETHER":m.finished?"FINAL   /   GAME RULE":rate+"×    /    GAME RULE",15,gold,420,"mono","right");
  return {who,last,goal,safe};
 };
}
