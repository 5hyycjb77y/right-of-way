// All dimensions in the move models are millimetres. Use XL's pinned Mutiny.
import {DEFAULT_SETTINGS} from '../../../../moves-answer/packages/bim-kernel/src/types';
import {checkTurnMove,checkStraightMove,linkedMoveBounds} from '../../../../moves-answer/packages/bim-lint/src/moves';
import {height,west,south,step} from '../headwaters';
import {turntableGuards,tableCentre} from './layout.js';

export const base={e:-687,n:1037,u:12.485};
export const ground=(e,n)=>height(base.e+e,base.n+n)-base.u;
function scene(modelId){
  const elements={};
  const add=(id,kind,fields)=>elements[id]={id,kind,version:1,authoredRev:{},...fields};
  add('floor','level',{name:'Local datum',elevationMm:0});
  function box(id,x,y,z,size,rotationDeg=0){
    const typeId=id+'-type';
    add(typeId,'part_type',{definition:{familyName:'High Lift',typeName:id,category:'generic',
      typeParams:[],typeValues:{},instanceParams:[],symbol:[],connectors:[],tagFields:[],
      source:{kind:'builtin',libraryVersion:'1'},geometry:[{kind:'box',center:[0,0,size[2]/2],size}]}});
    add(id,'part',{typeId,levelId:'floor',position:{x,y},offsetMm:z,rotationDeg,values:{},mark:id});
  }
  const model={modelId,revision:1,settings:DEFAULT_SETTINGS,elements,connections:[]};
  const turn=(partId,localPivotMm,toDeg)=>checkTurnMove(model,
    {partId,kind:'turn',localAxis:[0,0,1],localPivotMm,fromDeg:0,toDeg},linkedMoveBounds([],true));
  return {box,turn,model};
}

export function panelMove(gap){
  const {box,turn}=scene('lower-cabinet');
  box('panel',-4200,-6890,4075,[600,20,1100]);
  box('crate',-4000,-6950-gap,4000,[2400,100,1400]);
  return turn('panel',[-300,-10,550],-90);
}

// At this landing the stream and footpath cuts are outside the lift corridor.
// A triangle's peak on each clipped strip is at a rectangle corner, grid
// corner or edge intersection. Include the SE–NW diagonal, even at the seam.
function ceiling(x0,x1){
  let top=-Infinity;
  for(let x=west-base.e;x<x1;x+=step)for(let y=south-base.n;y<.9;y+=step){
    const l=Math.max(x0,x),r=Math.min(x1,x+step),b=Math.max(-.9,y),t=Math.min(.9,y+step);
    if(l>r||b>t)continue;
    const k=x+y+step;
    for(const [e,n] of [[l,b],[l,t],[r,b],[r,t],[l,k-l],[r,k-r],[k-b,b],[k-t,t]]){
      if(e>=l&&e<=r&&n>=b&&n<=t)top=Math.max(top,ground(e,n));
    }
  }
  return Math.ceil(top*1000)+1;
}
export function liftMove(soffit){
  const {model,box}=scene('inclined-freight');
  box('cabin',0,0,4000,[3000,1800,2400]);
  // This screen has no structural pack registry. Place the full rectangular
  // obstruction explicitly, so an unresolved section cannot pass as clear.
  box('beam',18300,0,soffit,[600,4400,600]);
  const elements=Array.from({length:78},(_,i)=>{
    const x=i*500-1500;
    return {globalId:'strip-'+i,name:'Ground '+i,ifcClass:'IfcGeographicElement',
      box:[x,-900,-10000,x+500,900,ceiling(x/1000,(x+500)/1000)]};
  });
  return checkStraightMove(model,{partId:'cabin',kind:'slide',localAxis:[12,0,5],fromMm:0,toMm:39000},
    linkedMoveBounds([{modelId:'headwaters',version:'xl-1',elements}],true));
}

export function rotaryMove(p){
  const {box,turn}=scene('western-turntable');
  const x=(p.e-tableCentre.e)*1000,y=(p.n-tableCentre.n)*1000;
  const c=Math.cos(p.h),s=Math.sin(p.h),f=x*c+y*s,l=y*c-x*s;
  if(!turntableGuards.length||!(Math.hypot(3100+Math.abs(f),1320+Math.abs(l))<3999))
    return {state:'not-proven'};
  turntableGuards.forEach(({part,e,n,u,w,d,h,yaw},i)=>
    box(part+i,e*1000,n*1000,(u-h/2)*1000,[w*1000,d*1000,h*1000],yaw*180/Math.PI));
  box('truck',x,y,0,[6200,2640,2510],p.h*180/Math.PI);
  return turn('truck',[-f,-l,1255],180);
}
