// The small card about the bay door in front of you: what it is doing, and one button to take it over. It shows near Station 9 and nowhere else.
import type {Doorkeeper} from "./doorkeeper";
import {owner} from "./doorkeeper";
import {isTouchViewport} from "../web/viewport";

const next={auto:"Hold open",open:"Hold shut",shut:"Let it work itself"} as const;
/** at says where the player is, in metres, and how far from the wall a door still counts as near. Nothing when there is nobody to tell. */
export function doorPanel(root:HTMLElement,doors:Doorkeeper,at:()=>{x:number;y:number;reach:number}|undefined,name:(id:string)=>string){
 const box=document.createElement("div");box.id="bayDoor";box.hidden=true;
 box.innerHTML=`<style>
 #free #bayDoor{position:absolute;right:10px;top:20%;width:190px;box-sizing:border-box;padding:8px;border-radius:10px;background:#092231ed;color:#ffe2a6;font:bold 13px/1.3 system-ui;text-align:center;pointer-events:auto}
 #free #bayDoor[hidden],#free:is(.clean,.paused,.bay-open) #bayDoor{display:none}
 #free #bayDoor button{display:block;width:100%;min-height:44px;margin:6px 0 0;padding:4px;border:none;border-radius:6px;background:#ffcf75;color:#102637;font:bold 13px system-ui;touch-action:manipulation}
 #free.touchXL #bayDoor{right:max(6px,env(safe-area-inset-right));width:150px}
 </style><div class="says"></div><div class="aloud" role="status"></div><button type="button"></button>`;
 root.append(box);
 const says=box.querySelector<HTMLElement>(".says")!,aloud=box.querySelector<HTMLElement>(".aloud")!,button=box.querySelector("button")!;
 const words=(id:string)=>name(owner(id));
 let shown=-1,top="";
 function draw(){
  const p=at();shown=p?doors.nearest(p.x,p.y,p.reach):-1;
  if(box.hidden!==shown<0)box.hidden=shown<0;
  if(shown<0)return;
  const line=doors.says(shown,words),label=(isTouchViewport()?"":"O　")+next[doors.doors[shown].hold];
  if(says.textContent!==line){says.textContent=line;aloud.textContent=line}
  if(button.textContent!==label)button.textContent=label;
  // Under the rain card when that is up.
  const rain=document.getElementById("apron"),want=rain&&!rain.hidden&&rain.offsetHeight?rain.offsetTop+rain.offsetHeight+8+"px":"";
  if(want!==top)box.style.top=top=want;
 }
 /** O, or the button. False when no door is near. */
 function press(){if(shown<0||box.hidden)return false;doors.press(shown);draw();return true}
 button.onclick=()=>{press();button.blur()};
 return {draw,press};
}
