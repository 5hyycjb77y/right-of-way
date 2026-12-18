import {Driven} from "../royale/driven";
import {R} from "../royale/rules";
function sample(start:number){
 const roles=Array(8).fill(0),skills=[0,0,0],finish=roles.slice(),ko=Array(5).fill(0);
 for(let seed=start;seed<start+64;seed++){
  const m=new Driven(seed);while(!m.finished)m.step();
  const w=m.crews[m.winner];if(w){roles[w.role]++;skills[w.skill]++;finish[w.rig]++}
  for(const e of m.log)if(e.action==="knockout")ko[e.wave-1]++;
 }
 return {roles,skills,finish,ko};
}
for(const params of JSON.parse(process.argv[2]||"[{}]")){
 Object.assign(R.driven,params);
 console.log(JSON.stringify({params,train:sample(320),block:sample(384)}));
}
