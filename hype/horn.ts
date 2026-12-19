export type Machine={rig:string,x:number,y:number,z?:number};
export type Tone=(from:number,to:number,seconds:number,volume:number)=>void;

// A short two-note chord on the existing effects output. Never call the
// safety signal, music controls or voice ducking for a social sound.
const pitches:Record<string,[number,number]>={
 flatbed:[196,247],tender:[139,185],broom:[349,440],reach:[165,220],telehandler:[247,311],
 mixer:[123,147],walker:[523,659],chair:[392,494],loader:[220,277]
};
export function horn(rig:string,metres:number,tone:Tone){
 const key=Object.keys(pitches).find(k=>rig.toLowerCase().includes(k))??"flatbed";
 const [low,high]=pitches[key];
 const level=.17/(1+Math.max(0,metres)/35);
 tone(low,low*.964,.22,level);
 tone(high,high*.978,.185,level*.72);
}
export function distance(a?:Machine,b?:Machine){
 return a&&b?Math.hypot(a.x-b.x,a.y-b.y,(a.z??0)-(b.z??0)):0;
}
