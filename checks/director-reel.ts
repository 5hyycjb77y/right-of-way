import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {gunzipSync,gzipSync} from "node:zlib";
import {join} from "node:path";
import {cameraPathSchema,cameraPathDurationSec} from "../../../moves-answer/packages/bim-kernel/src/camera-path";
import {digest} from "../spine/history";
import {Race,Key} from "../prix/race";
import {survey} from "../prix/course";
import {auditPath,caption,direct,eyeInObstacle,eyeInActor,type Mark,type Recorded} from "../spectate/director";
import {recordClassic,recordDriven,replayClassic,replayDriven,replayGp,replayRoom,type GpTape,type ClassicTape,type DrivenTape} from "../spectate/director-replay";
import type {Tape} from "../net/protocol";
const output=process.argv[3]??"checks/out/director-reel";
const json=(file:string)=>JSON.parse(file.endsWith(".gz")?gunzipSync(readFileSync(file)).toString("utf8"):readFileSync(file,"utf8"));
const save=(name:string,obj:unknown)=>writeFileSync(join(output,name),JSON.stringify(obj,null,2)+"\n");
const gzip=(name:string,obj:unknown)=>writeFileSync(join(output,name),gzipSync(JSON.stringify(obj)));
const archivedGp=json("Finish.json") as GpTape;
const archivedTrace=json("checks/fixtures/items-ticks.json.gz") as string[];
const room=json("checks/fixtures/net-away-v2.json.gz") as Tape;
mkdirSync(output,{recursive:true});
const fixtures=process.env.DIRECTOR_TAPES;
function scenario<T>(file:string,record:()=>T):T{
 if(!fixtures)return record();
 const path=join(fixtures,file);
 if(!existsSync(path))throw Error("Missing saved native input: "+file);
 return json(path) as T;
}
function testProbe(){
 const rect={kind:"box" as const,id:"rotated-test",x:[-1000,1000] as const,y:[-100,100] as const,z:[0,1000] as const,rotDeg:90};
 assert(eyeInObstacle({x:0,y:850,z:450},rect,0));
 assert(!eyeInObstacle({x:850,y:0,z:450},rect,0));
 assert(!eyeInObstacle({x:0,y:0,z:1001},rect,0));
 assert(eyeInActor({x:0,y:800,z:500},{seat:0,rig:"tender",at:{x:0,y:0,z:0},headingDeg:90,layers:[{id:"deck",x:[-1000,1000],y:[-100,100],z:[0,1000]}],speed:0,active:true},0));
 const post={kind:"post" as const,id:"post-test",at:[0,0] as const,radius:100,z:[0,1000] as const};
 assert(eyeInObstacle({x:70,y:70,z:500},post,0));
 assert(!eyeInObstacle({x:80,y:80,z:500},post,0));
 const impostor:Mark={tick:1,seat:0,kind:"blocked",basis:"certified",source:{basis:"sampled",ordinal:0,stream:"gp-events",proofId:"a".repeat(64)}};
 assert(!/certified/i.test(caption(impostor)));
 assert(!/certified/i.test(caption({...impostor,source:{...impostor.source,basis:"certified",proofId:undefined}})));
 assert(/certified/i.test(caption({...impostor,source:{...impostor.source,basis:"certified"}})));
}
testProbe();
function analyze(trace:Recorded){
 const reel=direct(trace);
 assert.equal(reel.status,"ready",trace.id+" needed five admissible shots");
 assert.equal(reel.shots.length,5);
 assert.equal(reel.reelSeconds,30);
 const counts:Record<string,number>={};
 for(const m of trace.timeline)counts[m.kind]=(counts[m.kind]??0)+1;
 for(const [i,s] of reel.shots.entries()){
  cameraPathSchema.parse(s.path);assert.equal(cameraPathDurationSec(s.path),6);
  assert.equal(s.inSec,i*6);assert.equal(s.outSec,(i+1)*6);
  assert(s.cueTick>=s.sourceStartTick&&s.cueTick<=s.sourceEndTick);
  if(i)assert(s.cueTick-reel.shots[i-1]!.cueTick>=180);
  const a=auditPath(trace,s.seat,s.sourceStartTick,s.path,reel.axisSide);
  assert.deepEqual(a,{samples:181,obstacleHits:0,actorHits:0,axisViolations:0});
  if(/certified/i.test(s.caption)){
   assert.equal(s.evidence.basis,"certified");assert.equal(s.evidence.stream,"gp-events");
   assert.equal(archivedGp.events[s.evidence.ordinal]?.proof?.id,s.evidence.proofId);
  }
 }
 // Negative camera check: every declared world frame now places the eye inside this
 // artificial prism. Test the real camera sampler/auditor without altering the game.
 const shot=reel.shots[0]!,p=shot.path.keyframes[0]!.eyeMm;
 const injected={id:"camera-audit-control",kind:"box" as const,x:[p.x-50,p.x+50] as const,y:[p.y-50,p.y+50] as const,z:[p.z-50,p.z+50] as const};
 assert(auditPath({...trace,obstacles:[...trace.obstacles,injected]},shot.seat,shot.sourceStartTick,shot.path,reel.axisSide).obstacleHits>0);
 save(trace.id+"-shot-list.json",reel);
 const tally={id:trace.id,ticks:trace.endTick,poses:trace.frames.length,categories:counts,
  shots:reel.shots.map(s=>({tick:s.cueTick,kind:s.kind,caption:s.caption,reframe:s.reframe,lens:s.lens})),
  native:trace.nativeDigest,pin:digest(reel),cameraSamples:reel.shots.reduce((n,s)=>n+s.audit.samples,0),
  declaredStatic:trace.obstacles.length,cameraRefusals:reel.refusedCandidates};
 console.log(JSON.stringify(tally));return tally;
}
const gp=analyze(replayGp(archivedGp,archivedTrace));
const classic=scenario<ClassicTape>("classic-input.json.gz",()=>recordClassic(384,"fast"));
gzip("classic-input.json.gz",classic);
const cl=analyze(replayClassic(classic));
const driven=scenario<DrivenTape>("driven-input.json.gz",()=>recordDriven(384,4,"fast"));
gzip("driven-input.json.gz",driven);
const dr=analyze(replayDriven(driven));
const assisted=replayRoom(room);
const transfers=assisted.timeline.filter(m=>m.kind==="away"||m.kind==="handback").map(m=>[m.tick,m.seat,m.kind,m.basis]);
assert.deepEqual(transfers,(room.transfers??[]).map(x=>[x.tick,x.seat,x.rule==="takeover"?"away":"handback","game-rule"]));
assert(transfers.some(x=>x[2]==="away")&&transfers.some(x=>x[2]==="handback"));
console.log(JSON.stringify({roomTicks:assisted.endTick,transfers,native:assisted.nativeDigest}));
const verdict={reels:[gp,cl,dr],room:{ticks:assisted.endTick,transfers,native:assisted.nativeDigest},runtime:process.version};
save("director-ledger.json",verdict);
// Extra native positive control: a Tender forcing inside on Works actually gets
// a witnessed Blocked. This is not a generated fake receipt or one of the three
// pinned programme reels.
if(process.env.DIRECTOR_CONTACT==="1"){
 const config={seed:5308,human:true,pick:"tender",round:1};
 const fit=survey(false),m=new Race(config,fit),inputs:number[]=[];
 while(!m.done&&m.tick<25000){
  const k=Key.Gas|Key.Inside;
  inputs.push(k);m.step(k);m.sync();
 }
 assert(m.done);
 const tape:GpTape={format:"row/works-pit-1",config,course:fit.id,inputs,events:m.events,final:m.fingerprint()};
 const trace=replayGp(tape);
 const blocks=trace.timeline.filter(e=>e.kind==="blocked"&&e.basis==="certified");
 assert.equal(blocks.length,2);
 assert(blocks.every(e=>caption(e).includes("certified Blocked")&&!!e.source.witnessId));
 const reel=direct({...trace,id:"gp-tender-control"});
 const witnessed=reel.shots.filter(s=>s.kind==="blocked");
 assert(witnessed.length>0);
 for(const s of witnessed){
  assert.equal(s.lens,"Witness");assert.equal(s.audit.actorHits+s.audit.obstacleHits+s.audit.axisViolations,0);
  assert.equal(tape.events[s.evidence.ordinal]?.proof?.id,s.evidence.proofId);
 }
 save("native-contact.json",{ticks:m.tick,native:tape.final,blocks,witnessed});
 gzip("native-contact-input.json.gz",tape);
 console.log(JSON.stringify({nativeContactTicks:m.tick,numContacts:blocks.length,witnessShots:witnessed.length,native:tape.final}));
}
const actual=[gp.pin,cl.pin,dr.pin];
const expected=["077c002137b3ca5decbc2bb95e4add3d9842d62e2a1a638e758a3962b22cb29e","668404be29652ddfe26a03d3ddc2b8434e4151563cf23f5a94c0968078ea2c77","d981270646ade3af363bd7db0cfd8437ba0c342f51113469ff8df8b3a7280291"];
assert.deepEqual(actual,expected,"Director reel pins");

console.log("Director O1 reel pins passed");
