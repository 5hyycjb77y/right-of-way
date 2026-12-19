import {digest} from "../spine/history";

// Fixed binary64 inputs and big-endian output bits. Keep the order stable.
// This measures agreement on a sample, not the identity of a JS runtime.
export function signature(){
 const bits=new DataView(new ArrayBuffer(8));
 function from(hex:string){
  bits.setBigUint64(0,BigInt("0x"+hex));return bits.getFloat64(0);
 }
 const results=[
  Math.cos(from("bfe921fb54442d17")),Math.atan(from("400921fb54442d18")),
  Math.sin(from("400a9165297d48d0")),Math.cos(from("c122782f4cc00000")),Math.tan(1),
  Math.atan2(17,-23),Math.hypot(3,7,11),Math.asin(.7),Math.acos(.3),
  Math.pow(1.25,-3.75),Math.log10(17)
 ];
 const words=results.map(v=>{
  bits.setFloat64(0,v);return bits.getBigUint64(0).toString(16).padStart(16,"0");
 });
 return digest(words).slice(0,16);
}

// Profiles measured with this exact probe set. An unrecognised port gets its
// own measured signature even when no engine label is available.
export function engineOf(sig:string){
 if(sig==="c172a6d4d525fc10"||sig==="6a5a2b53d27a5e71")return "V8";
 if(sig==="0c04550f1a07d2e8")return "JavaScriptCore";
 return "unknown";
}
