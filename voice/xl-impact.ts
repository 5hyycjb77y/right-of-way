import type {FX} from "./xl-bank";

// Only called with a witnessed impact from station9/contacts. The labels are
// obstacle IDs, including the material tokens assigned to Neon's solids.
export function impactSlot(id:string):FX{
 if(/^\["crew",/.test(id))return "knock-steel";
 if(/\bscaffold(?:ing)?\b/i.test(id))return "hit-scaffold";
 if(/\bcones?\b/i.test(id))return "hit-cone";
 if(/\b(?:drums?|barrels?)\b/i.test(id))return "hit-barrel";
 if(/\bpallets?\b/i.test(id))return "hit-pallet";
 if(/\bcontainers?\b|^Freight \d/i.test(id))return "hit-container";
 if(/\b(?:glass|glazing|window|pane)\b/i.test(id))return "knock-glass";
 if(/\b(?:tyre-wall|tire-wall|hay|spoil|delineator)\b/i.test(id))return "knock-dull";
 if(/\b(?:steel|light-tree|road-plate|manhole|speed-board)\b/i.test(id))return "knock-steel";
 if(/\b(?:wood(?:en)?|timber|trees?|maple|logs?|crates?|cable reel|garden fence|bench)\b/i.test(id))return "knock-wood";
 if(/\b(?:metal|salvage|rail(?:ing)?|post|light mast|street lamp|bollard|loading arch|sand bins|gates?|freight-siding|fence|silos?|barrier)\b|^D\d+-[A-Z]$|^T\d+\b/i.test(id))return "knock-steel";
 if(/^(?:east|west|rear|beam|pier\d+)$|\b(?:wall|masonry|brick|concrete|wing|north rooms|culvert)\b/i.test(id))return "hit-wall";
 return "knock-dull";
}

// A thin glass rattle, short wood knock or resonant metal panel. No breaking
// sound on a static object. Unknown materials only get a soft bumper thud.
const modes={
 "knock-glass":[.35,1699,2890,3701],
 "knock-wood":[.18,180,393,854],
 "knock-steel":[.55,247,572,1517],
 "knock-dull":[.13,76,109,183],
} as const;
export function knock(id:FX,rate:number,variation:number){
 if(!(id in modes))return;
 const [length,a,b,c]=modes[id as keyof typeof modes];
 const x=new Float32Array(Math.ceil(rate*length));
 let seed=variation;
 for(let i=0;i<x.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const t=i/rate,w=2*Math.PI*t*(1+.023*(variation-2));
  const ring=.32*Math.sin(a*w)+.22*Math.sin(b*w)+.13*Math.sin(c*w);
  x[i]=.72*Math.min(1,t*1200,(length-t)*300,(x.length-i-1)*.01)*(ring*Math.exp(-6*t/length)+
   (.35*Math.sin(89*w)+(seed/4294967296-.5)*.65)*Math.exp(-80*t));
 }
 return x;
}
