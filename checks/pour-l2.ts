import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { newMatch, idle } from "../spine/match";
import { roster } from "../spine/bots";
import { Button, type CrewState, type Input } from "../spine/contract";
import { digest, checkpoint } from "../spine/history";
import { MIXER, LADLE } from "../works/mech/toys/pour";
import { crewBoxes } from "../works/mech/bodies";
import type { LiveBox } from "../works/mech/toys/solids";

type V = readonly [number, number, number];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function axes(yaw:number,pitch:number):V[] {
  const a=yaw*Math.PI/180,b=pitch*Math.PI/180,c=Math.cos(a),s=Math.sin(a),u=Math.cos(b),v=Math.sin(b);
  return [[c*u,s*u,-v],[-s,c,0],[c*v,s*v,u]];
}
/** Independent SAT at accepted endpoints, not the native swept motion implementation. */
function disjoint(a:LiveBox,b:LiveBox) {
  const A=axes(a.yaw,a.tilt),B=axes(b.yaw,b.tilt);
  const t:V=[b.centre[0]-a.centre[0],b.centre[1]-a.centre[1],b.centre[2]-a.centre[2]];
  return [...A,...B,...A.flatMap(x=>B.map(y=>cross(x,y)))].some(u =>
    Math.hypot(...u)>1e-9 && Math.abs(dot(t,u)) >
      A.reduce((k,v,i)=>k+Math.abs(dot(v,u))*a.size[i]!/2,0)+
      B.reduce((k,v,i)=>k+Math.abs(dot(v,u))*b.size[i]!/2,0)+1e-7);
}
function crew(id:string,index:number,x:number,y:number,h:number,mixer=false):CrewState {
  const r=roster()[index]!;
  return {...r,id,team:index,human:true,pose:{x,y,z:0,h,level:"works-yard"},zones:["works-yard"],v:0,
    ...(mixer?{def:{...MIXER,cabX:0}}:{})};
}
const hold=(slot:number):Input=>({...idle,buttons:Button.Use,action:{elementId:"works-ladle",slot}});
const gas:Input={...idle,throttle:1};
const start=204000, y=5000, untilNear=start+10000;

async function run(seed:number,replay?:readonly { tag:string;mixerY?:number;slot?:number;throttle?:boolean }[]) {
  const op=crew("operator",0,-500000,350000,0);
  const mixer=crew("mixer",1,start+5400+(seed%5)*80,y-2800+(seed%7)*40,90,true);
  const spawn={x:mixer.pose.x,y:mixer.pose.y,h:mixer.pose.h};
  const game=await newMatch(seed,[op,mixer],undefined,undefined,{map:"works",mode:"the-pour",customGrid:true,pourL2:1});
  const f=game.yard!.crane;
  const tape:{ tag:string;mixerY?:number;slot?:number;throttle?:boolean }[]=[];
  let endpoint=0,pairs=0,moves=0, travel=0, turn=0;
  const pos=()=>[f.x,f.angle] as const;
  const calls=()=>game.m.log.filter(e=>e.call?.text.startsWith("Crane waiting")||e.call?.text.startsWith("Tip stopped"));
  async function tick(row:typeof tape[number]) {
    tape.push(row);
    if(row.mixerY!==undefined){
      mixer.pose={...mixer.pose,x:untilNear+2300+(seed%5)*10,y:row.mixerY,h:90};mixer.v=0;
    }
    const [x,angle]=pos(), first=game.m.log.length;
    await game.step({[op.id]:row.slot===undefined?idle:hold(row.slot),[mixer.id]:row.throttle?gas:idle});
    const step=game.m.log.slice(first);
    if (x!==f.x||angle!==f.angle) {
      moves++;
      const ladle=f.boxes().find(b=>b.id===LADLE)!;
      for (const c of [mixer,op]) for (const l of crewBoxes(c)) {
        assert(l.kind==="box");
        const q=[l.x,l.y,l.z];
        const box:LiveBox={id:l.id,centre:q.map(([u,v])=>(u+v)/2) as unknown as V,
          size:q.map(([u,v])=>v-u) as unknown as V,yaw:l.rotDeg??0,tilt:0};
        pairs++;
        assert(disjoint(ladle,box),"Accepted ladle/machine overlap: "+JSON.stringify({seed,tick:game.m.tick,ladle,box}));
      }
      endpoint++;
    }
    for(const e of step)if(e.call?.text.startsWith("Crane waiting")||e.call?.text.startsWith("Tip stopped")){
      assert.deepEqual(pos(),[x,angle],"Refused motion must not accept a prefix");
      assert.equal(e.call.basis,"certified");
      const d=e.call.detail as {elementId:string;machineIds:string[];blockers:string[];motion:string};
      assert.equal(d.elementId,LADLE);
      assert(d.machineIds.includes("mixer")&&d.blockers.some(id=>id.startsWith("held/mixer/")),JSON.stringify(e.call));
      assert.equal(e.call.ref,d.motion==="carry"?"bim-lint/src/moves.ts:291":"bim-lint/src/moves.ts:425");
      if(d.motion==="carry")travel++;else turn++;
    }
  }
  async function wait(tag:string,when:()=>boolean,max:number,throttle=false){
    for(let i=0;i<max&&!when();i++)await tick({tag,throttle});
    assert(when(),JSON.stringify({seed,tag,tick:game.m.tick,hold:f.hold,forge:f.state(),mixer:mixer.pose}));
  }
  try{
    if(replay) for(const row of replay)await tick(row);
    else {
      await tick({tag:"load",slot:0});
      await wait("load cooldown",()=>game.m.tick>=30,40);
      await tick({tag:"ask to carry",slot:1});
      await wait("expect native carry refusal",()=>travel>0,20);
      assert.equal(f.x,start);
      await wait("mixer drives clear",()=>mixer.pose.y>y+7000,400,true);
      await wait("crane resumes",()=>f.x===untilNear,175);
      await tick({tag:"fixture puts mixer beside receiver",mixerY:y});
      await tick({tag:"ask to tip",slot:3});
      await wait("expect native tip refusal",()=>turn>0,30);
      assert.equal(f.angle,0);
      await tick({tag:"fixture vacates receiver",mixerY:y+14000});
      await wait("accepted tip",()=>f.state().receipts.length===1,145);
    }
    const receipt=f.state().receipts[0]!;
    assert(travel>0&&turn>0&&receipt&&f.angle===105&&moves===endpoint);
    const heat=f.state().heat!;
    assert.equal(heat.basis,"game-rule");
    assert.equal(heat.untilTick-receipt.tick,120);
    const heatCall=game.m.log.find(e=>e.call?.text==="Pour heat hold · 2 s game rule")?.call;
    assert.equal(heatCall?.basis,"game-rule");assert.equal(heatCall?.ref,undefined);
    assert.equal(game.m.log.filter(e=>e.modeEvent?.kind==="pour").length,0,"Do not mint a scored concrete delivery from the Forge game inventory");
    const rows=calls().map(e=>[e.tick,e.call]);
    const output={seed,spawn,tape,endpoint,pairs,travel,turn,rows,receipt,heat,checkpoint:checkpoint(game.m)};
    const receiptDigest=digest(output);
    // A separate control after the sealed tape. Reach the last protected tick
    // and the exact first unprotected tick on the live match clock.
    const probe=crew("heat-test",1,heat.x,heat.y+6200,90,true);
    const remote=crew("remote",1,heat.x,heat.y+30000,90,true);
    assert(f.heatHolds(probe)); assert(!f.heatHolds(remote));
    assert.equal(game.m.log.at(-1)?.call?.basis,"game-rule");
    assert.equal(game.m.log.at(-1)?.call?.ref,undefined);
    while(game.m.tick<heat.untilTick-1)
      await game.step({[op.id]:idle,[mixer.id]:idle});
    assert(f.heatHolds(probe));
    await game.step({[op.id]:idle,[mixer.id]:idle});
    assert.equal(game.m.tick,heat.untilTick); assert(!f.heatHolds(probe));
    return {...output,digest:receiptDigest};
  } finally { game.close(); }
}
async function main(){
  const a=await run(5312);
  const b=await run(5312,a.tape);
  assert.deepEqual(a,b);
  const rows=[a];
  for(const seed of [5313,5315])rows.push(await run(seed));
  const actual=a.digest;
  const pinned="5cd5c80256077420e729f491e210bdd97761a9af6798f381684351e4a010ad5a";
  assert.equal(actual,pinned,"L2 tape digest changed");
  writeFileSync(process.argv[2]??"checks/out/pour-l2.json",JSON.stringify({ version:1,tape:a,controls:rows.map(({seed,endpoint,pairs,travel,turn,digest})=>({seed,endpoint,pairs,travel,turn,digest}))},null,2)+"\n");
  console.log(JSON.stringify({digest:actual,controls:rows.map(({seed,endpoint,pairs,travel,turn})=>({seed,endpoint,pairs,travel,turn}))}));
}
void main().catch(error=>{console.error(error);process.exitCode=1});
