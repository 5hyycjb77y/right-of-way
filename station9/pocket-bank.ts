// SPDX-License-Identifier: Apache-2.0
// Whole microlitres. A depression is a store within its reach. The model
// diverts a share of existing runoff, never a second copy of the rain.
export function pocketBank(rows:readonly (readonly number[])[]){
 const cells=rows.map(([low,spill,capacity,area])=>({low,spill,capacity,area,held:0}));
 for(const p of cells)if(![p.capacity,p.area].every(x=>Number.isSafeInteger(x)&&x>0))throw Error("Invalid storage");
 const area=cells.reduce((a,p)=>a+p.area,0);
 const total=()=>cells.reduce((a,p)=>a+p.held,0);
 function admit(perSquareMetre:number){
  if(!Number.isSafeInteger(perSquareMetre)||perSquareMetre<0)throw Error("Invalid runoff");
  let captured=0;
  for(const p of cells){
   const q=Math.min(p.capacity-p.held,perSquareMetre*p.area);
   captured+=q;p.held+=q;
  }
  return captured;
 }
 // One intake at a time, in stable survey order. Any unused pump
 // capacity expires here. The caller credits the receiving reach once.
 function lift(limit:number){
  if(!Number.isSafeInteger(limit)||limit<0)throw Error("Invalid pump rate");
  let moved=0;
  for(const p of cells){
   const q=Math.min(p.held,limit-moved);
   p.held-=q;moved+=q;
   if(moved===limit)break;
  }
  return moved;
 }
 const save=()=>cells.map(p=>p.held);
 const valid=(a:unknown):a is number[]=>Array.isArray(a)&&a.length===cells.length&&
  cells.every((p,i)=>Number.isSafeInteger(a[i])&&a[i]>=0&&a[i]<=p.capacity);
 function restore(a:unknown){
  if(!valid(a))throw Error("Incompatible storage");
  cells.forEach((p,i)=>p.held=a[i]);
 }
 return {cells,area,total,admit,lift,save,valid,restore};
}
