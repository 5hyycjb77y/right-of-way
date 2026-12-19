// One persistent deadline covers room expiry, opening and pending resumes.
export const minute=60000;
export type Reservation={jti:string,sponsor:string,exp:number,member?:number,grant?:string};
export type Lifetime={
 night?:import("../night/room").Night,serial?:number,
 discord?:string,
 leader?:string,hostDue?:number,crewExp?:number,
 round?:number,format?:string,seed?:number,crew?:string,holds?:Record<number,{jti:string,until:number}>,removed?:string[],
 room?:string,agents?:Record<number,Reservation>,sponsors?:Record<string,number[]>,admitted?:Record<number,string>,born:number,empty?:number,last:number,hard:number,startBy?:number};
export function lifetime(now:number):Lifetime{
 return {born:now,last:now,empty:now,hard:now+5*minute};
}
export function expires(l:Lifetime){
 return Math.min(l.hard,l.last+5*minute,l.empty===undefined?Infinity:l.empty+2*minute);
}
// Only an actively advancing game needs a high frequency clock. Idle rooms
// have no JS timer and can hibernate between messages.
export class FrameClock{
 private timer?:ReturnType<typeof setTimeout>;
 stop(){clearTimeout(this.timer);this.timer=undefined}
 at(due:number,run:()=>void){
  this.stop();
  this.timer=setTimeout(run,Math.max(1,due-Date.now()));
 }
}
