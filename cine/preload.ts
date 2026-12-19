import {preparePlan,prepareCrew,prepareFleet} from "../web/prix-loader";
export function startRacePreload(shift:string,works:boolean,preview:boolean,reduced=false){
 let begin!:()=>void;
 const start=new Promise<void>(r=>begin=r);
 let seconds=0,skipped=false;
 const waiters=new Set<()=>void>();
 const until=(t:number)=>new Promise<void>(resolve=>{
  const check=()=>{if(skipped||seconds>=t){waiters.delete(check);resolve()}};
  waiters.add(check);check();
 });
 const state={label:"Preparing",fraction:0,ready:false};
 async function run(){
  await start;
  if(preview)return;
  if(works&&shift==="prix"){
   // Boot immediately after first paint. bootPrixWeb overlaps the site,
   // low-detail fleet and runtime, and loads the kit before grid warm-up.
   // Only the long cut needs staged full-detail passes and idle decoding.
   if(reduced){state.fraction=.7;state.label="Building grid";return}
   await until(1.55);
   if(!skipped){
    state.label="Checking routes";
    await preparePlan(new URLSearchParams(location.search).get("bell")==="1");
   }
   await until(3.5);
   state.label="Loading fleet";
   if(!skipped)await prepareFleet(false);
   state.fraction=.3;
   await until(7.7);
   if(!skipped)await prepareFleet(true);
   state.fraction=.55;
   await until(12);
   if(!skipped){
    state.label="Loading crews";
    await prepareCrew();
   }
   await until(16);
  }else if(works)await until(3.5);
  state.fraction=.7;state.label="Building grid";
 }
 const whenReady=run();
 return {state,whenReady,advance(t:number){seconds=t;begin();for(const f of waiters)f()},
  skip(){skipped=true;this.advance(Infinity)}};
}
