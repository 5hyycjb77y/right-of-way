// Optional Works XL-only game rules. Never used to admit a native route.
export const ROLE_POOL=["walker","chair","flatbed","tender","broom","reach","telehandler","mixer"] as const;
export type Role=typeof ROLE_POOL[number];
export type Options={seed:number; near?:boolean; kiosk?:boolean; chairOnly?:boolean};
export const KIOSK_SERVICE=180; // Three seconds at rest on the XL clock.
export const KIOSK_GRACE=9*60; // One use, consumed on returning inside (or KO).
export function keyed(seed:number,...parts:number[]){
 let h=seed|0;for(const k of parts){h=Math.imul(h^k,0x45d9f3b);h^=h>>>16}return h>>>0;
}
export function startRoles(seed:number,interactive?:string){
 const roles:Role[]=[...ROLE_POOL];
 if(interactive){
  const i=roles.indexOf(interactive==="driver"?"flatbed":interactive as Role);
  if(i>=0)[roles[0],roles[i]]=[roles[i],roles[0]];else throw Error("Unknown XL role");
 }
 for(let i=roles.length-1;i>(interactive?1:0);i--){
  const start=interactive?1:0,j=start+keyed(seed,100+i)%(i+1-start);
  [roles[i],roles[j]]=[roles[j],roles[i]];
 }
 return roles;
}
export function nearSlots(roles:readonly Role[],n:boolean){
 const slots=roles.map((_,i)=>i);
 if(!n)return slots;
 const w=roles.indexOf("walker"),c=roles.indexOf("chair");
 const rest=slots.filter(i=>i!==w&&i!==c);
 return slots.map(i=>i===w?0:i===c?1:rest.indexOf(i)+2);
}
