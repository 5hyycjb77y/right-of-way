// Fixed XL projection. All positions and survey levels use game metres.
import {rows as freightRows} from "./freight-road";
import {xl} from "../works-xl/track";
import {lots,ring} from "../works-xl/ring";
import {planting,species} from "./tree-solids";
import {plantEnabled,plantSlabs,structures} from "./plant";
import {height as hills,stream,trail} from "./headwaters";
import {roll} from "./hill-road";
import {X,channel,bridge,creekEnabled,mouth} from "./creek-grade";
import {grade,sea,road,chesterRoad,lot} from "./inlet";
import {channel as dredge} from "./klitsa/berth";
import {path} from "./chester-path";
import {shore,height as landing,land,spot} from "./far-shore";

type Pen=CanvasRenderingContext2D;
type Line=readonly (readonly number[])[];
const W=1400,H=1040,tau=2*Math.PI,px=(e:number)=>700+e,py=(n:number)=>431-.74*n;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
function trace(g:Pen,line:Line){
 g.beginPath();
 line.forEach(([x,n],i)=>i?g.lineTo(px(x),py(n)):g.moveTo(px(x),py(n)));
}
function ink(g:Pen,colour:string,width:number){g.strokeStyle=colour;g.lineWidth=width;g.stroke()}
function disc(g:Pen,x:number,y:number,r:number){
 g.beginPath();g.arc(x,y,r,0,tau);
}

// A small elevation lattice is sufficient at one pixel per metre. Sample the
// same cut at the mouth as inlet-view, including the 42 m transition to land.
function relief(g:Pen,wet:boolean,berth:boolean){
 const step=6,cols=Math.ceil(W/step)+1,rows=Math.ceil((H/.74)/step)+1;
 const field=new Float32Array(cols*rows);
 for(let j=0;j<rows;j++){
  const n=584-step*j;
  if(n<326&&n> -428)continue;
  for(let i=0;i<cols;i++){
   const x=i*step-700;
   let z=0;
   if(n>0)z=wet?(n>=470?hills(x,n):roll(x,n)):0;
   else {
    z=grade(x,n).height;
    if(berth)z=dredge(x,n,z);
    if(shore.open&&x>=land.west&&x<=land.east&&n<land.north)z=landing(x,n);
    if(wet&&n<mouth){
     const width=Math.min(95,1+.45*(mouth-n)),t=clamp((Math.abs(x-X)-width)/42);
     z=-8.8+(z+8.8)*t*t*(3-2*t);
    }
   }
   field[j*cols+i]=z;
  }
 }
 // Oblique hillshade and fine contours. Distances to isolines are divided by
 // the projected gradient to keep their weight even across gentle slopes.
 const pixels=g.createImageData(W,H),a=pixels.data;
 let seed=1729;
 for(let y=0;y<H;y++){
  const n=(431-y-.5)/.74,j=(584-n)/step,row=Math.floor(j),v=j-row;
  const north=n>326,south=n< -428;
  for(let x=0;x<W;x++){
   let z=0,dx=0,dy=0;
   if(north||south){
    const i=(x+.5)/step,col=Math.floor(i),u=i-col,k=row*cols+col;
    const p=field[k],q=field[k+1],r=field[k+cols],s=field[k+cols+1];
    dx=((q-p)*(1-v)+(s-r)*v)/step;
    dy=((r-p)*(1-u)+(s-q)*u)/(step*.74);
    z=(p+(q-p)*u)*(1-v)+(r+(s-r)*u)*v;
   }
   const water=south&&z<sea;
   const d=(x-700)/700,b=(y-429)/730;
   const grain=((seed=Math.imul(seed,1664525)+1013904223|0)>>>28)*.34-2.55;
   let tone=grain-6*(d*d+b*b),red=23,green=53,blue=52;
   if(north||south){
    const slope=Math.sqrt(dx*dx+dy*dy),rise=clamp(z/24);
    const light=(dx+dy*.78)/(slope+.22);
    const band=water?2:north?1:2,level=(water?sea-z:z)/band,tick=Math.round(level);
    const gap=Math.abs(level-tick)*band/(slope+.0001);
    const line=tick===0?0:clamp((tick%5===0?1.25:.9)-gap)*clamp(slope*85);
    if(water){
     const shoal=clamp(1+(z-sea)/15);
     red=8+shoal*4;green=34+shoal*37;blue=51+shoal*39;
     tone+=line*30+light*4;
    }else{
     red+=rise*14;green+=rise*12;blue-=rise*3;
     tone+=light*15+line*(north?25:19)*clamp(1.7-slope*.6);
    }
    if(south&&slope>.002){
     const beach=clamp(1.9-Math.abs(z-sea)/slope);
     red+=beach*53;green+=beach*76;blue+=beach*71;
    }
   }
   const k=4*(y*W+x);
   a[k]=red+tone;a[k+1]=green+tone;a[k+2]=blue+tone;a[k+3]=255;
  }
 }
 g.putImageData(pixels,0,0);
}

function grid(g:Pen){
 for(const pitch of [50,200]){
  g.beginPath();
  for(let x=-700;x<=700;x+=50)if((x%200===0)===(pitch===200)){
   g.moveTo(px(x)+.5,0);g.lineTo(px(x)+.5,H);
  }
  for(let n=-800;n<=550;n+=50)if((n%200===0)===(pitch===200)){
   g.moveTo(0,py(n)+.5);g.lineTo(W,py(n)+.5);
  }
  ink(g,pitch===200?"#a5cfc51d":"#b2ceba0b",1);
 }
 g.beginPath();
 for(let x=-600;x<=600;x+=100)for(let n=-800;n<=500;n+=100){
  const a=px(x)+.5,b=py(n)+.5;
  g.moveTo(a-3,b);g.lineTo(a+3,b);g.moveTo(a,b-3);g.lineTo(a,b+3);
 }
 ink(g,"#adcdb83b",1);
}

function plots(g:Pen,wet:boolean){
 // Ground shadows and tree crowns come from the active woodland list.
 for(const {model,x,y} of planting){
  const s=species[model];if(s.kind==="soft")continue;
  const r=s.kind==="trunk"?Math.min(6,2+s.height*.19):1.8;
  disc(g,px(x)+1,py(y)+1,r);g.fillStyle="#041e20a8";g.fill();
  disc(g,px(x),py(y),r*.82);g.fillStyle=s.kind==="trunk"?"#346051":"#305749";g.fill();
 }
 if(wet){
  const line=[...stream.slice().reverse()];
  for(let n=468;n>=mouth;n-=2)line.push([X+channel(n).centre,n]);
  trace(g,line);ink(g,"#0b2d35",15);ink(g,"#346565",10);ink(g,"#0b5166",8);ink(g,"#61b4c7",4.5);
  const out=g.createLinearGradient(0,py(mouth+6),0,py(mouth-40));
  out.addColorStop(0,"#61b4c7");out.addColorStop(1,"#247d9400");
  g.beginPath();g.moveTo(px(X-2.2),py(mouth+3));g.lineTo(px(X+2.2),py(mouth+3));
  g.lineTo(px(X+17),py(mouth-40));g.lineTo(px(X-17),py(mouth-40));g.closePath();
  g.fillStyle=out;g.fill();
  trace(g,trail);g.setLineDash([3,5]);ink(g,"#a6baa0",2.7);g.setLineDash([]);
  const {north:y,offset:w}=bridge;
  trace(g,[[X-w,y+29.6],[X-w,y],[X+w,y],[X+w,y+29.6]]);
  ink(g,"#10282c",5);ink(g,"#d3bf90",2.7);
 }
 // Distinguish working pads from the much smaller footprint of each shed.
 for(const {boundsM:{x,y}} of xl.districts){
  const l=px(x[0]),t=py(y[1]),w=x[1]-x[0],h=.74*(y[1]-y[0]);
  g.fillStyle="#365552";g.fillRect(l,t,w,h);
  g.save();g.beginPath();g.rect(l,t,w,h);g.clip();g.beginPath();
  for(let i=-h;i<w;i+=7){g.moveTo(l+i,t+h);g.lineTo(l+i+h,t)}
  ink(g,"#9fbfa026",1.2);g.restore();
  g.strokeStyle="#82a39285";g.lineWidth=1.5;g.strokeRect(l,t,w,h);
 }
 function footprint(x:number,n:number,w:number,d:number){
  const l=px(x-w/2),t=py(n+d/2),h=.74*d;
  g.fillStyle="#0b2428";g.fillRect(l+2,t+2,w,h);
  g.fillStyle="#486566";g.fillRect(l,t,w,h);
  g.fillStyle="#65817b";g.fillRect(l,t,w,Math.min(2,h));
  g.fillStyle="#324e4e";g.fillRect(l+w-2,t,2,h);
 }
 for(const m of ring){
  const record=lots.find(l=>l.id===m.id);if(!record)continue;
  const [a,b,c,d]=m.area;
  const x=(a+c)/2,n=(b+d)/2-(m.id==="loop-farm--1--154"?82:0);
  footprint(x,n,c-a,d-b);
  g.save();g.translate(px(x),py(n));g.scale(1,.74);g.rotate(-record.quarter*Math.PI/2);
  if(record.kind==="farm-silos")for(const k of [-12,0,12]){
   disc(g,k,0,5);g.fillStyle="#264447";g.fill();ink(g,"#8fa49b",1.4);
  }
  if(record.kind==="hall"){
   g.fillStyle="#344f51";
   for(const k of [-20,-10,0,10,20])g.fillRect(k-2.5,-8,5,14);
  }
  if(record.kind==="stand"){
   g.fillStyle="#304e50";
   for(let i=-6;i<=6;i+=3)g.fillRect(-34,i,68,1.5);
  }
  g.restore();
 }
 if(plantEnabled()){
  g.fillStyle="#43605a";
  for(const [l,s,r,n] of plantSlabs)g.fillRect(px(l),py(n),r-l,(n-s)*.74);
  for(const b of structures){
   if(!b.r)footprint(b.x,b.n,b.w,b.d);
   else {g.beginPath();g.ellipse(px(b.x),py(b.n),b.r,b.r*.74,0,0,tau);g.fillStyle="#163e43";g.fill();ink(g,"#8ea197",1.6)}
  }
 }
 footprint(500,-531,68,36);
 footprint(lot[0],lot[1],60,66);
}

function streets(g:Pen){
 // The authored polylines join individual race edges into continuous ink.
 const lines:{p:Line;w:number;primary:boolean}[]=xl.lanes.map(l=>({
  p:l.id==="xl-loop"?[...l.polylineM.slice(0,3),...freightRows.map(([x,n])=>[x,n]).reverse(),...l.polylineM.slice(3)]:l.polylineM,w:l.widthM,primary:l.widthM>=10
 }));
 lines.push({p:road.slice(4),w:12,primary:true},{p:chesterRoad,w:8,primary:false});
 if(shore.open)lines.push({p:Array.from({length:65},(_,i)=>spot(i*2)),w:6,primary:false});
 for(const pass of [0,1,2])for(const {p,w,primary} of lines){
  trace(g,p);
  if(!pass)ink(g,"#092329",w+4.7);
  else if(pass===1)ink(g,primary?"#caac72":"#9ba699",w+1);
  else ink(g,primary?"#9c8459":"#778582",w-1.8);
 }
 g.setLineDash([8,9]);
 for(const {p,primary} of lines)if(primary){trace(g,p);ink(g,"#ead49f9e",1.25)}
 g.setLineDash([]);
 trace(g,path);ink(g,"#123333",4.2);g.setLineDash([2.2,4.5]);ink(g,"#e0d8b0",2.5);g.setLineDash([]);
}

function rose(g:Pen){
 g.save();g.translate(1317,64);g.scale(.76,.76);
 disc(g,0,0,61);g.fillStyle="#09282ee0";g.fill();ink(g,"#93b2a770",1);
 for(const r of [39,46,48]){disc(g,0,0,r);ink(g,r===39?"#d7bd7ca6":"#9bbab58c",1)}
 for(let i=0;i<72;i++){
  g.rotate(tau/72);g.beginPath();g.moveTo(0,-46);g.lineTo(0,i%3?-43:-40);
  ink(g,i%3?"#8dafa7":"#d7bd7c",i%3?.7:1.3);
 }
 for(let i=0;i<8;i++){
  const radius=i%2?24:i===0?42:35,w=i%2?3.8:6;
  for(const side of [-1,1]){
   g.beginPath();g.moveTo(0,-radius);g.lineTo(w*side,0);g.lineTo(0,0);g.closePath();
   g.fillStyle=i===0?(side<0?"#ffe4a4":"#b98a48"):side<0?"#a6c6ba":"#507b76";g.fill();
  }
  g.rotate(tau/8);
 }
 disc(g,0,0,5);g.fillStyle="#113538";g.fill();ink(g,"#e5c98d",2);
 g.textAlign="center";g.textBaseline="middle";g.fillStyle="#ffdfa0";g.font="bold 19px Georgia,serif";g.fillText("N",0,-53);
 g.restore();
}

function frame(g:Pen){
 g.strokeStyle="#a1bcaa77";g.lineWidth=1;g.strokeRect(12.5,12.5,W-25,H-25);
 g.beginPath();
 for(let e=-675;e<=675;e+=25)for(const s of [-1,1]){
  const y=s<0?H-12:12;
  g.moveTo(px(e),y);g.lineTo(px(e),y+s*(e%100?4:10));
 }
 for(let n=-800;n<=550;n+=25)for(const s of [-1,1]){
  const x=s<0?W-12:12;
  g.moveTo(x,py(n));g.lineTo(x+s*(n%100?4:10),py(n));
 }
 ink(g,"#adc8b9a8",1.2);
}
let plate:HTMLCanvasElement|undefined,last="";
/** The player, route, messages and all interactive marks belong above this layer. */
export function drawAtlas(g:CanvasRenderingContext2D):void{
 const wet=creekEnabled(),berth=new URLSearchParams(location.search).get("berth")!=="off";
 const key=[wet,berth,shore.open,plantEnabled()].join();
 if(!plate||key!==last){
  const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
  const p=canvas.getContext("2d")!;
  p.lineCap=p.lineJoin="round";
  relief(p,wet,berth);grid(p);plots(p,wet);streets(p);frame(p);rose(p);
  plate=canvas;last=key;
 }
 g.drawImage(plate,0,0);
}
