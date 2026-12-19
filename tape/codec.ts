// Exact JSON tape transport, not a replacement for the tape or replay validator.
// Dependency-free byte format: the same implementation runs in Node and the web.
export const VERSION="tape-z/1";
export const URL_BUDGET=2000;
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const prefix=VERSION+".";
const MAX_BYTES=4*1024*1024,MAX_NODES=1500000,MAX_ITEMS=500000,MAX_DEPTH=64;
const utf=new TextEncoder(), text=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true});
type Json=null|boolean|number|string|Json[]|{[key:string]:Json};
type Row={seq:number;keys:number[][];idle:number};
const record=(x:unknown): x is Record<string,Json>=>typeof x==="object"&&x!==null&&!Array.isArray(x);
const small=(x:unknown,max:number):x is number=>Number.isSafeInteger(x)&&Number(x)>=0&&Number(x)<=max;
const shapes=[
 ["seq","keys","idle"],["seq","idle","keys"],["keys","seq","idle"],
 ["keys","idle","seq"],["idle","keys","seq"],["idle","seq","keys"]
] as const;
const standardKeys=(v:Json[],max:number):v is number[]=>v.length<=MAX_ITEMS&&v.every(n=>small(n,max));
function b64(a:Uint8Array){
 const groups:string[]=[];let chunk="";
 for(let i=0;i<a.length;i+=3){
  const v=(a[i]<<16)|((a[i+1]??0)<<8)|(a[i+2]??0);
  chunk+=alphabet[v>>>18]+alphabet[(v>>>12)&63]+(i+1<a.length?alphabet[(v>>>6)&63]:"")+(i+2<a.length?alphabet[v&63]:"");
  if(chunk.length>=8192){groups.push(chunk);chunk=""}
 }
 return groups.join("")+chunk;
}
function unb64(s:string){
 if(s.length<2||s.length%4===1||s.length>Math.ceil(MAX_BYTES*4/3)||!/^[A-Za-z0-9_-]+$/.test(s))throw Error("Invalid tape fragment alphabet/size");
 const a=new Uint8Array(Math.floor(s.length*3/4));let n=0,b=0,j=0;
 for(const c of s){b=(b<<6)|alphabet.indexOf(c);n+=6;if(n>=8){n-=8;a[j++]=b>>>n}}
 if((b&((1<<n)-1))!==0)throw Error("Noncanonical tape fragment");
 return a;
}
const hex=/^[0-9a-f]{64}$/;
const TAG={null:0,false:1,true:2,uint:3,negative:4,double:5,string:6,reference:7,hex:8,array:9,object:10,keys:11,frames:12,escaped:13,tickDelta:14} as const;
class Writer{
 private a=new Uint8Array(1024);private i=0;
 private strings=new Map<string,number>();
 private memo=0;
 private reserve(n:number){this.memo+=n;if(this.memo>MAX_NODES)throw Error("Tape JSON structure too large")}
 byte(v:number){if(this.i>=this.a.length){if(this.i>=MAX_BYTES)throw Error("Tape payload too large");const b=new Uint8Array(Math.min(this.i*2,MAX_BYTES));b.set(this.a);this.a=b}this.a[this.i++]=v}
 u(v:number){
  if(!Number.isSafeInteger(v)||v<0)throw Error("Invalid tape integer");
  while(v>127){this.byte(128+(v%128));v=Math.floor(v/128)}this.byte(v);
 }
 s(v:number){if(!Number.isSafeInteger(2*v))throw Error("Invalid tape delta");this.u(v<0?-2*v-1:2*v)}
 string(s:string){
  const id=this.strings.get(s);if(id!==undefined){this.byte(TAG.reference);this.u(id);return}
  if(hex.test(s)){this.byte(TAG.hex);for(let i=0;i<64;i+=2)this.byte(parseInt(s.slice(i,i+2),16));return}
  this.strings.set(s,this.strings.size);
  const escaped=/\p{Surrogate}/u.test(s);
  this.byte(escaped?TAG.escaped:TAG.string);
  const b=utf.encode(escaped?JSON.stringify(s):s);this.u(b.length);for(const v of b)this.byte(v);
 }
 run(values:readonly number[]){
  for(let i=0;i<values.length;){const start=i,key=values[i++];while(i<values.length&&values[i]===key)i++;this.u(i-start);this.u(key)}
 }
 keys(a:number[],mask:number){
  this.u(a.length);this.run(a.map(v=>v&mask));
  let count=0;for(const v of a)if((v&~mask)!==0)count++;
  this.u(count);let prev=-1;
  for(let i=0;i<a.length;i++){const edge=a[i]&~mask;if(edge){this.u(i-prev);this.u(edge);prev=i}}
 }
 shape(a:Json[]){
  if(a.length===0||a.length>Math.floor(MAX_ITEMS/24))return null;
  const first=a[0];if(!record(first)||!Array.isArray(first.keys)||first.keys.length<1||first.keys.length>8)return null;
  const seats=first.keys.length;
  const order=shapes.findIndex(o=>o.join()===Object.keys(first).join());if(order<0)return null;
  if(!a.every(x=>record(x)&&Object.keys(x).join()===shapes[order].join()&&small(x.seq,MAX_ITEMS)&&small(x.idle,255)
   &&Array.isArray(x.keys)&&x.keys.length===seats&&x.keys.every(k=>Array.isArray(k)&&k.length===3&&standardKeys(k,262143))))return null;
  return {seats,order,rows:a as unknown as Row[]};
 }
 value(x:Json,depth=0,key="",clock?:{tick:number},roomMask=15){
  this.reserve(1);if(depth>MAX_DEPTH)throw Error("Tape JSON structure too large");
  if(x===null){this.byte(TAG.null);return}
  if(typeof x==="boolean"){this.byte(x?TAG.true:TAG.false);return}
  if(typeof x==="string"){this.string(x);return}
  if(typeof x==="number"){
   if(Object.is(x,-0)||!Number.isFinite(x))throw Error("Tape is not persisted JSON");
   if(key==="tick"&&clock&&small(x,MAX_ITEMS)){this.byte(TAG.tickDelta);this.s(x-clock.tick);clock.tick=x;return}
   if(Number.isSafeInteger(x)){this.byte(x<0?TAG.negative:TAG.uint);this.u(Math.abs(x));return}
   this.byte(TAG.double);const b=new ArrayBuffer(8);new DataView(b).setFloat64(0,x,true);for(const v of new Uint8Array(b))this.byte(v);return;
  }
  if(Array.isArray(x)){
   if(x.length>MAX_ITEMS)throw Error("Too many tape entries");
   if(key==="inputs"&&standardKeys(x,262143)){
    const mask=roomMask;this.reserve(x.length);this.byte(TAG.keys);this.u(mask);this.keys(x,mask);return;
   }
   if(key==="frames"){
    const pack=this.shape(x);
    if(pack){
     const {seats,rows,order}=pack;
     this.reserve(rows.length*(4+seats*4));
     this.byte(TAG.frames);this.u(rows.length);this.u(seats);this.u(order);this.u(roomMask);
     let last=-1;for(const {seq} of rows){this.s(seq-last);last=seq}
     this.run(rows.map(row=>row.idle));
     for(let j=0;j<seats;j++)this.keys(rows.flatMap(row=>row.keys[j]),roomMask);
     return;
    }
   }
   this.byte(TAG.array);this.u(x.length);
   const ticks=key==="events"||key==="orders"||key==="transfers"?{tick:0}:undefined;
   for(const v of x)this.value(v,depth+1,"",ticks,roomMask);return;
  }
  if(depth===0){
   const format=x.format, plan=x.plan;
   if(typeof format==="string"&&format.startsWith("row/driven")||record(plan)&&typeof plan.version==="string"&&plan.version.startsWith("row-rolling/"))roomMask=3;
  }
  this.byte(TAG.object);
  const entries=Object.entries(x);this.u(entries.length);
  for(const [name,v] of entries){this.string(name);this.value(v,depth+1,name,name==="tick"?clock:undefined,roomMask)}
 }
 finish(){return this.a.slice(0,this.i)}
}
class Reader{
 private i=0;private strings:string[]=[];private nodes=0;
 constructor(private a:Uint8Array){}
 private reserve(n:number){this.nodes+=n;if(this.nodes>MAX_NODES)throw Error("Tape JSON structure too large")}
 byte(){if(this.i>=this.a.length)throw Error("Truncated tape payload");return this.a[this.i++]}
 u(max=Number.MAX_SAFE_INTEGER){
  let v=0,scale=1;
  for(let i=0;i<8;i++){
   const b=this.byte(),part=b&127;v+=part*scale;
   if(v>max||!Number.isSafeInteger(v))throw Error("Tape integer out of range");
   if(b<128){if(i>0&&part===0)throw Error("Noncanonical tape integer");return v}
   scale*=128;
  }
  throw Error("Tape integer exceeds width");
 }
 s(max=MAX_ITEMS){const n=this.u(max*2);return n%2===0?n/2:-(n+1)/2}
 string(tag=this.byte()):string{
  if(tag===TAG.reference){const i=this.u(this.strings.length);if(i===this.strings.length)throw Error("Unknown tape string index");return this.strings[i]}
  if(tag===TAG.hex){let s="";for(let i=0;i<32;i++)s+=this.byte().toString(16).padStart(2,"0");return s}
  if(tag!==TAG.string&&tag!==TAG.escaped)throw Error("Tape string expected");
  const n=this.u(this.a.length-this.i);
  const value=text.decode(this.a.subarray(this.i,this.i+n));this.i+=n;
  const s=tag===TAG.escaped?JSON.parse(value):value;if(typeof s!=="string")throw Error("Invalid escaped tape string");
  this.strings.push(s);return s;
 }
 run(n:number,max:number){
  const out:Array<number>=[];let previous=-1;
  while(out.length<n){const len=this.u(n-out.length),v=this.u(max);if(!len||v===previous)throw Error("Invalid tape key run");
   for(let i=0;i<len;i++)out.push(v);previous=v}
  return out;
 }
 keys(mask:number,expected?:number){
  const n=this.u(MAX_ITEMS);if(expected!==undefined&&expected!==n)throw Error("Wrong tape key count");
  if(expected===undefined)this.reserve(n);
  const out=this.run(n,mask),count=this.u(n);let last=-1;
  for(let i=0;i<count;i++){const delta=this.u(n),edge=this.u(262143);last+=delta;
   if(!delta||last>=n||!edge||(edge&mask))throw Error("Invalid tape edge");out[last]|=edge;}
  return out;
 }
 value(depth=0,key="",clock?:{tick:number}):Json{
  this.reserve(1);if(depth>MAX_DEPTH)throw Error("Tape JSON structure too large");
  const tag=this.byte();
  switch(tag){
   case TAG.null:return null;case TAG.false:return false;case TAG.true:return true;
   case TAG.uint:return this.u();case TAG.negative:{const n=this.u();if(!n)throw Error("Invalid negative integer");return -n}
   case TAG.double:{const b=new Uint8Array(8);for(let i=0;i<8;i++)b[i]=this.byte();const n=new DataView(b.buffer).getFloat64(0,true);if(!Number.isFinite(n)||Object.is(n,-0))throw Error("Invalid tape number");return n}
   case TAG.string:case TAG.reference:case TAG.escaped:case TAG.hex:return this.string(tag);
   case TAG.tickDelta:{if(!clock||key!=="tick")throw Error("Tape tick delta outside timeline");const n=clock.tick+this.s();if(n<0||n>MAX_ITEMS)throw Error("Tape tick out of range");clock.tick=n;return n}
   case TAG.array:{
    const n=this.u(Math.min(MAX_ITEMS,this.a.length-this.i)),out:Json[]=[];
    const ticks=key==="events"||key==="orders"||key==="transfers"?{tick:0}:undefined;
    for(let i=0;i<n;i++)out.push(this.value(depth+1,"",ticks));return out;
   }
   case TAG.object:{
    const n=this.u(Math.min(MAX_ITEMS,Math.floor((this.a.length-this.i)/2))),out:Record<string,Json>={};
    for(let i=0;i<n;i++){const name=this.string();if(Object.hasOwn(out,name))throw Error("Duplicate tape field");
     Object.defineProperty(out,name,{value:this.value(depth+1,name,name==="tick"?clock:undefined),enumerable:true,writable:true,configurable:true});}
    return out;
   }
   case TAG.keys:{const mask=this.u(15);if(mask!==3&&mask!==15)throw Error("Invalid tape key mask");return this.keys(mask)}
   case TAG.frames:{
    const n=this.u(Math.floor(MAX_ITEMS/24)),k=this.u(8),order=shapes[this.u(5)],mask=this.u(15);
    if(!n||!k||!order||(mask!==3&&mask!==15))throw Error("Invalid tape frame header");
    this.reserve(n*(4+k*4));
    let last=-1;const seq=Array.from({length:n},()=>{const v=last+this.s(MAX_ITEMS+1);if(v<0||v>MAX_ITEMS)throw Error("Tape frame out of range");return last=v});
    const idle=this.run(n,255),keys=Array.from({length:k},()=>this.keys(mask,n*3));
    return Array.from({length:n},(_,i)=>{const row={seq:seq[i],idle:idle[i],keys:keys.map(c=>c.slice(i*3,i*3+3))};return Object.fromEntries(order.map(key=>[key,row[key]]))});
   }
   default:throw Error("Unknown tape value tag");
  }
 }
 end(){if(this.i!==this.a.length)throw Error("Trailing tape payload")}
}
/** Encodes the same bytes of logical JSON a saved tape round-trips through JSON.parse. */
export function encodeTape(value:unknown){
 const json=JSON.stringify(value);if(json===undefined||json.length>16*1024*1024)throw Error("Unsupported tape JSON");
 const writer=new Writer();writer.value(JSON.parse(json));return prefix+b64(writer.finish());
}
export function decodeTape(fragment:string):unknown{
 if(fragment.startsWith("#"))fragment=fragment.slice(1);
 if(!fragment.startsWith(prefix))throw Error("Unsupported tape codec version");
 const reader=new Reader(unb64(fragment.slice(prefix.length))),value=reader.value();reader.end();return value;
}
export function shareTape(fragment:string){return fragment.length+1<=URL_BUDGET?{kind:"link",text:"#"+fragment} as const:{kind:"file",text:fragment,extension:".row-tape"} as const}
