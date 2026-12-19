// X1b raw bits adapter for the exact X1 primitive input stream.
"use strict";
(function(){
const isNode=typeof process==="object" && !!process.versions?.node;
const args=isNode?process.argv.slice(2):globalThis.scriptArgs;
const [name,destination,rawIndex]=args;
const allowed=['sin','cos','tan','atan','atan2','asin','acos','hypot','pow','log10'];
if(!allowed.includes(name)||!destination)throw Error('usage: <function> <output binary | --args> [index]');
const total=10_000_000;
const buf=new ArrayBuffer(8), dv=new DataView(buf);
const toBits=x=>{dv.setFloat64(0,x);return dv.getBigUint64(0).toString(16).padStart(16,'0')};
const nbits=x=>Number.isNaN(x)?'7ff8000000000000':toBits(x);
const from=(hi,lo)=>{dv.setUint32(0,hi);dv.setUint32(4,lo);return dv.getFloat64(0)};
function nextUp(x,k){dv.setFloat64(0,x);dv.setBigUint64(0,dv.getBigUint64(0)+BigInt(k));return dv.getFloat64(0)}
const special=[0,-0,Number.MIN_VALUE,-Number.MIN_VALUE,Number.MAX_VALUE,-Number.MAX_VALUE,Infinity,-Infinity,NaN,1,-1,Math.PI/2,-Math.PI/2,1e-300,-1e-300,Math.PI];
function stream(name, stop, st, fn) {
 let s=0x81f7a991;
 function u(){ s^=s<<13; s^=s>>>17; s^=s<<5; return s>>>0}
 const ar=name==='hypot'?2:name==='atan2'||name==='pow'?2:1;
 for(let i=0;i<stop;i++){
  let x,y;
  const a=u(),b=u(),c=u(),d=u();
  if(i<special.length**2){x=special[i%special.length];y=special[Math.floor(i/special.length)]}
  else if(i%8===0){x=from(a,b);y=from(c,d)}
  else if(i%8===1){x=(a/2**32-.5)*2**21;y=(c/2**32-.5)*2**21}
  else if(i%8===2){x=nextUp((1+b%600000)*(Math.PI/2),a%9-4);y=nextUp((1+d%600000)*(Math.PI/2),c%9-4)}
  else if(i%8===3){x=(a/2**32-.5)*8*Math.PI;y=(c/2**32-.5)*8*Math.PI}
  else if(i%8===4){x=a/2**31-1;y=c/2**31-1}
  else if(i%8===5){x=(a/2**32-.5)*Number.MAX_VALUE;y=(c/2**32-.5)*Number.MAX_VALUE}
  else if(i%8===6){x=from(a&0x800fffff,b);y=from(c&0x800fffff,d)}
  else{x=(a/2**32)*5;y=c/2**27-16}
  if(i>=st) fn(i,x,y,ar);
 }
}

if (destination==="--args") {
 const j=Number(rawIndex);
 if(!Number.isInteger(j)||j<0||j>=total)throw Error('invalid index');
 stream(name,j+1,j,(i,x,y,ar)=>{
  const F=Math[name], b=ar===1?F(x):F(x,y);
  const line=JSON.stringify({index:i,args:[nbits(x),...(ar===2?[nbits(y)]:[])],bits:nbits(b)});
  if(isNode)console.log(line);else print(line);
 });
 return;
}
const data=new Uint8Array(8*total), result=new DataView(data.buffer), F=Math[name];
stream(name,total,0,(i,x,y,ar)=>{
 const b=ar===1?F(x):F(x,y);
 if(Number.isNaN(b))result.setBigUint64(8*i,0x7ff8000000000000n);else result.setFloat64(8*i,b);
});
if(isNode)require('node:fs').writeFileSync(destination,data);
else os.file.writeTypedArrayToFile(destination,data);
})();
