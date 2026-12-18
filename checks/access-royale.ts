import {R,final} from "../royale/rules";
import {starts,zones,nodes,radius,options,posts,path,eta,inward,duration,roads} from "../royale/roads";
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
const rows:any[]=[],summary=[];
console.log(starts.map(n=>nodes[n]),zones.map(z=>z.length),roads.length);
assert.deepEqual(zones.slice(0,4).map(z=>z.length),[86,45,25,15]);
assert.equal(roads.length,523);
for(const [k,[ann,close,r,grace]] of R.phases.entries()){
 const prior=k?zones[k-1]:starts;
 let least=Infinity,worst=null,margin=Infinity;
 for(const a of prior)for(let rig=0;rig<8;rig++)for(let skill=0;skill<3;skill++){
  const release=ann+(rig<2?R.slowNotice:R.notice);
  const opts=options(a,k,rig,skill,release);
  assert(opts.length>0,"No ticket "+JSON.stringify({k,a,rig,skill}));
  if(k===final)assert.equal(opts.length,3);
  for(const p of k===final?opts:[opts[0]]){
   const route=path(a,p.id),slack=(k===final?R.horn:close)-p.receipt;
   let back;
   if(p.name==="Boundary"){
    const d=radius[p.id]-r,u=route.at(-2)??p.id;
    const entry=radius[u]>r?close:Math.max(close,p.arrival-duration(u,p.id,rig,skill)*d/(radius[p.id]-radius[u]));
    back=Math.ceil(p.receipt-1e-10)+duration(p.id,inward,rig,skill)*d/(radius[p.id]-radius[inward]);
    const ticks=Math.ceil(back)-Math.ceil(entry);
    assert(ticks<grace,JSON.stringify({a,rig,skill,entry,back,ticks}));margin=Math.min(margin,grace-ticks);
   }else assert(radius[p.id]<=r+1e-8);
   if(slack<least){least=slack;worst={start:nodes[a],role:R.roles[rig],skill:R.skills[skill],site:p.name}}
   rows.push({phase:k+1,from:nodes[a],role:R.roles[rig],skill:R.skills[skill],release,site:p.name,receipt:p.receipt,back,route:route.map(i=>nodes[i])});
  }
 }
 summary.push({wave:k+1,prior:prior.length,least,worst,graceTicksLeft:k===final?margin:undefined});
}
const witnesses=[];
for(const start of starts)for(let rig=0;rig<8;rig++){
 let a=start;
 for(const [k,[ann]] of R.phases.entries()){
  const p=options(a,k,rig,0,ann)[0];
  witnesses.push({spawn:nodes[start],role:R.roles[rig],wave:k+1,receipt:p.receipt,path:path(a,p.id).map(n=>nodes[n])});a=p.id;
 }
}
assert.equal(witnesses.length,320);
console.log(rows.length,JSON.stringify(summary));
writeFileSync("proof/paths.json.gz",gzipSync(JSON.stringify({summary,rows,witnesses})));
writeFileSync("proof/access.json",JSON.stringify(summary,null,2));
