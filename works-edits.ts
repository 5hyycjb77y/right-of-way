// One scene handoff between fixed steps. The queue, due ticks and rig
// controllers stay on the original bank. The sealed next model gets full
// revalidation before it can be published, including the cartography and hub.
import type {Call,Input,Match} from "./spine/contract";
import {Button} from "./spine/contract";
import {connect} from "./spine/sync";
import {modelSha} from "./spine/history";
import {createWorksDrive,worksSight} from "./works-drive";
import {asWorksMatch} from "./works-patches/yard-delivery";
import {commitD17Swap,prepareD17Swap,type D17SwapPlan} from "./works-patches/d17-host";
import type {WorksYard} from "./works-yard";

type Model=Match["model"];
type Hub=Awaited<ReturnType<typeof connect>>;
type Scene={hub:Hub;fixed:Model;roads:ReturnType<typeof createWorksDrive>};
type Stage="open"|"cut"|"boxed";
type Pending={tick:number;crew:string;plan?:D17SwapPlan<Scene>;refusal?:Call};

export function liveEdits(m:Match,yard:WorksYard,base:Model,getHub:()=>Hub,publish:(next:Scene)=>void){
 // Only the commissioned dynamic model instances are driven by the bank.
 // Newly added protection, terrain and all retained road bodies go through
 // the normal native drive reader and beam index on each candidate.
 const baseline=m.model;
 const operated=new Set(Object.keys(m.model.elements).filter(id=>!base.elements[id]));
 let pending:Pending|undefined;
 const stage=():Stage=>m.state.worksTrench?.stage??"open";
 const bridgeDown=()=>{
  const b=m.mech.get("d10-bridge-leaf");
  return !!b&&b.value===0&&b.target===0;
 };
 m.state.worksTrench={stage:"open",driveObstacles:[]};
 const current=()=>({baseline,model:m.model,crews:m.crews,bridgeDown:bridgeDown(),stage:stage()});
 function validate(next:Model){
  const old=m.model;
  try{
   // No await or step occurs inside the binding. W2B drivers require the
   // same match identity. This also preserves the scheduler's queue.
   m.model=next;
   yard.bank.onModelChange(asWorksMatch(m));
   yard.obstacles();
  }finally{m.model=old}
 }
 async function prepareScene(next:Model){
  const fixed:Model={...next,elements:Object.fromEntries(Object.entries(next.elements).filter(([id])=>!operated.has(id))),
   connections:next.connections.filter(c=>!operated.has(c.a.elementId)&&!operated.has(c.b.elementId))};
  const roads=createWorksDrive(fixed);
  worksSight(fixed,{x:145000,y:130000,z:500},{x:145000,y:134000,z:500});
  modelSha(next);
  const hub=await connect(next,m.crews.map(c=>c.id));
  Object.assign(hub.metrics,getHub().metrics);
  try{validate(next)}catch(error){hub.close();validate(m.model);throw error}
  return {hub,roads,fixed};
 }
 function requested(frame:Record<string,Input>){
  return m.crews.find(c=>{
   const i=frame[c.id];
   return i&&(i.buttons&Button.Use)&&i.action?.elementId==="works-trench"&&c.holdUntil<=m.tick&&m.tick>=(m.state.ready[c.id+"/"+Button.Use]??0);
  });
 }
 async function prepare(frame:Record<string,Input>){
  const c=requested(frame);
  if(!c)return;
  if(pending)throw Error("Wait for the prepared Works edit");
  const action=stage()==="open"?"cut":stage()==="cut"?"box":"backfill";
  const tick=m.tick;
  const result=await prepareD17Swap({...current(),action,prepareScene});
  pending=result.ok?{tick,crew:c.id,plan:result.plan}:{tick,crew:c.id,refusal:result.call};
 }
 function begin(frame:Record<string,Input>){
  const edit=pending;
  if(!edit)return;
  pending=undefined;
  const c=requested(frame);
  const refuse=(call:Call)=>{
   if(edit.plan){edit.plan.scene.hub.close();validate(m.model)}
   m.log.push({tick:m.tick,crew:edit.crew,call});
  };
  if(m.tick!==edit.tick||c?.id!==edit.crew)return refuse({basis:"game-rule",text:"Trench held · frame changed"});
  if(!edit.plan)return refuse(edit.refusal!);
  const checked=commitD17Swap(edit.plan,current());
  if(!checked.ok)return refuse(checked.call);
  const p=checked.transition,old=getHub();
  m.model=p.next;
  publish(p.scene);
  m.state.worksTrench=p.state;
  const kind=p.event.kind;
  m.seq+=p.commands.length;
  m.log.push({tick:m.tick,crew:c.id,call:{...p.call,text:kind+" · "+p.call.text,
   detail:{...p.event,basis:p.call.basis,witness:p.call.detail,commands:p.commands.map(x=>x.type),sha:modelSha(m.model)}}});
  old.close();
 }
 return {prepare,begin,close:()=>pending?.plan?.scene.hub.close()};
}
