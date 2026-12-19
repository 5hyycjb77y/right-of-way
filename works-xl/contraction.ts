import {xl,edges,points,data,place,segment,preflight,Key,type Segment,type State} from "./track";
import {keyed,startRoles,nearSlots,KIOSK_GRACE,KIOSK_SERVICE,type Options,type Role} from "./foot-pilot";
const rules=data.royale,keys=Object.keys(points),adj=new Map<string,Segment[]>();
for(const k of keys)adj.set(k,[]);
export const closed=new Set(Object.values(data.forks).flatMap(f=>(f.lines as Record<string,string[]>)[f.controlled]));
for(const [id,e] of Object.entries(edges)){
 if(xl.alwaysKeepToyBlockedParentLaneIds.includes(e.laneId))closed.add(id);
 if(closed.has(id))continue;
 for(const a of [e.a,e.b])adj.get(a)!.push(segment(id,a));
}
const cache=new Map<string,ReturnType<typeof search>>();
function search(origin:string){
 const open=new Set(keys),dist:Record<string,number>={},prev:Record<string,Segment>={};
 for(const k of keys)dist[k]=Infinity;dist[origin]=0;
 while(open.size){
  let a="";for(const k of open)if(!a||dist[k]<dist[a])a=k;open.delete(a);
  if(!isFinite(dist[a]))break;
  for(const p of adj.get(a)!)if(dist[p.b]>dist[a]+p.len){dist[p.b]=dist[a]+p.len;prev[p.b]=p}
 }
 return {dist,prev};
}
function tree(a:string){if(!cache.has(a))cache.set(a,search(a));return cache.get(a)!}
export const radius=tree(rules.center).dist;
const near=keys.filter(k=>isFinite(radius[k])).sort((a,b)=>radius[a]-radius[b]||points[a][0]-points[b][0]||points[a][1]-points[b][1]);
export const starts=near.slice(0,8);
export const distance=(p:Segment,s:number)=>Math.min(radius[p.a]+s,radius[p.b]+p.len-s);
function next(a:string,b:string){if(a===b)return;const t=tree(a);let p=t.prev[b];while(p&&p.a!==a)p=t.prev[p.a];return p}
function entrant(i:number){
 return {i,node:starts[i],edge:undefined as Segment|undefined,s:0,score:0,ko:false,out:0,shuttle:i>1,board:0,target:"",paid:false,claim:0,job:undefined as Role|undefined,finishRole:undefined as Role|"shuttle"|undefined,
   service:0,voucher:false,spent:false,kioskUsed:false,wasOutside:false};
}
export type Entrant=ReturnType<typeof entrant>;
export class Contraction{
 tick=0;crews=starts.map((_,i)=>entrant(i));wave=-1;active=-1;winner=-1;events:(number|string)[][]=[];
 constructor(public state:State,public watch=false,public role="walker",public pilot?:Options){
  preflight(state);
  if(!pilot){if(role==="driver")this.crews[0].shuttle=true;return}
  const roles=startRoles(pilot.seed,watch?undefined:role),slots=nearSlots(roles,!!pilot.near);
  for(const c of this.crews){c.job=c.finishRole=roles[c.i];c.node=starts[slots[c.i]];
   c.shuttle=c.job!=="walker"&&c.job!=="chair";
   this.events.push([0,c.i,"start-role",c.job,c.node]);
  }
 }
 chairLocked(c:Entrant){return !!this.pilot?.chairOnly&&c.job==="chair"}
 get done(){return this.tick>=rules.matchEndS*60}
 pos(c:Entrant){const [x,y]=points[c.node];return c.edge?place(c.edge,c.s):{x,y,dx:1,dy:0}}
 get limit(){return rules.radiiM[this.active]??Infinity}
 assign(c:Entrant,home=false){
  const from=c.edge?.b??c.node,range=rules.radiiM[this.wave];
  const choices=near.filter(k=>k!==from&&radius[k]<range&&tree(from).dist[k]<(c.shuttle?430:73));
  const j=this.pilot?keyed(this.pilot.seed,c.i,this.wave,41):c.i*7+this.wave*3+5;
  c.target=home||this.wave===4?rules.center:choices[j%choices.length]??rules.center;
  if(!home&&this.pilot?.kiosk&&this.wave>=2&&!c.shuttle&&!c.kioskUsed&&this.watch){
   const center=tree(from).dist[rules.center],close=rules.closeS[this.wave]*60;
   // Let a nearby unmounted bot exercise the same service action as the player.
   if(center<=45&&this.tick+Math.ceil(center/1.55*60)+KIOSK_SERVICE<close)c.target=rules.center;
  }
 }
 protected admits(_crew:Entrant,_distance:number){return true}
 step(key=0){
  if(this.done)return;
  const w=rules.noticeS.indexOf(this.tick/60);
  if(w>=0){this.wave=w;for(const c of this.crews){c.paid=false;this.assign(c)}}
  this.tick++;const close=rules.closeS.indexOf(this.tick/60);
  if(close>=0){this.active=close;this.events.push([this.tick,"close",this.limit])}
  for(const c of this.crews){
   if(c.ko)continue;
   const bot=this.watch||c.i>0;
   if(!this.chairLocked(c)&&!c.shuttle&&this.tick<=600&&(bot||key&Key.Pickup)&&!c.board){c.board=this.tick+180;this.events.push([this.tick,c.i,"pickup"])}
   if(c.board===this.tick){c.shuttle=true;if(this.pilot)c.finishRole="shuttle";this.assign(c)}
   if(this.pilot?.kiosk&&!c.shuttle&&!c.kioskUsed&&!c.edge&&c.node===rules.center&&this.wave>=2
    &&(bot&&c.target===rules.center||!bot&&key&Key.Pickup)){
    c.kioskUsed=true;c.service=this.tick+KIOSK_SERVICE;this.events.push([this.tick,c.i,"kiosk-begin",c.service]);
   }
   if(c.service===this.tick){c.voucher=true;this.events.push([this.tick,c.i,"kiosk-issued",KIOSK_GRACE])}

   if(!bot&&key&Key.Left)this.assign(c,true);
   if(!bot&&key&Key.Right)this.assign(c);
   if(c.service<=this.tick&&c.board<=this.tick&&(bot||key&Key.Gas)&&!(key&Key.Brake)){
    c.edge??=next(c.node,c.target);
    if(c.edge){
     const distanceM=(c.shuttle?8.4-c.i*.12:1.55)/60;
     if(this.admits(c,distanceM))c.s+=distanceM;
     if(c.s>=c.edge.len){c.node=c.edge.b;c.edge=undefined;c.s=0}
    }
    if(!c.edge&&c.node===c.target&&!c.paid&&this.tick<=rules.hornS*60){
     c.paid=true;c.score+=c.node===rules.center?1:2;if(this.wave===4)c.claim=this.tick;
     this.events.push([this.tick,c.i,"scan",c.node,c.score]);
    }
   }
   const r=c.edge?distance(c.edge,c.s):radius[c.node];
   const outside=r>this.limit;
   if(c.wasOutside&&!outside&&c.voucher&&c.out>=rules.continuousGraceS[this.active]*60){
    c.voucher=false;c.spent=true;this.events.push([this.tick,c.i,"kiosk-spent"]);
   }
   c.wasOutside=outside;c.out=outside?c.out+1:0;
   const grace=rules.continuousGraceS[this.active]*60+(c.voucher?KIOSK_GRACE:0);
   if(c.out&&c.out>=grace){c.ko=true;this.events.push([this.tick,c.i,"out"])}

  }
  const live=this.crews.filter(c=>!c.ko);
  if(this.tick===rules.hornS*60){
   const order=live.filter(c=>c.claim).sort((a,b)=>a.claim-b.claim);
   if(order[0]&&order[0].claim!==order[1]?.claim){order[0].score+=2;this.events.push([this.tick,order[0].i,"first"])}
  }
  if(this.done)this.winner=live.sort((a,b)=>b.score-a.score||(a.claim||Infinity)-(b.claim||Infinity)||a.i-b.i)[0]?.i??-1;
 }
}
