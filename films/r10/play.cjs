// Feed this after camera.cjs resolves on first-shift. evaluate using Playwright
//   await p.evaluate(require('./play.cjs'),require('./route.json'))
//   await p.evaluate(()=>replayTo(391));  // then snap, etc., increasing time only
module.exports=moves=>{
 let at=0;
 const press=(keys,type)=>{for(const key of keys)dispatchEvent(new KeyboardEvent(type,{key,code:key===" "?"Space":"Key"+key.toUpperCase()}))};
 window.replayTo=tick=>{
  if(tick<at||!Number.isInteger(tick))throw new Error('Use increasing integer ticks');
  while(at<tick&&moves.length){
   const [keys,n]=moves[0],dt=Math.min(n,tick-at);
   if(!moves[0][2])press(keys,'keydown');
   run(dt);at+=dt;
   if(dt===n){press(keys,'keyup');moves.shift()}
   else moves[0]=[keys,n-dt,true];
  }
  return document.querySelector('#firstShift').innerText;
 };
}
