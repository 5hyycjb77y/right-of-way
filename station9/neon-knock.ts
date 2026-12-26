// Only the nine loose XL yard pieces are movable. Use the referee's actual
// box object as the key: an identically named fixture in a replay is static.
type Bound={id:string;x:number;y:number;w:number;d:number;lo:number;hi:number};
type Truck={id:string;x:[number,number];y:[number,number];z:[number,number]};
export type KnockPose={id:string;x:number;y:number;z:number;axis:number;angle:number;roll:number;speed:number};
export type Loose={draw?:(pose:KnockPose)=>void};
type Motion={id:string;dx:number;dy:number;speed:number;tick:number};
const loose=new WeakMap<object,ReturnType<typeof movable>>();
const rightAngle=Math.PI/2;
const span=(c:number,w:number):[number,number]=>[Math.round((c-w/2)*1000),Math.round((c+w/2)*1000)];
function movable(piece:Loose & {art:string},b:Bound,truck:Truck){
 const {id,x,y,w,d,hi:h}=b,barrel=piece.art==="barrel",tower=piece.art==="scaffold";
 let hit:Motion|undefined;
 let pose:KnockPose;
 function update(){
  const {dx,dy,speed,tick}=hit??{dx:0,dy:1,speed:0,tick:0};
  const t=tick/60;
  // A glancing shove sheds speed along the run and kicks the base
  // out of the wheel tracks. The barrel falls across the run so that
  // its long axis is perpendicular to its subsequent rolling direction.
  const side=barrel?1:tower?-dy||1:dy||1;
  const ax=barrel?dy:dx,ay=barrel?-dx:dy;
  const duration=barrel?.32:tower?1.08:.52;
  const k=Math.min(1,t/duration),angle=rightAngle*k*(.72+.28*k);
  const s=Math.sin(angle),c=Math.cos(angle),width=ax?w:d;
  const impulse=Math.min(1,speed/12);
  const along=barrel?4.4+6.2*impulse:tower?2.25+2.9*impulse:2.5+3.2*impulse;
  const v=speed*(barrel?1.06:1.12)+(barrel?.65:1.5);
  const u=Math.min(1,v*t/(2*along)),slide=along*u*(2-u);
  const lateral=barrel?2.06+.12*impulse:tower?3.50+.22*impulse:2.7+.63*impulse;
  const drift=barrel?Math.min(.62,4.4/v):Math.min(tower?.72:.64,6.5/v);
  const j=Math.min(1,t/drift);
  const offset=lateral*j*j*(3-2*j)*side;
  const bottom=(h*c+width*s)/2;
  // Tilt the load over its leading bottom edge. Cylinder spins are
  // rotations about its own long axis, independent of the tilt.
  const pivot=barrel?0:(width*(1-c)+h*s)/2;
  b.x=x+dx*slide+dy*offset+ax*pivot;b.y=y+dy*slide-dx*offset+ay*pivot;
  b.w=ax?width*c+h*s:w;b.d=ay?width*c+h*s:d;b.hi=2*bottom;
  truck.x=span(b.x,b.w);truck.y=span(b.y,b.d);truck.z=[0,Math.round(b.hi*1000)];
  const start=Math.min(1,v*duration/(2*along));
  const roll=barrel?-Math.max(0,slide-along*start*(2-start))/(w/2):0;
  pose={id,x:b.x,y:b.y,z:bottom,axis:Math.atan2(ay,ax),angle,roll,speed:hit?v*(1-u):0};
  piece.draw?.(pose);
 }
 update();
 return {id,pose:()=>pose,save:()=>hit&&{...hit},
  load(m?:Motion){hit=m&&{...m};update()},
  strike(yaw:number,velocity:number){
   if(hit)return 0;
   const f=Math.cos(yaw)*Math.sign(velocity),g=Math.sin(yaw)*Math.sign(velocity);
   const dx=Math.abs(f)>Math.abs(g)?Math.sign(f):0,dy=dx?0:Math.sign(g);
   hit={id,dx,dy,tick:0,speed:Math.abs(velocity)/1000};
   return velocity*(barrel?.88:tower?.61:.74);
  },
  advance(){
   if(!hit||pose.speed===0&&pose.angle===rightAngle)return;
   hit.tick++;update();
  }};
}
export function bindLoose(piece:Loose & {art:string},bound:Bound,truck:Truck){
 const item=movable(piece,bound,truck);loose.set(truck,item);
 return item.pose;
}
export function knockAbout(obstacles:readonly object[]){
 const items=obstacles.flatMap(b=>loose.get(b)??[]);
 return {
  has:(id:string)=>items.some(o=>o.id===id),
  strike:(id:string,yaw:number,v:number)=>items.find(o=>o.id===id)?.strike(yaw,v)??0,
  advance(){for(const o of items)o.advance()},
  read:()=>items.map(o=>o.pose()),
  save:()=>items.flatMap(o=>o.save()??[]),
  load(ms?:Motion[]){for(const o of items)o.load(ms?.find(m=>m.id===o.id))}
 };
}
