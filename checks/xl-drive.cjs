// From the repository root, after zsh build.sh. Uses an existing Playwright and Chromium.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {existsSync,mkdirSync}=require('node:fs');
const out=resolve(process.env.ROW_RESULT_DIR||'checks/out/xl-drive');
mkdirSync(out,{recursive:true});
async function run(){
 const browser=await chromium.launch({
  executablePath:process.env.CHROME||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
  args:['--enable-unsafe-swiftshader']
 });
 try{
 const errors=[];
 const route='https://xl.invalid/'+'?map=works-xl&tier=low&intro=0';
 const p=await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:true,offline:true});
 await p.route('https://xl.invalid/**',r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',path:resolve('Right-of-Way.html')}));
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await p.addInitScript(()=>{
  const text=CanvasRenderingContext2D.prototype.fillText;
  window.frameTimes=[];window.race={};
  CanvasRenderingContext2D.prototype.fillText=function(...args){
   if(this.canvas.parentElement?.id==='xl'){
    if(/ KM\/H$/i.test(args[0]) && /^\d/.test(args[0]))window.race.speed=parseFloat(args[0]);
    if(args[1]===482||args[1]===285)window.race.clock=args[0];
   }
   return text.apply(this,args);
  };
  let before;const frame=t=>{if(before)window.frameTimes.push(t-before);before=t;requestAnimationFrame(frame)};
  requestAnimationFrame(frame);
 });
 const touch=await p.context().newCDPSession(p);
 const at=async(label,id)=>{
  const r=await p.locator('#xlPad button',{hasText:label}).boundingBox();
  assert(r.height>=44&&r.width>=44);
  return {x:r.x+r.width/2,y:r.y+r.height/2,id};
 };
 const gesture=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints});
 const held=async (...labels)=>p.waitForFunction(labels=>[...document.querySelectorAll('#xlPad .held')].map(b=>b.textContent).join()===labels.join(),labels,{timeout:5000});
 const tap=s=>p.locator(s).tap();
 const shot=name=>p.screenshot({path:resolve(out,name+'.png')});
 await p.goto(route);await tap('#xl article>nav button:last-child');await tap('#xlMap');
 assert.equal(await p.locator('#xlClose').textContent(),'Back');
 assert.equal(await p.locator('#xlGuide [data-site]').count(),25);
 await tap('#xlClose');await tap('#go');
 const gas=await at('Gas',1),left=await at('Left',2),right=await at('Right',2),brake=await at('Brake',1);
 await gesture('Start',gas);await gesture('Start',gas,left);await held('Left','Gas');
 await gesture('Move',gas,right);await held('Right','Gas');
 await p.waitForFunction(()=>window.race.speed>0);
 console.log('375 × 812 touch speed',await p.evaluate(()=>window.race.speed));
 await shot('01-drive');await gesture('Move',brake,right);await held('Right','Brake');
 await gesture('Cancel');await held();
 await tap('#xlMapRun');const clock=await p.evaluate(()=>window.race.clock);
 await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>window.race.clock),clock);
 await tap('#xlClose');await tap('#xlPause');assert.equal(await p.locator('#xlPause').textContent(),'Resume');
 await p.setViewportSize({width:812,height:375});await tap('#xlPause');
 await gesture('Start',await at('Gas',1));await held('Gas');
 await p.evaluate(()=>window.frameTimes=[]);
 await p.waitForTimeout(Number(process.env.SAMPLE_MS||3000));
 await shot('02-landscape');await gesture('End');await held();
 const spans=await p.evaluate(()=>window.frameTimes);
 spans.sort((a,b)=>b-a);
 const slow=spans.slice(0,Math.max(1,Math.ceil(spans.length/100)));
 console.log('812 × 375 emulated,',spans.length,'rAF intervals, mean rate for slowest',slow.length,'frames',(1000*slow.length/slow.reduce((a,b)=>a+b)).toFixed(2),'fps');
 await tap('#back');await tap('#xl article>nav button:nth-child(4)');await tap('#go');
 assert.deepEqual(await p.locator('#xlPad button').allTextContents(),['Home','Ticket','Use','Brake','Move']);
 await p.goto(route+'&touch=0');
 await p.locator('#go').click();assert.equal(await p.locator('#xlPad').count(),0);
 await p.evaluate(()=>window.race={});await p.keyboard.down('ArrowUp');await p.waitForFunction(()=>window.race.speed>0);
 await p.keyboard.down('w');await p.keyboard.up('ArrowUp');
 const v=await p.evaluate(()=>window.race.speed);
 await p.waitForFunction(v=>window.race.speed>v,v);await p.keyboard.up('w');
 await p.keyboard.down('ArrowDown');await p.waitForFunction(()=>window.race.speed===0);
 await p.keyboard.up('ArrowDown');assert.deepEqual(errors,[]);
 console.log('Map labels, 25 sites, multi-touch, slides, cancellation, pause, rotation, Royale, arrows and W overlap passed.');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
