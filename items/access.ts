import {rules} from "./rules";
const pref="row/prix-items/1",stock=["KeyQ","KeyR","KeyT","KeyJ","KeyK","KeyL"];
const keys=["laser","front","back"] as const;
const labels=["Survey laser","Foam ahead","Foam behind"];
const options="QRTYUIJGKLZBCNM".split("").map(c=>"Key"+c);
export function bindings(){
 let codes=stock.slice();
 try{
  const s=JSON.parse(localStorage.getItem(pref)??"null");
  if(Array.isArray(s)&&s.length===6&&s.every(c=>options.includes(c))&&new Set(s).size===6)codes=s;
 }catch{}
 function panel(root:HTMLElement){
  const slot=root.querySelector<HTMLElement>("#itemAccess");if(!slot)return;
  const row=(i:number)=>'<label style="margin-right:12px">'+labels[i%3]+' <select data-bind="'+i+'" style="width:60px;padding:6px;pointer-events:auto">'+options.map(c=>'<option '+(codes[i]===c?"selected":"")+' value="'+c+'">'+c.slice(3)+'</option>').join("")+'</select></label>';
  slot.innerHTML=[0,3].map(i=>'<p><b>'+(i?"Chief":"Driver")+'</b>　'+[0,1,2].map(j=>row(i+j)).join("")+'</p>').join("");
  slot.querySelectorAll("select").forEach(select=>select.onchange=()=>{
   const i=Number(select.dataset.bind),other=codes.indexOf(select.value);
   if(other>=0)codes[other]=codes[i];codes[i]=select.value;panel(root);
   try{localStorage.setItem(pref,JSON.stringify(codes))}catch{}
   root.querySelectorAll<HTMLElement>("[data-item-guide]").forEach(e=>e.textContent=guide());
  });
 }
 function guide(){
  const a=codes.map(c=>c.slice(3));
  return "Driver "+a.slice(0,3).join(" / ")+"   ·   Chief "+a.slice(3).join(" / ")+"   —   laser, foam ahead, foam behind. Both use the same stock.";
 }
 return {panel,guide,get labels(){return codes.map(c=>c.slice(3))},lookup(code:string){const i=codes.indexOf(code);return i<0?0:rules.keys[keys[i%3]]}};
}
export const accessHTML='<details style="pointer-events:auto"><summary style="color:#80ffdf;cursor:pointer;font-weight:bold">Access settings · race item keys</summary><div id="itemAccess"></div></details>';
