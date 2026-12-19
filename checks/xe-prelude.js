// Shell prelude: TextEncoder/TextDecoder, structuredClone, console for jsc and SpiderMonkey shells. Touches no Math.
if(typeof TextEncoder==="undefined"){globalThis.TextEncoder=class{encode(s){s=String(s);const o=[];for(let i=0;i<s.length;i++){let c=s.charCodeAt(i);
 if(c>=0xd800&&c<0xdc00&&i+1<s.length){const d=s.charCodeAt(i+1);if(d>=0xdc00&&d<0xe000){c=0x10000+((c-0xd800)<<10)+(d-0xdc00);i++}}
 if(c<0x80)o.push(c);else if(c<0x800)o.push(0xc0|c>>6,0x80|c&63);else if(c<0x10000)o.push(0xe0|c>>12,0x80|c>>6&63,0x80|c&63);else o.push(0xf0|c>>18,0x80|c>>12&63,0x80|c>>6&63,0x80|c&63)}
 return new Uint8Array(o)}}}
if(typeof TextDecoder==="undefined"){globalThis.TextDecoder=class{decode(b){let s="";b=b||new Uint8Array();for(let i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);return decodeURIComponent(escape(s))}}}
if(typeof console==="undefined"){globalThis.console={log:(...a)=>print(a.join(" ")),warn:(...a)=>print(a.join(" ")),error:(...a)=>print(a.join(" "))}}
if(typeof structuredClone==="undefined"){globalThis.structuredClone=function sc(v,seen=new Map()){
 if(v===null||typeof v!=="object")return v;if(seen.has(v))return seen.get(v);
 if(Array.isArray(v)){const a=new Array(v.length);seen.set(v,a);for(let i=0;i<v.length;i++)a[i]=sc(v[i],seen);return a}
 if(v instanceof Map){const m=new Map();seen.set(v,m);for(const [k,x] of v)m.set(sc(k,seen),sc(x,seen));return m}
 if(v instanceof Set){const s=new Set();seen.set(v,s);for(const x of v)s.add(sc(x,seen));return s}
 if(v instanceof Date)return new Date(v.getTime());
 if(ArrayBuffer.isView(v))return new v.constructor(v);
 const o={};seen.set(v,o);for(const k of Object.keys(v))o[k]=sc(v[k],seen);return o}}
