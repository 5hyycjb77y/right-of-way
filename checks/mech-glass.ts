import assert from "node:assert/strict";
import {buildWorld,transmittance} from "../world";
const m=buildWorld(),t=(y:number,z=2600)=>transmittance(m,{x:-7200,y,z},{x:7200,y,z});
for(const [y,v] of [[4300,.78**2],[4900,0],[4930,.78**2],[6700,.78**3]]){
 console.log(y,t(y));assert(Math.abs(t(y)-v)<1e-8);
}
assert.equal(t(4300,1800),0);
