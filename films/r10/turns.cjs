const camera=require('./camera.cjs'),fs=require('fs');
(async()=>{
 const {p,browser,save}=await camera('start=west&pick=flatbed&other=pumper',432,768);
 await p.evaluate(()=>{if(a.walk.active)a.walk.enter(0);hero.stepTicks(2)});
 let log=[];
 for(let [key,type,start,tool,n] of [['6','broom',-371,'spin',192],['9','mixer',-266,'drum',144],['8','telehandler',-96,'',144]]){
 await p.keyboard.press(key);
 console.log(await p.evaluate(([type,start,tool])=>{
 hero.stepTicks(2);put(type,start,420,0,0);
 if(tool){const s=document.querySelector('#free footer .tools select');s.value=tool;s.dispatchEvent(new Event('change'));document.querySelector('#free footer .tools .use').click();run(2);const u=a.game.units.find(u=>u.t===type);if(!u.q[tool])throw Error(u.notice);if(s.value!==tool)throw Error(tool)}
 return a.game.units.map(u=>u.t)
 },[type,start,tool]));
 await p.keyboard.down('w');
 for(let i=0;i<n;i++){
 const [raw,v]=await p.evaluate(([type,i,n,tool])=>{
 run(type==='mixer'?3:1);const u=a.game.units.find(t=>t.t===type),x=u.c.pose.x/1000,y=u.c.pose.y/1000,phase=i/(n-1),s=.5-.5*Math.cos(phase*Math.PI);
 let pos,aim,angle;
 if(type==='broom'){
 const t=1-s,dist=1.06+3.1*Math.sin(Math.PI*phase);
 pos=[x+2.5+dist,y-2.22-1.9*Math.sin(Math.PI*phase),.32+1.43*Math.sin(Math.PI*phase)];
 aim=[x+2.5,y-1.5,.44+.55*Math.sin(Math.PI*phase)];angle=72
 }else if(type==='mixer'){
 pos=[x-2.6+4.8*s,y-3.35-4*Math.sin(Math.PI*phase),2.7+1.8*Math.sin(Math.PI*phase)];
 aim=[x-.32,y,2.752];angle=66
 }else{
 pos=[x+3.07+1.7*Math.sin(Math.PI*phase),y-2.5-4.6*Math.sin(Math.PI*phase),.47+1.3*Math.sin(Math.PI*phase)];
 aim=[x+3.07,y-.9,.454+.55*Math.sin(Math.PI*phase)];angle=65
 }
 return [snap(pos,aim,angle),[type,x,y,u.q[tool],u.c.v]]
 },[type,i,n,tool]);
 const j=type==='broom'?(i+384)%480:type==='mixer'?96+i:240+i;
 save('rush/t'+j+'.jpg',raw);log[j]=v;if(i%20===0)console.log(j,v)
 }
 await p.keyboard.up('w')
 }
 fs.writeFileSync('turns.json',JSON.stringify(log));await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
