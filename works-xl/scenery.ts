// Where a real model may stand in for a landmark's boxes. A model changes the look and nothing else:
// solids, areas and barriers stay with the machine. Until its files load, or if they never do, the boxes show.
import {lots} from "./ring";
import {core} from "./core";
import type {Box} from "./machine";

export type Place={art:string;x:number;y:number;z?:number;yaw?:number;scale?:number;accent?:number;nodes?:Record<string,readonly [number,number,number]>};
/** `keep` names the boxes that stay when the models are up, by their place in the machine's own drawing order. */
/** A machine may have two, one for each part of it that a model can replace. */
export type Slot={id:string;keep:(i:number,count:number)=>boolean;places:Place[]};

const none=()=>false,slab=(i:number)=>i===0;
// Register cars at zero travel. Free Drive adds the live travel to each origin. Its boxes start with a deck each: 13 m for the engine, 15 m for a flat car.
const rail=core.find(m=>m.id==="T05")!,drawn:Parameters<Box>[]=[];
rail.build!((...b)=>{drawn.push(b)});const fixed=drawn.length;rail.move!((...b)=>{drawn.push(b)},0);
const cars=drawn.flatMap((b,i)=>i>=fixed&&b[2]===1&&b[3]>=13?[{at:i,x:b[0],y:b[1]}]:[]),last=drawn.length;
// Rail boxes are centred at 0.11 m with a 0.09 m section. Load heights are relative to the railhead.
const railTop=.11+.09/2;
const cargo=[0xc05231,0x36bda9,0x346388,0xffb727,0xba3941];
const rows=[[-252,21,3],[-238,21,2],[-211,22,4],[-197,22,2],[-211,26,3],[-251,-27,2],[-237,-27,3]];

export const slots:Slot[]=[
 ...lots.map(({id,kind,x,y,quarter,paint}):Slot=>
  ({id,keep:kind==="hall"||kind==="stand"?none:slab,places:[{art:kind,x,y,yaw:quarter*Math.PI/2,accent:paint}]})),
 {id:"batch-silos",keep:none,places:[{art:"plant-silos",x:242.5,y:-144.5,accent:0xc05231}]},
 // Our own mixer truck, cab to the west. At 85% it is the size of the box truck and inside the same solid.
 {id:"T02",keep:none,places:[{art:"mixer",x:222.36,y:-135,yaw:Math.PI,scale:.85}]},
 {id:"crane-shed",keep:none,places:[{art:"shed",x:-284,y:174.5,accent:0xffb727}]},
 // Keep the rooftop equipment after the shell, five window bands and six uprights.
 {id:"T19",keep:i=>i>=17,places:[{art:"glass-block",x:-196.85,y:195.65}]},
 // Keep the belt and loader after the base, truss, head house and platforms.
 {id:"T22",keep:i=>i>=70,places:[{art:"grain-tower",x:253,y:-168.5,accent:0xffb727}]},
 {id:"T05",keep:i=>i<cars[0].at||i>=cars[1].at,places:[{art:"loco",z:railTop,x:cars[0].x,y:cars[0].y,accent:0xba3941}]},
 {id:"T05",keep:i=>i<cars[1].at||i>=last,places:cars.slice(1).flatMap(({x,y},i):Place[]=>
  [{art:"flat-low",x,y,z:railTop,accent:0xba3941},{art:i%2?"steel-load":"pipe-load",x,y,z:railTop+1.2,accent:cargo[(i+2)%cargo.length]}])},
 {id:"dock-stacks",keep:none,places:rows.flatMap(([x,y,n],i)=>
  Array.from({length:n},(_,k):Place=>({art:"container",x,y,z:k*2.6,accent:cargo[(2*i+k)%cargo.length]})))},
 // Rails and ties stay. Cars 1 and 3 carry a container.
 {id:"freight-siding",keep:i=>i<40,places:Array.from({length:4},(_,j)=>j).flatMap((j):Place[]=>{
  const x=-278+16*j,y=-176;
  return j%2?[{art:"flatcar",x,y},{art:"container",x,y,z:1.2,accent:cargo[j]}]:[{art:"tankcar",x,y,accent:0xc05231}];
 })},
 // Register the crane at zero slew. The two rope boxes stay, between the trolley and the hook.
 {id:"T07",keep:(i,n)=>i===n-6||i===n-5,places:[{art:"crane",x:-224,y:160,accent:0xffb727,
  nodes:{trolley:[22,0,59],hook:[22,0,4.5]}}]},
];
