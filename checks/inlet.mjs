import {withChrome} from './web.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
await withChrome(async({call,evaluate,waitFor,errors})=>{
 const shot=async name=>writeFileSync('checks/out/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:90})).data,'base64'));
 const key=async(k,down)=>call('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code:'Key'+k,key:k.toLowerCase()});
 const tap=async k=>{await key(k,true);await key(k,false)};
 await call('Page.navigate',{url:pathToFileURL('Right-of-Way.html').href+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=chester&bench=constrained&test=1'});
 await waitFor('!!window.hero',24000);
 await evaluate('hero.stepTicks(0)');await shot('origin');
 await evaluate("document.querySelector('#pickFamily').click();document.querySelector('#cancelCast').click()");
 assert(!await evaluate("hero.state().station.walk"));
 const frames=JSON.parse(readFileSync('checks/out/inlet-drive.json','utf8'));
 let t=0,batch=[];
 for(const f of frames){batch.push(f);t+=f[0];if(t>=5600)break}
 const drive=async seq=>{const s=await evaluate('hero.driveKeys('+JSON.stringify(seq)+')');console.log(s.station.pose,s.units[0].v,s.impact);return s};
 await drive(batch);await shot('descent');
 const s=await drive(frames.slice(batch.length));await shot('quay');assert(s.station.pose.y< -518&&s.units[0].v===0&&s.station.pose.supported);
 await tap('E');let w=await evaluate('hero.stepTicks(1).station.walk');console.log(w);assert(w);await shot('walk-quay');
 await key('W',true);await evaluate('hero.stepTicks(424)');await key('W',false);
 await evaluate('hero.stepTicks(30)');await shot('shore');
 await key('W',true);w=await evaluate('hero.stepTicks(376).station.walk');await key('W',false);console.log(w);assert(w.y< -545&&w.y> -549);
 await key('S',true);await evaluate('hero.stepTicks(466)');await key('S',false);await tap('E');assert(!await evaluate('hero.stepTicks(1).station.walk'));
 await evaluate("hero.driveKeys([[540,1,0]])");const end=await evaluate('hero.state()');console.log('rail',end.station.pose,end.impact);assert(end.station.pose.y> -549);
 assert.deepEqual(errors,[]);
});
