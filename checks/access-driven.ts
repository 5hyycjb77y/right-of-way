import {R,final} from "../royale/rules";
import {starts,zones,nodes,posts,path,eta,inward,center,radius} from "../royale/roads";
import {Driven,Input} from "../royale/driven";
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
// Isolate a legal start, hold the actual pedal and leave a stationary second
// participant at the centre so the last-survivor rule cannot end the fixture.
function drive(k:number,a:number,rig:number,skill:number,post=-1){
 const m=new Driven(384,[0,1]),[ann,cut]=R.phases[k],c=m.crews[0];
 for(const other of m.crews){other.trip=null;if(other.i>1)other.ko="Fixture"}
 m.crews[1].at=center;
 m.t=ann;m.frame=ann*R.driven.hz;m.wave=k;m.active=k-1;
 c.at=a;c.role=c.rig=rig;c.skill=skill;c.arrive=ann;m.plan(c);
 if(post<0)post=c.offers.map((p,i)=>i).sort((i,j)=>eta(a,c.offers[i].id,rig,skill,ann)-eta(a,c.offers[j].id,rig,skill,ann))[0];
 const ticket=c.offers[post];assert(ticket);
 m.choose(0,post);
 let outside=0,back=-1;
 while(m.t<(k===final?R.end:cut)&&!m.finished&&!c.ko){
  m.tick([Input.Gas,0]);outside=Math.max(outside,c.out);
  if(isFinite(c.last)&&(!c.escape||c.at===inward)){
   if(c.escape)back=m.frame/R.driven.hz;break;
  }
 }
 const receipt=c.last,slack=(k===final?R.horn:cut)-receipt;
 const row={wave:k+1,from:nodes[a],rig,skill,site:ticket.name,receipt,slack,outside,back,ko:c.ko,path:path(a,ticket.id).map(n=>nodes[n])};
 assert(!c.ko&&isFinite(receipt)&&slack>=0&&(ticket.id!==posts[2].id||k!==final||back>0),JSON.stringify(row));
 return {row,end:ticket.id};
}
const rows=[],witnesses=[],summary=[];
for(let k=0;k<=final;k++){
 const prior=k?zones[k-1]:starts;
 let min=Infinity,maxOutside=0;
 for(const a of prior)for(let rig=0;rig<8;rig++)for(let s=0;s<3;s++)for(const post of k===final?[0,1,2]:[-1]){
  const {row}=drive(k,a,rig,s,post);rows.push(row);min=Math.min(min,row.slack);maxOutside=Math.max(maxOutside,row.outside);
 }
 summary.push({wave:k+1,prior:prior.length,minSlack:min,maxOutside});
}
for(const start of starts)for(let rig=0;rig<8;rig++){
 let a=start;
 for(let k=0;k<=final;k++){const result=drive(k,a,rig,0);witnesses.push(result.row);a=result.end}
}
assert.equal(rows.length,5016);assert.equal(witnesses.length,320);
writeFileSync("proof/driven-paths.json.gz",gzipSync(JSON.stringify({rows,witnesses,summary})));
writeFileSync("proof/driven-access.json",JSON.stringify(summary,null,2));
console.log(rows.length,witnesses.length,summary);
