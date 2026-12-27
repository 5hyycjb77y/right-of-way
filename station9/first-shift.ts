import * as T from "three";
import type {Unit} from "../machines/free";
import type {Weather} from "./job-weather";
import {routes} from "./climb-routes";
type Foot={x:number;y:number;z:number;facing:number;climb:string};
type Sky={weather:Weather;creek?:{flood():boolean}};
const home={x:73,y:10},crane=routes.find(r=>r.id==="T07")!.foot;
const turns=[[-145,10],[-145,150],[-190,150]] as const;
const colour=0xffc458;
export function firstShift(root:HTMLElement,scene:T.Scene){
 const panel=document.createElement("aside");
 panel.id="firstShift";
 panel.innerHTML=`<style>
 #free #xlPanels #xlWest>#firstShift{display:grid;grid-template-columns:1fr 48px;gap:2px 5px;pointer-events:auto;order:-1;padding:4px 5px 4px 9px;background:#081e2ef7;border-left:4px solid #ffc458;border-radius:7px;font:600 13px/1.2 system-ui;color:white}
 #firstShift b{font:bold 11px/1.2 system-ui;color:#ffc458;text-transform:uppercase;align-self:end;letter-spacing:.055em}
 #free #firstShift button{grid-column:2;grid-row:1/3;min-height:44px;padding:0;color:#c4fff1}
 #free #xlPanels #xlWest:has(#firstShift) :is(#cabForecast,#bankAction){display:none!important}
 #free #xlPanels:has(#firstShift) #xlCaption{order:4}
 #free:has(#firstShift) footer .prompt{display:none}
 @media(pointer:coarse) and (min-width:850px) and (min-height:481px){
 #free.xl.steady.single.touchXL:has(#firstShift) footer{left:8px;width:34%}
 #free.xl.steady.single.touchXL:has(#firstShift) footer section{width:100%;padding:5px}
 #free.xl.steady.single.touchXL:has(#firstShift):not(.walking) #xlPanels{max-height:104px}
 }
 @media(max-height:480px) and (min-width:700px){
 #free.xl.steady.single.touchXL #xlPanels #xlWest:has(#firstShift){max-height:calc(100% - 260px)}
 #free #xlPanels #xlWest>#firstShift{font-size:12px}
 }
 @media(min-height:481px) and (max-width:480px){
 #free #xlPanels #xlWest>#firstShift{order:0}
 #free #xlPanels #xlWest:has(#firstShift) :is(#rides,#driveMore){order:-1}
 #free #xlPanels:has(#firstShift) #creek:not([open]){order:-1}
 }
 </style><b></b><span role="status"></span><button type="button" aria-label="Leave the first shift">End</button>`;
 root.querySelector("#xlWest")!.prepend(panel);
 const title=panel.querySelector("b")!,line=panel.querySelector("span")!,end=panel.querySelector("button")!;
 // The pallet is the flatbed's own articulated load. Stage one copy at the
 // yard until the real hydraulic table rises, then hand back to the rig.
 const rig=scene.getObjectByName("yard-flatbed");
 const loads:T.Mesh[]=[];
 function refresh(){
  rig?.traverse(o=>{if(o instanceof T.Mesh&&o.name==="load"&&!loads.includes(o))loads.push(o)});
 }
 refresh();
 const pallet=loads[0]?.clone();
 const mark=new T.Group(),paint=new T.MeshBasicMaterial({color:colour,side:T.DoubleSide});
 const ring=new T.Mesh(new T.RingGeometry(.93,1,48),paint);
 ring.rotation.x=-Math.PI/2;mark.add(ring);
 const pin=new T.Mesh(new T.ConeGeometry(.48,1.2,6),paint);pin.rotation.z=Math.PI;mark.add(pin);
 mark.name="First Shift waypoint";scene.add(mark);
 if(pallet){pallet.matrixAutoUpdate=true;pallet.name="Yard pickup";scene.add(pallet)}
 const dock=new T.Vector3(home.x,0,-17);
 const target=new T.Vector3(),up=new T.Vector3(0,1,0);
 let stage=0,turn=0,raised=0,crossing=false,done=false;
 const setLoad=(loaded:boolean)=>{
  refresh();
  for(const m of loads)m.visible=loaded;
  if(pallet)pallet.visible=!loaded;
 };
 function finish(){
  done=true;panel.remove();mark.removeFromParent();ring.geometry.dispose();pin.geometry.dispose();paint.dispose();
  setLoad(true);pallet?.removeFromParent();
 }
 end.onclick=finish;
 for(const event of ["keydown","keyup"] as const)end.addEventListener(event,e=>{
  if(e.key===" "||e.key==="Enter")e.stopPropagation();
 });
 setLoad(false);
 function tick(t:number,u:Unit,index:number,foot?:Foot,sky?:Sky){
  if(done||stage===7)return;
  const x=u.c.pose.x/1000,y=u.c.pose.y/1000,h=u.c.pose.h*Math.PI/180,slow=Math.abs(u.c.v)<1;
  const px=foot?.x??x,py=foot?.y??y;
  const distance=(a:number,b:number)=>Math.hypot(px-a,py-b);
  const show=(a:number,b:number,r=5)=>{
   mark.visible=true;mark.position.set(a,.19,-b);ring.scale.setScalar(r);pin.position.y=3.6+.32*Math.sin(t/19);
   return Math.round(distance(a,b))+" m";
  };
  function note(n:number,heading:string,s:string){
   const name="First shift · "+n+"/5 · "+heading;
   if(title.textContent!==name)title.textContent=name;
   if(line.textContent!==s)line.textContent=s;
   if(panel.dataset.step!==String(n))panel.dataset.step=String(n);
  }
  mark.visible=false;
  const active=!foot&&index===0;
  if(stage<2){
   setLoad(false);
   const near=Math.abs(x-home.x)<10&&Math.abs(y-home.y)<5;
   if(near&&active&&slow)stage=1;
   if(!near||!slow)stage=0;
   const lift=u.q.load||0;
   if(stage===1&&lift===1&&active)raised++;else raised=0;
   if(pallet){
    // Move sideways only when the bottom clears the raised stakes.
    const k=raised/90,f=T.MathUtils.smoothstep(k,.25,.77);
    const bed=lift*.316+(rig?.matrixWorld.elements[13]??0);
    const upStroke=T.MathUtils.smoothstep(k,0,.25),downStroke=T.MathUtils.smoothstep(k,.77,1);
    pallet.quaternion.setFromAxisAngle(up,Math.PI+Math.atan2(Math.sin(h-Math.PI),Math.cos(h-Math.PI))*f);
    pallet.position.copy(dock).lerp(target.set(x,0,-y),f);
    pallet.position.y=-1.115+2.565*upStroke+(bed-1.45)*downStroke;
   }
   if(raised>=90){stage=2;setLoad(true)}
   else if(!active)return note(1,"Yard","Rides → Flatbed");
   else if(stage===0)return note(1,"Yard",near?"Brake to a stop":show(home.x,home.y,7)+" · Gas (W) to gold, then brake");
   else return note(2,"Load",raised?"Loading · Hold still":"Bed lift → Use (Space)");
  }
  if(stage===2){
   if(!active)return note(2,"Load","Rides → Flatbed");
   if(u.q.load)return note(2,"Load","Use again to lower the bed");
   stage=3;
  }
  if(stage===3){
   if(!active)return note(3,"Cross","Rides → Flatbed");
   const wet=sky?.creek?.flood();
   const onRoad=Math.abs(y-10)<=5;
   if(x>=-105&&onRoad)crossing=true;
   if(!onRoad||wet)crossing=false;
   if(crossing&&x<=-123)stage=4;
   else{
    const d=show(crossing?-124:-99,10);
    if(wet)return note(3,"Road flooded","The creek → Clear branches");
    const w=sky?.weather;
    const clock=w?(w.raining?"Rain · ":"Rain in ")+w.nextSeconds+"s":"Creek";
    return note(3,clock,d+" · "+(x< -105&&!crossing?"Retry from east bank":"Cross before peak rain"));
   }
  }
  if(stage===4){
   if(foot&&distance(crane.x,crane.y)<5)stage=5;
   else if(foot&&turn===2)turn=3;
   else if(foot&&turn<2)return note(4,"Crane","Rides → Flatbed");
   else if(!foot&&index!==0)return note(4,"Crane","Rides → Flatbed");
   else if(turn<turns.length){
    const [east,north]=turns[turn],d=show(east,north,6);
    if(distance(east,north)<(turn===2?16:8))turn++;
    else return note(4,"Crane",d+" · "+["Slow · Right at gold","North · Left at gold","West along spur"][turn]);
   }
   if(stage===4&&turn===turns.length){
    if(!foot&&distance(crane.x,crane.y)>55)return note(4,"Crane",show(-190,150)+" · Return to spur");
    if(!foot)return note(4,"Crane",slow?"Exit cab · E":"Stop by the crane spur");
    const d=show(crane.x,crane.y,.6);
    return note(4,"Crane",d+" · Walk to gold");
   }
  }
  if(stage===5){
   if(foot?.climb==="wing"){stage=6}
   else if(!foot)return note(4,"Crane","Exit cab · E");
   else if(foot.z>=56.99&&foot.climb==="deck")return note(5,"Lookout","Glide · T, then steer left");
   else if(foot.climb!=="ground")return note(4,"Climb",Math.round(foot.z)+" / 57 m · Hold ↑");
   else return note(4,"Crane",show(crane.x,crane.y,.6)+" · Climb at ring · C");
  }
  if(stage===6){
   const d=show(home.x,home.y,12);
   if(foot?.climb==="wing"){
    const a=Math.atan2(home.y-py,home.x-px)-foot.facing;
    const angle=Math.atan2(Math.sin(a),Math.cos(a));
    const steer=Math.abs(angle)<.09||distance(home.x,home.y)<38?"Hold course":angle>0?"Left · A":"Right · D";
    return note(5,"Fly home",d+" · "+steer);
   }
   if(foot&&distance(home.x,home.y)<42){
    mark.visible=false;note(5,"Complete","Home at the yard · Free drive");
    end.textContent="OK";stage=7;
   }else return note(5,"Home",d+" · Return to Station 9");
  }
 }
 return {tick};
}
