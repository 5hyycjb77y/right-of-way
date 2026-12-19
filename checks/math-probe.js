// Same bit-level probes in any JS shell (Node or jsc). Prints hex in/out.
var buf=new ArrayBuffer(8),f=new Float64Array(buf),u=new Uint32Array(buf);
function fromHex(h){u[1]=parseInt(h.slice(0,8),16);u[0]=parseInt(h.slice(8),16);return f[0]}
function toHex(x){f[0]=x;return ('00000000'+u[1].toString(16)).slice(-8)+('00000000'+u[0].toString(16)).slice(-8)}
var cases=[["cos","bfe921fb54442d17"],["atan","400921fb54442d18"],["sin","400a9165297d48d0"],["cos","c122782f4cc00000"],["tan","3ff0000000000000"]];
var out=[];
for(var i=0;i<cases.length;i++){var c=cases[i];out.push(c[0]+"("+c[1]+") = "+toHex(Math[c[0]](fromHex(c[1]))))}
// A cheap sweep: seeded LCG over game-ish angles, count a digest per function.
var seed=12345;function rnd(){seed=(seed*1103515245+12345)%2147483648;return seed/2147483648}
var fns=["sin","cos","tan","atan","atan2","hypot","asin","acos","pow","log10"];
for(var k=0;k<fns.length;k++){var fn=fns[k],h=0;seed=777;
 for(var n=0;n<200000;n++){var a=(rnd()*2-1)*7,b=(rnd()*2-1)*7,r;
  if(fn==="atan2"||fn==="hypot"||fn==="pow")r=Math[fn](fn==="pow"?Math.abs(a):a,b);
  else if(fn==="asin"||fn==="acos")r=Math[fn](a/7);
  else if(fn==="log10")r=Math[fn](Math.abs(a)+1e-9);
  else r=Math[fn](a);
  var hx=toHex(r);for(var j=0;j<16;j++){h=(h*31+hx.charCodeAt(j))|0}}
 out.push(fn+" sweep200k digest "+(h>>>0).toString(16))}
(typeof print==="function"&&typeof console==="undefined"?print:console.log)(out.join("\n"));
