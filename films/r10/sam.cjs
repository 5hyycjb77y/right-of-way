const camera=require('./camera.cjs'),fs=require('fs');
(async()=>{
const {p,browser,save}=await camera('tiles=1&start=west&pick=flatbed&other=pumper&weather=1&creek=1',768,432);
await p.evaluate(()=>a.walk.open());await p.click('#siteCrew');
await p.waitForFunction(()=>document.querySelector('#castHarbour .names.crew'));
console.log(await p.evaluate(()=>{
 const b=[...document.querySelectorAll('#castHarbour .names.crew button')].find(e=>e.textContent.toUpperCase()==='SAM');b.click();document.getElementById('playCast').click();
 run(710);if(!a.walk.load({who:0,crew:6,foot:[-128.5,181,1.8,0,0]}))throw Error('placement');
 document.getElementById('eye').click();
 const r=a.view.renderer,old=r.render;r.render=function(s,cam){if(s===a.view.scene)window.eye=cam.position.toArray();return old.call(this,s,cam)};
 return a.walk.save()
}));
await p.keyboard.down('w');let log=[];
for(let i=0;i<528;i++){
 const [raw,v]=await p.evaluate(i=>{run(Math.round((i+1)*2.45)-Math.round(i*2.45));hero.stepTicks(0);const m=a.view.scene.getObjectByName('Water surface'),g=m.geometry,pts=g.attributes.position;let level=-10;for(let j=0;j<g.drawRange.count;j+=6){const lo=-pts.getZ(j+1),hi=-pts.getZ(j);if(lo<=181&&hi>=181&&hi>lo)level=Math.max(level,pts.getY(j)+(pts.getY(j+1)-pts.getY(j))*(hi-181)/(hi-lo))}return [hero.frame(),[...eye,...a.walk.save().foot,level,hero.state().fairTick]]},i);
 if(Math.abs(v[2]+181)>1e-6)throw Error(JSON.stringify(v));
 save('rush/s'+i+'.jpg',raw);log.push(v);if(i%30===0)console.log(i,JSON.stringify(v))
}
fs.writeFileSync('eyes.json',JSON.stringify(log));await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
