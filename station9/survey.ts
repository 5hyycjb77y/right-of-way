import * as T from "three";
import {dome} from "./dome";
import {inside,tile,centreOf} from "./crawler";
import {supported,sample,surveyed} from "../overnight/civil/site-ground";
import type {Bowl} from "./bowl";

const key=(globalThis as any).ROW_TOOTH?"row.survey.tooth.1":"row.survey.north.v16.1";
export function reading(job:Bowl,i:number){
 const {x,y}=centreOf(i),p=sample("existing",x,y),cut=job.tooth?Math.max(0,(job.surface(x,y)-job.ground(x,y))/.3):job.layers[i];
 return {i,x,y,cut,el:p.el*.3048-.3*cut,eastFt:p.east,northFt:p.north,face:p.index};
}
type Shot=ReturnType<typeof reading>;
type XY={x:number,y:number,heading?:number};
// Dot SURVEY-01 lane 06 and lane 05 clean check. All staff readings in millimetres.
export const tapes=[[1275,750,875,1400],[1250,750,900,1400],[1225,750,925,1400]];
export function reduceLevel(t:number[],reference:number|null){
 const b=100000+t[0]-t[1],closure=b+t[2]-t[3]-100000;
 const delta=reference===null?null:b-reference;
 return {b,closure,delta,decision:Math.abs(closure)>10?"repeat":delta===null?"unverified":delta>15?"high":delta< -15?"low":"within"};
}
export function survey(scene:T.Scene,root:HTMLElement,job:Bowl,position:()=>XY|undefined,clear:(p:XY)=>boolean=()=>true){
 const panel=document.createElement("div");
 panel.style.cssText="position:absolute;top:6%;left:50%;transform:translateX(-50%);width:max-content;max-width:94vw;background:#072331ee;border-left:4px solid #ffbc51;padding:9px 13px;color:#bcfff0;font:bold 13px/1.6 monospace;pointer-events:auto;border-radius:5px";
 panel.innerHTML='<div>FIELD CREW　/　XL SIMULATION</div><div></div><button>Q　Set stake</button> <button>Field book</button><pre style="max-height:22vh;overflow:auto;font-size:11px" hidden></pre>';
 panel.hidden=true;root.append(panel);
 const [,line,set,book,list]=Array.from(panel.children) as HTMLElement[];
 const rig=new T.Group();rig.position.set(dome.x,0,-dome.y);scene.add(rig);
 const cube=new T.BoxGeometry(),mats=new Map<number,T.MeshStandardMaterial>();
 function bar(g:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,c:number){
  if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c}));
  const o=new T.Mesh(cube,mats.get(c));o.scale.set(w,h,d);o.position.set(x,y,z);g.add(o);return o;
 }
 const mint=0x58ffcc,orange=0xff6025,white=0xfff7dc,black=0x132634;
 const rod=new T.Group();rig.add(rod);
 for(let k=0;k<16;k++)bar(rod,0,.05+k*.1,0,.065,.1,.05,k%2?white:orange);
 bar(rod,0,.012,0,.24,.024,.24,black);
 const shots:Shot[]=[],flags=new Map<number,T.Group>();
 let saved:string|null=null,issue="";
 function flag(p:Shot){
  if(flags.has(p.i))return;
  const g=new T.Group();rig.add(g);flags.set(p.i,g);g.position.set(p.x,job.ground(p.x,p.y),-p.y);
  bar(g,0,.48,0,.055,.96,.055,white);
  bar(g,.17,.85,0,.36,.2,.035,orange);
  bar(g,.17,.86,0,.055,.21,.04,white);
  if(flags.size===1){
   for(let k=0;k<3;k++){
    const leg=new T.Group();g.add(leg);leg.rotation.y=k*2*Math.PI/3;
    bar(leg,.21,.66,0,.052,1.38,.052,0xffb830).rotation.z=.3;
    bar(leg,.41,.055,0,.07,.11,.07,black);
   }
   bar(g,0,1.31,0,.31,.08,.31,black);bar(g,0,1.43,0,.22,.19,.33,mint);
   bar(g,0,1.45,0,.14,.13,.46,black);
  }
 }
 try{
  saved=localStorage.getItem(key);
  const legacy=saved===null?localStorage.getItem("row.survey.south.v12.1"):null;
  if(saved!==null||legacy!==null){
   const rows=JSON.parse(saved??legacy!);
   if(legacy!==null)for(const p of rows){
    if(!Number.isInteger(p.i)||p.i<0||p.i>=12960||p.i%120-24.5!==p.x||Math.floor(p.i/120)-12.5!==p.y)throw Error();
    p.i=tile(p.x,p.y);
   }
   if(!Array.isArray(rows)||rows.length>192||!rows.every(p=>Number.isInteger(p.i)&&supported(p.i)&&(job.tooth?Number.isFinite(p.cut):Number.isInteger(p.cut))&&p.cut>=0&&p.cut<=2.001&&JSON.stringify({...reading(job,p.i),cut:p.cut,el:sample("existing",p.x,p.y).el*.3048-.3*p.cut})===JSON.stringify(p)))throw Error();
   shots.push(...rows);shots.forEach(flag);
  }
 }catch{issue="Book unavailable · saved data preserved"}
 const name=(i:number)=>"S"+String([...flags.keys()].indexOf(i)+1).padStart(2,"0");
 function refresh(){
  list.textContent="LOCAL PLAN ft   /   LEVEL m   /   CUT m\n"+shots.map(p=>name(p.i)+"  E "+p.eastFt.toFixed(1)+"  N "+p.northFt.toFixed(1)+"  "+(surveyed(p.face)?p.el.toFixed(3):"no survey")+"  "+(.3*p.cut).toFixed(2)).join("\n");
  list.scrollTop=list.scrollHeight;
 }
 book.onclick=()=>{list.hidden=!list.hidden;refresh()};
 function target(){
  const pos=position();if(!pos)return;
  const x=pos.x-dome.x,y=pos.y-dome.y;
  if(!inside(x,y)||!supported(tile(x,y)))return;
  return tile(x,y);
 }
 function stake(){
  if(active){observe();return}
  const i=target();if(i===undefined||issue)return;
  const p=reading(job,i),previous=shots.filter(q=>q.i===i).pop();
  if(previous?.cut===p.cut)return;
  if(shots.length>=192){issue="Field book full";return}
  try{
   if(localStorage.getItem(key)!==saved){issue="Field book changed · reload";return}
   const raw=JSON.stringify([...shots,p]);localStorage.setItem(key,raw);saved=raw;
  }catch{issue="Could not save stake";return}
  shots.push(p);flag(p);refresh();draw();
 }
 set.onclick=stake;
 let last="",lastCut=-1;
 function draw(){
  if(active){loopDraw();return}
  const i=target();panel.hidden=i===undefined;rod.visible=i!==undefined;
  if(i===undefined){last="";return}
  const stamp=[i,shots.length,issue,job.cut].join("/");
  if(last===stamp){rod.visible=!flags.has(i)||!set.hidden;return}
  last=stamp;
  const {x,y}=centreOf(i);rod.position.set(x,job.ground(x,y),-y);
  const prior=shots.filter(p=>p.i===i).pop(),ref=shots[0];
  const here=reading(job,i),dh=ref?here.el-ref.el:0;
  const change=prior?(prior.cut-reading(job,i).cut)*.3:0;
  line.textContent=issue||(prior?name(i)+" · change "+change.toFixed(2)+" m":ref?surveyed(here.face)&&surveyed(ref.face)?"Δ S01 "+dh.toFixed(3)+" m":"Game soil, no survey here":"First stake · set the tripod")+"  ·  "+flags.size+" set";
  set.hidden=!!issue||!!prior&&!change;
  set.textContent=prior?"Q　Reshoot":"Q　Set stake";
  rod.visible=!prior||!!change;
  if(lastCut!==job.cut)for(const [id,g] of flags){const a=centreOf(id);g.position.y=job.ground(a.x,a.y)}
  lastCut=job.cut;
 }
 const launch=document.createElement("button");launch.textContent="Level loop";panel.append(launch);
 const ui=document.createElement("div");ui.hidden=true;ui.style.cssText=panel.style.cssText+";max-width:min(94vw,450px);text-align:center;top:3%;line-height:1.45";
 root.append(ui);
 const kit=new T.Group();rig.add(kit);kit.visible=false;
 const marks=[mint,orange].map(color=>{
  const g=new T.Group();kit.add(g);
  bar(g,0,.46,0,.045,.92,.045,white);
  bar(g,0,.87,0,.32,.19,.32,color);
  for(let k=0;k<4;k++)bar(g,0,.035,0,1.25,.025,.035,color).rotation.y=k*Math.PI/4;
  return g;
 });
 const tripod=new T.Group();kit.add(tripod);
 for(let k=0;k<3;k++){
  const leg=new T.Group();tripod.add(leg);leg.rotation.y=k*2*Math.PI/3;
  bar(leg,.23,.65,0,.058,1.39,.058,0xfaae31).rotation.z=.33;
 }
 bar(tripod,0,1.33,0,.32,.09,.32,black);
 bar(tripod,0,1.46,0,.28,.2,.24,orange);
 bar(tripod,0,1.46,0,.55,.11,.11,black);
 let active=false,route:XY[]=[],tape=tapes[0],step=0,revision=0,check=false,choice="",lastUi="";
 const metres=(mm:number)=>(mm/1000).toFixed(3);
 const signed=(mm:number)=>(mm>0?"+":"")+mm+" mm";
 function leave(){
  active=false;ui.hidden=true;kit.visible=false;
  last="";draw();
 }
 function start(fresh=false){
  const pos=position();if(!pos||target()===undefined)return;
  const here={x:pos.x-dome.x,y:pos.y-dome.y};
  route=[];
  for(const offset of [0,Math.PI/2,-Math.PI/2,Math.PI,Math.PI/4,-Math.PI/4,3*Math.PI/4,-3*Math.PI/4]){
   const a=(pos.heading??0)+offset;
   let z=job.ground(here.x,here.y);
   for(let k=1;k<=24;k++){
    const x=here.x+k*.25*Math.cos(a),y=here.y+k*.25*Math.sin(a);
    if(!inside(x,y)||!supported(tile(x,y))||!clear({x:x+dome.x,y:y+dome.y})||Math.hypot(job.crawler!.x-x,job.crawler!.y-y)<3.5||Math.abs(job.ground(x,y)-z)>.2)break;
    z=job.ground(x,y);
    if(k===24)route=[here,{x,y}];
   }
   if(route.length)break;
  }
  if(!route.length){line.textContent="Find 6 m of open ground · try again";lastUi="";return}
  if(fresh)tape=tapes[Math.floor(Math.random()*tapes.length)];
  step=0;check=false;choice="";revision=job.cut;lastUi="";active=true;panel.hidden=true;
  marks.forEach((m,k)=>{const p=route[k];m.position.set(p.x,job.ground(p.x,p.y),-p.y)});
  loopDraw();
 }
 launch.onclick=()=>{tape=tapes[0];start()};
 function near(p:XY,q:XY){return Math.hypot(p.x-dome.x-q.x,p.y-dome.y-q.y)}
 function observe(){
  const pos=position();
  if(!active||!pos||revision!==job.cut||step>=4||near(pos,route[[0,1,1,0][step]])>.8)return;
  step++;loopDraw();
 }
 function loopDraw(){
  const p=position();ui.hidden=!p;rod.visible=false;kit.visible=!!p;
  if(!p)return;
  const idx=[0,1,1,0,0][step],q=route[idx],dist=near(p,q);
  const stale=job.cut!==revision;
  const stamp=[step,check,choice,stale,dist.toFixed(1),dist<=.8].join("/");
  if(lastUi===stamp)return;lastUi=stamp;
  const [a,b]=route,dx=b.x-a.x,dy=b.y-a.y,u=step<2?.37:.63;
  const x=a.x+u*dx-dy*.18,y=a.y+u*dy+dx*.18;
  tripod.position.set(x,job.ground(x,y),-y);tripod.rotation.y=Math.atan2(dy,dx);
  kit.visible=!stale;
  const r=reduceLevel(tape,check?100500:null);
  const labels=["Red · backsight A","Red · foresight B","Blue · backsight B","Blue · foresight A"];
  const lines=["<b>LEVEL LOOP　/　TRAINING</b> · A 100.000 m"];
  if(stale)lines.push("Ground changed · start a fresh loop");
  else{
   if(step)lines.push("Red　"+metres(tape[0])+" − "+(step>1?metres(tape[1])+"　→ B "+metres(r.b):"…"));
   if(step>2)lines.push("Blue　"+metres(tape[2])+" − "+(step>3?metres(tape[3])+"　→ A "+metres(100000+r.closure):"…"));
   if(step<4)lines.push(labels[step]+" · "+(dist<=.8?"Ready":(idx?"Orange B":"Mint A")+" · "+dist.toFixed(1)+" m"));
   else{
    lines.push("Loop closure "+signed(r.closure)+" · limit ±10 mm");
    if(!check)lines.push("Would you sign off on B?");
    else lines.push("Independent B 100.500 m · limit ±15 mm");
    if(choice){
     const right=choice===r.decision;
     lines.push((right?"Good call. ":"Review the shots. ")+"B "+signed(r.b-100500)+" · "+(Math.abs(r.b-100500)>15?"Hold":"Within limit"));
     lines.push("Opposite errors can cancel on the way back.");
    }
   }
  }
  ui.innerHTML=lines.map(l=>"<div>"+l+"</div>").join("");
  function button(label:string,fn:()=>void){
   const b=document.createElement("button");b.textContent=label;b.onclick=fn;b.style.margin="4px 2px 0";ui.append(b);
  }
  if(!stale&&step<4&&dist<=.8)button("Q　Read rod",observe);
  if(!stale&&step===4&&!choice){
   if(!check){
    button("Accept B",()=>{check=true;choice="unchecked";loopDraw()});
    button("Check against control",()=>{check=true;loopDraw()});
   }else for(const [label,v] of [["B low","low"],["Within limit","within"],["B high","high"]])button(label,()=>{choice=v;loopDraw()});
  }
  if(choice||stale)button("New blind loop",()=>start(true));
  button("End loop",leave);
 }
 return {stake,draw};
}
