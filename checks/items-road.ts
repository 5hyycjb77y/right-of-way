import {survey} from "../prix/course";
import {eligible,field,places} from "../items/road";
for(const bell of [false,true]){
 const fit=survey(bell);console.log(bell,places(fit).length);
 for(const [gate,g] of fit.gates.entries())for(const [lane,r] of g.routes.entries()){
  let n=0,k=0;const t=performance.now();
  for(let mm=30000;mm<r.length;mm+=10000){
   const s={gate,lane,mm};
   if(eligible(fit,s)){n++;const a=field(fit,s);if(a)k++;if(a&&k===1)console.log(a.proofs[0].type,a.proofs[0].width)}
  }
  if(n)console.log(gate,lane,k,n,Math.round(performance.now()-t));
 }
}
