// Station 9's five bay doors at work: who they open for, what they wait for, and what they say.
// bay-door.ts has the shape and the motion. World mm in here, except where people stand, which is metres.
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {crewBoxes} from "../mech/bodies";
import {CHAIR_LAYERS} from "../avatar/chair-layers";
import type {Frame,Unit} from "../machines/free";
import {BayDoors,bounds,foldAngle,foldFor,jamb,keepOff,leafBoxes,leaves,leafWidth,nearer,openingWidth,passSpan,plan,room,touch,toPlan,wallLine,type Call,type DoorSave} from "./bay-door";
import part from "./bay-door.json";

/** A seated player's x and y are the drive axle, facing east through north in radians. */
export type Person={id:string;x:number;y:number;chairHeading?:number};
const W=openingWidth,H=part.leaf_height,thick=part.leaf_thickness,shoulder=240,tall=1900;
const mid=(i:number)=>jamb(i)+W/2;
/** The floor a door needs to fold over, with room to spare. A truck waits outside it, so it can never stand where the leaves have to go. */
const south=wallLine-100,north=wallLine+leafWidth+thick+100;
const line=(i:number,why=""):PathObstacle=>({kind:"box",id:"Bay "+(i+1)+" door"+why,x:[jamb(i),jamb(i)+W],y:[south,north],z:[0,H]});
const lines=[0,1,2,3,4].map(i=>line(i)),shutLines=[0,1,2,3,4].map(i=>line(i,", held shut"));
/** Away from here no door matters, and the truck's own list of things to hit stays as short as it was. */
const near=(u:Unit)=>Math.abs(u.c.pose.x-73000)<40000&&Math.abs(u.c.pose.y-wallLine)<40000;
/** Side room a truck must have before it is let onto the line. The door goes on to give it the whole 300. */
const enough=100;
/** A door further off than this can't be reached in one tick, so it stays off the truck's list. */
const reach=2000;

export class Doorkeeper extends BayDoors{
 /** Who is out of the cab. The host fills this in every tick, the way it does for the ferry. */
 people:Person[]=[];
 private was=new Map<string,Person>();
 private bodies(p:Person):PathObstacle[]{
  const x=p.x*1000,y=p.y*1000,h=p.chairHeading;
  if(h===undefined||!Number.isFinite(h)||Math.abs(y-wallLine)>3000)
   return [{kind:"post",id:p.id,at:[x,y],radius:shoulder,z:[0,tall]}];
  // The front wheels, knees and footplate can be in a leaf's path while the axle is clear.
  // A PathObstacle box turns about its own centre. First take that centre round the axle.
  const c=Math.cos(h),s=Math.sin(h);
  return CHAIR_LAYERS.map(({x:[a,b],y:[l,r],z}):PathObstacle=>{
   const u=(a+b)/2,v=(l+r)/2,dx=x+u*c-v*s-u,dy=y+u*s+v*c-v;
   return {kind:"box",id:p.id,x:[a+dx,b+dx],y:[l+dy,r+dy],z,rotDeg:h*180/Math.PI};
  });
 }
 /** Roll checks the whole seated turn or push. Its floor samples alone can miss a corner of the footplate. */
 chairClear(p:{x:number;y:number},h:number,from?:{x:number;y:number},was?:number){
  if(Math.abs(p.y*1000-wallLine)>2500)return true;
  const body=(v:{x:number;y:number},a:number)=>this.bodies({id:"",x:v.x,y:v.y,chairHeading:a}).map(plan);
  const next=body(p,h);
  return this.doors.every((d,i)=>{
   if(Math.abs(p.x*1000-mid(i))>W/2+1100)return true;
   const old=from&&was!==undefined?body(from,was):null;
   const pivot=!!from&&from.x===p.x&&from.y===p.y;
   if(!pivot&&(d.q<d.target||d.target===0&&old)){
    // Wait outside the next fold even when shut. A chair already inside can still leave.
    const edge=wallLine+leafWidth*Math.sin(foldAngle(d.target||1))+thick+keepOff+15;
    const inside=(parts:typeof next)=>{
     const [lo,hi,a,b]=bounds(parts.flat());
     return hi>jamb(i)-keepOff&&lo<jamb(i)+W+keepOff&&b>wallLine-keepOff-15&&a<edge;
    };
    if(inside(next)&&!(old&&inside(old)))return false;
   }
   const outline=leaves(i,d.q),distance=(parts:typeof next)=>Math.min(...outline.flatMap(l=>parts.map(b=>room(l.corners,b))));
   // The waiting margin stops an approach. A chair already beside the leaf can turn or roll parallel to it.
   const gap=distance(next);
   if(!old)return gap>=1;
   if(gap>=keepOff+15)return true;
   if(gap<1)return gap>distance(old)+1e-6;
   return pivot||d.q===d.target&&d.q>0||gap>=distance(old)-1e-6;
  });
 }
 /** One tick, before any truck moves. Without a frame nobody is at a wheel. */
 begin(units:readonly Unit[],frame:Frame=[]){
  const rigs=units.filter(near).map(u=>{
   const gas=frame[units.indexOf(u)]?.throttle??0,{c}=u;
   return {boxes:crewBoxes(c),h:c.pose.h*Math.PI/180,v:c.v||Math.sign(gas),steer:c.steer,going:!!(c.v||gas),id:c.id};
  });
  this.step(rigs,this.people.flatMap(p=>this.bodies(p)),this.people.flatMap(p=>this.calls(p)));
  this.was=new Map(this.people.map(p=>[p.id,{...p}]));
 }
 /** A door opens for someone walking up to it, from either side, and stays open while they stand near it. */
 private calls(p:Person):Call[]{
  const x=p.x*1000,y=p.y*1000,old=this.was.get(p.id)??p,dx=x-old.x*1000,dy=y-old.y*1000,pace=Math.hypot(dx,dy);
  const gap=Math.abs(y-wallLine),toward=(wallLine-y)*dy>0&&pace<200&&Math.abs(dy)>.35*pace&&gap<pace*240,at=toward?x+dx*gap/Math.abs(dy):x;
  return this.doors.flatMap((_,i)=>{
   if(!(toward||gap<(p.chairHeading===undefined?2000:2150))||Math.abs(at-mid(i))>W/2+300)return [];
   const c=Math.max(jamb(i)+300,Math.min(jamb(i)+W-300,at));
   return [{i,id:p.id,q:foldFor(i,Math.min(mid(i)-600,c-450),Math.max(mid(i)+600,c+450))??1}];
  });
 }
 /** Could this truck go through door i as it stands now? */
 private lets(i:number,boxes:readonly PathObstacle[],h:number){
  const q=this.doors[i].q,span=passSpan({boxes,h});
  return q>=(span?foldFor(i,span[0]-enough,span[1]+enough)??1:1)-1e-9;
 }
 /** What the doors put in one truck's way this tick: the leaves, and the line in front of any door it can't get through yet. */
 solids(u:Unit):PathObstacle[]{
  if(!near(u))return [];
  const boxes=crewBoxes(u.c),plans=boxes.filter(b=>b.z[0]<H).map(plan);
  const [west,east,lo,hi]=bounds(plans.flat());
  if(lo-reach>north||hi+reach<south)return [];
  return this.doors.flatMap((d,i)=>{
   if(west-reach>jamb(i)+W||east+reach<jamb(i))return [];
   // A door never comes this near a truck, nor a truck a door. Only a truck from an older save can stand here, and it must be able to leave.
   const out:PathObstacle[]=leafBoxes(i,d.q).filter(l=>{const p=plan(l);return !plans.some(b=>nearer(b,p,touch-5))});
   const floor=plan(lines[i]);
   if(!this.lets(i,boxes,u.c.pose.h*Math.PI/180)&&!plans.some(b=>nearer(b,floor,touch-2)))out.push((d.hold==="shut"?shutLines:lines)[i]);
   return out;
  });
 }
 /** For someone on foot, in metres: is there a leaf there, or a leaf on its way? Anyone may always step away. */
 stops(x:number,y:number){
  const X=x*1000,Y=y*1000;if(Math.abs(Y-wallLine)>3000)return false;
  const from=this.people.find(p=>Math.hypot(p.x-x,p.y-y)<.5);
  return this.doors.some((d,i)=>{
   if(Math.abs(X-mid(i))>W/2+shoulder+thick)return false;
   const far=(a:number,b:number)=>Math.min(...leaves(i,d.q).map(l=>toPlan([a,b],l.corners))),now=far(X,Y);
   if(now<shoulder&&!(from&&now>far(from.x*1000,from.y*1000)))return true;
   if(!from||d.q>=d.target)return false;
   // The leaves fold into the hall and slide along the wall. Wait where they won't reach, and nobody has to step back.
   const edge=wallLine+leafWidth*Math.sin(foldAngle(d.target))+thick+shoulder+keepOff+15,inside=(b:number)=>b>wallLine-shoulder-keepOff-15&&b<edge;
   return inside(Y)&&!(inside(from.y*1000)&&Math.abs(from.x*1000-mid(i))<=W/2+shoulder+thick);
  });
 }
 /** How much of the way from a to b no leaf is in, 0 to 1, for the camera behind someone's shoulder. Metres. */
 clear(a:{x:number;y:number},b:{x:number;y:number},skin=.1){
  if(Math.min(a.y,b.y)*1000>wallLine+2000||Math.max(a.y,b.y)*1000<wallLine-500)return 1;
  const plans=this.doors.flatMap((d,i)=>leaves(i,d.q).map(l=>l.corners)),n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.05);
  for(let k=1;k<=n;k++){const p=[(a.x+(b.x-a.x)*k/n)*1000,(a.y+(b.y-a.y)*k/n)*1000] as const;if(plans.some(s=>toPlan(p,s)<skin*1000))return (k-1)/n}
  return 1;
 }
 /** A door that has shut between the camera and its truck would fill the picture. This is how far in front of the camera to start drawing, so the picture opens past the door and just short of the truck. 0 to draw everything.
  * eye and target are metres: east, north, up. */
 cutaway(u:Unit,eye:readonly number[],target:readonly number[]){
  if(!near(u))return 0;
  const pts=crewBoxes(u.c).flatMap(b=>plan(b).flatMap(([x,y])=>b.z.map(z=>[x/1000,y/1000,z/1000]))),ns=pts.map(p=>p[1]);
  const wall=wallLine/1000,deep=(wallLine+leafWidth+thick)/1000,lo=Math.min(...ns),hi=Math.max(...ns);
  if(!(eye[1]<deep&&lo>deep)&&!(eye[1]>wall&&hi<wall))return 0;
  const k=(wall-eye[1])/((lo+hi)/2-eye[1]),x=eye[0]+(u.c.pose.x/1000-eye[0])*k,i=this.nearest(x,wall,1);if(i<0)return 0;
  const d=[0,1,2].map(j=>target[j]-eye[j]),l=Math.hypot(...d),deepest=(list:readonly (readonly number[])[],pick:(...n:number[])=>number)=>pick(...list.map(p=>[0,1,2].reduce((n,j)=>n+(p[j]-eye[j])*d[j]/l,0)));
  const door=leaves(i,this.doors[i].q).flatMap(({corners})=>corners.flatMap(([a,b])=>[0,H/1000].map(z=>[a/1000,b/1000,z])));
  const at=Math.min(deepest(pts,Math.min)-.1,deepest(door,Math.max)+.05),s=Math.max(0,Math.min(1,(.8-this.doors[i].q)/.5));
  return Math.max(0,at*s*s*(3-2*s));
 }
 /** Auto, held open, held shut, and round again. */
 press(i:number){const d=this.doors[i];this.command(i,d.hold==="auto"?"open":d.hold==="open"?"shut":"auto")}
 /** Take the doors up from a save. A drive saved before there were doors has none, and then every door starts shut unless something stands in it. */
 load(saved:DoorSave|undefined,units:readonly Unit[],people:readonly Person[]=[]){
  this.restore(Array.isArray(saved)?saved:undefined);this.people=[];this.was.clear();
  const things=[...units.filter(near).flatMap(u=>crewBoxes(u.c)),...people.flatMap(p=>this.bodies(p))].filter(o=>o.z[0]<H).map(plan);
  if(things.length)this.doors.forEach((d,i)=>{
   const space=(q:number)=>Math.min(...leaves(i,q).flatMap(l=>things.map(t=>room(l.corners,t))));
   const fits=saved?space(d.q)>=touch-1:!things.some(t=>room(t,plan(lines[i]))<touch-2);
   if(fits)return;
   let best=1,most=space(1);
   for(let k=99;k>=0&&most<keepOff;k--){const s=space(k/100);if(s>most){most=s;best=k/100}}
   Object.assign(d,{q:best,target:best,hold:"auto",linger:240});
  });
 }
 /** The door someone at x is in front of, or -1 when none is within reach. Metres. */
 nearest(x:number,y:number,reach:number){
  if(Math.abs(y-wallLine/1000)>reach)return -1;
  let best=-1,least=W/1000/2+2;
  this.doors.forEach((_,i)=>{const d=Math.abs(x-mid(i)/1000);if(d<least){least=d;best=i}});
  return best;
 }
 /** One short line about a door. name turns an id into words. */
 says(i:number,name:(id:string)=>string){
  const d=this.doors[i],who=d.by?" for "+name(d.by):"",pc=Math.round(100*d.target)+"%",n="Bay "+(i+1)+" door · ";
  if(d.held!==null)return n+"holding for "+name(d.held)+(d.target>d.q?" · Move clear and it folds in":"");
  if(d.q<d.target)return n+"opening"+(d.hold==="open"?"":" "+pc+who);
  if(d.q>d.target)return n+"closing";
  if(d.hold!=="auto")return n+"held "+d.hold;
  return n+(d.q?"open "+pc+who:"shut · Opens as you come up to it");
 }
}
/** Whose body part an obstacle is, for the words. People already go by their own names. */
export const owner=(id:string)=>{try{const a=JSON.parse(id);return Array.isArray(a)&&a[0]==="crew"?String(a[1]):id}catch{return id}};
