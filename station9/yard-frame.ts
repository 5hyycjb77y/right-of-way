// Authored in game metres. The same lower rails define visible and solid bays.
export const frame={half:1.01,side:.11,depth:.77,mid:.1,deck:2.1};
export const grand={x:197,y:431,width:6,start:-1.94,back:1.62,aisle:1.2};
export const steps=[-1.94,-1.73,-1.52,-1.18,-.84,-.5,-.16,.18,.52,.86,1.2]
 .map((v,i,a)=>({v,end:a[i+1]??grand.back,top:(i+1)*.16,bench:i>=2&&i%2===0}));
export function benchTop(x:number,y:number){
 const u=Math.abs(x-grand.x),v=y-grand.y;
 if(u>grand.width/2||v<grand.start||v>grand.back)return undefined;
 let high=0;
 for(const step of steps){
  if(v<step.v)break;
  if(step.bench||u<=grand.aisle/2)high=step.top;
 }
 return high;
}
export function benchHit(x:number,y:number,lo:number,hi:number,r:number){
 const u=Math.abs(x-grand.x),v=y-grand.y;
 if(v+r>=grand.back-.09&&v-r<=grand.back&&lo<2.43&&u<=grand.width/2+r)return true;
 // Legs move onto the next tread; don't let its riser close the stairs.
 if(r<=.28&&hi-lo<=1.8&&u<=grand.width/2&&v<grand.back){
  const top=benchTop(x,y)??0;
  return top>lo;
 }
 return steps.some(s=>u<r+(s.bench?grand.width:grand.aisle)/2&&v+r>s.v&&v-r<grand.back&&lo<s.top);
}
