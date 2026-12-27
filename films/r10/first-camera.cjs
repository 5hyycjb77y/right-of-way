const {chromium}=require('playwright-core'), fs=require('fs');
async function camera(query='',width=1280,height=720,phone=false){
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--mute-audio']});
 const p=await browser.newPage({viewport:{width,height},hasTouch:phone});
 p.on('pageerror',e=>console.log('JS',e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,750))});
 await p.route('**/chunk-free-screen-*.js',async route=>{
 let r=await route.fetch(),c=await r.text();
 const get=x=>x.exec(c)[1], v=get(/installWeather\(([\w$]+),/),g=get(/tick:([\w$]+)\.match\.tick,paused:/),w=get(/walk:([\w$]+)\?\.active\?/),s=get(/stepTicks\([^)]*\)\{for\([^)]*\)([\w$]+)\(/),d=get(/doors:([\w$]+)\?\.doors\.map/),f=get(/fairTick:([\w$]+),jump/),i=get(/,follow:([\w$]+),split:/);
 await route.fulfill({response:r,body:c.replace("window.hero={",()=>`window.hero={access:{view:${v},get game(){return ${g}},walk:${w},step:${s},doors:${d},set tick(n){${f}=n},switch(k){${i}=k}},`)})
 });
 await p.goto('http://127.0.0.1:8982/?intro=0&map=works-xl&mode=solo&shift=free&test=1&resume=off&seed=5308&bench=constrained&tier=low&'+query,{waitUntil:'domcontentloaded',timeout:90000});
 await p.waitForFunction(()=>window.hero?.access&&document.querySelector('#xlSound'),null,{timeout:240000});
 await p.evaluate(()=>{
  const a=window.a=hero.access,r=a.view.renderer,scene=a.view.scene;
  window.run=n=>{for(let i=0;i<n;i++)a.step(false)};
  window.put=(type,x,y,h,v=0)=>{const i=a.game.units.findIndex(u=>u.t===type),c=a.game.units[i].c;Object.assign(c.pose,{x:x*1000,y:y*1000,h});c.v=v*1000;a.switch(i)};
  window.snap=(pos,aim,fov=54)=>{
   const render=r.render;let cam;r.render=function(s,c){if(s===scene){cam=c;return}return render.call(this,s,c)};
   try{hero.stepTicks(0)}finally{r.render=render}
   const m=cam.clone();m.clearViewOffset?.();m.position.set(pos[0],pos[2],-pos[1]);m.up.set(0,1,0);m.lookAt(aim[0],aim[2],-aim[1]);m.fov=fov;m.aspect=r.domElement.width/r.domElement.height;m.near=window.lens||.08;m.far=window.range||3000;m.updateProjectionMatrix();m.updateMatrixWorld(true);
   const sky=scene.getObjectByName('Sky'),sp=sky.position.clone(),sc=sky.scale.clone();sky.position.copy(m.position);sky.scale.setScalar(3);
   const x=r.getPixelRatio();r.setScissorTest(false);r.setViewport(0,0,r.domElement.width/x,r.domElement.height/x);r.render(scene,m);const result=r.domElement.toDataURL("image/jpeg",.945).split(',')[1];sky.position.copy(sp);sky.scale.copy(sc);return result
  }
 });
 return {p,browser,save:(file,base)=>fs.writeFileSync(file,Buffer.from(base,'base64'))}
}
module.exports=camera;
