import {bridgeY} from "./neon";
import type {Scene} from "three";
import type {Unit} from "../machines/free";
import {barrier,occupied,touches,type BankHost} from "./job-bank";
import {creek,low,high,type Settings} from "./creek";
import {X,roads,radius,bridge} from "./creek-grade";
import {ditchSurvey,type ReadDitch} from "./ditch-survey";
import type {Retention} from "./ditch-retention";
import {sha256Text} from "./flood-engine/hash.mjs";
import {plantEnabled} from "./plant";
const banks=Array.from({length:9},(_,i)=>{
 const top=i?roads[i-1]-radius(roads[i-1]):470,bottom=i<8?roads[i]+radius(roads[i]):-470;
 return {x:X,y:(top+bottom)/2,w:16,d:top-bottom,h:1};
});
const pool={x:X,y:10,w:7,d:10,h:.35};
type Drawing={pools?:Retention;ditches?:ReadDitch[];roof?:(delivered:number,tick:number,stage:number)=>void;update(h:number[],d:number[],pipes:number[],jam:boolean,boards:boolean,wet:boolean,sea:number,excavated:boolean,flow:number[],tick:number,serviced:boolean):void;animate?(tick:number):void;openSpan?():void;dispose():void};
import {wetWell,waterSlice,type Plan} from "./ternwater";
import {rainField,startSecond,bindFront} from "./rainfront";
import {northernWater,elapsed,seal,hillGauge} from "./northern-water";
export function installCreek(scene:Scene,root:HTMLElement,host:BankHost,units:()=>readonly Unit[],plan:Plan,draw:Drawing,blocked=true,seed=5308,connected=plantEnabled(),service=false){
 const pools=draw.pools,c=creek(pools,connected,seed),s:Settings={soak:25,sea:low,blocked,boards:true,large:false};
 const old=scene.userData.bankStops;
 type Works={closed:boolean;raining:boolean;shared?:boolean;paused?:boolean;tick:(t:number)=>void;afterWater?:(t:number)=>void;dispose:()=>void};
 let works:Works|undefined;
 let span:{water(depth:number,flow:number,time:number):void;dispose():void}|undefined;
 const stops=(x:number,y:number)=>old?.(x,y)||works?.closed&&touches(pool,x,y)||Math.abs(y-bridgeY)>bridge.half&&Math.abs(x-X)<8.5&&banks.some(b=>touches(b,x,y));
 scene.userData.bankStops=stops;
 const panel=root.ownerDocument.createElement("details");
 panel.id="creek";
 panel.style.cssText="position:absolute;z-index:5;right:8px;top:24%;border-radius:10px;background:#0a2531ed;color:#effaff;padding:9px;font:14px/1.5 system-ui;max-width:min(290px,85vw);max-height:55%;overflow:auto;pointer-events:auto";
 panel.innerHTML=`<style>#creek button{position:static;display:inline-block;font:inherit;background:#b6efdc;color:#102d35;padding:8px;border:0;border-radius:6px;margin:3px}#creek summary{cursor:pointer;color:#abf7de}#creek input{width:95%}</style>
 <summary>The creek</summary>
 <div>Game only, not a flood forecast</div>
 <small>10 min at 50.9 mm/h · IDF v3.40, 100-year estimate</small>
 <label>Soaks in · <output>25%</output> assumed<input type="range" min="0" max="100" value="25"></label>
 <button>Tide · low</button><button>Lift boards</button>
 <div>North Road · west of the gate</div>
 <button>Clear branches</button><button>Dig up pipe</button>
 <div role="status"></div>
 <small>Game dimensions and spring flow. Gauge shows rise above the pools.</small>`;
 root.append(panel);
 const [tide,boards,clear,fit]=Array.from(panel.querySelectorAll("button")),input=panel.querySelector("input")!;
 input.oninput=()=>{s.soak=Number(input.value);panel.querySelector("output")!.textContent=s.soak+"%"};
 const actions:{saveTrip?:()=>string}={};
 const survey=draw.ditches&&ditchSurvey(panel,draw.ditches,pools,actions,units);
 // Keep details inside the existing opt-in survey, out of the driving HUD.
 const sheet=panel.querySelector<HTMLDetailsElement>("#ditchSurvey");
 const note=sheet&&c.roof?panel.ownerDocument.createElement("div"):undefined;
 if(sheet&&note){note.id="roofReceipt";note.style.cssText="font:12px/1.5 system-ui;color:#b7ece5;margin:5px 0";sheet.append(note)}
 const gauge=hillGauge(panel,actions);
 tide.onclick=()=>{s.sea=s.sea===low?high:low;tide.textContent=s.sea===low?"Tide · low":"Tide · high"};
 boards.onclick=()=>{s.boards=!s.boards;boards.textContent=s.boards?"Lift boards":"Put boards back"};
 clear.id="northJam";
 let excavated=false;
 // A normal trip starts open. The first wet interval can leave debris once.
 // Same save slot as before: absent = not yet lodged, true = jam, false = serviced.
 let serviced=false;
 const canClear=()=>s.blocked&&!s.large&&!excavated&&!works&&!span;
 function setBranches(jammed:boolean){
  s.blocked=jammed;serviced=!jammed;
  clear.disabled=serviced||service&&jammed;
  clear.textContent=jammed?"Clear branches":"Branches clear";
 }
 if(!blocked)clear.textContent="Jam pipe with branches";
 clear.onclick=()=>{
  if(s.large||excavated||works||span||serviced||service&&s.blocked)return;
  setBranches(!s.blocked);
 };
 function clearCulvert(){
  if(!canClear())return false;
  setBranches(false);
  // Unlock the barrel only. The solver moves the water and reopens the road.
  return true;
 }
 fit.onclick=()=>{
  if(!excavated){
   const person=host.person();
   if(occupied(units(),pool)||(person&&touches(pool,person.x,person.y))){
    fit.textContent="Move off crossing first";return;
   }
   excavated=true;clear.disabled=true;fit.textContent="Fit larger pipe and pave";
  }else{
   excavated=false;s.large=true;s.blocked=false;clear.textContent="Branches removed";
   fit.disabled=true;fit.textContent="Larger pipe fitted";
  }
 };
 for(const e of ["pointerdown","keydown","keyup","click"])panel.addEventListener(e,v=>v.stopPropagation());
 const solids=[...banks,pool].map((p,i)=>barrier(i<9?"Creek bank "+i:"Flooded pipe",p));
 function toggle(i:number,on:boolean){
  const b=solids[i],at=host.obstacles.indexOf(b);
  if(at<0&&on&&!occupied(units(),banks[i]??pool))host.obstacles.push(b);
  if(at>=0&&!on)host.obstacles.splice(at,1);
 }
 const pumps=wetWell(plan);
 let hill=northernWater(0,true),front=rainField();
 let seen=0,last="";
 function step(tick:number){
  works?.tick(tick);
  while((!works||works.shared)&&seen+6<=tick){
   const {seconds,wet}=waterSlice(seen,plan);
   if(service&&wet&&seconds>0&&!serviced&&!s.blocked&&!s.large&&!works&&!excavated&&!span)setBranches(true);
   // Gather the pump batch, then apply each second to the corresponding
   // creek stage, before channel routing. Never re-emit during save replay.
   const spills:number[]=[];
   pumps.step(seen,seconds,wet,ml=>spills.push(ml));
   const cycle=Math.floor(seen/7200);
   const age=hill.second-cycle*2400-startSecond(plan(cycle));
   let j=0;
   c.step(seconds,wet,s,spills.length||pumps.surface.flow?
    (north,south)=>pumps.surface.pour(spills[j++]??0,[north,south]):undefined,hill,
    front.active(seen)?(t,rate,road)=>front.sample(age+t,rate,road):undefined);
   if(!front.active(seen))front.sync(c.fraction);
   seen+=6;
  }
  works?.afterWater?.(tick);
  for(let i=0;i<9;i++)toggle(i,true);
  toggle(9,!!works?.closed||excavated||c.flood());
  draw.animate?.(tick);
  if(c.roof)draw.roof?.(c.roof.delivered,tick,c.ditch[3]);
  span?.water(c.depth[3],c.flow[3],tick/60);
  if(tick%6!==0)return;
  const line=excavated?"The creek · Road dug up":c.flood()?"The creek · Road flooded":span?"The creek · North Road arch":s.blocked?"The creek · Pipe blocked":"The creek · Road open";
  if(last!==line)panel.querySelector("summary")!.textContent=last=line;
  panel.querySelector("[role=status]")!.textContent=(span?"At arch ":"At pipe ")+c.depth[3].toFixed(2)+" m · "+(c.depth[7]>2.1?"Lower bank flooded":"Lower bank clear");
  draw.update(c.depth,c.ditch,c.diameters,s.blocked,s.boards,c.flood(),s.sea,excavated,c.flow,tick,serviced);
  survey?.(c.ditch[3],c.ditch[4]);
  if(c.roof&&note&&sheet?.open&&panel.open){
   const a=c.roof.save(),l=(v:number)=>(v/1e6).toFixed(2);
   note.hidden=sheet.querySelector("select")?.value!=="live";
   const text="Odour control roof → NE ditch · "+l(a.delivered)+" L/s now · "+l(a.held)+" L on roof · "+l(a.pending)+" L in pipe · "+l(a.received)+" L delivered";
   if(note.textContent!==text)note.textContent=text;
  }
  gauge(hill);
 }
 function save(){
  const call=pumps.save(),h=hill.save();
  const hillSeal=seal(h,seed,seen),field=front.save();
  const ledger=c.save(),fieldSeal=bindFront(field,hillSeal);
  return {version:c.roof?4:3,seed,seen,soak:s.soak,boards:s.boards,sea:s.sea,ledger,hill:h,hillSeal,field,fieldSeal,
   ...(c.roof?{roofSeal:sha256Text(JSON.stringify([fieldSeal,ledger]))}:{}),
   ...(!s.large&&(s.blocked!==blocked||serviced)?{jam:s.blocked}:{}),...(call===undefined?{}:{pumps:call})};
 }
 function resume(raw:unknown,clock:number){
  const a=raw as ReturnType<typeof save>;
  if(!a||![1,2,3,4].includes(a.version)||a.seed!==seed||!Number.isSafeInteger(a.seen)||a.seen<0||a.seen%6||a.seen>clock||
   !Number.isInteger(a.soak)||a.soak<0||a.soak>100||typeof a.boards!=="boolean"||![low,high].includes(a.sea)||
   a.jam!==undefined&&typeof a.jam!=="boolean"||a.ledger?.reliefMl&&!a.pumps||!a.ledger)return false;
  // Older trips retain all existing stores. Begin collecting northern rain
  // at the saved instant, without inventing arrivals before the upgrade.
  const second=elapsed(a.seen,plan),candidate=northernWater(second,true);
  // Finish an old uniform storm before admitting the next moving one.
  const nextFront=rainField(Math.ceil(a.seen/7200)*7200,a.ledger.rain);
  if(a.version>=3&&(!Array.isArray(a.hill?.layers)||!nextFront.resume(a.field,a.seen)||
   a.fieldSeal!==bindFront(a.field,a.hillSeal)||a.field.carry[7]!==a.ledger.rain))return false;
  if(a.version===1){
   if(a.hill!==undefined||a.hillSeal!==undefined||a.ledger.northernUl!==undefined)return false;
  }else if(!candidate.resume(a.hill,second)||a.hillSeal!==seal(a.hill,seed,a.seen)||
    a.hill.sent!==(a.ledger.northernUl??0))return false;
  // The same checkpoint owns both ends, the queue, the surveyed stores and
  // the clock. Old trips start collecting on the next step, never retroactively.
  if(a.version===4?(!c.roof||!a.ledger.roof||a.roofSeal!==sha256Text(JSON.stringify([a.fieldSeal,a.ledger]))):
    a.roofSeal!==undefined||a.ledger.roof!==undefined)return false;
  if(!c.resume(a.ledger,second,a.version<4))return false;
  hill=candidate;front=nextFront;
  seen=a.seen;s.soak=a.soak;s.boards=a.boards;s.sea=a.sea;
  // An installed arch takes precedence over a former pipe blockage.
  if(!s.large){
   if(a.jam!==undefined)setBranches(a.jam);
   else{
    s.blocked=blocked;serviced=false;clear.disabled=false;
    clear.textContent=blocked?"Clear branches":"Jam pipe with branches";
   }
  }
  pumps.restore(a.pumps,seen,a.ledger.reliefMl??[0,0]);
  input.value=String(s.soak);panel.querySelector("output")!.textContent=s.soak+"%";
  boards.textContent=s.boards?"Lift boards":"Put boards back";
  tide.textContent=s.sea===low?"Tide · low":"Tide · high";
  step(seen);
  return true;
 }
 // Prime the installed bore before the first draw, including a restored trip
 // with no elapsed interval. A zero-second step sets diameter only. Otherwise
 // the design diameter hides the service rig until the next hydraulic step.
 c.step(0,false,s);
 step(0);
 // Save the transition to standing water even when the driver is parked.
 const mark=()=>[pools?.total(),pools?.pump,pools?.pumped,c.ditch[3]>.0001||c.ditch[4]>.0001,s.soak,s.boards,s.sea,s.blocked,
  hill.books().moving+hill.books().detained||c.roof?.pending?Math.floor(seen/300):"-"].join("/");
 return {step,c,s,moving:(tick:number)=>front.active(tick),actions,save,resume,mark:()=>mark()+pumps.mark(),pumps,north:()=>hill.books(),get works(){return works},
  pools,get excavated(){return excavated},canClear,clearCulvert,get serviced(){return serviced&&!s.large},
  // This span predates arrival. No work zone, even for a rig parked on the deck.
  restore(arch:NonNullable<typeof span>){
   span=arch;s.large=true;s.blocked=false;
   clear.remove();fit.remove();draw.openSpan?.();step(0);
  },take(w:Works){
  const person=host.person();
  if(span||works||occupied(units(),pool)||(person&&touches(pool,person.x,person.y)))return false;
  works=w;panel.hidden=true;draw.openSpan?.();toggle(9,true);return true;
 },dispose(){
  span?.dispose();works?.dispose();
  solids.forEach((_,i)=>toggle(i,false));panel.remove();draw.dispose();
  if(scene.userData.bankStops===stops)scene.userData.bankStops=old;
 }};
}
