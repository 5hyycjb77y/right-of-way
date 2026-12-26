// The plant yard and the odds and ends on it: what they look like, where they stand, and what they stop.
// East and north in metres. Free drive only: the ranked race keeps its own list of solids and never reads this one.
import type {Place} from "../works-xl/scenery";
export type Block={id:string;l:number;b:number;r:number;t:number;lo:number;hi:number;
 /** Someone may stand on top of it. */
 top?:boolean};
export const blocks:Block[]=[];
/** Whole models, each with a close and a far version. */
export const pieces:Place[]=[];
/** Small things that come many at a time, by the name of the part in the yard-bits file. */
export const bits:{part:string;x:number;y:number;z:number;yaw:number}[]=[];

/** `rects` are in the model's own metres: west, south, east, north, then from and to in height. Turns are quarters. */
function solid(id:string,x:number,y:number,quarter:number,rects:number[][],top=false){
 const c=[1,0,-1,0][quarter],s=[0,1,0,-1][quarter];
 for(const [l,b,r,t,lo=0,hi=9] of rects){
  const u=[x+c*l-s*b,x+c*r-s*t],v=[y+s*l+c*b,y+s*r+c*t];
  blocks.push({id,l:Math.min(...u),b:Math.min(...v),r:Math.max(...u),t:Math.max(...v),lo,hi,...top?{top}:{}});
 }
}
function piece(id:string,art:string,x:number,y:number,quarter:number,rects:number[][],accent?:number){
 pieces.push({art,x,y,yaw:quarter*Math.PI/2,...accent===undefined?{}:{accent}});solid(id,x,y,quarter,rects);
}
function bit(id:string,part:string,x:number,y:number,quarter:number,rects:number[][],z=0){
 bits.push({part,x,y,z,yaw:quarter*Math.PI/2});solid(id,x,y,quarter,rects);
}

// Trucks go under the arch, 4.5 m between the legs and 4.6 m high. The belt lifts sand from the bins to its hopper.
/** West, south, east and north of the gravel. Its north edge is the road. */
export const gravel=[188,-187,246,-153.4] as const;
export const arch={x:214,y:-163,clear:4.5,high:4.6};
piece("Loading arch","loading-arch",arch.x,arch.y,0,[[-3.25,-2.75,-2.25,2.75],[2.25,-2.75,3.75,2.75],[-3.5,-2.75,3.75,2.75,arch.high]],0xc05231);
piece("Sand belt","conveyor",228,-161,2,[[-12.1,-1.6,-7,1.6],[-7,-1.6,-1.5,1.6,2],[-1.5,-1.6,12.1,1.6,4.1],[-6.2,-1.6,-4.8,1.6],[.8,-1.6,2.2,1.6],[8.8,-1.6,9.7,1.6]],0xffb727);
piece("Sand bins","bins",229.5,-173,0,[[-9,-3.6,9,3.6,0,3.3]],0xffb727);

// An open container to walk into, and pallets stacked like stairs up to its roof.
export const box={x:196,y:-176,floor:.12,roof:2.58};
piece("Open container","container-open",box.x,box.y,0,[[-6.1,1.06,6.05,1.24,0,box.roof],[-6.1,-1.24,6.05,-1.06,0,box.roof],[-6.1,-1.24,-5.9,1.24,0,box.roof]],0x137478);
// The open doors are as high as the roof, so somebody can walk out along the top of one.
solid("Open container",box.x,box.y,0,[[6.02,1.12,7.1,1.8,0,box.roof],[6.02,-2.1,7.1,-1.12,0,box.roof]],true);
solid("Open container",box.x,box.y,0,[[-5.9,-1.06,6.05,1.06,0,box.floor],[-6.1,-1.24,6.05,1.24,box.roof-.14,box.roof]],true);
const pallet=.15;
export const stairs=[4,8,12,16].map((n,i)=>({x:191+1.5*i,y:-174.06,n,top:n*pallet}));
for(const {x,y,n,top} of stairs){
 // A stack is never quite square.
 for(let k=0;k<n;k++)bits.push({part:"pallet",x:x+.02*Math.sin(k*2.4+x),y:y+.02*Math.cos(k*3.1),z:k*pallet,yaw:.03*Math.sin(k*1.7+x)});
 solid("Pallets",x,y,0,[[-.6,-.5,.6,.5,0,top]],true);
}

const crate=(x:number,y:number,quarter:number)=>{
 bit("Crates","crates",x,y,quarter,[[-.72,-.47,.04,.47,0,1.36]]);solid("Crates",x,y,quarter,[[.04,-.32,.74,.32,0,.62]],true);
};
const barrier=(x:number,y:number,quarter:number)=>bit("Barrier","barrier",x,y,quarter,[[-1.5,-.32,1.5,.32,0,.86]]);
const mast=(x:number,y:number,quarter=0)=>bit("Light mast","mast",x,y,quarter,[[-.45,-.32,.45,.32,0,12]]);
crate(207.6,-171.4,0);crate(203.6,-173.6,1);
bit("Drums","drums",236,-150.6,0,[[-.66,-.52,.66,.68,0,.9]]);bit("Drums","drums",248.6,-144.4,1,[[-.66,-.52,.66,.68,0,.9]]);
bit("Cable reel","reel",208.4,-174.4,1,[[-1.02,-.6,1.02,.6,0,2]]);
// The way in off the road, and lights that come on at dusk.
for(const y of [-156.4,-159.6]){barrier(209.4,y,1);barrier(219,y+1.2,1)}
for(const x of [209.4,219]){bits.push({part:"cone",x,y:-154.3+(x>210?1.2:0),z:0,yaw:0});solid("Cone",x,-154.3+(x>210?1.2:0),0,[[-.22,-.22,.22,.22,0,.72]])}
mast(206.6,-157.4);mast(240.6,-168.4,1);mast(204.6,-180);
// And two more on the docks, clear of the cross aisle.
mast(-189,26.2);mast(-258.2,-22.6,1);

const pad=.18,body=1.75,reach=.66;
const over=(b:Block,x:number,y:number)=>x>b.l-pad&&x<b.r+pad&&y>b.b-pad&&y<b.t+pad;
/** What someone whose footing was at `level` would stand on here: the ground, or the top of something a jump can reach. Null is in the way. */
export function standOn(x:number,y:number,level:number,ground:number):number|null{
 const here=blocks.filter(b=>over(b,x,y));
 const z=here.reduce((z,b)=>b.top&&b.hi<=level+reach?Math.max(z,b.hi):z,ground);
 return here.some(b=>z<b.hi-.01&&z+body>b.lo)?null:z;
}
/** Standing on one of these, not on the ground. Whoever climbed up may always jump down. */
export const aloft=(p:{x:number;y:number;z:number})=>blocks.some(b=>b.top&&Math.abs(p.z-b.hi)<.01&&over(b,p.x,p.y));
