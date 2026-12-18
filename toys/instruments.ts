import type {Seat} from "./seat";
import type {Toy} from "./plant";
import {notes} from "./second";
export function organ(){
 let ctx:AudioContext|undefined,voice:OscillatorNode|undefined,quietUntil=0;
 const stop=()=>{voice?.stop();voice=undefined};
 return {wake(){if(window.AudioContext){ctx??=new AudioContext();void ctx.resume()}},
  stop,alarm(){stop();quietUntil=performance.now()+2600},
  play(i:number){
   if(!ctx||ctx.state!=="running"||performance.now()<quietUntil)return;
   stop();const t=ctx.currentTime,g=ctx.createGain();voice=ctx.createOscillator();
   voice.frequency.value=[261.63,293.66,329.63,392,440,523.25][i];voice.type="sine";
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.026,t+.015);
   g.gain.exponentialRampToValueAtTime(.0001,t+.27);
   voice.connect(g).connect(ctx.destination);voice.start();voice.stop(t+.29);
  },close(){void ctx?.close()}};
}
export function instrument(g:CanvasRenderingContext2D,b:Seat,id:Toy){
 const f=b.world.frame?.panel,p=f?.id===id?f:undefined,v=p?.value??0;
 const gold="#ffbd50",mint="#8df1d5",white="#f9f4df",slate="#456073";
 g.save();g.translate(36,133);
 const box=(x:number,y:number,w:number,h:number,c:string)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
 function text(x:number,y:number,t:string,c=white,size=17){g.fillStyle=c;g.font="bold "+size+"px Menlo,monospace";g.fillText(t,x,y,340)}
 function disc(x:number,y:number,r:number,c:string){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
 box(0,0,385,265,"#081d2bed");box(0,0,6,265,gold);
 text(22,34,({T07:"CRANE SPUR   /   D15",T08:"BAY   /   EXTERIOR ONLY",T09:"SPAN STUDY   /   SLEW HELD",T10:"GROUND CRADLE   /   FALLBACK",T11:"M212   /   EXAMPLE FIXTURE",T12:"CAM ORGAN   /   AMBIENT"} as Record<string,string>)[id],gold);
 if(id==="T07"){
  const angle=Math.abs(v)*Math.PI/180;
  g.strokeStyle=slate;g.lineWidth=6;g.beginPath();g.arc(84,72,128,0,65*Math.PI/180);g.stroke();
  const x=84+128*Math.cos(angle),y=72+128*Math.sin(angle);
  g.strokeStyle=gold;g.beginPath();g.moveTo(84,72);g.lineTo(x,y);g.stroke();disc(84,72,10,white);disc(x,y,11,mint);
  text(249,98,Math.abs(v)+"°",white,30);text(245,132,"6 m/s",mint);
  text(22,234,b.spotter?"R  Confirm rear clear":p?.receipt?"LANDED   /   SPUR OPEN":p?"GATES DOWN   /   WEST OPEN":"STAND CLEAR   /   WEST OPEN",mint);
 }else if(id==="T11"){
  g.lineWidth=16;g.strokeStyle=slate;g.beginPath();g.arc(188,168,92,Math.PI,2*Math.PI);g.stroke();
  g.strokeStyle=mint;g.beginPath();g.arc(188,168,92,1.375*Math.PI,1.65*Math.PI);g.stroke();
  const t=Math.PI*(1+v/20);g.lineWidth=5;g.strokeStyle=gold;g.beginPath();g.moveTo(188,168);g.lineTo(188+87*Math.cos(t),168+87*Math.sin(t));g.stroke();disc(188,168,9,white);
  text(28,205,"TARGET 10.25 ± 2.75 mm");text(28,238,p?.band?"READBACK  "+p.band.join(" – ")+" mm":"STATIC   /   NOT PROVEN",mint);
 }else if(id==="T12"){
  for(let i=0;i<6;i++){const x=32+i*55,h=55+i*14,c=v===60*i&&p?gold:slate;
   box(x,188-h,31,h,c);disc(x+15,187-h,15,c);box(x+6,193-h,19,6,"#071b26");text(x,221,notes[i],white,14)}
  text(23,251,"PHASE "+v+"°   /   NO ROAD LOCK",mint,14);
 }else if(id==="T08"){
  box(60,66,14,134,slate);box(262,66,14,134,slate);box(60,58,216,10,gold);
  for(let i=0;i<15;i++)box(31+i*21,80,13,4,"#ff816d");
  box(113,113,108,85,"#db6633");box(123,120,88,37,"#9eced7");box(26,197,320,4,white);
  text(24,235,"4.572 m > 4.267 m   /   RETURN",gold);
 }else if(id==="T09"){
  const end=62+200*(v||1);box(61,107,end-61,37,slate);
  for(const x of [62,end]){disc(x,125,24,gold);disc(x,125,9,slate)}
  text(26,188,"SPAN  "+(v||1).toFixed(2)+" m   /   NO YAW",mint);
  text(25,231,"Receiver placement Not proven");
 }else{
  box(34,186,304,13,slate);box(70,110,176,68,"#b76f37");
  for(const x of [91,206])box(x,110,10,68,gold);
  box(53,178,211,10,white);disc(311,87,18,v?mint:gold);
  text(24,236,"GROUND ONLY  /  LIP NOT PROVEN");
 }
 g.restore();
}
