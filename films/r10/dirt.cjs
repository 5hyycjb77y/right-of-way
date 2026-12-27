const camera=require('./camera.cjs'),fs=require('fs');
(async()=>{
 const {p,browser,save}=await camera('start=dig&pick=flatbed&other=pumper',768,432);
 await p.evaluate(()=>{if(a.walk.active)a.walk.enter(0);hero.stepTicks(2)});
 let log=[],i=0;
 async function part(key,keys,n,frames,cam){
 frames*=2;if(key)await p.keyboard.press(key);
 for(const k of keys)await p.keyboard.down(k);
 for(let j=0;j<frames;j++){
 const [raw,v]=await p.evaluate(([ticks,k,u,iSkip])=>{
 run(ticks);const r=hero.state().loading,t=a.game.units[0].c.pose;
 const cam=[null,
 [[-596-u*2,-153,2.7],[-601.6,-151.3,1],46],
 [[-607,-157+u*2,5.4],[-603-u*3,-149+u*2,1.5],56],
 [[-609,-152,1.25],[-607,-147,.9],43],
 [[-614,-151,3.4],[-608,-147,1.22],47],
 [[-608+u*3,-155+u*3,9],[-607+u*3,-145+u*2,1],56],
 [[-599,-147,3.95],[-604,-141.9,2.9],44],
 [[-607,-134,5],[-604,-141,2],48],
 [[-612,-150,4.4],[-606,-143,1.8],51],
 [[-602+u*7,-151,2.2],[t.x/1000,t.y/1000,1.3],42]
 ][k];
 let raw;if(iSkip)raw='';else if(!k){hero.stepTicks(0);raw=hero.frame()}else raw=snap(...cam);
 return [raw,[r?.bucket,r?.piles?.length,r?.held,r?.bed,r?.cycle,r?.ready,t.x]]
 },[Math.round(n*(j+1)/frames)-Math.round(n*j/frames),cam,j/frames,false]);
 log.push(v);if(raw)save('rush/b'+i+'.jpg',raw);if(j===frames-1)console.log(i,JSON.stringify(v));i++
 }
 for(const k of keys)await p.keyboard.up(k)
 }
 await p.keyboard.press('b');await part('c',[],120,32,0);await part('b',[],110,22,1);
 await part('q',[],126,30,2);await part('',[],62,16,3);
 await part('k',[],2,2,4);await part('c',[],110,30,4);
 await part('',['w','a'],86,28,5);await part('',['w'],14,4,5);
 await part('c',[],60,23,6);await part('',[],48,15,7);
 await part('',['s'],14,4,8);await part('',['s','a'],86,12,8);await part('v',['w'],98,22,9);
 fs.writeFileSync('dirt.json',JSON.stringify(log));await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
