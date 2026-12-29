import './free-drive-page';
import assert from 'node:assert/strict';
import {Roll} from '../station9/roll';
import {floorAt,footing,tread} from '../station9/footing';
import {dressing,bridgeY} from '../station9/neon';
import {setSceneHit} from '../station9/solid';
import {bridge,X,invert,spans} from '../station9/creek-grade';
import {creek,low,high} from '../station9/creek';
const scene=dressing(true);setSceneHit(scene.touches);
for(const s of spans){
 assert(s.drop*12<=s.length && s.drop<=.75);
 if(!s.drop)assert(s.length>=1.5);
}
assert(bridge.half*2>=1.5&&bridge.rise>1.53);
for(const side of [-1,1])for(const off of [-1.2,-.8,0,.8,1.2]){
 for(const sign of [1,-1]){
  for(const longitudinal of [true,false]){
   const dx=longitudinal?0:sign,dy=longitudinal?sign:0;
   const x=longitudinal?X+side*bridge.offset+off:X-sign*14;
   const y=longitudinal?(sign===1?181:211):bridgeY+off;
   let pos={x,y,z:floorAt(x,y)!},walk={...pos},chair=new Roll();
   const distance=longitudinal?30:28;
   assert(pos.z!==null);
   for(let j=0;j<distance*20;j++)walk=tread(walk,dx*.05,dy*.05,null,()=>false)??walk;
   for(let j=0;j<3500&&Math.hypot(pos.x-x,pos.y-y)<distance-.02;j++){
    const last=pos;
    pos=chair.step(pos,Math.atan2(dy,dx),dx,dy,false,footing,()=>false).pos;
    assert(Math.abs(pos.z-last.z)<=.013);
   }
   for(const end of [pos,walk])assert(Math.hypot(end.x-x,end.y-y)>distance-.05,JSON.stringify({x,y,sign,off,end}));
  }
 }
}
for(const sign of [-1,1]){
 let p={x:X,y:bridgeY,z:bridge.rise};
 for(let j=0;j<80;j++)p=tread(p,0,.05*sign,null,()=>false)??p;
 assert(Math.abs(p.y-bridgeY)<bridge.half);
}
console.log("Both banks and deck, walking and rolling, both directions across five offsets, rails and slopes passed");
assert.equal(floorAt(X,bridgeY),bridge.rise);
for(const sea of [low,high])for(const soak of [0,25])for(const blocked of [true,false]){
 const c=creek();let peak=-Infinity;
 for(let i=0;i<20*2400;i++){
  c.step(1,i%2400<600,{soak,sea,blocked,large:false,boards:true});
  peak=Math.max(peak,invert(bridgeY+1.02)+c.depth[2]);
 }
 console.log({sea,soak,blocked,peak,deck:bridge.rise});
 assert(peak<bridge.rise);
}
