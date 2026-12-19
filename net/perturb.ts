// Test-only fault injection. No production import. The callback must be
// synchronous. Never leave a modified Math binding on the host or another seat.
export function perturb(period:number,quantizer=false){
 const buf=new DataView(new ArrayBuffer(8));
 let calls=0,flips=0;
 const wrapped=Object.create(Math);
 // The course uses bounded trig. Include the speed quantizer as a positive
 // control so the every-call trial changes gameplay even on straight roads.
 for(const name of ["sin","cos","tan","atan","atan2","asin","acos","hypot","pow","log10","round"] as const){
  if(name==="round"&&!quantizer)continue;
  const original=Math[name] as (...args:number[])=>number;
  wrapped[name]=(...args:number[])=>{
   const value=original(...args);
   if(++calls%period||!Number.isFinite(value))return value;
   flips++;
   buf.setFloat64(0,value);buf.setUint32(4,buf.getUint32(4)^1);
   return buf.getFloat64(0);
  };
 }
 return {
  run<T>(fn:()=>T){
   const native=globalThis.Math;
   try{globalThis.Math=wrapped;return fn()}finally{globalThis.Math=native}
  },
  stats:()=>({calls,flips})
 };
}
