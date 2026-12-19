export interface Env{
 DISCORD_CLIENT_ID?:string;DISCORD_CLIENT_SECRET?:string;DISCORD_BOT_TOKEN?:string;
 ROOMS:DurableObjectNamespace;BUDGET:DurableObjectNamespace;ASSETS:Fetcher;
 API_RATE:{limit(options:{key:string}):Promise<{success:boolean}>};
 ROOM_SECRET?:string;ROOM_LOCAL?:string;ROOMS_PER_DAY?:string;ROOMS_LIVE?:string;
}
type State={day:string,count:number,live:Record<string,number>};
function cap(value:string|undefined,fallback:number){
 if(value===undefined)return fallback;
 const n=Number(value);return Number.isSafeInteger(n)&&n>=0?n:0;
}
export function budget(env:Env,room:string,action:"reserve"|"release"){
 return env.BUDGET.get(env.BUDGET.idFromName("rooms")).fetch("https://gate/"+action+"/"+room);
}
export class BudgetGate{
 constructor(private ctx:DurableObjectState,private env:Env){}
 async fetch(req:Request){
  const [,action,room]=new URL(req.url).pathname.split("/");
  const now=Date.now(),day=new Date(now).toISOString().slice(0,10);
  const accepted=await this.ctx.storage.transaction(async txn=>{
   const data=await txn.get<State>("budget")??{day,count:0,live:{}};
   if(data.day!==day){data.day=day;data.count=0}
   for(const [id,end] of Object.entries(data.live))if(end<=now)delete data.live[id];
   if(action==="release")delete data.live[room];
   else{
    if(data.count>=cap(this.env.ROOMS_PER_DAY,500)||Object.keys(data.live).length>=cap(this.env.ROOMS_LIVE,40))return false;
    // Backstop abandoned allocations. Last start before 30 min, longest race + grace <=15 min.
    data.live[room]=now+45*60000;data.count++;
   }
   await txn.put("budget",data);return true;
  });
  return new Response(null,{status:accepted?204:429});
 }
}
