// First 256 two-operand hypot probes of the packet's existing 200k sweep.
// Same binary64 LCG as math-probe.js; explicit box bits, no Math replacement.
let seed=777;
function rnd(){seed=(seed*1103515245+12345)%2147483648;return seed/2147483648}
const dv=new DataView(new ArrayBuffer(8));
function hex(x){dv.setFloat64(0,x);return dv.getBigUint64(0).toString(16).padStart(16,"0")}
for(let i=0;i<256;i++){const a=(rnd()*2-1)*7,b=(rnd()*2-1)*7;console.log(JSON.stringify([i,hex(a),hex(b),hex(Math.hypot(a,b))]))}
