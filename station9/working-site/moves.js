import {DEFAULT_SETTINGS} from '../../../../moves-answer/packages/bim-kernel/src/types';
import {checkStraightMove,linkedMoveBounds} from '../../../../moves-answer/packages/bim-lint/src/moves';

// A level, local two-prop rehearsal in millimetres. The thin floor marking is
// paint. These answers do not describe the surrounding yard or load capacity.
export function cassetteMove(side,screen,fromMm,toMm){
  if((side!==1&&side!==-1)||typeof screen!=='boolean'||
    ![fromMm,toMm].every(x=>Number.isFinite(x)&&x>=0&&x<=3000))
    throw new RangeError('Invalid cassette side, screen position or travel interval');
  const elements={};
  const add=(id,kind,data)=>elements[id]={id,kind,version:1,authoredRev:{},...data};
  add('floor','level',{name:'Cassette datum',elevationMm:0});
  const box=(center,size)=>({kind:'box',center,size});
  function part(id,x,y,geometry){
    const typeId=id+'-type';
    add(typeId,'part_type',{definition:{familyName:'First Shift',typeName:id,category:'generic',
      typeParams:[],typeValues:{},instanceParams:[],symbol:[],connectors:[],tagFields:[],
      source:{kind:'builtin',libraryVersion:'1'},geometry}});
    add(id,'part',{typeId,levelId:'floor',position:{x,y},offsetMm:0,rotationDeg:0,values:{},mark:id});
  }
  part('cassette',0,0,[
    box([0,0,130],[900,1050,200]),box([0,0,450],[700,500,580]),
    ...[-370,370].map(y=>box([0,y,100],[1100,90,90]))
  ]);
  part('screen',1500*side,screen?0:2500,[
    box([0,0,800],[200,1600,1500]),
    ...[-650,650].map(y=>box([0,y,80],[600,230,160]))
  ]);
  const model={modelId:'first-shift-cassette',revision:1,settings:DEFAULT_SETTINGS,elements,connections:[]};
  return checkStraightMove(model,{partId:'cassette',kind:'slide',localAxis:[side,0,0],fromMm,toMm},
    linkedMoveBounds([],true));
}
