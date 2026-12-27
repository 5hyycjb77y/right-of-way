const camera=require('./camera.cjs');
(async()=>{
const {p,browser,save}=await camera('tiles=1&start=west&pick=flatbed&other=pumper',432,768);
await p.evaluate(()=>{hero.stepTicks(2);window.go=(k,n)=>{if(k)window.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:'Key'+k.toUpperCase()}));run(n);if(k)window.dispatchEvent(new KeyboardEvent('keyup',{key:k,code:'Key'+k.toUpperCase()}))};
window.start=()=>{if(!a.walk.load({who:0,foot:[-226.15,154.1,0,0,0]}))throw Error('placement');go('c',1)};start()});
await p.evaluate(()=>hero.stepTicks(0));const fs=require('fs'),log=[];
for(let i=0;i<156;i++){
 const [raw,v,rungs]=await p.evaluate(i=>{
 const tick=i=>i<48?219+i:i<108?1204+(i-48)*2:1744+(i-108);
 go('w',i?tick(i)-tick(i-1):tick(i));
 const {x,y,z,facing,climb}=a.walk.draw(false);
 let u=i<48?i/48:i<108?(i-48)/60:(i-108)/48;
 const cam=i<48?[[x-.68,y+1.59+u*.57,z+.26],[x+.28,y,z+.43+.49*u],47]:
 i<108?[[x-1.91+u*.92,y+2.07+u*.34,z+.88-.79*u],[x+.32,y,z+.94],58]:
 [[x-.06-.40*u,y+1.59+.08*u,z+1.28],[x+.23,y,z+1.15+.09*u],52];

 const jpg=snap(...cam);
 const scene=a.view.scene,joints={};let rig;scene.traverse(o=>{if(o.name==="Hips"&&Math.abs(o.getWorldPosition(o.position.clone()).x-x)<.55)rig=o});
 if(rig)for(const name of ["GripL","GripR","ToeL","ToeR","FootL","FootR","HandL","HandR","Hips"]){
 const node=rig.getObjectByName(name);if(node)joints[name]=node.getWorldPosition(node.position.clone()).toArray()
 }
 const rungs=[];
 if(!i){
  const steel=scene.getObjectByName("T07 ladder"),m=steel.matrixWorld.clone();
  for(let k=0;k<steel.count;k++){
   steel.getMatrixAt(k,m);m.premultiply(steel.matrixWorld);
   if(Math.abs(m.elements[5]-.052)<.0001)rungs.push(m.elements.slice(12,15));
  }
 }
 return [jpg,[i,tick(i),x,y,z,facing,climb,joints],rungs]
 },i);
 if(!i)fs.writeFileSync("rungs.json",JSON.stringify(rungs));
 if(raw){save('rush/l'+i+'.jpg',raw);log.push(v);if(i%10===0)console.log(JSON.stringify(v))}
}
fs.writeFileSync('take.json',JSON.stringify(log));await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
