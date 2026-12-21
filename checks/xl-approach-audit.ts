import {deepStrictEqual,ok} from "node:assert/strict";
import {auditApproach,XL_DATUM,type AuditDatum,type ObservedPose} from "../station9/approach-audit";
const opts={source:"generated-fixture"} as const;
let assertions=0;
function eq(a:unknown,b:unknown){deepStrictEqual(a,b);assertions++;}
function yes(x:unknown,why?:string){ok(x,why);assertions++;}
function close(a:number,b:number,tol=1e-9){yes(Math.abs(a-b)<=tol,a+" != "+b);}
function make(east:number,north=96,up=0,heading=Math.PI,pitch=0,tick=0):ObservedPose{
  return {tick,east,north,up,heading,pitch,roofMask:15,occupied:false};
}
function track(speed=8.96,offset=0,yaw=0,d:AuditDatum=XL_DATUM):ObservedPose[]{
  const points:ObservedPose[]=[];
  for(let tick=0;;tick++){
    const advance=speed*tick/60, x=d.toe+.20-advance*Math.cos(yaw);
    const y=d.north+offset-advance*Math.sin(yaw);
    const s=Math.min(32,Math.max(0,d.toe-x));
    points.push(make(x,y,6.72*(s/32)**2,Math.PI+yaw,Math.atan(.42*s/32),tick));
    if(x<d.lip-.005)break;
  }
  return points;
}
const center=track(),c=auditApproach(center,opts);
eq(c.coverage,"observed-crossings");eq(c.firstFailure,null);
close(c.toe!.east!,268);close(c.lip!.east!,236);close(c.lip!.offsetM!,0);
close(c.toe!.tickTime!,.20*60/8.96);
close(c.lip!.tickTime!,32.20*60/8.96);close(c.toe!.speedMps!,8.96);
yes(c.segments.every(x=>x.wheelMarginsM.length===4));yes(c.segments.every(x=>x.bodyPadM>=0));
const datum={...XL_DATUM,toe:1285,lip:1253,north:224,roofWest:1230.5};
const translated=auditApproach(track(8.96,0,0,datum),{...opts,datum});
eq(translated.coverage,c.coverage);eq(translated.firstFailure,null);
close(translated.lip!.stationM!,c.lip!.stationM!);close(translated.lip!.tickTime!,c.lip!.tickTime!);
const plus=auditApproach(track(8.96,.15,.012),opts), minus=auditApproach(track(8.96,-.15,-.012),opts);
close(plus.lip!.offsetM!,-minus.lip!.offsetM!);close(plus.lip!.yawRad!,-minus.lip!.yawRad!);
close(Math.min(...plus.segments.map(s=>s.bodyMarginM??Infinity)),Math.min(...minus.segments.map(s=>s.bodyMarginM??Infinity)));
eq(plus.firstFailure,null);eq(minus.firstFailure,null);
const exit=auditApproach(track(8.96,.55,-.05),opts);
eq(exit.firstFailure?.kind,"side-observed");yes(exit.firstFailure?.tick!=null&&exit.firstFailure.tick>2);
const exitRow=exit.segments.find(s=>s.to===exit.firstFailure?.tick)!;
yes(exitRow.observedBodyMarginM!<-.002);yes(exit.coverage==="observed-crossings");
const broken=[...center];broken[19]={...broken[19]!,north:NaN};
const malformed=auditApproach(broken,opts);eq(malformed.coverage,"rejected");eq(malformed.firstFailure?.tick,19);eq(malformed.lip,null);
const backwards=auditApproach([make(267.9),make(268.04,96,0,Math.PI,0,1)],opts);
eq(backwards.firstFailure?.kind,"backwards");close(backwards.firstFailure?.fraction!,5/7);
const skipped=auditApproach([make(268.1),make(235.9,96,0,Math.PI,0,1)],opts);
eq(skipped.firstFailure?.kind,"skip");eq(skipped.lip,null);eq(skipped.toe,null);
const wrapped=track().map((p,i)=>({...p,heading:i%2?Math.PI:-Math.PI}));
const wr=auditApproach(wrapped,opts);eq(wr.firstFailure,null);close(wr.toe!.yawRad!,0);
const sweep=auditApproach([make(252,97.247,2,Math.PI-.01,0,0),make(251.85,97.247,2,Math.PI+.01,0,1)],opts);
yes(sweep.segments[0]!.bodyPadM>0);
eq(auditApproach(center,opts),c);

const z=6.475;
const single=(p:ObservedPose)=>auditApproach([p],opts);
const bearing=single(make(228,96,z));
eq(bearing.events.find(e=>e.kind==="geometric-bearing")!.bays,[2,2,1,1]);
const partial=single(make(234,96,z));
eq(partial.events.find(e=>e.kind==="partial-contact")!.bays,[null,null,3,3]);
const under=single(make(228,96,3));
eq(under.finalRoof,"underflight");
const strike=single(make(236,96,6.42));
eq(strike.finalRoof,"roof-edge-strike");eq(strike.firstFailure?.feature,"xl:roof-bay-3");
eq(single(make(228,96,6.42)).finalRoof,"body-plane-strike");
eq(single({...make(228,96,z),occupied:null}).finalRoof,"not-evaluated");
eq(single({...make(228,96,z),roofMask:null}).finalRoof,"not-evaluated");
eq(single({...make(228,96,z),roofMask:0}).finalRoof,"not-evaluated");
eq(single({...make(228,96,z),roofMask:11}).finalRoof,"partial-contact");
const occupiedBearing=single({...make(228,96,z),occupied:true});
eq(occupiedBearing.finalRoof,"occupied-landing");
yes(!occupiedBearing.events.some(e=>e.kind==="geometric-bearing"));
const roofTape=[make(228.31,96,6.8,Math.PI,0,0),make(228.16,96,6.62,Math.PI,0,1),make(228.01,96,z,Math.PI,0,2)];
eq(auditApproach(roofTape,opts).finalRoof,"geometric-bearing");
const occupiedTape=roofTape.map(p=>({...p,occupied:true}));
const occupiedReport=auditApproach(occupiedTape,opts);
eq(occupiedReport.firstFailure?.kind,"occupied-landing");
yes(!occupiedReport.events.some(e=>e.kind==="geometric-bearing"));
const stale=auditApproach([roofTape[0]!,roofTape[1]!,{...roofTape[2]!,tick:1}],opts);
eq(stale.coverage,"rejected");eq(stale.firstFailure?.kind,"stale-tick");
yes(!stale.events.some(e=>e.kind==="geometric-bearing"));
const missing=auditApproach([roofTape[0]!,roofTape[2]!],opts);
eq(missing.coverage,"rejected");eq(missing.firstFailure?.kind,"missing-tick");
yes(!missing.events.some(e=>e.kind==="geometric-bearing"));
const changedMask=auditApproach([roofTape[0]!,roofTape[1]!,{...roofTape[2]!,roofMask:null}],opts);
yes(!changedMask.events.some(e=>e.kind==="geometric-bearing"));eq(changedMask.finalRoof,"not-evaluated");
const convexPad=auditApproach([make(260,97.4,1,Math.PI,0,0),make(259.88,97.4,1,Math.PI,0,1)],opts);
yes(convexPad.segments[0]!.bodyMarginM!<0);

// Deliberately generated trajectories, not samples or outputs read from the host.
// Use westward projected speed for synthetic ramp height/takeoff, and independent
// observed-pose routing. Cap counterexamples are geometry tests only.
function generatedFlight(speed:number,offset:number,yaw:number):ObservedPose[]{
  const x0=268.2, west=speed*Math.cos(yaw), dtLip=(x0-236)/west;
  const vy=.42*west, out:ObservedPose[]=[];
  for(let tick=0;tick<480;tick++){
    const dt=tick/60,x=x0-west*dt,y=96+offset-speed*Math.sin(yaw)*dt;
    const glide=dt-dtLip;
    const s=Math.max(0,Math.min(32,268-x)), h=6.72*(s/32)**2;
    const p=glide<=0?Math.atan(.42*s/32):Math.atan(.42)*Math.max(0,1-glide/.20);
    const uncapped=glide<=0?h:6.72+vy*glide-9.81*glide*glide/2;
    const descending=glide>vy/9.81;
    const level=descending&&uncapped<=z;
    out.push(make(x,y,level?z:uncapped,Math.PI+yaw,p,tick));
    if(level)break;
  }
  return out;
}
const offsets=[-1.25,-.85,-.25,0,.25,.85,1.25], yaws=[-2.5,-1.5,-.5,0,.5,1.5,2.5];
const speeds=[8.50,8.90,8.94,8.96,8.98,9.10];
const matrix=[];
let replayedTicks=center.length+roofTape.length+occupiedTape.length;
for(const offset of offsets)for(const deg of yaws)for(const speed of speeds){
  const tape=generatedFlight(speed,offset,deg*Math.PI/180),r=auditApproach(tape,opts);
  eq(auditApproach(tape,opts),r);replayedTicks+=tape.length;
  const min=Math.min(...r.segments.flatMap(s=>[s.bodyMarginM??Infinity,...s.wheelMarginsM.map(x=>x??Infinity)]));
  const landing=r.events.find(e=>e.kind==="geometric-bearing");
  matrix.push({speed,offset,yawDeg:deg,coverage:r.coverage,firstFailure:r.firstFailure,landing:landing??null,minSideM:min,
    inStockCap:speed<=8.96,ticks:tape.length});
}
eq(auditApproach(roofTape,opts),auditApproach(roofTape,opts));
eq(auditApproach(occupiedTape,opts),occupiedReport);
const recommended=matrix.filter(x=>x.inStockCap&&x.speed>=8.90&&Math.abs(x.offset)<=.25&&Math.abs(x.yawDeg)<=.5);
yes(recommended.every(x=>x.coverage==="observed-crossings"&&x.firstFailure===null&&x.landing!==null));
const counter=matrix.find(x=>x.speed===8.96&&x.offset===.85&&x.yawDeg===-2.5)!;
yes(counter.firstFailure?.kind==="side-observed");
const aboveCap=matrix.find(x=>x.speed===9.1&&x.offset===0&&x.yawDeg===0)!;
yes(aboveCap.landing&&!aboveCap.inStockCap);
const fn=matrix.filter(x=>x.inStockCap&&x.coverage==="observed-crossings"&&!x.firstFailure&&x.landing).length;
const minRecommended=Math.min(...recommended.map(x=>x.minSideM));
const outcome={assertions,replayedTicks,screened:matrix.length,withinCapTested:matrix.filter(x=>x.inStockCap).length,
  withinCapNoObservedFailureAndBearing:fn,recommendedTested:recommended.length,minRecommendedM:minRecommended,toe:c.toe,lip:c.lip,
  sideExit:exit.firstFailure,mirrorLip:[plus.lip!.offsetM,minus.lip!.offsetM],
  counterexample:{speed:counter.speed,offset:counter.offset,yawDeg:counter.yawDeg,firstFailure:counter.firstFailure},
  actualStation9TapePresent:false};
if(process.argv.includes("--evidence"))console.log(JSON.stringify({outcome,matrix,centered:generatedFlight(8.96,0,0),sideExitFixture:track(8.96,.55,-.05),
  occupiedTape,occupiedReport,stale,missing,changedMask,strike,under,partial},null,0));
else console.log(JSON.stringify(outcome));
