export function clamp(n:number,low:number,high:number){
 if(!Number.isFinite(n))throw RangeError("Non-finite Demo Day value");
 return Math.max(low,Math.min(high,n))||0;
}
export const dt=1/60;
