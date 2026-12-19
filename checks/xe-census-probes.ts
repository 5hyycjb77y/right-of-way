// Room's exact signature and a diagnostic view of its fixed sample words.
// Signature samples report compatibility context only; they never gate a tape.
import {signature} from "../net/signature";
import {digest} from "../spine/history";
import {out} from "./xe-shell";
const bits=new DataView(new ArrayBuffer(8));
function from(h:string){bits.setBigUint64(0,BigInt("0x"+h));return bits.getFloat64(0)}
const labels=["cos/bfe921fb54442d17","atan/400921fb54442d18","sin/400a9165297d48d0","cos/c122782f4cc00000","tan/1","atan2/17/-23","hypot/3/7/11","asin/.7","acos/.3","pow/1.25/-3.75","log10/17"];
const values=[Math.cos(from("bfe921fb54442d17")),Math.atan(from("400921fb54442d18")),Math.sin(from("400a9165297d48d0")),Math.cos(from("c122782f4cc00000")),Math.tan(1),Math.atan2(17,-23),Math.hypot(3,7,11),Math.asin(.7),Math.acos(.3),Math.pow(1.25,-3.75),Math.log10(17)];
const words=values.map(v=>{bits.setFloat64(0,v);return bits.getBigUint64(0).toString(16).padStart(16,"0")});
const actual=signature();
if(digest(words).slice(0,16)!==actual)throw Error("Diagnostic words differ from current room signature definition");
out(JSON.stringify({signature:actual,probes:Object.fromEntries(labels.map((l,i)=>[l,words[i]]))}));
