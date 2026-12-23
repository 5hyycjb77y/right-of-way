// How many pixels to draw for each CSS pixel. The page opens at one, as it always has, which is soft on a phone or a Retina screen.
// While frames come on time it sharpens a step at a time. When they run late it steps back and waits longer before it tries again.
const steps=[1,1.5,2];
/** A frame this many milliseconds after the last is late on any screen: worse than 45 a second. */
const late=22;
export class Sharp{
 private step=0;private frames=0;private good=0;private skip=30;
 /** Recent late frames, fading by 3% a frame. */
 private slow=0;
 /** For each step: how many good frames to wait before trying it, and the frame it was last tried on. */
 private wait=[0,120,120];private tried=[0,0,0];
 /** Feed it the gap before each frame, the picture's size in CSS pixels and the screen's own ratio. It answers with the ratio to draw at. */
 frame(ms:number,w:number,h:number,screen:number){
  // Past about 5 million pixels a laptop gains little and pays a lot of memory.
  const most=Math.max(1,Math.min(screen,2,Math.sqrt(5.2e6/Math.max(1,w*h)))),top=steps.findIndex(s=>s>=most),at=this.step;
  this.frames++;
  // A hidden tab or a loading pause says nothing about how fast it draws.
  if(ms>250||ms<=0){this.good=0;this.skip=10}
  else if(this.skip>0)this.skip--;
  else{
   this.slow=this.slow*.97+(ms>late?1:0);
   this.good=this.slow<1.5?this.good+1:0;
   if(this.slow>9&&at>0){
    // A step that fails within ten seconds is too much for this machine. One that had held was only interrupted.
    this.wait[at]=this.frames-this.tried[at]<600?Math.min(18000,Math.max(1200,this.wait[at]*4)):300;
    this.step--;
   }else if(at<top&&this.good>=this.wait[at+1])this.tried[++this.step]=this.frames;
  }
  this.step=Math.min(this.step,top);
  if(this.step!==at){this.slow=this.good=0;this.skip=10}
  return Math.min(most,steps[this.step]);
 }
}
