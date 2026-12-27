const camera=require('./first-camera.cjs'),fs=require('fs');
(async()=>{
 const {p,browser,save}=await camera("start=first-shift&weather=1&creek=1&pick=flatbed&other=pumper",768,432);
 await p.evaluate(require('./play.cjs'),require('./route.json'));
 let i=0,log=[];
 for(const [k,n,a,b] of [[0,84,16,273],[1,108,300,489],[2,96,885,1065],[3,72,1094,1192],[4,60,1990,2630],[5,60,3070,3180],[6,36,5010,5068],[7,108,5070,6126],[8,96,6400,6827]]){
 for(let j=0;j<n;j++,i++){
 const [jpg,v]=await p.evaluate(([k,t,f])=>{
 const stage=replayTo(t),s=hero.state(),u=s.units[0].pose,w=s.station.walk;
 const x=w?.x??u.x/1000,y=w?.y??u.y/1000,z=w?.z??0;
 const cam=[
 [[x-9+11*f,y-6-5*f,1.3+2*f],[x-1.5,y,1.45],51],
 [[x+8-10*f,y+10,4.6+2*f],[x+1,y+2,1.84],55],
 [[-114-6*f,27,8.5-3*f],[x*.62-114*.38,10,1.2],56],
 [[-131,24,15-f*7],[x,y,1.1],51],
 [[x-1.3+4*f,y-4-f,1.1+2*f],[x,y,1],44],
 [[x-1.6+.7*f,y+2.2,z+.7],[x+.29,y,z+1],54],
 [[x+.15,y-.4,58.59],[x+2,146,55-38*f],68],
 [[x-3.7-4*f,y+4+3*f,z+3.45+2*f],[x,y,z+1.4],61],
 [[x+6-f*4,y+7,z+2.9-f*2.4],[x,y,z+1],56]
 ][k];
 return [snap(...cam),[t,k,x,y,z,w?.climb,stage]]
 },[k,k===7&&j<2?5086+2*j:Math.round(a+(b-a)*j/(n-1)),j/(n-1)]);
 save('rush/h'+i+'.jpg',jpg);log.push(v);if(i%24===0)console.log(i,JSON.stringify(v))
 }
 }
 fs.writeFileSync('trailer.json',JSON.stringify(log));await browser.close();
 if(!/complete/i.test(log.at(-1)[6]))throw Error('mission incomplete')
})().catch(e=>{console.error(e);process.exit(1)})
