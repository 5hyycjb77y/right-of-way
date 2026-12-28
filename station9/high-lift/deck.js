import * as T from "three";
import {batching} from "./batch.js";
import {paint} from "./paint.js";

const steel=0x163d42,deep=0x112d32,edge=0x376168,cream=0xf1e4c4;
const orange=0xdc582d,gold=0xf0b546,concrete=0xb6b6a7,galv=0x899993;
const xs=[-15.25,-10.30,-5.35,-.40],ns=[-11.34,-6.50,-1.65];
const at=(m,e,n,u)=>{m.position.set(e,u,-n);return m};

function supportSites(heightAt){
  return ns.map(n=>xs.map(e=>{
    const z=[];
    for(const x of [-.44,0,.44])for(const y of [-.44,0,.44])z.push(heightAt(e+x,n+y));
    if(!z.every(Number.isFinite))throw new RangeError("Ground height missing at lower deck");
    const bottom=Math.min(...z)-.18,cap=Math.max(...z)+.19;
    if(cap>2.40)throw new RangeError("Lower deck footing conflicts with ground");
    return {e,n,bottom,cap,ground:z[4]};
  }));
}
function structure({box,bar},sites){
  // All fixed metal except the rails is below the authored 150 mm slab.
  box(-7.75,-6.5,3.925,16.5,11,.15,concrete,{top:"floor"});
  for(const row of sites){
    for(const {e,n,bottom,cap} of row){
      box(e,n,(bottom+cap)/2,.88,.88,cap-bottom,concrete);
      box(e,n,cap+.25,.54,.54,.50,0xabb1a5);
      box(e,n,cap+.516,.49,.49,.032,deep);
      for(const x of [-.197,.197])for(const y of [-.197,.197])
        box(e+x,n+y,cap+.554,.046,.046,.044,galv);
      const base=cap+.532,top=3.26;
      box(e,n,(base+top)/2,.286,.286,top-base,steel);
      for(const h of [base+.12,top-.13])box(e,n,h,.315,.315,.082,edge);
      box(e,n,3.30,.57,.52,.08,steel);
      for(const direction of [-1,1]){
        const limit=e+direction*.60;
        if(limit>-15.92&&limit<.42)
          bar([e,n,2.73],[limit,n,3.39],.106,edge,true);
      }
    }
    const n=row[0].n;
    box(-7.75,n,3.51,16.38,.105,.34,steel);
    for(const h of [3.36,3.66])box(-7.75,n,h,16.38,.34,.045,edge);
  }
  function brace(a,b){
    const foot=s=>[s.e,s.n,s.cap+.79],head=s=>[s.e,s.n,3.08];
    bar(foot(a),head(b),.092,edge,true);bar(foot(b),head(a),.092,edge,true);
  }
  for(const row of [sites[0],sites[2]]){
    brace(row[0],row[1]);brace(row[2],row[3]);
  }
  for(const i of [0,3]){brace(sites[0][i],sites[1][i]);brace(sites[1][i],sites[2][i])}
  for(let j=0;j<=10;j++)box(-15.84+j*1.618,-6.5,3.764,.142,10.79,.172,steel);
  for(const n of [-11.902,-1.098]){
    box(-7.75,n,3.683,16.47,.178,.33,steel);
    box(-7.75,n,3.80,16.48,.19,.051,cream);
    for(let i=0;i<12;i++)box(-15.45+i*1.4,n,3.647,.085,.19,.23,edge);
  }
  for(const e of [-15.90,.40]){
    box(e,-6.5,3.683,.178,10.61,.33,steel);
    box(e,-6.5,3.80,.19,10.63,.051,cream);
  }
}

function handrails({bar,box}){
  const placed=new Set();
  function run(x,y,X,Y,count){
    const dx=X-x,dy=Y-y;
    for(let i=0;i<=count;i++){
      const e=x+dx*i/count,n=y+dy*i/count;
      const key=Math.round(e*1000)+"/"+Math.round(n*1000);
      if(placed.has(key))continue;
      placed.add(key);
      box(e,n,4.027,.097,.097,.054,deep);
      box(e,n,4.55,.053,.053,1.10,steel);
      box(e,n,4.965,.061,.061,.107,cream);
      box(e,n,5.09,.070,.070,.059,gold);
    }
    box((x+X)/2,(y+Y)/2,4.093,Math.abs(dx)||.046,Math.abs(dy)||.046,.133,steel);
    bar([x,y,4.56],[X,Y,4.56],.039,edge);
    bar([x,y,5.10],[X,Y,5.10],.061,gold);
  }
  run(-15.95,-11.95,.45,-11.95,11);
  // Leave the west threshold open over N 1031.90..1035.90, including feet.
  run(-15.95,-11.95,-15.95,-5.15,5);
  run(.45,-11.95,.45,-1.05,7);
  run(-15.95,-1.05,-1.65,-1.05,10);
  box(-1.65,-1.05,4.56,.076,.076,.88,orange);
  for(const y of [-5.15,-1.05]){
    box(-15.95,y,4.55,.078,.078,.96,orange);
    for(const z of [4.35,4.77])box(-15.95,y,z,.081,.081,.108,cream);
  }
  for(const [x,y,label] of [[-4.36,-1.09,"sign"],[-12.16,-11.91,"lift"],[-5.72,-11.99,"sign"]]){
    box(x,y,4.805,1.55,.019,.357,steel,{south:label,north:label});
    for(const offset of [-.49,.49])
      box(x+offset,y===-1.09?-1.065:y===-11.91?-11.935:-11.965,4.825,.041,.033,.55,galv);
  }
  box(-15.91,-8.9,4.80,.019,1.58,.364,steel,{east:"lift",west:"lift"});
  for(const n of [-9.40,-8.40])box(-15.935,n,4.825,.033,.041,.55,galv);
}

function cabinet({box}){
  // The 10 mm north offset of the case is intentional. Its south face is
  // contiguous with the back of the closed panel, at local north −6.88.
  box(0,0,.0375,1.6,.78,.075,deep);
  box(0,0,.650,1.6,.780,1.150,steel,{south:"front",west:"side",east:"side"});
  box(0,0,1.2375,1.6,.78,.025,steel,{top:"roof"});
}
function panelLeaf({box}){
  // The lock and hinge details are printed inside the exact native envelope.
  box(.30,.010,.625,.60,.020,1.10,orange,{south:"leaf"});
}
function partsCrate({box}){
  // A narrow packing frame, only 100 mm deep in the source model.
  box(0,0,.70,2.40,.10,1.284,0x996542,{south:"crate",north:"crate"});
  for(const z of [.029,1.371]){
    const ends=[-1.2,-.80,-.72,.72,.80,1.2];
    for(let i=0;i<5;i++)box((ends[i]+ends[i+1])/2,0,z,ends[i+1]-ends[i],.10,.058,i%2?edge:0x8b5d3b);
  }
}

/** Add the fixed lower landing to a local, Y-up Three group. No global hooks. */
export function mountDeck(parent,heightAt){
  const sites=supportSites(heightAt),atlas=paint(),{batch,done}=batching(atlas);
  const group=new T.Group();group.name="LIFT 01 · Lower landing";
  const finish=new T.MeshStandardMaterial({vertexColors:true,map:atlas?.texture??null,roughness:.82,metalness:.05});
  const light=new T.MeshBasicMaterial({color:gold,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  function mount(name,build,material=finish){
    const b=batch();build(b);const mesh=b.mesh(name,material);group.add(mesh);return mesh;
  }
  const frame=mount("Landing · slab, piers and rails",b=>{structure(b,sites);handrails(b)});
  const unit=at(mount("LIFT 01 · case",cabinet),-4,-6.49,4);
  const leaf=at(mount("LIFT 01 · hinged panel",panelLeaf),-4.5,-6.90,4);
  const crate=at(mount("Parts crate",partsCrate),-4,-7.85,4);
  const lamp=at(mount("LIFT 01 · indicator",({box})=>{
    box(-.799,0,.742,.002,.275,.033,0xffffff);
    box(.419,-.3899,.846,.256,.0002,.030,0xffffff);
  },light),-4,-6.49,4);
  done();parent.add(group);
  let prior;
  function update({gapMm,panel,delivered}={}){
    if(Number.isFinite(gapMm))crate.position.z=6.95+T.MathUtils.clamp(gapMm,0,1500)/1000;
    if(Number.isFinite(panel))leaf.rotation.y=-T.MathUtils.clamp(panel,0,1)*Math.PI/2;
    if(delivered!==undefined&&prior!==delivered){
      light.color.setHex(delivered?0x7df4c8:gold);prior=delivered;
    }
  }
  function dispose(){
    group.removeFromParent();
    for(const m of group.children)m.geometry.dispose();
    finish.dispose();light.dispose();atlas?.texture.dispose();
  }
  return {group,frame,unit,leaf,crate,lamp,sites,update,dispose};
}
