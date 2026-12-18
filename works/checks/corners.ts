import assert from "node:assert/strict";
import {spatialOcclusionOf,type Wall} from "../../../../moves-answer/packages/bim-kernel/src/index";
import {buildWorks} from "../world";

const {model,map}=buildWorks();
const endpoints=new Map<string,{x:number;y:number;walls:Wall[]}>();
for(const w of Object.values(model.elements)){
  if(w.kind!=="wall")continue;
  for(const p of [w.start,w.end]){
    const key=p.x+","+p.y;
    const hit=endpoints.get(key)??{...p,walls:[]};
    hit.walls.push(w);
    endpoints.set(key,hit);
  }
}
const index=spatialOcclusionOf(model);
const report=[];
for(const district of map.districts){
  if(district.zoneId==="zone-crossdock8")continue; // empty site by contract
  const joints=[...endpoints.values()].filter(j=>j.walls.length>=2&&j.walls[0].partition?.zone===district.zoneId);
  assert.ok(joints.length,district.name);
  let tested=0;
  for(const {x,y,walls} of joints){
    assert.equal(walls.length,2);
    // Ray from the inner quadrant through the join, sweeping width and height.
    const sx=Math.sign(walls.reduce((s,w)=>s+w.start.x+w.end.x-2*x,0));
    const sy=Math.sign(walls.reduce((s,w)=>s+w.start.y+w.end.y-2*y,0));
    assert.ok(sx&&sy&&walls.every(w=>w.partition?.zone===district.zoneId));
    for(const z of [200,700,Math.min(...walls.map(w=>w.height))-20]){
      for(const offset of [-90,-40,0,40,90]){
        const xx=x+sy*offset, yy=y-sx*offset;
        const t=index.rayTransmittance(xx+sx*500,yy+sy*500,z,xx-sx*500,yy-sy*500,z);
        assert.equal(t,0,district.name+" joint at "+x+","+y+" z="+z);
        tested++;
      }
    }
  }
  const {x,y,walls}=joints[0], elements={...model.elements};
  for(const w of walls)delete elements[w.id];
  const exposed=spatialOcclusionOf({...model,elements});
  assert.equal(exposed.rayTransmittance(x-250,y-250,700,x+250,y+250,700),1,district.name+" removed corner must leak");
  report.push({district:district.zoneId,joints:joints.length,tested,leaks:0,removedCorner:1});
}
assert.equal(report.length,6);
assert.equal(report.reduce((n,r)=>n+r.joints,0),[...endpoints.values()].filter(j=>j.walls.length>=2).length);
console.log(JSON.stringify(report,null,2));
