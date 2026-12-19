import {xlMatrix} from "./xl.mjs";
import {soloMatrix} from "./solo.mjs";
import assert from 'node:assert/strict';
import {demoMatrix} from './demo-day.mjs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const here=dirname(fileURLToPath(import.meta.url));
const game=resolve(here,'../..');
const root=resolve(game,'../../moves-answer');
const requireEngine=createRequire(resolve(root,'node_modules','_resolver.js'));
const esbuild=requireEngine('esbuild');
const jsc='/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc';
if(!existsSync(jsc))throw Error('macOS JavaScriptCore CLI is unavailable: '+jsc);
if(process.version!=='v22.23.5')throw Error('Run under pinned Node 22.23.5; got '+process.version);

function encode(_key,value){
 if(value instanceof Map)return {$rowMap:[...value].sort(([a],[b])=>String(a)<String(b)?-1:String(a)>String(b)?1:0)};
 if(value instanceof Set)return {$rowSet:[...value].sort()};
 if(typeof value==='number'&&(!Number.isFinite(value)||Object.is(value,-0)))return {$rowNumber:Object.is(value,-0)?'-0':String(value)};
 return value;
}
function decode(_key,value){
 if(!value||typeof value!=='object')return value;
 if(value.$rowMap)return new Map(value.$rowMap);
 if(value.$rowSet)return new Set(value.$rowSet);
 if(value.$rowNumber)return Number(value.$rowNumber);
 return value;
}
const serialize=value=>JSON.stringify(value,encode);
const sha256=value=>createHash('sha256').update(value).digest('hex');
const rowKeys=['input','model','continuation','gameplay'];

async function build(variant){
 const botModule=resolve(game,variant==='pre'?'spine/bots.pre-xengine.ts':'spine/bots.ts');
 const result=await esbuild.build({
  absWorkingDir:game,nodePaths:[resolve(game,"../../moves-answer/node_modules")],entryPoints:['checks/xengine/runner.ts'],bundle:true,write:false,
  platform:'browser',format:'iife',target:'es2022',globalName:'RowXengine',logLevel:'silent',
  plugins:[{name:'xengine-bot-source',setup(build){
   build.onResolve({filter:/^\.\/bots$/},args=>args.importer===resolve(game,'spine/match.ts')?{path:botModule}:undefined);
  }}]
 });
 return result.outputFiles[0].text;
}

const prelude=String.raw`
if(typeof globalThis.TextEncoder==="undefined")globalThis.TextEncoder=class TextEncoder{
 encode(text=""){
  const escaped=encodeURIComponent(String(text)),bytes=[];
  for(let i=0;i<escaped.length;){
   if(escaped[i]==="%") { bytes.push(parseInt(escaped.slice(i+1,i+3),16)); i+=3; }
   else { bytes.push(escaped.charCodeAt(i)); i++; }
  }
  return Uint8Array.from(bytes);
 }
};
if(typeof globalThis.TextDecoder==="undefined")globalThis.TextDecoder=class TextDecoder{
 constructor(_label="utf-8",options={}){this.fatal=options.fatal===true;}
 decode(input){
  const bytes=input==null?new Uint8Array(0):new Uint8Array(input);
  let escaped="";
  for(let i=0;i<bytes.length;i++)escaped+="%"+bytes[i].toString(16).padStart(2,"0");
  try{return decodeURIComponent(escaped)}catch(error){if(this.fatal)throw error;return "�";}
 }
};
if(typeof globalThis.URL==="undefined")globalThis.URL=class URL{
 constructor(value){
  const match=String(value).match(/^([a-z][a-z0-9+.-]*:)\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/i);
  if(!match)throw new TypeError("Invalid URL");
  this.protocol=match[1];this.authority=match[2];this.pathname=match[3]||"/";this.hash=match[5]?"#"+match[5]:"";
  this.params=new Map();
  for(const pair of (match[4]||"").split("&"))if(pair){const at=pair.indexOf("="),key=at<0?pair:pair.slice(0,at),item=at<0?"":pair.slice(at+1);this.params.set(decodeURIComponent(key.replace(/\+/g," ")),decodeURIComponent(item.replace(/\+/g," ")))}
  this.searchParams={set:(key,item)=>this.params.set(String(key),String(item))};
 }
 toString(){const query=[...this.params].map(([key,item])=>encodeURIComponent(key)+"="+encodeURIComponent(item)).join("&");return this.protocol+"//"+this.authority+this.pathname+(query?"?"+query:"")+this.hash}
 static canParse(value){try{new globalThis.URL(value);return true}catch{return false}}
};
if(typeof globalThis.queueMicrotask!=="function")globalThis.queueMicrotask=callback=>Promise.resolve().then(callback);
if(typeof globalThis.performance==="undefined")globalThis.performance={now:()=>0};
if(typeof print==="function"){
 let rowTimerId=0;const rowTimers=new Map();
 globalThis.setTimeout=(callback,delay=0,...args)=>{
  const handle={id:++rowTimerId,unref(){return this}};rowTimers.set(handle.id,handle);
  if(delay===0)Promise.resolve().then(()=>{if(rowTimers.delete(handle.id))callback(...args)});
  return handle;
 };
 globalThis.clearTimeout=handle=>{if(handle)rowTimers.delete(handle.id)};
 globalThis.setInterval=()=>({id:++rowTimerId,unref(){return this}});
 globalThis.clearInterval=()=>{};
}
`;

function run(bundleDir,bundle,engine,variant,kind,{tape,includeInputs=false}={}){
 const spec={variant,kind,includeInputs,...(tape?{tape}:{})};
 const specJson=serialize(spec);
 const script=join(bundleDir,`${variant}-${kind}-${engine}.js`);
 const output=`
const rowOut=typeof print==="function"?print:(text)=>console.log(text);
 RowXengine.execute(${JSON.stringify(specJson)}).then(rowOut,error=>{rowOut("XENGINE_ERROR "+(error&&error.message||error)+"\\n"+(error&&error.stack||""));throw error});
`;
 writeFileSync(script,prelude+bundle+output);
 const cmd=engine==='node'?process.execPath:jsc;
 const result=spawnSync(cmd,[script],{encoding:'utf8',maxBuffer:96*1024*1024});
 if(result.error)throw result.error;
 if(result.status!==0)throw Error(`${variant}/${kind}/${engine} exited ${result.status}: ${result.stderr||result.stdout}`);
 const line=result.stdout.trim().split(/\r?\n/).filter(x=>x.startsWith('{')).at(-1);
 if(!line)throw Error(`${variant}/${kind}/${engine} emitted no result: ${result.stderr||result.stdout}`);
 const value=JSON.parse(line,decode);
 assert.equal(value.variant,variant);assert.equal(value.kind,kind);
 assert.equal(value.frames.length,600);assert.equal(value.workerCount,0);
 return value;
}

function differences(a,b){
 return Object.fromEntries(rowKeys.map(key=>{
  const av=a.frames.map(frame=>frame[key]),bv=b.frames.map(frame=>frame[key]);
  let count=0,first=null;
  for(let i=0;i<Math.max(av.length,bv.length);i++)if(av[i]!==bv[i]){count++;if(first===null)first=i+1}
  return [key,{count,firstTick:first}];
 }));
}
function sameTrace(a,b){return Object.values(differences(a,b)).every(v=>v.count===0)}
function summarize(run){
 const {inputs,frames,...rest}=run;
 return {...rest,frames:frames.length};
}

const temp=mkdtempSync(join(tmpdir(),'row-xengine-'));
try{
 const bundles={pre:await build('pre'),candidate:await build('candidate')};
 const preNode=run(temp,bundles.pre,'node','pre','autonomous',{includeInputs:true});
 const preJsc=run(temp,bundles.pre,'jsc','pre','autonomous');
 const tape=preNode.inputs;
 assert.equal(tape.length,600,'stock autonomous run must produce a 600-frame tape');
 const tapeSha=sha256(serialize(tape));
 const candidateNode=run(temp,bundles.candidate,'node','candidate','autonomous',{includeInputs:true});
 const candidateJsc=run(temp,bundles.candidate,'jsc','candidate','autonomous');
 const preFixedNode=run(temp,bundles.pre,'node','pre','fixed',{tape});
 const preFixedJsc=run(temp,bundles.pre,'jsc','pre','fixed',{tape});
 const candidateFixedNode=run(temp,bundles.candidate,'node','candidate','fixed',{tape});
 const candidateFixedJsc=run(temp,bundles.candidate,'jsc','candidate','fixed',{tape});

 const comparisons={
  solo:soloMatrix(temp,game,esbuild,jsc,prelude),
  xl:xlMatrix(temp,game,esbuild,jsc),
  demoDay:demoMatrix(temp,game,esbuild,jsc),
  preAutonomous:{nodeVsJsc:differences(preNode,preJsc)},
  candidateAutonomous:{nodeVsJsc:differences(candidateNode,candidateJsc)},
  preFixed:{nodeVsJsc:differences(preFixedNode,preFixedJsc),nodeVsPreAutonomousNode:differences(preFixedNode,preNode)},
  candidateFixed:{nodeVsJsc:differences(candidateFixedNode,candidateFixedJsc),nodeVsPreAutonomousNode:differences(candidateFixedNode,preNode)},
  botVersion:{pre:preNode.botRules,candidate:candidateNode.botRules}
 };
 const checks={
  soloExact:comparisons.solo.count===0,
  xlExact:comparisons.xl.count===0,
  demoDayExact:comparisons.demoDay.count===0,
  candidateAutonomousInputsMatchAcrossEngines:comparisons.candidateAutonomous.nodeVsJsc.input.count===0,
  candidateAutonomousContinuationMatchesAcrossEngines:comparisons.candidateAutonomous.nodeVsJsc.continuation.count===0,
  preFixedTapeMatchesAcrossEngines:sameTrace(preFixedNode,preFixedJsc),
  candidateFixedTapeMatchesAcrossEngines:sameTrace(candidateFixedNode,candidateFixedJsc),
  preFixedTapeReplaysPreAutonomousNode:sameTrace(preFixedNode,preNode),
  candidateFixedTapeIgnoresBotImplementation:sameTrace(candidateFixedNode,preNode),
  botRulesVersionBumpedAndMatched:preNode.botRules==='bots/2'&&candidateNode.botRules==='bots/2',
  noWorkerReceipts:[preNode,preJsc,candidateNode,candidateJsc,preFixedNode,preFixedJsc,candidateFixedNode,candidateFixedJsc].every(r=>r.workerCount===0)
 };
 const result={schema:'right-of-way/xengine-matrix-1',ran:{date:new Date().toISOString(),platform:process.platform,architecture:process.arch,
   node:{version:process.version,path:process.execPath},jsc:{path:jsc,identity:'macOS JavaScriptCore command-line engine',
    harnessAdapters:['UTF-8 TextEncoder/TextDecoder','URL and searchParams','queueMicrotask','performance clock','timer handles (zero-delay callbacks via Promise; delayed timers held)'],
    scope:'bundled game logic in the jsc CLI; not Safari, a browser UI, DOM, or Worker integration'}},
  setup:{seed:5308,crewCount:8,steps:600,warmup:'30 placement checks, excluded from 600 frames',workers:0,
   control:'spine/bots.pre-xengine.ts with BOT_RULES_VERSION bots/2',candidate:'spine/bots.ts with deterministic bot-only math; BOT_RULES_VERSION bots/2',fixedTape:'600 frames from pre-patch autonomous Node run',fixedTapeSha256:tapeSha},
  comparisons,checks,rows:{preAutonomousNode:summarize(preNode),preAutonomousJsc:summarize(preJsc),candidateAutonomousNode:summarize(candidateNode),
   candidateAutonomousJsc:summarize(candidateJsc),preFixedNode:summarize(preFixedNode),preFixedJsc:summarize(preFixedJsc),
   candidateFixedNode:summarize(candidateFixedNode),candidateFixedJsc:summarize(candidateFixedJsc)}};
 const report=resolve(game,'results/xengine-matrix.json');
 writeFileSync(report,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({report,checks,comparisons},null,2));
 assert.ok(Object.values(checks).every(Boolean),'XENGINE matrix reported one or more failed checks; see '+report);
}finally{rmSync(temp,{recursive:true,force:true})}
