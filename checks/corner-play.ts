import {cornerSessions} from "../physics/corner-lab";
import {routeAdapter} from "./corner-route";
import inputs from "./corner-lab-inputs.json";

const el=(id:string)=>document.getElementById(id)!;
const canvas=document.querySelector("canvas")!,ctx=canvas.getContext("2d")!;
const choice=el("choice") as HTMLSelectElement;
type Name=keyof typeof inputs.runs;
const descriptions:Record<Name,string>={
 early:"Early · turn at tick 42",late:"Late · turn at tick 64",wide:"Wide · 85% steering",
 lift:"Lift · zero throttle 275–305",brake:"Brake · zero throttle 314–348",
 recovery:"Recovery · miss and return",blocked:"Blocked · road closure",parked:"Parked · steering only"
};
for(const name of Object.keys(descriptions) as Name[])choice.add(new Option(descriptions[name],name));
const strength=el("strength") as HTMLInputElement;
strength.oninput=()=>{el("percent").textContent=strength.value+"%"};
const start=cornerSessions(inputs);
const sessionFor=(name:Name)=>start(inputs.runs[name]);
let session=sessionFor("early"),route=routeAdapter();
type Row=ReturnType<typeof session.advance>;
let rows:Row[]=[],human=false,running=false,rate=1,previous=0,credit=0;
const keys=new Set<string>();
const ghosts:{color:string;rows:Row[]}[]=[];
const lime="#d3fc61",blue="#74daff";
const metres=(n:number)=>n/1000;
const rad=Math.PI/180;

function box(x:number,y:number,w:number,h:number,color:string){
 ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
}
function label(text:string,x:number,y:number,color:string,size=0.78){
 ctx.fillStyle=color;ctx.font="bold "+size+"px monospace";ctx.textAlign="center";ctx.fillText(text,x,y);
}
function line(points:number[][],color:string,width:number,dash:number[]=[]){
 ctx.beginPath();
 for(const [x,y] of points)ctx.lineTo(x,y);
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
// Coordinates in metres, north up. Draw each truck around the axle used by Moves.
function truck(c:typeof session.driver,color:string){
 ctx.save();ctx.translate(metres(c.pose.x),-metres(c.pose.y));ctx.rotate(-c.pose.h*rad);
 box(-2,-1,8.65,2.66,"#10171999");
 box(-2.2,-1.2,8.54,2.4,"#131d21");
 box(-2.12,-1.12,6.27,2.24,color);
 box(-1.97,-.96,5.98,1.92,"#38454b");
 for(let i=0;i<12;i++)box(-1.9+i*.49,-.94,.07,1.88,"#56646a");
 box(-.42,-.87,2.76,1.74,"#92724c");box(-.33,-.78,2.58,1.56,"#d8b781");
 for(const x of [.06,1.74])box(x,-.96,.13,1.92,"#573f2e");
 box(4.28,-1.08,2,2.16,color);box(5.48,-.96,.53,1.92,"#122b37");
 box(5.55,-.88,.09,1.76,"#94c9da");box(4.5,-.75,.78,1.5,"#ffffff46");
 for(const side of [-1,1]){
  box(-2.24,side*.84-.15,.13,.3,"#ff624d");box(6.2,side*.8-.2,.16,.4,"#fff3b8");
  box(5.26,side*1.26-.1,.26,.2,"#171d1e");
  for(const axle of [0,c.def.wheelbase/1000]){
   ctx.save();ctx.translate(axle,side*1.04);if(axle)ctx.rotate(-c.steer*rad);
   box(-.53,-.21,1.06,.42,"#090f11");box(-.41,-.05,.82,.1,axle?"#fff":"#687477");ctx.restore();
  }
 }
 ctx.restore();
}
function paint(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2);
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 }
 const k=Math.min(w/36,h/47);
 const x=metres(session.driver.pose.x),y=metres(session.driver.pose.y);
 const follow=Math.max(0,y-31)+Math.min(0,y+1),west=Math.max(0,-19-x);
 ctx.setTransform(dpr*k,0,0,dpr*k,dpr*(w/2+(6.4+west)*k),dpr*(h/2+(16+follow)*k));
 box(-90,-120,180,200,"#293b37");
 for(let i=-80;i<80;i+=3){
  box(i,-100,.045,180,"#344843");box(-90,i,180,.045,"#344843");
 }
 box(-70,-4.6,79,10.6,"#444f54");box(-7.4,-100,16.4,106,"#444f54");
 for(let i=-65;i<60;i+=2){
  box(i,6,.97,.32,"#8e9a94");
  if(i<-8)box(i,-4.85,1,.25,"#98a39b");
  if(i<5)box(9,i,.4,1,"#a4aba0");
 }
 for(let i=-40;i<0;i+=1.5){
  const col=i%3===-1?"#f6d896":"#182327";
  if(i<-7.4)box(i,-5.05,1.5,.45,col);
  if(i<-4.6)box(-7.85,i,.45,1.5,col);
 }
 // Painted shoulders, tire tracks and the inside retaining wall.
 line([[-55,-4],[-6.8,-4],[-6.8,-70]],"#c6cfbd",.1);
 line([[-50,5.4],[8.4,5.4],[8.4,-70]],"#c6cfbd",.1);
 for(const x of [-4,-2,1,3,6])box(x,-65,.25,53,"#232d321c");
 for(let i=0;i<15;i++)line([[8.4,-i*3],[6.8,-i*3-1.6]],"#bac7b539",.14);
 for(let i=-36;i<-9;i+=4)box(i,3.45,2,.13,"#bac7b57f");
 for(const [x,y] of [[-14,-22],[-15,-27],[-20,-25],[15,-9],[14,-28],[-24,-9],[-28,-10],[19,-24]]){
  for(let i=0;i<3;i++){
   ctx.beginPath();ctx.arc(x-i*.4,y-i*.5,2.3-i*.43,0,2*Math.PI);
   ctx.fillStyle=["#172d2b","#38584a","#49705a"][i];ctx.fill();
  }
 }
 for(const o of session.obstacles)if(o.kind==="box"&&o.id==="closure"){
  box(o.x[0]/1000,-4,.3,8,"#ff8057");
  for(let i=-4;i<4;i++)box(-8,i,.3,.45,"#fff");
 }
 const {gate,exit}=session.report();
 for(const [g,name,hit] of [[inputs.inner,"INNER",gate],[inputs.exit,"EXIT",exit]] as const){
  const y=-metres(g.y),x=metres(g.left),end=metres(g.right),color=hit===null?"#edf2dc":lime;
  line([[x,y],[end,y]],color,.16,[.48,.26]);
  for(const edge of [x,end]){box(edge-.2,y-.45,.4,.9,"#151c21");box(edge-.15,y-.37,.3,.74,color)}
  box(-14.5,y-1,5.8,2,"#142324");label(hit===null?name:"✓ "+name,-11.6,y+.31,color,1);
 }
 if((el("compare") as HTMLInputElement).checked)for(const g of ghosts)
  line(g.rows.map(r=>[metres(r.rearX),-metres(r.rearY)]),g.color,.16,[.55,.36]);
 line(rows.map(r=>[metres(r.rearX),-metres(r.rearY)]),"#ffb448",.23);
 truck(session.rival,blue);truck(session.driver,"#ffa739");
}
function render(){
 const last=rows.at(-1),{gate,exit,closest}=session.report(),d=session.driver;
 el("clock").textContent=last?"TICK "+last.tick:"READY";
 el("speed").textContent=metres(d.v).toFixed(1);
 el("angle").textContent=Math.abs(d.steer).toFixed(1)+"°"+(d.steer>0?" L":d.steer<0?" R":"");
 el("gap").textContent=last?metres(closest.mm).toFixed(3):"—";
 el("gate").textContent=gate!==null?"Committed · "+gate:d.pose.y>=inputs.inner.y?"Missed":"Open";
 el("mini").textContent=el("angle").textContent+"  /  Gate "+el("gate").textContent;
 el("exit").textContent=exit!==null?"Tick "+exit+" · "+metres(rows[exit].v).toFixed(1)+" m/s":"—";
 el("status").textContent=last?last.verdict.toUpperCase()+"  /  Throttle "+Math.round(last.throttle*100)+"%":"Cross both lines with the rear axle.";
 if(human&&outside())el("status").textContent="Outside practice area · reset to retry";
 el("play").textContent=running?"Pause":finished()?"Run again":rows.length?"Resume":human?"Start driving":"Play tape";
 (el("step") as HTMLButtonElement).disabled=running||finished();
 paint();
}
function destination(plan:ReturnType<typeof route.read>){
 el("target").textContent="Dispatch "+plan.target;
 el("path").textContent=plan.nodes.slice(0,3).join(" → ")+(plan.nodes.length>3?" … "+plan.target:"")+"  /  "+(plan.nodes.length-1)+" roads";
}
function reset(){
 running=false;keys.clear();rows=[];credit=0;
 session=sessionFor(human?"early":choice.value as Name);
 route=routeAdapter();destination(route.read());
 el("drive").setAttribute("aria-pressed",String(human));el("tape").setAttribute("aria-pressed",String(!human));
 el("human").hidden=!human;choice.hidden=human;el("limit").hidden=!human;
 el("help").textContent=human?"Hold W for gas, A/D to steer, S to reverse. Release gas to slow. Space pauses. R resets.":
 ["lift","brake"].includes(choice.value)?"Both tapes release throttle. Lift lasts 31 ticks and Brake lasts 35 ticks. Neither uses a brake command.":
 "Follow the rear axle through the inner gate and the exit. Switch to Drive it for manual control.";
 render();
}
function outside(){
 const {x,y}=session.driver.pose;
 return x< -36000||x>12000||y< -12000||y>40000;
}
function finished(){return human?outside()||session.report().exit!==null||rows.length>=1800:rows.length>=inputs.ticks}
function tick(){
 const held=(key:string)=>Number(keys.has(key));
 rows.push(session.advance(human?{steer:(held("a")-held("d"))*strength.valueAsNumber/100,throttle:held("w")-held("s")}:undefined));
 if(finished())running=false;
}
function frame(now:number){
 if(running){
  credit+=Math.max(0,Math.min(150,now-previous))*inputs.hz*rate/1000;
  while(credit>=1&&running){tick();credit--}
  render();
 }
 previous=now;
 requestAnimationFrame(frame);
}
function toggle(){
 if(finished())reset();
 running=!running;previous=performance.now();render();
}
el("play").onclick=toggle;
el("step").onclick=()=>{if(!running&&!finished()){tick();render()}};
el("reset").onclick=reset;
el("rate").onclick=()=>{rate=rate===1?.5:rate===.5?.25:1;el("rate").textContent=rate+"×"};
el("drive").onclick=()=>{human=true;reset()};
el("tape").onclick=()=>{human=false;reset()};
choice.onchange=reset;
el("compare").onchange=paint;
el("next").onclick=()=>destination(route.next());
function press(key:string){
 if(!human||finished())return;
 keys.add(key);if(!running)toggle();
}
const codes:Record<string,string>={ArrowUp:"w",ArrowDown:"s",ArrowLeft:"a",ArrowRight:"d"};
window.onkeydown=e=>{
 if(e.altKey||e.metaKey||e.ctrlKey||e.target instanceof HTMLSelectElement)return;
 const key=codes[e.key]??e.key.toLowerCase();
 if(["w","a","s","d"," ","r"].includes(key)){
  e.preventDefault();if(e.repeat)return;
  if(key===" ")toggle();else if(key==="r")reset();else press(key);
 }
};
window.onkeyup=e=>keys.delete(codes[e.key]??e.key.toLowerCase());
document.querySelectorAll<HTMLButtonElement>("[data-key]").forEach(b=>{
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);b.classList.add("down");press(b.dataset.key!)};
 b.onlostpointercapture=()=>{keys.delete(b.dataset.key!);b.classList.remove("down")};
});
window.onblur=()=>{keys.clear();running=false;render()};
new ResizeObserver(paint).observe(canvas);
reset();requestAnimationFrame(frame);
// Compare the same full-length runs, including any closest pass after the exit.
function compare(name:"early"|"wide",color:string){
 const run=sessionFor(name);
 const samples=Array.from({length:inputs.ticks},()=>run.advance());
 const {exit,closest}=run.report();
 if(exit===null)throw Error(name+" missed the exit");
 ghosts.push({color,rows:samples.slice(0,exit+1)});
 const tr=document.createElement("tr");
 for(const text of [name==="early"?"Early":"Wide",String(exit),metres(closest.mm).toFixed(3)+" m",metres(samples[exit].v).toFixed(1)]){
  tr.insertCell().textContent=text;
 }
 el("lines").append(tr);
 return {exit,gap:metres(closest.mm)};
}
const early=compare("early",lime),wide=compare("wide",blue);
const delta=wide.exit-early.exit;
el("difference").textContent="Early saves "+delta+" ticks ("+(delta/inputs.hz).toFixed(2)+
 " s). Wide leaves "+(wide.gap-early.gap).toFixed(2)+" m more room at closest approach. Gaps sampled at 60 Hz.";
paint();
