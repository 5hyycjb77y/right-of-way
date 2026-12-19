export const cupStorage="row/works-dual/1";
export type Cup={round:number;grid:number;totals:number[]};
export function cup():Cup{
 try{const c=JSON.parse(localStorage.getItem(cupStorage)??"null");
 if(Number.isInteger(c?.round)&&c.round>=0&&c.round<=3&&c.totals?.length===8&&c.totals.every(Number.isSafeInteger))return c}catch{}
 return {round:0,grid:0,totals:Array(8).fill(0)};
}
export function cupLabel(){
 const c=cup();
 return c.round===3?"Cup complete · "+c.totals[0]+" pts. Start a fresh cup on the plan.":"Cup race "+(c.round+1)+" / 3 · "+c.totals[0]+" pts";
}
