// SPDX-License-Identifier: Apache-2.0
import * as T from "three";
import {makeWater} from "../wet/play/water";
import type {Weather} from "./job-weather";

type Reach={west:number;east:number};
/** A single relief mesh for the dry channels. The wet/play water sheets rise and spread
 * across their banks. These shallow marks on the verge add no solids or steps. */
export function mountDitches(scene:T.Scene,reaches:readonly Reach[],halfBank:number){
 const group=new T.Group();group.name="North Road ditches";scene.add(group);
 const resources:(T.BufferGeometry|T.Material)[]=[];
 const keep=<A extends T.BufferGeometry|T.Material>(a:A)=>{resources.push(a);return a};
 const time={value:0},still=typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
 const vertices:number[]=[],colors:number[]=[],indices:number[]=[];
 const point=(x:number,y:number,z:number,color:number,shade=1)=>{
  vertices.push(x,z,-y);const c=new T.Color(color).multiplyScalar(shade);colors.push(c.r,c.g,c.b);
 };
 const strip=(a:number,b:number)=>indices.push(a,b,a+1,a+1,b,b+1);
 let n=99;
 const rand=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
 const bed=.002,crest=.071;
 const sheets=reaches.map(({west,east},i)=>{
  const length=east-west;
  // Low, ragged outer edge, a ridge of gravel and the dark bed in the middle.
  const side=[
   [.46,bed,0x4f4434],[1.62,crest,0x947457],[1.91,.064,0x8b7256],
   [2.55,.012,0xa68b6a],[3.52,.003,0x988664],[halfBank,-.011,0x889266]
  ];
  const profile=[...side.slice().reverse().map(([y,h,k])=>[-y,h,k]),...side];
  for(let x=west;x<=east;x+=.5){
   const at=vertices.length/3,end=Math.min(x-west,east-x);
   for(let j=0;j<profile.length;j++){
    const [y,h,k]=profile[j],jitter=Math.abs(y)>1.62?(rand()-.5)*.32:0;
    point(x,y+jitter,i===0&&Math.abs(x-22)<=1&&y>=3.5?-.02:Math.max(h,end<.45?crest:0),k,.77+rand()*.36);
    if(x>west&&j+1<profile.length)strip(at-profile.length+j,at+j);
   }
  }
  // Cast-iron bars over the drain at the lower end.
  for(let j=0;j<13;j++){
   const x=west+.08+j*.105,at=vertices.length/3;
   for(const u of [x,x+.067])for(const y of [-1.76,1.76])point(u,y,.076,j%2?0x334043:0x4b5959);
   strip(at,at+2);
  }
  const water=makeWater(keep,{patch:m=>m,uniforms:{uTime:time}});
  water.mesh.name="Verge water "+(i+1);water.mesh.material.color.setHex(0x49879a);
  group.add(water.mesh);
  const pool={x0:west+.4,n0:-1.5,nx:length-1,ny:3,cell:1,version:0,
   floor:new Float32Array((length-1)*3).fill(bed),depth:new Float32Array((length-1)*3)};
  let previous=-1;
  return (w:Weather)=>{
   const d=w.depthM[i];
   if(previous!==d){
    previous=d;pool.depth.fill(d);pool.version++;
    water.mesh.scale.z=2*(.46+1.16*d/(crest-bed))/3;
   }
   water.update(d>.003?pool:null,w.raining&&!still);
  };
 });
 const ground=keep(new T.BufferGeometry());
 ground.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
 ground.setAttribute("color",new T.Float32BufferAttribute(colors,3));
 ground.setIndex(indices);ground.computeVertexNormals();
 const bank=new T.Mesh(ground,keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.91})));
 bank.name="Gravel banks";bank.receiveShadow=true;group.add(bank);
 return Object.assign((tick:number,w:Weather)=>{
  time.value=still?0:tick/60;
  for(const show of sheets)show(w);
 },{dispose(){group.removeFromParent();for(const r of resources)r.dispose()}});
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
