import { deepStrictEqual as same, ok, throws } from "node:assert/strict";
import { createRoofRun, rampSurvey, sampleRamp, type RoofRunFrame } from "../station9/roof-run";
const cap = 8.96, roof = 6.475;
let assertions = 0;
function yes(x: unknown, msg?: string) { ok(x, msg); assertions++; }
function close(x: number, y: number, eps = 1e-9) { yes(Math.abs(x-y) <= eps, x + " != " + y); }
function eq(x: unknown, y: unknown) { same(x, y); assertions++; }
function frame(tick: number, speed: number, east: number, o: Partial<Omit<RoofRunFrame,"tick"|"ground">> = {}, north = 96, heading = Math.PI): RoofRunFrame {
  return { tick, ground: { tick, east, north, up: 0, pitch: 0, roll: 0, heading, speedMps: speed, phase: "ground" },
    brake: false, roofMask: 15, paused: false, occupied: false, ...o };
}
type Flags = (tick: number, snap: ReturnType<ReturnType<typeof createRoofRun>["snapshot"]>) => Partial<RoofRunFrame>;
function run(speed: number, flags: Flags = () => ({}), count = 1050, existing?: ReturnType<typeof createRoofRun>) {
  const a = existing ?? createRoofRun();
  return Array.from({length: count}, (_, t) => {
    const f = { ...frame(t, speed, 269 - speed * t / 60), ...flags(t, a.snapshot()) };
    return { cmd: f, ...a.step(f), snapshot: a.snapshot() };
  });
}
function replay(rows: ReturnType<typeof run>) {
  const b = createRoofRun();
  for (const row of rows) {
    const { cmd, snapshot, ...expected } = row;
    eq(b.step(cmd), expected);
    eq(b.snapshot(), snapshot);
  }
}
const survey = rampSurvey();
for (const line of Object.values(survey)) {
  eq(line.length, 65);
  for (let i=0;i<65;i++) { close(line[i]!.east,268-i/2); close(line[i]!.stationM,i/2); }
}
for (let i=0;i<65;i++) {
  const a=survey.south[i]!, b=survey.north[i]!, c=survey.southFoot[i]!, d=survey.northFoot[i]!;
  close(a.up,b.up); close(b.north-a.north,5); close(a.north-c.north,2*a.up); close(d.north-b.north,2*b.up);
  close(sampleRamp(a.east,a.north)!,a.up); close(sampleRamp(b.east,b.north)!,b.up);
  close(sampleRamp(c.east,c.north)!,0); close(sampleRamp(d.east,d.north)!,0);
  if (i<64) close(sampleRamp(a.east-.25,96)!,(a.up+survey.south[i+1]!.up)/2);
}
close(sampleRamp(252,96)!,1.68); close(sampleRamp(236,96)!,6.72);
eq(sampleRamp(235.999,96),null); eq(sampleRamp(234.75,96),null); eq(sampleRamp(268.001,96),null);
eq(sampleRamp(252,103),null); eq(sampleRamp(NaN,96),null);
survey.south[0]!.up=500; close(rampSurvey().south[0]!.up,0);

const event = (rows: ReturnType<typeof run>, id: string) => rows.find(r=>r.witness?.feature===id);
const speedRows = [0,4,6,7.5,cap].map(v => [v,run(v,()=>({}),v===0?80:1050)] as const);
for (const [,rows] of speedRows) replay(rows);
yes(speedRows[0]![1].every(r=>!r.ownsMotion));
const low = speedRows[1]![1];
yes(low.some(r=>r.witness?.reason.includes("front-only catch")&&r.contactBay!==null));
yes(!low.some(r=>r.pose.phase==="roof"));
for (const [v,rows] of speedRows.slice(2)) {
  const lip = event(rows,"ramp:lip")!.witness!;
  close(lip.east,236); close(lip.up,6.72); close(lip.measured!,v);
  yes(rows.some(r=>r.pose.phase==="roof"&&r.snapshot.contact.front!==null&&r.snapshot.contact.rear!==null));
  yes(event(rows,"roof:west-edge")); yes(event(rows,"recovery:ground"));
  eq(rows.filter(r=>r.witness?.reason.startsWith("both axle")).length,1);
  for(const r of rows.filter(r=>r.pose.phase==="air")){
    const t=r.snapshot.flightSeconds!;
    close(r.pose.east,236-v*t); close(r.pose.up,6.72+.42*v*t-9.81*t*t/2);
    close(r.pose.speedMps,v); close(r.pose.north,96); close(r.pose.heading,Math.PI);
  }
}
const parked = run(cap,(_,s)=>({brake:s.pose?.phase==="roof"}),560);
replay(parked); const stop=parked.at(-1)!;
eq(stop.pose.phase,"roof"); close(stop.pose.speedMps,0); yes(stop.ownsMotion);
yes(stop.snapshot.contact.rear!==null&&stop.snapshot.contact.front!==null);
yes(parked.slice(-30).every(r=>r.pose.east===stop.pose.east&&r.pose.up===roof));
const drop = run(cap,(t,s)=>({brake:s.pose?.phase==="roof",roofMask:t<480?15:0}),620);
replay(drop);
yes(event(drop,"roof:removed-support")); yes(event(drop,"recovery:ground")); yes(!drop.slice(480).some(r=>r.pose.phase==="roof"));
const missing = run(cap,()=>({roofMask:0}),420);
replay(missing); yes(event(missing,"roof:missing")); yes(event(missing,"recovery:ground")); yes(!missing.some(r=>r.pose.phase==="roof"));
const oneMissing = run(cap,()=>({roofMask:11}),420);
replay(oneMissing); yes(!oneMissing.some(r=>r.pose.phase==="roof"));
yes(oneMissing.some(r=>r.witness?.reason.includes("rear-only catch")&&r.contactBay===3));
yes(!!oneMissing.find(r=>r.snapshot.firstFailure));
const slowBrake = run(4,(_,s)=>({brake:s.pose?.phase==="ramp"}),160);
yes(event(slowBrake,"ramp:brake-hold")); yes(!event(slowBrake,"ramp:lip"));
const lateBrake = run(cap,(_,s)=>({brake:s.pose?.phase==="roof"&&s.pose.east<217}),590);
yes(lateBrake.some(r=>r.witness?.feature==="roof:front-off"));
yes(lateBrake.some(r=>r.pose.phase==="held"||r.witness?.feature==="recovery:ground"));
const revived = run(cap,t=>({roofMask:t<245?0:15}),330);
yes(event(revived,"roof:mask-restored"));
yes(revived.slice(245).every(r=>r.ownsMotion&&r.pose.phase==="held"));
const blockedAir = run(cap,t=>({occupied:t>=230&&t<250}),490);
yes(blockedAir.slice(230,250).every(r=>r.ownsMotion&&r.pose.phase==="held"));
const occupied = run(cap,()=>({occupied:true}),60);
yes(event(occupied,"ramp:toe-occupied")); yes(!occupied.some(r=>r.ownsMotion));
const oblique = run(cap,(tick)=>({ground:frame(tick,cap,269-cap*tick/60,{},96,Math.PI+.02).ground}),60);
yes(event(oblique,"ramp:toe-heading")); yes(!oblique.some(r=>r.ownsMotion));
const side = run(cap,(tick)=>({ground:frame(tick,cap,269-cap*tick/60,{},97.31).ground}),60);
yes(event(side,"ramp:toe-side")); yes(!side.some(r=>r.ownsMotion));
const cancellation = run(cap,t=>({paused:t===7}),80);
yes(!cancellation.some(r=>r.ownsMotion));
const stalled = run(cap,t=>({paused:t>=230&&t<250}),490);
replay(stalled);
for(const row of stalled.slice(230,250)){
  eq(row.pose.phase,"held"); yes(row.ownsMotion); close(row.pose.east,stalled[229]!.pose.east);
  close(row.pose.up,stalled[229]!.pose.up); close(row.snapshot.flightSeconds!,stalled[229]!.snapshot.flightSeconds!);
}
const fast=speedRows.at(-1)![1];
eq(blockedAir.at(-1)!.snapshot.tick,489);
const landed=(rows:ReturnType<typeof run>)=>rows.find(r=>r.witness?.reason.startsWith("both axle"))!;
eq(landed(stalled).pose.tick-landed(fast).pose.tick,20);
close(landed(stalled).witness!.east,landed(fast).witness!.east);
const fresh = createRoofRun();
const trial = run(cap,()=>({}),245,fresh);
const saved = fresh.snapshot();
throws(()=>fresh.step(frame(243,cap,0)), /non-contiguous/); assertions++;
throws(()=>fresh.step(frame(246,cap,0)), /non-contiguous/); assertions++;
throws(()=>fresh.step(frame(245,cap,NaN)), /non-contiguous/); assertions++;
eq(fresh.snapshot(),saved);
const resetHold=fresh.reset()!;
eq(resetHold.pose.phase,"held"); eq(resetHold.ownsMotion,true); close(resetHold.pose.up,saved.pose!.up);
close(resetHold.pose.east,saved.pose!.east); eq(fresh.snapshot().pose,undefined);
eq(run(cap,()=>({}),245,fresh),trial);

// Civil control: independent authored 5% grade, with the rear axle 2 m
// inside and front axle projected to 6.984 m. No ballistic rule is called.
function civil(missingStation: number | null) {
  const x0=2, grade=.05, x1=x0+4.99/Math.sqrt(1+grade*grade);
  function sample(x:number) {
    if(x<0||x>10||x===missingStation) return null;
    return x*grade;
  }
  const rear=sample(x0),front=sample(x1);
  return {rear,front,status:rear===null||front===null?"not evaluated":"grade evaluated",
    slope:rear===null||front===null?null:(front-rear)/(x1-x0),missingStation};
}
const civilFull=civil(null), civilMissing=civil(2);
close(civilFull.slope!,.05); eq(civilMissing.status,"not evaluated"); eq(civilMissing.slope,null);

const window:number[]=[];
for(let v=4;v<=8.96+1e-9;v+=.01){
  const speed=Math.round(v*100)/100;
  const r=run(speed,()=>({}),560);
  if(landed(r))window.push(speed);
}
yes(window.includes(8.96)); yes(window.length>200);
const summarize = (r: ReturnType<typeof run>) => r.filter(x=>x.witness).map(x=>x.witness);
if(process.argv.includes("--trace")){
  console.log(JSON.stringify({
    units:{distance:"m",velocity:"m/s",angles:"rad",clock:"60 Hz"}, survey:rampSurvey(),
    successfulGridMps:[window[0],window.at(-1)], gridStepMps:.01, testedGrid:497, successes:window.length,
    coverage:{measuredRamp:"E236–268; slopes until surveyed feet",designedGap:"E233.5–236 at roof level",outside:"sampleRamp null; do not assume verified terrain",receivingGrade:"declared synthetic U=0 only"},
    commands:fast.slice(0,event(fast,"recovery:ground")!.pose.tick+1).map(r=>r.cmd),
    records:fast.filter(r=>r.ownsMotion||r.witness).map(r=>({
      tick:r.pose.tick,seconds:r.pose.tick/60,pose:r.pose,rearRampM:r.snapshot.rampAxles?.rear??null,
      frontRampM:r.snapshot.rampAxles?.front??null,rearRoofBay:r.snapshot.contact.rear,
      frontRoofBay:r.snapshot.contact.front,roofEdgeAxleMarginM:r.pose.phase==="roof"?Math.min(r.pose.east-4.99-213.5,233.5-r.pose.east):null,
      witness:r.witness??null,firstFailure:r.snapshot.firstFailure??null
    })),
    matrix:speedRows.map(([v,r])=>[v,summarize(r)]), parked:{pose:stop.pose,support:stop.snapshot.contact},drop:summarize(drop),
    missing:summarize(missing),partial:summarize(oneMissing),badStop:summarize(lateBrake),civil:{full:civilFull,missing:civilMissing},
  }));
}else console.log(JSON.stringify({assertions,surveyStations:260,replayedTicks:80+4*1050+560+620+420+420+490,speedGrid:{tested:497,successes:window.length,first:window[0],last:window.at(-1)},fastLand:landed(fast).witness,fastRecovery:event(fast,"recovery:ground")!.witness,parkEast:stop.pose.east}));
