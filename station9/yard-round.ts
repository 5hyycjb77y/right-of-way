import {pose} from "./site";
import {eastHeight} from "./east-grade";
import {Group,type Scene} from "three";
import type {Unit} from "../machines/free";
import type {ImpactRow} from "./impact";
import type {SalvageDrive} from "./salvage-drive";
import {createYardReset,type YardOccupant,type YardResetSnapshot} from "./yard-reset";
import {createScatter,type ScatterSave,type Sweep} from "./scatter";
import {mountScatter} from "./scatter-view";

type Point={x:number;y:number};
function occupant(u:Unit,i:number):YardOccupant{
 const {x,y,h}=u.c.pose,a=h*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 let l=Infinity,b=Infinity,r=-Infinity,t=-Infinity;
 // Include deployed tools. The referee rounds standing boxes out to whole mm.
 for(const layer of u.c.def.layers)for(const f of layer.x)for(const w of layer.y){
  const e=x+c*f-s*w,n=y+s*f+c*w;
  l=Math.min(l,e);r=Math.max(r,e);b=Math.min(b,n);t=Math.max(t,n);
 }
 return {id:String(i),role:i?"partner-rig":"restoring-rig",
  rect:{minEast:(l-1)/1000,maxEast:(r+1)/1000,minNorth:(b-1)/1000,maxNorth:(t+1)/1000}};
}

// Sweep the chassis and bucket across the *accepted* motion, never the requested
// throttle. Samples share an id so a long rig only launches each prop once.
function track(u:Unit,id:number,out:Sweep[]){
 const {x,y,h}=u.c.pose;
 if(x<175000||x>320000||y<25000||y>149000)return;
 const a=h*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const body=pose(u);
 for(const layer of u.c.def.layers){
  const [rear,front]=layer.x,[right,left]=layer.y;
  const radius=Math.min((left-right)/2,(front-rear)/2);
  if(!(radius>0))continue;
  const nx=Math.max(0,Math.ceil((front-rear-2*radius)/Math.max(300,radius)));
  const ny=Math.max(0,Math.ceil((left-right-2*radius)/Math.max(300,radius)));
  for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
   const f=rear+radius+(front-rear-2*radius)*i/(nx||1);
   const w=right+radius+(left-right-2*radius)*j/(ny||1);
   const along=f*Math.cos(body.pitch);
   const p:[number,number]=[(x+c*along-s*w)/1000,(y+s*along+c*w)/1000];
   const base=body.z+(f*Math.sin(body.pitch)+w*Math.sin(body.roll))/1000;
   out.push({id,from:p,to:p,radius:radius/1000,bottom:base+layer.z[0]/1000,top:base+layer.z[1]/1000});
  }
 }
}

export function yardRound(scene:Scene,row:ImpactRow,shed:SalvageDrive){
 const policy=createYardReset(),props=createScatter(5308,(x,y)=>eastHeight(x,y)??0),group=new Group();
 scene.add(group);
 const art=mountScatter(group);
 let generation=0,pressed=false,release=false,tick=0,until=0,message="";
 let last: Sweep[]=[];
 function advance(units:readonly Unit[],walker?:Point){
  tick++;
  if(pressed||release){
   const occupants=units.map(occupant),work=shed.cleanup;
   if(walker)occupants.push({id:"foot",role:"walker",rect:{
    minEast:walker.x-.241,maxEast:walker.x+.241,minNorth:walker.y-.241,maxNorth:walker.y+.241}});
   const delivered=work?.delivered??0;
   const result=policy.step({tick,pressed,paused:false,currentGeneration:generation,occupants,
    falling:row.falling||shed.bays.some(b=>b.start>=0&&!b.settled),
    carriedLoad:work!=null&&work.carry!==null,pendingScoop:!!work?.progress,
    scoreSummary:{freightDown:row.hits,salvageDown:shed.down,delivered,score:row.hits+shed.down+delivered}});
   if(pressed){
    until=tick+155;
    if(result.accepted){
     generation=result.generation;
     const totals=[[row.hits,"stack"],[shed.down,"bay"],[delivered,"load"]] as const;
     message=["Yard reset",...totals.filter(([n])=>n).map(([n,label])=>n+" "+label+(n===1?"":"s"))].join(" · ");
     row.reset();shed.reset();props.reset(result.propSeed!);last=[];
     for(const u of units)if(/Freight 0|Salvage 0/.test(u.notice))u.until=0;
    }else if(result.reason==="falling")message="Wait for the collapse to finish";
    else if(result.reason==="active-load")message=work?.progress?"Release the scoop first":"Deliver the load first";
    else message=result.conflict?.role==="walker"?"Walk clear of the rebuild area":"Move both rigs clear of the rebuild area";
   }
   release=pressed;pressed=false;
  }
 }
 function scatter(units:readonly Unit[]){
  const next:Sweep[]=[];
  units.forEach((u,i)=>track(u,i,next));
  if(last.length===next.length)next.forEach((p,i)=>{
   const old=last[i];
   if(old.id===p.id&&Math.hypot(p.to[0]-old.to[0],p.to[1]-old.to[1])<2)p.from=old.to;
  });
  props.step(next);last=next;
 }
 return {advance,scatter,request(){if(!release)pressed=true},cancel(){pressed=false},
  /** One line in the yard's own notice, for as long as it takes to read. */
  say(text:string,ticks=480){message=text;until=tick+ticks},
  /** Anything still rolling. */
  get rolling(){return props.snapshot().some(p=>!p.resting)},
  save:()=>({tick,generation,round:policy.snapshot(),message,props:props.save()}),
  load(a:{tick:number;generation:number;round:YardResetSnapshot;message:string;props:ScatterSave},units:readonly Unit[]){
   ({tick,generation,message}=a);until=0;policy.load(a.round);props.load(a.props);
   // Where the rigs stood at the end of the last tick, so the next one sweeps from there.
   last=[];units.forEach((u,i)=>track(u,i,last));
  },
  get notice(){return tick<until?message:""},
  draw(x:number,y:number){
   group.visible=Math.hypot(x-224,y-87)<170;
   if(group.visible)art.draw(props.snapshot());
  },
  snapshot:()=>{
   const all=props.snapshot();
   return {round:policy.snapshot(),props:all.slice(0,18),markers:all.slice(18),message};
  }
 };
}
