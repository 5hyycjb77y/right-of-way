// Rebuild the private Free Drive road only from this immutable kernel object.
// Run through heavy.sh node checks/freight-design.cjs > /tmp/... then compare the JSON.
const {execFileSync}=require("node:child_process"),{createHash}=require("node:crypto");
const pin="47251ead13cc5872bdf2dcd210068b98ed2badc3";
const source=name=>execFileSync("git",["-C","../../moves-answer","show",pin+":packages/bim-kernel/src/math/"+name+".ts"],{encoding:"utf8"});
const entry=source("alignment-3d"),index=source("geometry-index");
(async()=>{
 const code=await require("esbuild").build({stdin:{contents:entry,loader:"ts"},plugins:[{name:"pinned",setup(build){
  build.onResolve({filter:/^\.\/geometry-index$/},()=>({path:"geometry-index",namespace:"pin"}));
  build.onLoad({filter:/.*/,namespace:"pin"},()=>({contents:index,loader:"ts"}));
 }}],bundle:true,write:false,platform:"node",format:"cjs"});
 const mod={exports:{}};new Function("module","exports",code.outputFiles[0].text)(mod,mod.exports);
 const {evaluateVertical,evaluateCant}=mod.exports;
 // Two reverse bends with level tangents at the freight sheds. Distances in metres.
 const line=Array.from({length:181},(_,i)=>{
  const x=60+2*i,t=(i%90)/90;
  return [x,-420+(i<90?9:6)*Math.sin(Math.PI*t)**4];
 });
 let dist=0;const s=line.map(([x,n],i)=>{if(i)dist+=Math.hypot(x-line[i-1][0],n-line[i-1][1])*1000;return dist});
 const rows=line.map(([x,n],i)=>{
  const k=i<90?0:90,L=s[k+90]-s[k],d=s[i]-s[k],rise=k?1100:1640,g=4*rise/L;
  const elevation=evaluateVertical([0,1,2,3].map(j=>({kind:"parabolic_arc",startDistMm:j*L/4,horizontalLengthMm:L/4,
   startHeightMm:[0,rise/2,rise,rise/2][j],startGradient:[0,g,0,-g][j],endGradient:[g,0,-g,0][j]})),d).elevationMm;
  // Left turn banks left-down. Unwind before changing the sign, and before the flat junction.
  const knots=[0,.20,.333,.5,.667,.80,1],bank=[0,-.024,0,.034,0,-.024,0].map(v=>v*12000*(k?.74:1));
  const cant=evaluateCant(knots.slice(1).map((v,j)=>({kind:"cosine_curve",startDistMm:L*knots[j],
   horizontalLengthMm:L*(v-knots[j]),startCantLeftMm:bank[j]/2,endCantLeftMm:bank[j+1]/2,
   startCantRightMm:-bank[j]/2,endCantRightMm:-bank[j+1]/2})),12000,d);
  return [x,n,.026+elevation/1000,Math.tan(cant.rollRad)].map(a=>Math.round(a*1e6)/1e6);
 });
 console.log(JSON.stringify({pin,sourceSha:createHash("sha256").update(entry).update(index).digest("hex"),rows}));
})().catch(e=>{console.error(e);process.exitCode=1});
