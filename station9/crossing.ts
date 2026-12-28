// North Road, measured from the centre of the existing crossing. Game dimensions.
import {bad,creek,low,type Settings,type Diversion} from "./creek";
import {evaluateOutletDischargeCfs} from "../../../moves-answer/packages/bim-pack-civil/src/detention";
// Game dimensions. Use the available head above the sill or downstream
// water as a free-weir approximation. No submerged rating is inferred.
const ft=.3048,spillway={kind:"weir_rectangular",crestFt:.18/ft,lengthFt:2.4/ft,cw:3.33} as const;
export const bypass=(head:number)=>evaluateOutletDischargeCfs(spillway,head/ft)*ft**3;
export const titles=["Keep the services live","Net and rescue","Bypass the creek","Lift out the old span","Build the open arch","Restore the bed","Bring the creek back"];
export const fishAt=[[-.95,5.6],[.65,6.3],[-.55,-5.7],[.9,-6.35]];
type Machine="Crane"|"Excavator"|"Pump";
type Move={stage:number;name:string;x:number;n:number;z:number;rig:Machine;seconds:number;id:string};
const moves:Move[]=[];
function job(stage:number,rig:Machine,id:string,name:string,x:number,n:number,z:number,seconds=1.8){
 moves.push({stage,rig,id,name,x,n,z,seconds});
}
job(1,"Crane","rack","Hook the service rack",0,-4.4,.9);
job(1,"Crane","hang","Hang pipe and power on temporary span",0,-7.7,1.3);
job(2,"Crane","netN","Set upstream net",0,7,-2.6);
job(2,"Crane","netS","Set downstream net",0,-7,-2.6);
fishAt.forEach(([x,n],i)=>{
 job(2,"Crane","scoop"+i,"Scoop fish "+(i+1)+" of 4",x,n,-2.8,1.35);
 job(2,"Crane","carry"+i,"Lower wet bucket into refuge",4,-5.8,-.1,1.35);
});
job(3,"Pump","prime","Prime the bypass hose",5.4,3.3,.4);
job(3,"Crane","south","Seat downstream dam",0,-6,-2.2);
job(3,"Crane","north","Close upstream dam",0,6,-2.2);
job(4,"Crane","pick","Rig the old deck",0,0,.3,2.5);
job(4,"Crane","remove","Land deck on the salvage cradle",-5,3.7,1,2.5);
job(5,"Excavator","digW","Dig west seat",-2.65,0,-2.75,2.8);
job(5,"Excavator","digE","Dig east seat",2.65,0,-2.75,2.8);
job(5,"Crane","footW","Place west footing",-2.65,0,-2.4);
job(5,"Crane","footE","Place east footing",2.65,0,-2.4);
job(5,"Crane","arch","Lower the open-bottom arch",0,0,.1,3);
job(6,"Excavator","gravel","Spread gravel at the inlet",0,5.45,-3.2,2.6);
job(6,"Excavator","rocks","Place downstream boulders",0,-5.45,-3.2,2.6);
job(7,"Pump","third","Crack the inlet to one third",5.4,3.3,.4,3);
job(7,"Pump","two","Open to two thirds",5.4,3.3,.4,3);
job(7,"Pump","open","Open fully and stop the pump",5.4,3.3,.4,3);
job(7,"Crane","collect","Lift the refuge bucket",4,-5.8,.1,1.6);
job(7,"Crane","release","Return the four fish upstream",0,7.6,-2.8,3);
export const tasks=moves as readonly Move[];
export const rainAt=165;
export function northJob(c=creek(),s:Settings={sea:low,soak:25,boards:true,blocked:false,large:false},world=false){
 const dam:Diversion={gate:1,pump:0,crest:.82,failed:false,pumped:0,rate:0};
 if(world)dam.bypass=bypass;
 let index=0,elapsed=0,started=false,paused=false,busy=0,seconds=0,auto=false,notice="",boost=false;
 let breachAge=0,forecast=rainAt;
 // Temporary hangers take both services before the original support is removed.
 const utility={original:true,slings:false,temporary:false};
 let x=3,n=1,dx=0,dn=0,miss=false;
 // Fill the live reaches from the same spring before work starts.
 if(!world)c.step(1800,false,s);
 const has=(id:string)=>index>tasks.findIndex(t=>t.id===id);
 const count=()=>fishAt.filter((_,i)=>has("carry"+i)).length;
 const task=()=>tasks[Math.min(index,tasks.length-1)];
 const distance=()=>Math.hypot(x-task().x,n-task().n);
 const done=()=>index===tasks.length;
 const isolated=()=>has("north")&&!has("open")&&!dam.failed;
 function commit(){
  const id=task().id;
  if(id==="rack"){utility.slings=true;utility.original=false}
  if(id==="hang"){utility.temporary=true;utility.slings=false}
  if(id==="pick"&&!utility.temporary)throw Error("Services still on deck");
  if(id==="north"){
   if(count()!==4||!has("prime")||!has("south"))throw Error("Unsafe closure");
   s.diversion=dam;dam.gate=0;c.flow[bad]=0;
  }
  if(id==="arch")s.large=true;
  if(id==="third")dam.gate=1/3;
  if(id==="two")dam.gate=2/3;
  if(id==="open"){
   dam.gate=1;dam.pump=0;dam.rate=0;dam.gravity=0;
   if(world)delete s.diversion;
  }
  if(id==="release"&&dam.gate!==1)throw Error("Gate closed");
  index++;notice="";miss=false;
 }
 function act(){
  if(!started){started=true;return}
  if(paused||done()||dam.failed||busy)return;
  if(distance()>.48){notice="Outside the ring. Steer closer or use Align.";return}
  x=task().x;n=task().n;dx=dn=0;auto=false;busy=Math.round(task().seconds*60);notice="";
 }
 function tick(){
  if(!started||paused)return;
  if(done()){if(!world&&++seconds%15===0)c.step(1,false,s);return}
  // Continue to simulate the breach so the released water reaches the next reach.
  if(dam.failed&&(world||++breachAge>=600)){busy=0;auto=false;return}
  if(!dam.failed)elapsed++;
  const t=task();
  if(!busy&&!dam.failed){
   const k=auto?Math.min(1,.105/Math.max(.001,distance())):.071;
   x=Math.max(-5.6,Math.min(6.1,x+k*(auto?t.x-x:dx)));
   n=Math.max(-8,Math.min(8,n+k*(auto?t.n-n:dn)));
   if(auto&&distance()<.001){auto=false;notice=""}
  }
  // Four creek seconds per second of play. Pump capacity and rainfall are
  // both integrated on the creek's one-second clock.
  if(!world&&++seconds%15===0){
   if(isolated())dam.pump=(boost?.54:.16)*(1-dam.gate);
   c.step(1,elapsed>=forecast*60&&elapsed<forecast*60+9000,s);
   if(dam.failed){busy=0;auto=false;notice="Dam overtopped. The reach is flooded."}
  }
  if(busy&&!dam.failed&&!--busy)commit();
  // In XL only the host advances the channel, after the valve commands.
  if(world&&isolated())dam.pump=(boost?.54:.16)*(1-dam.gate);
 }
 return {c,s,dam,has,act,tick,count,task,distance,done,isolated,
  get started(){return started},get failed(){return dam.failed},get elapsed(){return elapsed/60},
  get closed(){return !done()},get raining(){return !done()&&elapsed>=forecast*60&&elapsed<forecast*60+9000},
  get forecast(){return forecast},early(){if(!started)forecast=forecast===rainAt?60:rainAt},
  get index(){return index},get x(){return x},get n(){return n},get miss(){return miss},
  get live(){return utility.temporary?"Temporary span":utility.slings?"On the crane":utility.original?"Original rack":"Offline"},
  get busy(){return busy},get progress(){return busy?1-busy/Math.round(task().seconds*60):0},
  get auto(){return auto},get paused(){return paused},get notice(){return notice},get boost(){return boost},
  get stage(){return c.depth[bad]},get gate(){return dam.gate},
  pause(){if(started&&!done()&&!dam.failed){paused=!paused;dx=dn=0;auto=false}},
  aim(a:number,b:number){if(!started||paused||busy||dam.failed||done())return;dx=a;dn=b;auto=false;notice=""},
  align(){if(!started||paused||busy||dam.failed||done())return;dx=dn=0;auto=true;notice=""},
  pump(){if(has("prime")&&!has("open")&&!dam.failed&&!paused)boost=!boost},
  inspect(){if(task().stage===2&&!paused){miss=count()<4;notice=miss?(4-count())+" still to refuge. Keep the nets in.":"All fish safe."}}
 };
}
export type NorthJob=ReturnType<typeof northJob>;
