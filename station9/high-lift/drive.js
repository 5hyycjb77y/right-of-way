export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Distance integration in the road's Frenet frame. Angles CCW from east.
import {bay,length,at as route,widthAt as width,spurStart} from './route.js';
export const dock=length-12;
export function createDrive(initial,down=false,westStop){
// The West Loop shares the straight road south of the bay, in reverse.
const destination=westStop!==undefined?bay:down?length-bay:length;
const chain=x=>down?length-x:x;
const at=x=>{const p=route(chain(x));return {...p,s:chain(p.s),h:wrap(p.h+(down?Math.PI:0))}};
const widthAt=x=>width(chain(x));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const towards=(a,b,d)=>a+clamp(b-a,-d,d);
const wheelbase=3.68;
const curvature=s=>{
  const a=at(Math.max(0,s-2)),b=at(Math.min(length,s+2));
  return wrap(b.h-a.h)/Math.max(.1,b.s-a.s);
};
const limits=new Float32Array(Math.ceil(length)+1);
for(let j=limits.length-1;j>=0;j--){
  const local=Math.min(17,Math.sqrt(3.5/Math.max(.0001,Math.abs(curvature(Math.min(j,length))))));
  limits[j]=Math.min(local,j===limits.length-1?0:Math.sqrt(limits[j+1]**2+6.9));
}

  let s=chain(initial.s),lateral=0,angle=wrap(initial.h-at(s).h),v=initial.speed,steer=initial.steer||0,mileage=initial.distance||0,travel=0,seconds=0;
  const start=at(s);
  lateral=(initial.n-start.n)*Math.cos(start.h)-(initial.e-start.e)*Math.sin(start.h);
  let brake=false,edge=false,maxSpeed=0;
  const trace=[];
  const position=()=>{
    const p=at(s),h=p.h+angle,near=Math.max(s-1.72,0),far=Math.min(s+1.96,length);
    const pitch=Math.atan2(at(far).u-at(near).u,far-near);
    const e=p.e-lateral*Math.sin(p.h),n=p.n+lateral*Math.cos(p.h);
    return {s:chain(s),e,n,u:p.u,h,pitch,roll:0,steer,distance:mileage,speed:v,brake,edge,angle,lateral,remaining:destination-s,
      ready:!down&&length-s<.74&&Math.abs(v)<.025&&Math.abs(angle)<.085&&Math.abs(lateral)<.305};
  };
  function integrate(dt,{gas,back,turn,stop,assist}){
    const left=destination-s,dir=v<-.01?-1:1;
    const old=v,grade=(at(Math.min(length,s+1)).u-at(Math.max(s-1,0)).u)/2;
    const approach=left<20;
    const cap=Math.min(limits[Math.floor(s)],Math.sqrt(5.6*left),approach?1.5+.3*left:17);
    const requested=stop||back&&gas?0:gas?cap:back?-Math.min(4,Math.sqrt(5.6*s)):0;
    const braking=old*requested<=0||Math.abs(requested)<Math.abs(old);
    const acceleration=braking?(stop||back||gas&&old<0?7.8:gas?4.9:2.8):Math.max(1.5,3.6-.055*Math.abs(v)-grade*7*dir);
    v=towards(v,requested,acceleration*dt);
    brake=braking&&Math.abs(old)>.03;
    const k=curvature(s),rack=turn*(approach?.14:.32)/(1+.04*v*v);
    const centring=approach||assist;
    const look=approach?3.4:4.4+Math.abs(v)*.27;
    const bias=centring?(-2*lateral/(look*look)-2*dir*angle/look):0;
    const demand=Math.atan(wheelbase*((centring?k:0)+bias))+rack;
    steer=towards(steer,clamp(demand,-.62,.62),dt*1.65);
    const ds=(old+v)/2*dt;
    const lower=westStop??(down?12:bay);
    const next=clamp(s+ds*Math.cos(angle)/Math.max(.6,1-k*lateral),lower,destination);
    if(next<=lower&&v<0||next>=destination&&v>0){v=0;brake=true}
    const d=next-s;
    if(Math.abs(d)<1e-9)return;
    // Edge restraint limits the body including mirrors and the outside corner.
    const yaw=angle+ds*Math.tan(steer)/wheelbase-wrap(at(next).h-at(s).h);
    const safe=Math.max(.08,widthAt(next)/2-1.45-5.2*Math.abs(k));
    const margin=Math.min(safe,clamp((destination-next-3)*.085+.19,.19,1.9));
    const limit=Math.min(.38,Math.max(0,margin-Math.abs(lateral))/3.15);
    const bounded=clamp(yaw,-limit,limit);
    edge=Math.abs(yaw-bounded)>.0001;
    lateral=clamp(lateral+Math.sin((bounded+angle)/2)*ds,-margin,margin);
    angle=bounded;s=next;mileage+=ds;travel+=Math.abs(ds);
    maxSpeed=Math.max(maxSpeed,Math.abs(v));
  }
  function step(dt,input,validate){
    const prior={s,lateral,angle,steer,mileage,travel,maxSpeed};
    const pieces=Math.ceil(dt*90);
    for(let i=0;i<pieces;i++)integrate(dt/pieces,input);
    seconds+=dt;
    let p=position();
    if(validate&&!validate(p)){
      ({s,lateral,angle,steer,mileage,travel,maxSpeed}=prior);
      v=0;brake=true;edge=true;p={...position(),refused:true};
    }
    if(!trace.length||Math.abs(trace.at(-1).s-p.s)>=4||p.ready&&!trace.at(-1).ready)
      trace.push({...p,seconds,assisted:input.assist});
    return p;
  }
  const evidence=()=>({origin:initial,down,spurStart,length,seconds,maxSpeed,travel,trace,stop:position()});
  return {step,position,evidence};
}

export function createReverse(start){
  const target=route(dock),distance=start.e-target.e;
  let x=0,v=0;
  return (dt,back)=>{
    const left=distance-x;
    const targetV=back?Math.min(2.6,Math.sqrt(3.8*left)):0;
    v+=Math.sign(targetV-v)*Math.min(Math.abs(targetV-v),dt*(back?2:4.7));
    x=Math.min(distance,x+v*dt);
    const t=x/distance,blend=t*t*(3-2*t),locked=x>=distance;
    if(locked)v=0;
    const n=start.n+(target.n-start.n)*blend;
    return {...start,s:start.s-x,e:start.e-x,n,h:wrap(start.h)*(1-blend),speed:-v,
      steer:0,ready:false,brake:!back||locked,distance:start.distance-x,remaining:distance-x,locked};
  };
}
