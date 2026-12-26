// Dot's placement list. World metres, not model-local coordinates. Include only
// wood or a slowing bush. A crown, a blade of grass or a painted card is soft.
export type TreeSolid={id:string;kind:"trunk"|"bush";x:number;y:number;bottom:number;top:number;radius:number};
export const treeSolids:readonly TreeSolid[]=[];

export function vegetation(list:readonly TreeSolid[]){
 const buckets=new Map<number,TreeSolid[]>(),key=(x:number,y:number)=>Math.floor(x/8)*4096+Math.floor(y/8);
 const trucks=[];
 for(const t of list){
  if(![t.x,t.y,t.bottom,t.top,t.radius].every(Number.isFinite)||t.radius<=0||t.top<=t.bottom)throw Error("Invalid tree "+t.id);
  const r=t.radius+2.4;
  for(let i=Math.floor((t.x-r)/8);i<=Math.floor((t.x+r)/8);i++)
   for(let j=Math.floor((t.y-r)/8);j<=Math.floor((t.y+r)/8);j++){
    const k=i*4096+j;let b=buckets.get(k);if(!b)buckets.set(k,b=[]);b.push(t);
   }
  if(t.kind==="trunk"){
   const span=(x:number):[number,number]=>[Math.floor((x-t.radius)*1000),Math.ceil((x+t.radius)*1000)];
   trucks.push({kind:"box" as const,id:"Tree "+t.id,x:span(t.x),y:span(t.y),z:[Math.floor(t.bottom*1000),Math.ceil(t.top*1000)] as [number,number]});
  }
 }
 function touches(kind:TreeSolid["kind"],x:number,y:number,z:number,top:number,r:number){
  const b=buckets.get(key(x,y));if(!b)return false;
  for(const t of b)if(kind===t.kind&&z<t.top&&top>t.bottom&&(x-t.x)**2+(y-t.y)**2<(r+t.radius)**2)return true;
  return false;
 }
 return {touches,trucks};
}
export const forest=vegetation(treeSolids);
