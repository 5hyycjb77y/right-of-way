// The guided R2 race visits both Channel crossings and the four dead-end
// yards. Every checkpoint is on an authored edge, including the return trips.
import {courseLine,data,edges,type Driver,type State,type Track} from "./track";
import {cos,sin} from "../spine/deterministic-math";

const start="0,150";
function itinerary(){
 let from=start;
 function via(name:string,...nodes:string[]){
  const route=nodes.map(to=>{
   const id=Object.keys(edges).find(id=>{
    const e=edges[id];
    return e.a===from&&e.b===to||e.b===from&&e.a===to;
   });
   if(!id)throw Error("Missing Seven Yards link "+from+" to "+to);
   from=to;
   return id;
  });
  return {name,edges:route};
 }
 return [
  [
   via("Crane Yard","-145,150","-190,150","-190,181","-170,181","-170,245"),
   via("West gates","-345,245","-345,10"),
   via("Dock turn","-262,10","-345,10","-345,-90","-204,-90"),
   via("Freight apron","-204,-180","-204,-90"),
  ],
  [
   via("East dock","-182,-90","-182,10","-145,10"),
   via("Lift bridge","145,10"),
   via("Forge Bay","190,10","145,10","145,-68","145,-90"),
   via("Batch Plant","214,-90","214,-150","190,-150","145,-150"),
   via("South ring","0,-150","-145,-150","-145,-90","-145,-68"),
  ],
  [
   via("Rolling rack","-28,-68","145,-68","145,10","145,150"),
   via("Dig turn","190,150","145,150","145,245"),
   via("High line","345,245","345,325"),
   via("Pit gallery","145,325","145,245","0,245","0,150"),
  ]
 ];
}
export const tourCard={
 id:"xl-seven-yards",class:"Mixed",name:"Seven Yards",start,laps:1,
 nativePreflight:data.courses[2].nativePreflight,legs:itinerary()
};
export function tour(state:State):Track{
 return courseLine(tourCard,0,state);
}

// Looking ahead along an out-and-back edge would put the camera target
// directly on top of the cab halfway to the flag. Pan through the turn while
// the cab is slowing, without changing the ruled path or the driver's input.
export function tourHeading(path:Track["path"],c:Driver){
 const lead=16;
 for(const i of [c.index,c.index+1]){
  const before=path[i-1],after=path[i];
  if(!before||!after||before.id!==after.id)continue;
  const left=after.start-c.s;
  if(Math.abs(left)>lead)continue;
  const p=.5-.5*left/lead,angle=Math.PI*p*p*(3-2*p),x=cos(angle),y=sin(angle);
  return {dx:before.dx*x-before.dy*y,dy:before.dy*x+before.dx*y};
 }
}
