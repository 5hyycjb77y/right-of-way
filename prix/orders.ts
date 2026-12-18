export const depots=[0,2,5,7];
// Game-rule odds, by place. The last card is information only.
export const weights=[[1,1,1,13],[2,2,2,10],[3,3,3,7],[4,4,4,4],[5,5,5,3],[6,6,6,2],[7,7,7,1],[8,8,8,1]];
export const orders=["Raise Bridge","Call Train","Close Bay","Spotter Ping"];
export const keys=["H","X","O"];
export function draw(place:number,roll:number,gapM:number,bagged:boolean,gate:number,bell=false){
 if(bagged)return 3;
 const row=weights[place].map((w,j)=>j===0&&gate>=(bell?4:1)||j===2&&gate>=(bell?7:4)?0:w+(j===3?0:Math.min(4,Math.floor(gapM/12))));
 let ticket=roll%row.reduce((a,b)=>a+b);
 for(let j=0;j<4;j++){ticket-=row[j];if(ticket<0)return j}
 throw Error("Bad order draw");
}
