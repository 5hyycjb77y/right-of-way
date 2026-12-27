// Fair clock at 60 Hz. The wheel keeps its unloaded one-minute circuit.
// One full occupied circuit includes acceleration, braking and an optional hold.
const tau=2*Math.PI;
export const cabinName=(i:number)=>String(i+1).padStart(2,"0")+" "+(i===0?"Gold":i%2?"Red":"Pine");
const smooth=(t:number)=>t*t*(3-2*t);
export class WheelBoard {
 mode:"pass"|"coming"|"dock"|"open"|"board"|"ride"|"brake"|"leave"="pass";
 index=0;
 turn=0;
 age=0;
 private start=0;
 private distance=0;
 private duration=0;
 private skyline=false;
 laps=0;
 get aboard(){return ["board","ride","brake","leave"].includes(this.mode)}
 get deck(){return this.mode==="dock"?smooth(this.age/30):this.mode==="open"?1:this.mode==="board"?1-smooth(this.age/90):this.mode==="leave"?smooth(this.age/90):0}
 get button(){
  switch(this.mode){
   case "pass":return "Call car";
   case "dock":return "Opening…";
   case "coming":return "Calling…";
   case "open":return "Board";
   case "board":return "Boarding…";
   case "ride":return this.skyline?"Brake":"Stop at top";
   case "brake":return "Release brake";
   case "leave":return "Landing…";
  }
 }
 call(i:number){
  if(this.aboard)return;
  this.index=i;this.start=this.turn;this.age=0;
  this.distance=(((-i/12)*tau-this.turn)%tau+tau)%tau;
  this.duration=Math.max(36,Math.ceil(this.distance*52));
  this.mode="coming";
 }
 press(){
  switch(this.mode){
   case "pass":this.call(this.index);break;
   case "open":this.mode="board";this.age=0;break;
   case "ride":if(this.skyline||this.age>=540)this.mode="brake";else this.skyline=true;break;
   case "brake":this.mode="ride";break;
  }
 }
 reset(){this.mode="pass";this.age=0}
 step(){
  switch(this.mode){
   case "pass":this.turn=(this.turn+tau/3600)%tau;break;
   case "coming":
    this.turn=this.start+this.distance*smooth(++this.age/this.duration);
    if(this.age===this.duration){this.mode="dock";this.age=0;return true}
    break;
   case "dock":if(++this.age===30){this.mode="open";this.age=0}break;
   case "board":
    if(++this.age===90){this.start=this.turn;this.mode="ride";this.age=0;this.skyline=false}
    break;
   case "ride":
    this.turn=this.start+tau*smooth(++this.age/1080);
    if(this.skyline&&this.age===540)this.mode="brake";
    if(this.age===1080){this.mode="leave";this.age=0;this.laps++;return true}
    break;
   case "leave":if(++this.age===90){this.mode="open";this.age=0}break;
  }
  return false;
 }
}
