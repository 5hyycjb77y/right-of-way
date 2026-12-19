import type {Boot,Line} from "./boot-checks";
import type {Match} from "../spine/contract";
import {drawWorksSheet} from "../works-plan";
export function plot(root:HTMLElement,boot:Boot,names:Record<string,string>,lines:Line[]){
 const sheet=document.createElement("div");sheet.id="cineSheet";
 sheet.innerHTML=boot.svg;
 const svg=sheet.querySelector("svg")!;
 svg.removeAttribute("width");svg.removeAttribute("height");
 if(boot.bay)drawWorksSheet(svg,{model:boot.sheet,state:{plan:boot.state,pings:[]},crews:[],mech:new Map(),
  modeState:{mode:"yard-tag",config:{}}} as unknown as Match,[],names);
 const log=document.createElement("div");log.className="cineLog";
 root.append(sheet,log);
 let shown=0;
 return (t:number,reduced:boolean,tick:()=>void)=>{
  if(t>=6.2||reduced&&t>=2){sheet.remove();log.remove();return}
  while(shown<lines.length&&t>=shown*.35){
   const entry=lines[shown++],row=document.createElement("div");
   row.textContent=(entry.ok?"✓ ":"× ")+entry.id+"   "+entry.value+"   "+(entry.ms?entry.ms.toFixed(1):"<0.1")+" ms";
   log.append(row);tick();
  }
  if(reduced)return;
  const fade=Math.max(0,Math.min(1,(t-3.5)/2.7));
  sheet.style.clipPath="inset(0 0 "+Math.max(0,Math.min(100,(1.3-t)/.9*100))+"% 0)";
  sheet.style.setProperty("--head",Math.min(101,Math.max(0,(t-.4)/.9*100))+"%");
  sheet.style.opacity=String(1-fade);log.style.opacity=String(Math.max(0,1-fade*3));
  if(fade){
   sheet.style.maskImage="radial-gradient(circle,transparent "+fade*85+"%,black "+(fade*85+24)+"%)";
   svg.style.filter="invert("+Math.min(1,fade*3)+") hue-rotate(155deg)";
  }
 };
}
