const camera=require('./camera.cjs');
(async()=>{
const {p,browser,save}=await camera('tiles=1&start=west&pick=flatbed&other=pumper',432,768);
await p.evaluate(()=>{hero.stepTicks(2);window.go=(k,n)=>{if(k)window.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:'Key'+k.toUpperCase()}));run(n);if(k)window.dispatchEvent(new KeyboardEvent('keyup',{key:k,code:'Key'+k.toUpperCase()}))};
window.start=()=>{if(!a.walk.load({who:0,foot:[-226.15,154.1,0,0,0]}))throw Error('placement');go('c',1)};start()});
await p.evaluate(()=>hero.stepTicks(0));const fs=require('fs'),log=[];
for(let i=0;i<528;i++){
 const [raw,v]=await p.evaluate(i=>{
 const s=(f,d)=>(i-f)/(d-1);
 const tick=i=>i<60?192+Math.round(i*2.4):i<120?336+Math.round((i-60)*25):i<168?1836+Math.round((i-120)*8):i<240?2220+i-168:i<312?Math.round((i-240)*2.8):i<408?202+Math.round((i-312)*11):i<480?1258+Math.round((i-408)*5.5):1654+2*(i-480);
 if(i===240)go('t',1);
 go(i<168||i>=240&&i<336||i>=515?'w':'',i===0||i===240?tick(i):tick(i)-tick(i-1));
 const {x,y,z,facing,climb,eyes}=a.walk.draw(false);
 let cam;
 if(i<60)cam=[[x+1.32+s(0,60)*.55,y-.57,z+.17],[x,y,z+.50],59];
 else if(i<120){let u=s(60,60);cam=[[x+9+12*u,149-u*8,z+1+9*u],[x,160,z],49]}
 else if(i<168)cam=[[x+3.7,152,z+1.1],[x,y,z+.72],51];
 else if(i<240){let u=s(168,72);cam=[[x+.2,y-.45,58.62],[x+2,146,56-u*46],70]}
 else if(i<312){let u=s(240,72);cam=[[x+2.6-3*u,y+1.5+6*u,z+2.6+3*u],[x,y,z+1.65],78]}
 else if(i<408){let u=s(312,96);cam=[[x+12-6*u,y-6+14*u,z+3-5*u],[x,y,z+1.3],52]}
 else if(i<480){let u=s(408,72);cam=[[x-2.6+4*u,y+7.5,z+4.8-u*3],[x,y,z+1.55],69]}
 else {let u=s(480,48);cam=[[x+3.9-1.9*u,y-2+3*u,.33],[x,y,z+.89],61]}
 return [i<168?null:snap(...cam),[i,x,y,z,climb,eyes,facing]]
 },i);
 if(raw)save('rush/l'+(i-12)+'.jpg',raw);log.push(v);if(i%48===0)console.log(...v)
}
fs.writeFileSync('climb.json',JSON.stringify(log));await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
