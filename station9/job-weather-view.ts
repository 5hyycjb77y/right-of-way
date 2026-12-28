// SPDX-License-Identifier: Apache-2.0
import * as T from "three";
import type {Weather} from "./job-weather";
import {mountDitch} from "./ditch-view";

type Reach={west:number;east:number};
export function mountDitches(scene:T.Scene,reaches:readonly Reach[],halfBank:number){
 const group=new T.Group();group.name="North Road ditches";scene.add(group);
 const sheets=reaches.map(({west,east},i)=>mountDitch(group,{
  west,east,north:0,half:halfBank,id:"Verge water "+(i+1)
 }));
 return Object.assign((tick:number,w:Weather)=>{
  sheets.forEach((s,i)=>s.update(w.depthM[i],tick));
 },{dispose(){
  group.removeFromParent();
  group.traverse(m=>{if(m instanceof T.Mesh){m.geometry.dispose();m.material.dispose()}});
 }});
}

/** The music widget is absent from offline builds. A separate text strip still works
 * there, and remains readable in the cab with either station muted or switched off. */
export function weatherRadio(root:HTMLElement){
 const doc=root.ownerDocument,style=doc.createElement("style"),band=doc.createElement("div");
 style.textContent=`
 #free #cabForecast{position:absolute;left:18px;top:18px;box-sizing:border-box;max-width:min(330px,calc(100vw - 155px));padding:10px 14px;border-left:3px solid #75edce;border-radius:3px 9px 9px 3px;background:#092231ee;color:#fff7df;font:600 14px/1.35 system-ui;pointer-events:none}
 #free #cabForecast b{color:#75edce;display:block;letter-spacing:.1em;font-size:11px;margin-bottom:3px}
 #free #cabForecast small{display:block;color:#b5d6e3;font:13px/1.4 system-ui}
 #free #radioBox #radioForecast{margin-top:8px;border-top:1px solid #75edce55;padding-top:8px;color:#a9f5e3}
 #free:is(.clean,.walking,.paused,.digging) #cabForecast,#free #rerack:not([hidden])~#cabForecast{display:none}
 @media(max-width:900px){#free #cabForecast{left:max(6px,env(safe-area-inset-left));top:calc(112px + env(safe-area-inset-top));padding:6px 8px;font-size:12px}#free #cabForecast small{font-size:11px}}
 @media(max-height:480px){#free #cabForecast{top:calc(60px + env(safe-area-inset-top));padding:5px 8px}#free #cabForecast small{display:none}}
 `;
 band.id="cabForecast";
 const title=doc.createElement("b"),headline=doc.createElement("span"),detail=doc.createElement("small");
 title.textContent="CAB RADIO · NORTH ROAD";headline.setAttribute("role","status");
 band.append(title,headline,detail);root.append(style,band);
 const copy=doc.createElement("p");copy.id="radioForecast";root.querySelector("#radioBox")?.append(copy);
 let last="";
 function update(w:Weather){
  const mm=Math.round(1000*Math.max(...w.depthM));
  const forecast=w.raining?"Rain over the yard":mm?"Ditches draining":"Dry verges";
  const tail=w.raining?"Clearing in "+w.nextSeconds+" s":"Rain in "+w.nextSeconds+" s";
  const line=tail+(mm?" · Ditches up to "+mm+" mm":"");
  if(last===line&&forecast===headline.textContent)return;
  last=line;
  if(headline.textContent!==forecast)headline.textContent=forecast;
  detail.textContent=line;
  copy.textContent="North Road · "+forecast+". "+line+(mm?". Heavy rigs slow on the muddy banks.":". Stay on the road for firm ground.");
 }
 return {update,dispose(){copy.remove();style.remove();band.remove()}};
}
