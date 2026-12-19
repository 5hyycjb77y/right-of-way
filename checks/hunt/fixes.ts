// zsh checks/hunt/run.sh fixes <first> <count>
// Models the proposed versioned rules as subclasses, so the hunt can show each fix closes its exploit
// before anyone touches game code. Omitting the rule is today's game: the subclasses with no rule
// must reproduce Driven's hash exactly (checked below on every seed).
import {Pool,serve,isWorker} from "./pool";
import {Driven,Input,seat} from "../../royale/driven";
import {posts} from "../../royale/roads";
import {R,final} from "../../royale/rules";
import type {Crew} from "../../royale/match";
import {writeFileSync,mkdirSync} from "node:fs";

// rules.lastWave (design): "hedge" = a renewal voucher is not redeemed while its crew holds a last-wave post scan;
// "premium" = a crew that renewed scores the Boundary post 2 points lower; "points4"/"points3" = the Boundary post
// is worth 4 or 3 for everyone; "hedge4" = hedge plus 4 points. Omitted = today.
type LastWave=undefined|"hedge"|"premium"|"points4"|"points3"|"hedge4"|"firstOnly"|"voucherCost"|"both";
// The rule lives outside the instance so it can never enter Match.hash(); Driven's constructor steps once before it is set.
const ruleOf=new WeakMap<object,LastWave>();
class Ruled extends Driven{
 constructor(seed:number,seats:number[],rule:LastWave){super(seed,seats,true,"fast");ruleOf.set(this,rule)}
 // The constructor's first step ran before #rule was set; that step is before any wave, so no rule applies yet.
 override observe(c:Crew){
  if(!["hedge","hedge4"].includes(ruleOf.get(this)!)||this.wave!==final||c.job?.kind!=="scan"||!c.voucher)return super.observe(c);
  c.voucher=false;super.observe(c);if(!c.spent)c.voucher=true;
 }
 // voucherCost: a kiosk renewal costs 2 points when it is issued.
 override mark(c:Crew,action:string,detail="",points=0,t=this.t,wave=this.wave){
  const rule=ruleOf.get(this);
  if((rule==="voucherCost"||rule==="both")&&action==="renewal")points-=2;
  super.mark(c,action,detail,points,t,wave);
 }
 override ticketPoints(c:Crew,p:any){
  const base=super.ticketPoints(c,p);
  const rule=ruleOf.get(this);
  if(this.wave!==final||p.id!==posts[2].id)return base;
  if(rule==="premium"&&(c.voucher||c.spent))return base-2;
  if(rule==="points4"||rule==="hedge4")return base-1;
  if(rule==="points3")return base-2;
  // firstOnly: the Boundary's 5 go to the first crew to bank it; later crews score the ordinary post value (2).
  if((rule==="firstOnly"||rule==="both")&&this.claims.some(x=>x.id===posts[2].id))return base-3;
  return base;
 }
}
// The adapter applies Left/Right before Cab, and a pick clears the kiosk toggle, so Cab rides with each pick.
function line(m:Driven,i:number,kiosk:boolean,pick:number,state:{sent:boolean}){
 let e=0;const c=m.crews[i];
 if(m.wave===final&&!c.done&&c.offers.length){
  const n=c.offers.length,cur=c.pick>=n?0:c.pick;
  if(pick>=0&&pick!==cur)e|=((cur+1)%n===pick?Input.Right:Input.Left)|(kiosk?Input.Cab:0);
  else if(kiosk&&!c.renew&&!c.voucher&&!c.spent&&!state.sent){state.sent=true;e|=Input.Cab}
 }
 for(const b of [Input.Left,Input.Right,Input.Cab])if(e&b)m.order(i,b);
}
function trial({first,count,role,rule,kiosk,pick}:{first:number,count:number,role:number,rule:LastWave,kiosk:boolean,pick:number}){
 let wins=0,alive=0,margin=0,same=0,botBoundary=0;
 for(let s=first;s<first+count;s++){
  const i=seat(s,role),m=new Ruled(s,[i],rule),st={sent:false};
  const ref=rule===undefined?new Driven(s,[i],true,"fast"):undefined,rs={sent:false};
  while(!m.finished){line(m,i,kiosk,pick,st);m.tick([Input.Gas]);if(ref){line(ref,i,kiosk,pick,rs);ref.tick([Input.Gas])}}
  if(ref)same+=+(ref.hash()===m.hash());
  const c=m.crews[i];wins+=+(m.winner===i);alive+=+!c.ko;margin+=c.score-Math.max(...m.crews.filter(x=>x.i!==i).map(x=>x.score));
  botBoundary+=m.log.filter(r=>r.i!==i&&r.action==="receipt"&&r.wave===final+1&&r.detail==="Boundary").length;
 }
 const k=(x:number)=>+(x/count).toFixed(3);
 return {role:R.roles[role],rule:rule??"today",line:(kiosk?"kiosk+":"")+(pick===2?"Boundary":pick<0?"default":"post"+pick),win:k(wins),alive:k(alive),margin:k(margin),botsBankingBoundary:k(botBoundary),...(rule===undefined?{omittedMatchesToday:same+"/"+count}:{})};
}
serve({trial});
if(!isWorker)(async()=>{
 const [f,n]=process.argv.slice(2),first=Number(f??6200),count=Number(n??300),pool=new Pool(),jobs=[];
 for(let role=0;role<8;role++)for(const rule of (process.env.HUNT_RULES?process.env.HUNT_RULES.split(",").map(x=>x==="today"?undefined:x):[undefined,"hedge","points4","points3","hedge4","firstOnly","voucherCost","both"]) as LastWave[])for(const [kiosk,pick] of [[false,-1],[true,2],[false,2]] as [boolean,number][])
  jobs.push({first,count,role,rule,kiosk,pick});
 const rows=await pool.map<any>("trial",jobs);
 for(const r of rows)console.log(JSON.stringify(r));
 mkdirSync("checks/out/hunt",{recursive:true});writeFileSync("checks/out/hunt/fixes-lastwave.json",JSON.stringify(rows));
 pool.close();
})();
