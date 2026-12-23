import assert from "node:assert/strict";
import {Berth} from "./station9/klitsa/berth";
const Far=require("./malahat/adapter/far-end.js"),a=require("./malahat/given/arrival.json");
for (const hold of [false,true]){
 const h=new Berth(true),r=h.run,far=new Far(),u:any={t:"flatbed",c:{pose:{...a.pose},v:0}};
 h.active=true;h.trip=a.tripNext;h.shift=171;r.tick=a.tick;h.anchors=structuredClone(a.anchors);
 let green=0,depart=0,release=0,asked=0;
 for(let i=1;i<=3000;i++){
  const prev=h.trip;
  h.begin([u]);
  if(h.shift<170.999){depart=i;break}
  const m=h.current,result=far.tick(r.B,m.F,m.tyres,0);
  if(result.green&&!green)green=i;
  if(hold&&result.hold)h.trip=prev;
  if(hold&&green&&!asked&&i>green+120){assert.deepEqual(far.sail(),[]);asked=i}
  if(!result.hold&&!release)release=i;
  assert.equal(r.tick,a.tick+i);assert.equal(m.bearing,4);
 }
 console.log({hold,green,asked,release,depart});
 assert.ok(hold?green>360&&release>asked&&depart>release:depart>0&&!green);
}
