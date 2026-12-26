/** Independent, conservative horizontal planting oracle. Metres, Y up. */
const taxonomy = Object.freeze({
  'douglas-fir':['tree','dry'], 'western-red-cedar':['tree','wet'], 'western-hemlock':['tree','mid'],
  'bigleaf-maple':['tree','mid'], 'red-alder':['tree','disturbed'], 'arbutus':['tree','dry'], willow:['tree','wet'],
  'sword-fern':['low','shade'], salal:['low','mid'], salmonberry:['low','wet'], 'ocean-spray':['low','dry'],
  bulrush:['low','wettest'], sedge:['low','wet'], 'skunk-cabbage':['low','wettest'],
  snag:['dead','mid'], stump:['dead','disturbed'], 'nurse-log':['dead','wet'], driftwood:['dead','wettest']
});
export {taxonomy};
const LIMIT=1e6, EPS=1e-7;
const finite=x=>typeof x==='number' && Number.isFinite(x) && Math.abs(x)<=LIMIT;
const fail=message=>{throw new Error(message)};
const dense=a=>Array.isArray(a)&&a.length<=10000&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean);
const point=p=>dense(p)&&p.length===2&&finite(p[0])&&finite(p[1]);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function segmentDistance(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(p[0]-a[0]-u*dx,p[1]-a[1]-u*dz);
}
function side(a,b,c){
 const x=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const tol=EPS*Math.max(1,dist(a,b));
 return Math.abs(x)<=tol?0:Math.sign(x);
}
function intersects(a,b,c,d) {
 if(Math.max(a[0],b[0])+EPS<Math.min(c[0],d[0])||Math.max(c[0],d[0])+EPS<Math.min(a[0],b[0])||
    Math.max(a[1],b[1])+EPS<Math.min(c[1],d[1])||Math.max(c[1],d[1])+EPS<Math.min(a[1],b[1]))return false;
 return side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0;
}
function validateLine(a,polygon=false){
 if(!dense(a)||a.length<(polygon?3:2)||a.length>10000||!a.every(point)) fail('invalid geometry coordinates');
 const n=a.length;
 for(let i=0;i<n-(polygon?0:1);i++)if(dist(a[i],a[(i+1)%n])<=EPS)fail('degenerate adjacent points');
 if(polygon) {
  if(n>500)fail('polygon too complex');
  // Adjacent backtracking is also invalid. Consecutive collinear forward edges are OK.
  for(let i=0;i<n;i++){
    const p=a[(i+n-1)%n],q=a[i],r=a[(i+1)%n];
    if(side(p,q,r)===0 && (p[0]-q[0])*(r[0]-q[0])+(p[1]-q[1])*(r[1]-q[1])>0)fail('polygon backtracks');
    for(let j=i+1;j<n;j++) if(j!==i+1 && !(i===0&&j===n-1)&&intersects(a[i],a[(i+1)%n],a[j],a[(j+1)%n]))fail('polygon self-intersection');
  }
  let twice=0;const o=a[0];for(let i=1;i<n-1;i++)twice+=(a[i][0]-o[0])*(a[i+1][1]-o[1])-(a[i][1]-o[1])*(a[i+1][0]-o[0]);
  if(Math.abs(twice)<=EPS)fail('polygon zero area');
 }
 return a.map(p=>p.slice());
}
const lineDistance=(p,line,closed=false)=>Math.min(...line.slice(0,closed?line.length:line.length-1).map((a,i)=>segmentDistance(p,a,line[(i+1)%line.length])));
function inPolygon(p,a){
 let inside=false;
 for(let i=0,j=a.length-1;i<a.length;j=i++){
  const A=a[i],B=a[j];
  if((A[1]>p[1])!==(B[1]>p[1])&&p[0]<(B[0]-A[0])*(p[1]-A[1])/(B[1]-A[1])+A[0])inside=!inside;
 }
 return inside;
}
function guard({roads,buildings,paths,bounds}) {
 if(!bounds || !['minX','maxX','minZ','maxZ'].every(k=>finite(bounds[k]))||bounds.minX>=bounds.maxX||bounds.minZ>=bounds.maxZ)fail('invalid bounds');
 if(![roads,buildings,paths].every(a=>dense(a)&&a.length<=1000))fail('missing or invalid blocker list; use [] only for known empty');
 const R=roads.map(r=>{if(!r||!finite(r.width)||r.width<=0)fail('road full width missing');return {width:r.width,line:validateLine(r.points)}});
 const B=buildings.map(p=>validateLine(p,true));
 const P=paths.map(p=>validateLine(p));
 return (x,z,radius,walkRadius=radius)=>{
  if(!finite(x)||!finite(z)||!finite(radius)||radius<0||!finite(walkRadius)||walkRadius<0||walkRadius>radius)return false;
  if(x-radius<bounds.minX+EPS||x+radius>bounds.maxX-EPS||z-radius<bounds.minZ+EPS||z+radius>bounds.maxZ-EPS)return false;
  const p=[x,z];
  for(const r of R)if(lineDistance(p,r.line)<radius+r.width/2+3+EPS)return false;
  for(const b of B)if(inPolygon(p,b)||lineDistance(p,b,true)<radius+EPS)return false;
  for(const q of P)if(lineDistance(p,q)<walkRadius+0.6+EPS)return false;
  return true;
 };
}
export function clearance(input, {x,z,radius,walkRadius=radius}) {return guard(input)(x,z,radius,walkRadius)}
function rng(seed){let state=seed>>>0;return()=>{state=(state+0x6d2b79f5)>>>0;let t=state;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function weight(h,t,under){
 switch(h){
 case 'wet':return t.wetness>=.53?1+3*t.wetness:0;
 case 'wettest':return t.wetness>=.78?3:0;
 case 'dry':return t.wetness<=.38?3*(1-t.wetness):0;
 case 'mid':return .4+1.6*(1-Math.abs(t.wetness-.5)*2);
 case 'disturbed':return t.disturbed?8:0;
 case 'shade':return under?5:0;
 default:return 0;
 }
}
export function plant(input) {
 try{
  const {seed,count,bounds,height,wetness,disturbed,manifest}=input;
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Number.isInteger(count)||count<0||count>5000)fail('invalid seed/count');
  if(![height,wetness,disturbed].every(f=>typeof f==='function'))fail('missing ground callbacks');
  if(!dense(manifest)||manifest.length===0||manifest.length>1000)fail('missing manifest');
  const seen=new Set();
  const rows=manifest.map(r=>{
   if(!r||typeof r.id!=='string'||!r.id||seen.has(r.id)||!Object.hasOwn(taxonomy,r.species)||!Number.isInteger(r.variant)||r.variant<1||
    !finite(r.radius)||r.radius<=0||!finite(r.walkRadius)||r.walkRadius!==r.radius||!finite(r.stemRadius)||r.stemRadius<0||r.stemRadius>r.radius||
    !['solid','slows you','soft'].includes(r.walkClass))fail('invalid manifest specimen');
   seen.add(r.id);return {...r};
  }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const safe=guard(input);const random=rng(seed);
  const xspan=bounds.maxX-bounds.minX,zspan=bounds.maxZ-bounds.minZ;
  const sample=()=>[bounds.minX+random()*xspan,bounds.minZ+random()*zspan];
  const patches=Array.from({length:22},()=>({point:sample(),r:(.035+random()*.12)*Math.min(xspan,zspan)}));
  const glades=Array.from({length:5},()=>({point:sample(),r:(.045+random()*.055)*Math.min(xspan,zspan)}));
  const trees=[], sturdy=[], plants=[];
  let attempts=0,underPlanted=0;
  const tryLayer=(quantity,category,maxAttempts)=>{
   let accepted=0;
   if(!rows.some(r=>taxonomy[r.species][0]===category))return 0;
   for(let i=0;i<maxAttempts&&accepted<quantity;i++) {
    attempts++;
    const [x,z]=sample();const p=[x,z];
    const y=height(x,z),w=wetness(x,z),d=disturbed(x,z);
    if(!finite(y)||!finite(w)||w<0||w>1||typeof d!=='boolean')fail('unknown/nonfinite terrain at '+JSON.stringify(p));
    const t={wetness:w,disturbed:d};
    const glade=glades.some(g=>dist(g.point,p)<g.r);
    const clump=Math.max(...patches.map(c=>Math.max(0,1-dist(c.point,p)/c.r)));
    const density=glade?0:Math.min(.98,.12+1.5*clump);
    if(random()>density)continue;
    const under=trees.some(q=>dist(p,[q.x,q.z])<q.radius && dist(p,[q.x,q.z])>q.stemRadius+.15);
    const candidates=rows.filter(r=>taxonomy[r.species][0]===category).map(r=>({r,w:weight(taxonomy[r.species][1],t,under)})).filter(a=>a.w>0);
    let value=random()*candidates.reduce((s,a)=>s+a.w,0), chosen=null;
    for(const a of candidates){value-=a.w;if(value<0){chosen=a.r;break;}}
    if(!chosen||!safe(x,z,chosen.radius,chosen.walkRadius)||glades.some(g=>dist(g.point,p)<g.r+chosen.radius))continue;
    if(sturdy.some(q=>dist([q.x,q.z],p)<Math.max(.15,chosen.stemRadius)+q.stemRadius+EPS))continue;
    const v={id:'p-'+seed.toString(16).padStart(8,'0')+'-'+String(plants.length+1).padStart(5,'0'),assetId:chosen.id,species:chosen.species,variant:chosen.variant,x,y,z,yaw:random()*2*Math.PI,scale:1,radius:chosen.radius,walkRadius:chosen.walkRadius,stemRadius:chosen.stemRadius,walkClass:chosen.walkClass};
    plants.push(v);if(category==='tree')trees.push(v);if(v.stemRadius>0&&v.walkClass==='solid')sturdy.push(v);
    if(v.species==='sword-fern')underPlanted++;accepted++;
   }
   return accepted;
  };
  const targets={tree:Math.floor(count*.25),dead:Math.floor(count*.015)};
  targets.low=count-targets.tree-targets.dead;
  const actual={tree:tryLayer(targets.tree,'tree',targets.tree*70),dead:tryLayer(targets.dead,'dead',targets.dead*90),low:tryLayer(targets.low,'low',targets.low*70)};
  return {status:plants.length===count?'ok':'partial',plants,attempts,targets,actual,underPlanted,patches,glades,reason:plants.length===count?null:'bounded attempts/habitat/clearance prevented requested count'};
 }catch(error){return {status:'refused',plants:[],reason:error instanceof Error?error.message:'failed input callback'};}
}
