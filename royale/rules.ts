// Game rules only. Coordinates are metres on the authored Works centrelines.
export const R={
 // Driven playlist only. These are game rules, independent of machine geometry.
 driven:{
  hz:60,accel:3,brake:6,help:4,margin:3,carry:[4],trailing:[3],
  dispatchRigs:[3,4],express:1,expressWave:3,
  reaction:[1,1,1],bonus:1,stockWindow:85,
 },
 phases:[ // notice, close, network radius, continuous grace, ticket points
  [0,58,228,20,1],[58,115,175,19,1],[115,172,123,18,2],[172,229,73,18,2],[229,286,27,16,0]
 ],
 posts:[
  {name:"West",x:-47.5,y:-68,points:2,open:285,hold:4},
  {name:"East",x:-8.777778,y:-68,points:2,open:287,hold:4},
  {name:"Boundary",x:.833333,y:-68,points:5,open:292,hold:7}
 ],
 roles:["Walker","Chair","Flatbed","Tender","Broom","Reach","Telehandler","Mixer"],
 speeds:[1.55,1.55,8,8.4,8.3,8.4,7.6,7.8],widths:[.55,.83,2.4,3.4,4.2,6.1,2.45,2.5],
 skills:["Rookie","Steady","Sharp"],tiers:[0,0,1,1,1,1,2,2],pace:[.82,.92,1],
 drive:.72,walkCost:.08,driveCost:.1,buffer:.18,gap:.8,tail:.12,segment:10,
 end:330,horn:327,lastStanding:240,cure:13,box:6,scan:3,board:3,recovery:9,expires:150,
 depots:[[-145,-90],[145,-90],[-145,-150]],stock:[6,-1,-1],depotUntil:85,depotLimit:103,
 kiosk:[-8.777778,-68],kioskStop:3,renewUntil:292,
 minimum:9.8,efficiency:1,claim:2,deficit:2,aid:8,carryWaves:[2,4],creditWaves:[3,4],bonus:1,
 notice:2,slowNotice:0,lag:1.4,finalLag:1.18,slowLag:.68,
 waits:[[5,51],[3,37],[1,25]],finalWaits:[[6,40],[3,31],[1,23]],
 aim:.34,spread:.18,bank:5,jitter:4,travelWeight:.39,variance:17,risk:14,premium:8,
 kioskChance:.48,spawnLimit:255
};
// Offline experiment only. Compress inactive gaps while preserving scan, boarding,
// warning and grace durations, the five zone radii and the 44 s final return window.
declare const ROW_SHORT: number;
export const shorten=typeof ROW_SHORT==="number"?ROW_SHORT:0;
if(shorten){
 const shift=(t:number)=>Math.round(t-Math.min(t/286,1)*shorten);
 for(const phase of R.phases){phase[0]=shift(phase[0]);phase[1]=shift(phase[1]);}
 for(const post of R.posts)post.open=shift(post.open);
 for(const k of ["end","horn","renewUntil","lastStanding","depotUntil","depotLimit"] as const)R[k]=shift(R[k]);
 R.driven.stockWindow=shift(R.driven.stockWindow);
}
export const final=R.phases.length-1;
