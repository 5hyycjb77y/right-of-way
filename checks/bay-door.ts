import assert from "node:assert/strict";
import {clearWidth,foldFor,jamb,leafBoxes,leaves,leafWidth,openingWidth,plan,reachIn,inTheWay,BayDoors} from "../station9/bay-door";
import {crewBoxes} from "../mech/bodies";
import {createUnit} from "../machines/free";
for(const [q,mm] of [[0,0],[.25,280.8],[.5,1168],[.75,2526.5],[1,4149.5]])assert(Math.abs(clearWidth(q)-mm)<.06,q+" "+clearWidth(q));
for(let k=0;k<=400;k++)leaves(2,k/400).forEach((l,j)=>{
 const p=plan(leafBoxes(2,k/400)[j]);
 for(const c of l.corners)assert(Math.min(...p.map(a=>Math.hypot(a[0]-c[0],a[1]-c[1])))<1e-6,l.name+" "+k);
});
for(let w=0;w<=4149;w+=7){const m=jamb(2)+openingWidth/2,q=foldFor(2,m-w/2,m+w/2)!;assert(Math.abs(openingWidth-2*reachIn(q)-w)<1e-6||q===0);for(let k=0;k<=20;k++)assert(reachIn(q+(1-q)*k/20)<=openingWidth/2-w/2+1e-6)}
assert.equal(foldFor(2,jamb(2),jamb(2)+openingWidth),null);
for(const t of ["flatbed","pumper","ambulance","hazmat","telehandler"] as const){
 const u=createUnit(t,0);Object.assign(u.c.pose,{x:73000,y:53000,h:90});
 const b=crewBoxes(u.c),xs=b.flatMap(plan).map(p=>p[0]),q=foldFor(2,Math.min(...xs),Math.max(...xs));
 console.log(t,"width",(Math.max(...xs)-Math.min(...xs)).toFixed(0),"needs q",q?.toFixed(4),"with 300 mm a side",foldFor(2,Math.min(...xs)-300,Math.max(...xs)+300)?.toFixed(4),"low",Math.min(...b.flatMap(plan).map(p=>p[1])),"in the way of a full swing",inTheWay(2,0,1,b)?.id);
}
const d=new BayDoors();d.command(2,"open");for(let i=0;i<421;i++)d.step([]);assert.equal(d.doors[2].q,1);
console.log("Door shape, exact fold and travel passed",leafWidth);
