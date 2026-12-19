// checks/findings.ts: FINDINGS-1 gate. Runs three seeded matches, writes each match-findings.json and its plain-text
// punch list under proof/findings/, and pins each file's sha256. Usage: zsh checks/run.sh findings
//   gp-items-640        Grand Prix, items on, seed 640, eight bots
//   door-commission-5308 Crossdock commissioning, seed 5308: six bots, a parked yard flatbed and a walker who
//                       opens bay-w-south, then closes it twice on the flatbed (the photo-eye item)
//   royale-384          Royale, seed 384 (its log has no certified calls, so the list must be empty)
// A seat that changes what a match logs on purpose updates PINS here and says why.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import {FindingsLog,findingsJson,punchList,FINDINGS_SCHEMA} from "../spine/findings";
import {collectSpine,collectRace,collectRoyale} from "./findings-collect";
import {Race} from "../prix/race";
import {survey} from "../prix/course";
import {Match as Royale} from "../royale/match";
import {newMatch,idle} from "../spine/match";
import {roster} from "../spine/bots";
import {Button} from "../spine/contract";

const PINS:Record<string,string>={
 "gp-items-640":"3e7f6103276c5fa2ec2181d90161b6cd7b67bbd104bdf3dfe451fa981c1152a2",
 "door-commission-5308":"f36f983f41b863d3dd3174001c079acba49f527319f5803d6bebbc205c5d7ac2",
 "royale-384":"3cf557bdbf28a0992f15fe493a506c7027e65ff35707d61f76093774684f414c",
};

function unit(){
 const log=new FindingsLog({family:"unit"});
 const el={id:"rack-post-1",kind:"part",inModel:true};
 log.add({tick:5,crew:"a",basis:"certified",site:"x.ts:1",outcome:"blocked",elements:[el],claim:"c",witness:[{name:"at",value:9,unit:"mm",worse:"min"}]});
 log.add({tick:3,crew:"b",basis:"certified",site:"x.ts:1",outcome:"blocked",elements:[el],claim:"c",witness:[{name:"at",value:4,unit:"mm",worse:"min"}]});
 log.add({tick:4,crew:"a",basis:"certified",site:"x.ts:1",outcome:"clear",elements:[el],claim:"d"});
 log.add({tick:6,basis:"sampled",site:"y.ts:2",outcome:"sampled",elements:[el],claim:"never a finding"});
 log.add({tick:7,basis:"game-rule",site:"z.ts:3",outcome:"x",elements:[el],claim:"never a finding"});
 log.add({tick:8,basis:"not-proven",site:"z.ts:4",outcome:"not-proven",elements:[el],claim:"never a finding"});
 log.add({tick:9,basis:"certified",site:"g.ts:5",outcome:"blocked",elements:[],claim:"gap"});
 const f=log.write();
 assert.equal(f.schema,FINDINGS_SCHEMA);
 assert.equal(f.elements.length,1);
 const [issue,pass]=f.elements[0].findings;
 assert.deepEqual([issue.count,issue.firstTick,issue.lastTick,issue.crews,issue.issue],[2,3,5,["a","b"],true]);
 assert.deepEqual(issue.numbers,[{name:"at",unit:"mm",first:9,min:4,max:9,worst:4}]);
 assert.equal(pass.issue,false);
 assert.deepEqual(f.footer.left_out,{sampled:1,"game-rule":1,"not-proven":1,"certified-no-element":1});
 assert.equal(f.footer.certifiedCalls,4);assert.equal(f.footer.findings,2);assert.equal(f.footer.issues,1);
 assert.equal(findingsJson(f),findingsJson(log.write()));
 console.log("FindingsLog: certified only, grouped, deduped (first tick, count, worst), footer counts the rest");
}

/** Every call the log took is either filed under an element or counted in the footer. */
function accounted(log:FindingsLog,f:ReturnType<FindingsLog["write"]>){
 const l=f.footer.left_out,filed=f.elements.reduce((n,e)=>n+e.findings.reduce((t,x)=>t+x.count,0),0);
 assert.equal(filed+l.sampled+l["game-rule"]+l["not-proven"]+l["certified-no-element"],log.size);
 assert.equal(filed+l["certified-no-element"],f.footer.certifiedCalls);
 return filed;
}

async function doorMatch(){
 const seed=5308,list=roster(),flatbed=list[0].id,walker=list[7].id;
 assert.equal(list[0].def.type,"flatbed");assert.equal(list[7].def.type,"walker");
 const crews=list.map((c,i)=>i===0?{...c,human:true,pose:{...c.pose,x:-16000,y:-15000,h:90,level:"yard"}}
  :i===7?{...c,human:true,pose:{...c.pose,x:-12000,y:-12000,h:90,level:"yard"}}:c);
 const g=await newMatch(seed,crews,undefined,undefined,{mode:"commissioning"});
 try{
  g.warmup();
  for(let t=0;t<1500;t++){
   const A=g.m.crews[0];
   // Drive the flatbed north into the bay opening after the walker opens it, then hold still.
   const drive=t<200?idle:A.pose.y<-10900?{...idle,throttle:A.v>800?0:0.6}:{...idle,throttle:A.v>0?-1:0};
   const use=t===10||t===400||t===900;
   const press=use?{...idle,buttons:Button.Use,action:{elementId:"bay-w-south",open:t===10}}:idle;
   await g.step({[flatbed]:drive,[walker]:press});
  }
  return collectSpine(g.m,{family:"spine",map:"crossdock",mode:"commissioning",seed,ticks:g.m.tick,
   script:"bay-w-south opened at tick 10 and closed at ticks 400 and 900 by "+walker+"; "+flatbed+" parked in the opening; six bots",bots:g.m.state.options.botRules});
 }finally{g.close()}
}

function gpMatch(){
 const seed=640,fit=survey(false);
 const r=new Race({seed,bell:false,items:true,human:false,pick:"flatbed",round:1},fit,"");
 while(!r.done&&r.tick<32000)r.step();
 assert(r.done);
 for(const e of r.events)if(e.kind==="gate")assert.equal(e.text,"Gate "+(1+e.gate)+" · verified");
 return collectRace(r,{family:"prix",seed,bell:false,items:true,ticks:r.tick,fingerprint:r.fingerprint()});
}

function royaleMatch(){
 const seed=384,m=new Royale(seed,[],true);
 while(!m.finished)m.step();
 return collectRoyale(m,{family:"royale",seed,renew:true,ticks:m.t,hash:m.hash()});
}

async function main(){
 unit();
 mkdirSync("proof/findings",{recursive:true});
 const runs:[string,FindingsLog,string][]=[
  ["gp-items-640",gpMatch(),"Grand Prix · items on · seed 640"],
  ["door-commission-5308",await doorMatch(),"Crossdock commissioning · bay-w-south · seed 5308"],
  ["royale-384",royaleMatch(),"Royale · seed 384"],
 ];
 let pinned=0;const moved:string[]=[];
 for(const [name,log,title] of runs){
  const file=log.write(),text=findingsJson(file),filed=accounted(log,file);
  for(const e of file.elements)for(const f of e.findings)assert(f.count>0&&f.checker.site&&e.id);
  writeFileSync(`proof/findings/${name}.json`,text);
  writeFileSync(`proof/findings/${name}.txt`,punchList(file,title));
  // The full call ledger, unpinned (a gzip header carries the OS byte).
  writeFileSync(`proof/findings/${name}-calls.json.gz`,gzipSync(JSON.stringify(log.ledger())));
  const sha=createHash("sha256").update(text).digest("hex");
  console.log(name,sha,`calls ${log.size}`,`certified ${file.footer.certifiedCalls}`,`filed ${filed}`,`findings ${file.footer.findings}`,`issues ${file.footer.issues}`,JSON.stringify(file.footer.left_out));
  if(PINS[name]===sha)pinned++;else moved.push(`${name} ${PINS[name]||"(unpinned)"} -> ${sha}`);
 }
 const royale=JSON.parse(readFileSync("proof/findings/royale-384.json","utf8"));
 assert.equal(royale.elements.length,0,"Royale has no certified checker; its punch list must stay empty");
 if(moved.length){console.log("findings moved:\n "+moved.join("\n "));process.exitCode=1}
 console.log(`findings pinned ${pinned}/${runs.length}`);
}
main().catch(e=>{console.error(e);process.exit(1)});
