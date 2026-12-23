// On foot aboard, on the built page, keys only: out of the cab, to the rail, across, ashore at Malahat for a look, back, home and into the cab.
// node checks/klitsa-afoot.mjs [page.html] [pictures folder]
import {withChrome} from './web.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const page=resolve(process.argv[2]??'dist/Across-the-Water.html'),out=process.argv[3]??'checks/out/klitsa-afoot';mkdirSync(out,{recursive:true});
const wrong=[],t0=Date.now();
await withChrome(async({call,evaluate,waitFor,errors})=>{
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
 await call('Page.navigate',{url:pathToFileURL(page).href+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=klitsa&bench=constrained&test=1'});
 await waitFor('!!window.hero');
 const shot=async name=>writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:84})).data,'base64'));
 await evaluate(`(()=>{
  const K={w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD',e:'KeyE',v:'KeyV',arrowleft:'ArrowLeft',arrowright:'ArrowRight'},send=(t,k)=>window.dispatchEvent(new KeyboardEvent(t,{key:k.startsWith('arrow')?'Arrow'+k[5].toUpperCase()+k.slice(6):k,code:K[k],bubbles:true}));
  const me=window.me={
   hold(keys,n){for(const k of keys)send('keydown',k);const s=hero.stepTicks(n);for(const k of keys)send('keyup',k);return s},
   tap(k){send('keydown',k);send('keyup',k);return hero.stepTicks(1)},
   now(s=hero.stepTicks(0)){const p=s.station.pose,w=s.station.walk;return {truckN:+p.y.toFixed(2),v:s.units[0].v,held:p.supported,on:w&&[+(w.x-p.x).toFixed(2),+(w.y-p.y).toFixed(2)],at:w&&[+w.x.toFixed(2),+w.y.toFixed(2),+w.z.toFixed(2)],near:w?.near,says:(w?document.querySelector('#stairName'):document.querySelector('#free .prompt'))?.textContent.slice(0,90)}},
   /** To a place given from the truck's rear axle, east and north, or in the world: look at it, then walk. */
   go(x,y,{world=false,near=.12,max=400,rail=false}={}){let s=hero.stepTicks(0),i=0;for(;i<max;i++){const p=s.station.pose,w=s.station.walk,dx=(world?x:p.x+x)-w.x,dy=(world?y:p.y+y)-w.y,far=Math.hypot(dx,dy);if(far<near)break;
     const e=Math.atan2(dy,dx)-w.heading,off=Math.atan2(Math.sin(e),Math.cos(e)),n=Math.min(5,Math.round(Math.abs(off)/.034)),k=off>0?'arrowleft':'arrowright';
     if(n)s=me.hold(Math.abs(off)>.3?[k]:['w',k],n);if(Math.abs(off)<=.3)s=me.hold(['w'],Math.max(1,Math.min(5-n,Math.floor(far/.0375))))}
     if(i>=max&&!rail)me.lost=[x,y];return me.now(s)},
   turn(to){let s=hero.stepTicks(0);const e=to-s.station.walk.heading,off=Math.atan2(Math.sin(e),Math.cos(e)),n=Math.round(Math.abs(off)/.034);if(n)s=me.hold([off>0?'arrowleft':'arrowright'],n);return me.now(s)},
   /** Frames without ticks, for the camera to settle. */
   look(n=40){for(let i=0;i<n;i++)hero.stepTicks(0);return me.now()},
   zoom(d){document.querySelector('#free canvas,canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:d,bubbles:true,cancelable:true}))},
   until(ok,n){for(let i=0;i<n;i+=10){const s=me.now(hero.stepTicks(10));if(ok(s))return s}return me.now()},
  }})()`);
 const drive=(way,top,until,max=400)=>evaluate(`(()=>{let s=hero.state(),i=0;for(;i<${max};i++){const p=s.station.pose,v=s.units[0].v;if(${until})break;
  const h=p.h+Math.PI/2,want=Math.max(-.065,Math.min(.065,${way}*(500-p.x)*.17)),e=${way}*(want-h);s=hero.driveKeys([[8,${way}*v<${top}?${way}:0,Math.abs(h-want)<.006?0:Math.sign(e)]])}
  while(s.units[0].v&&i<${max}+60){i++;const v=s.units[0].v;s=hero.driveKeys([[2,Math.abs(v)<200?0:-Math.sign(v),0]])}return me.now(s)})()`);
 const step=async(name,doing,ok,picture)=>{
  const s=await (typeof doing==='string'?evaluate(doing):doing),good=s.held!==false&&ok(s);console.log(good?'ok  ':'RED ',name,JSON.stringify(s));if(!good)wrong.push(name);if(picture)await shot(picture);return s};
 await evaluate('hero.stepTicks(1100)');
 await step('drives aboard',drive(1,2400,'p.y<=-571.2'),s=>s.truckN<=-571&&s.v===0);
 await step('E steps out on her deck',`me.now(me.tap('e'))`,s=>!!s.on&&Math.abs(s.on[0])<3,'01-out-of-the-cab');
 await step('she goes with the driver on foot',`me.until(s=>s.truckN<-573,900)`,s=>s.truckN<-572.8&&!!s.on);
 const side=(await evaluate('me.now()')).on[0]>0?1:-1;
 await step('walks back along the truck to the rail at her stern',`(me.go(${side}*2.3,2),me.go(${side}*2.3,11),me.go(${side}*4.9,14.6,{max:60,rail:true}),me.hold(['w'],60),me.now())`,s=>s.on[1]>12.5&&Math.abs(s.on[0])>4);
 // Up to the rail, square to it, and still. The camera goes round without them.
 await step('up to the rail, and still',`(me.turn(${side>0?0:'Math.PI'}),me.hold(['w'],50),hero.stepTicks(120),me.look())`,s=>Math.abs(s.on[0])>4.4,'02-at-the-rail');
 await step('looks back at the hill, hands on the rail',`(me.turn(Math.PI/2-${side}*.35),me.zoom(-420),hero.stepTicks(90),me.look())`,s=>/ m$/.test(s.says),'03-the-hill-gets-smaller');
 await step('from inboard',`(me.turn(${side>0?'Math.PI':0}),hero.stepTicks(20),me.look())`,s=>!!s.on,'04-camera-over-the-rail');
 await step('and through their own eyes',`(me.zoom(900),me.zoom(-240),me.tap('v'),me.turn(Math.PI/2-${side}*.45),me.now())`,s=>!!s.on,'05-own-eyes-the-water');
 await step('stands at the rail while she sails',`(me.tap('v'),window.p0=me.now().on,hero.stepTicks(500),({...me.now(),from:p0}))`,s=>Math.hypot(s.on[0]-s.from[0],s.on[1]-s.from[1])<.03);
 await step('walks to the other end',`(me.go(${side}*2.3,11),me.go(${side}*2.3,2),me.go(${side}*2.6,-20),me.go(${side}*4.9,-25.6,{max:60,rail:true}),me.turn(-Math.PI/2),hero.stepTicks(20),me.look())`,s=>s.on[1]<-23,'06-the-far-street');
 await step('Malahat, ramp down',`me.until(s=>/Walk off/.test(s.says),3000)`,s=>/Walk off/.test(s.says));
 await step('walks ashore',`(me.go(${side}*2.6,-23),me.go(.2,-25),me.go(500.2,-781.5,{world:true}),me.go(507,-785,{world:true}),me.turn(Math.PI/2+.5),hero.stepTicks(20),me.look())`,s=>s.at[1]<-784,'07-ashore-she-waits');
 await step('she waits half a minute and says so',`(hero.stepTicks(1800),me.now())`,s=>/won't go without you/.test(s.says)&&s.truckN<-740);
 await step('the toe of the ramp',`(me.go(500.2,-781.5,{world:true}),me.go(500.2,-775,{world:true}),me.zoom(-420),me.tap('v'),hero.stepTicks(10),me.now())`,s=>s.at[1]>-775.6,'08-ramp-toe');
 await step('walks back aboard',`(me.tap('v'),me.zoom(900),me.zoom(-240),me.go(500.2,-768,{world:true}),me.go(${side}*2.6,-20),me.now())`,s=>/Drive off to stay/.test(s.says));
 await step('to the cab',`(me.go(${side}*2.6,-9),me.go(${side}*1.9,-5.2),me.now())`,s=>s.near===0,'09-back-to-the-cab');
 await step('sails for home on foot',`me.until(s=>s.truckN>-700,2600)`,s=>s.truckN>-700&&!!s.on);
 await step('home, ramp down',`me.until(s=>/Home · Walk off/.test(s.says),3600)`,s=>/Home · Walk off/.test(s.says));
 await step('E gets back in',`me.now(me.tap('e'))`,s=>!s.on);
 await step('reverses ashore',drive(-1,2000,'p.y>=-537',700),s=>s.truckN>=-539,'10-home');
 const lost=await evaluate('me.lost??null');if(lost)wrong.push('never got to '+lost);console.log('page errors',errors.length,'seconds',Math.round((Date.now()-t0)/1000));assert.deepEqual(errors,[]);
});
assert.deepEqual(wrong,[]);console.log('There and back on foot.');
