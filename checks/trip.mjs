// The same tapes on the built page, once. Run checks/trip.ts first: it writes the states this compares against.
// node checks/trip.mjs <page.html> [shots folder] [trip|missed|whole] [fault]
import {withChrome} from './web.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const page=process.argv[2]??'dist/Across-the-Water.html',shots=process.argv[3];
const only=process.argv[4],fault=process.argv[5]==='fault'; // The planted fault: one key is let go a tick late in Chrome.
if(shots)mkdirSync(shots,{recursive:true});
const json=f=>JSON.parse(readFileSync(f,'utf8'));
// The tapes were driven through open bays, so the doors stay off.
const query='?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&doors=off&bench=constrained&test=1';
// Pictures are taken where the drive first passes these places, in this order.
const places={
 up:[['start',73,5],['north-road',110,10],['corner-1',128,10],['corner-2',145,-72],['long-east',240,-90],['corner-3',327,-90],['coast-1',345,-230],['coast-s',420,-318],['coast-2',490,-380],['hint-shows',500,-421],['turn-minus-10',500,-438],['turn-mid',496,-456],['gap',470,-462],['hill-1',440,-505],['hill-2',369,-530],['hill-3',300,-520],['hill-4',230,-520],['last-bend',160,-551],['lot',124,-575]],
 down:[['lot-loop',150,-598],['leave',154,-545],['descent-1',230,-520],['descent-2',369,-530],['descent-3',440,-505],['junction',476,-462],['north-again',500,-430]],
 home:[['home-s',420,-318],['home-3',345,-110],['home-2',165,-90],['home-1',145,-12],['station',90,10],['doors',73,30],['parked',73,53]],
 whole:[['at-the-gate',500,-524],['ramp',500,-545],['aboard',500,-574],['mid-crossing',500,-660],['malahat',500,-745]],
 missed:[['past-turn',500,-448],['missed',500,-466],['quay',500,-481],['loop',514,-504],['loop-north',528,-480],['left-again',506,-462],['back-on-hill',440,-505]],
};
const fields=s=>({tick:s.tick,units:s.units.map(u=>({t:u.t,pose:u.pose,v:u.v,steer:u.steer,q:u.q,targets:u.targets,notice:u.notice})),pose:s.station.pose,impact:s.impact??null,
 loading:Object.fromEntries(Object.entries(s.loading).filter(([k])=>k!=='ready')),hollow:s.hollow,apron:s.apron,salvage:s.salvage,freight:s.freight,yard:s.yard});
await withChrome(async({call,evaluate,waitFor,errors,product})=>{
 console.log(product);
 await call('Page.addScriptToEvaluateOnNewDocument',{source:"if(location.hash==='#fresh')localStorage.clear()"});
 const report={};
 for(const [name,parts] of [['trip',['up','down','home']],['missed',['missed']],['whole',['whole']]]){
  if(only&&only!==name)continue;
  await call('Page.navigate',{url:'about:blank'});
  await call('Page.navigate',{url:pathToFileURL(resolve(page)).href+query+'#fresh'});
  await waitFor('!!window.hero');
  await evaluate(`window.trip=(tape,every)=>{
   const seen=[],line=()=>{const p=document.querySelector('#free .prompt')?.textContent??'';const g=document.querySelector('#free .guide')?.textContent??'';if(seen.at(-1)?.[1]!==p){const s=hero.state();seen.push([s.tick,p,+s.station.pose.x.toFixed(1),+s.station.pose.y.toFixed(1)])}};
   let batch=[],n=0;
   for(let [k,gas,turn] of tape)while(k){const m=Math.min(k,every-n);batch.push([m,gas,turn]);k-=m;n+=m;if(n===every){hero.driveKeys(batch);line();batch=[];n=0}}
   if(batch.length){hero.driveKeys(batch);line()}
   return {seen,state:hero.state()};
  }`);
  const track=json('checks/out/trip/track-'+name+'.json');
  let at=0;const texts=[];
  for(const part of parts){
   const tape=json('checks/trip/'+part+'.json');if(fault){const i=tape.length>>1;tape[i][0]++;tape[i+1][0]--}
   const end=at+tape.reduce((a,b)=>a+b[0],0);
   // Ticks to stop at for a picture.
   const stops=[];let from=at;
   if(shots)for(const [label,x,n] of places[part]){
    let best=Infinity,tick=0;
    for(let i=from;i<end;i++){const d=Math.hypot(track[i][1]-x,track[i][2]-n);if(d<best){best=d;tick=track[i][0]}else if(best<2.5&&d>best+4)break}
    stops.push([tick,label]);from=Math.max(from,tick-1);
   }
   stops.push([end,'']);
   let k=0,left=0;
   const take=n=>{const out=[];while(n&&k<tape.length){const [m,gas,turn]=tape[k],have=m-left,use=Math.min(have,n);out.push([use,gas,turn]);n-=use;left+=use;if(left===m){k++;left=0}}return out};
   let state,t=at;
   for(const [tick,label] of stops){
    if(tick<=t&&label)continue;
    const r=await evaluate('trip('+JSON.stringify(take(tick-t))+',60)');t=tick;state=r.state;texts.push(...r.seen);
    if(label)writeFileSync(shots+'/'+part+'-'+String(tick).padStart(5,'0')+'-'+label+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:78})).data,'base64'));
   }
   at=end;
   const got=JSON.parse(JSON.stringify(fields(state))),want=json('checks/out/trip/node-'+part+'.json');
   writeFileSync('checks/out/trip/chrome-'+part+'.json',JSON.stringify(got));
   for(const key of Object.keys(want)){
    let same=true;try{assert.deepEqual(got[key],want[key])}catch(e){same=false;if(!report[part])report[part]=[];report[part].push(key);console.log(part,'DIFFERS in',key,String(e.message).slice(0,900))}
   }
   // On Chester's lot the status line must say so, not the way to the dig.
   if((part==='up'||part==='missed')&&!/^519 Chester/.test(texts.at(-1)[1]))report['HUD '+part]=[texts.at(-1)[1]];
   if(!report[part])console.log(part,'tick',got.tick,'same as Node in all',Object.keys(want).length,'parts',JSON.stringify(got.units[0].pose));
  }
  if(name==='missed'){
   // Parked on Chester's lot: the family must be able to get out, walk a little and get back in.
   const key=async(k,down)=>call('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code:'Key'+k,key:k.toLowerCase()});
   const tap=async k=>{await key(k,true);await key(k,false)};
   await tap('E');const out=(await evaluate('hero.stepTicks(1)')).station.walk;
   await key('W',true);await evaluate('hero.stepTicks(90)');await key('W',false);
   const on=(await evaluate('hero.stepTicks(1)')).station.walk;if(shots)writeFileSync(shots+'/missed-on-foot.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:78})).data,'base64'));
   await key('S',true);await evaluate('hero.stepTicks(90)');await key('S',false);await tap('E');
   const back=(await evaluate('hero.stepTicks(1)')).station.walk;
   console.log('E at the lot:',out?JSON.stringify([out.x,out.y,out.z]):'nothing happens','| walked to',on?JSON.stringify([on.x,on.y,on.z]):'-','| E again:',back?'still on foot':'in the cab');
   if(!out||!on||back||Math.hypot(on.x-out.x,on.y-out.y)<1)report.foot=['could not get out at Chester'];
  }
  writeFileSync('checks/out/trip/hud-'+name+'.json',JSON.stringify(texts,null,0));
  for(const [tick,text,x,n] of texts.filter((t,i)=>i===0||t[1].replace(/\d+/g,'#')!==texts[i-1][1].replace(/\d+/g,'#')))console.log(' HUD',tick,x,n,'|',text);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(report,{});
 console.log('Browser trip passed');
});
