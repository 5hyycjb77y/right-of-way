// Only these fields can be rendered or copied. Never interpolate input strings,
// SDK objects, message text, exception messages, headers or blocked resources.
export type Readings={
 ready?:boolean,ticketStatus?:number,negotiated?:boolean,proxies?:number,thermal?:number,
 csp:Map<string,number>,worker?:boolean,blob?:boolean,audio?:boolean,frame:number[],insets:number[]
};
const directives=["default-src","script-src","script-src-elem","script-src-attr","style-src","style-src-elem","style-src-attr",
 "img-src","font-src","connect-src","media-src","frame-src","child-src","worker-src","object-src","base-uri","form-action"];
const number=(n:unknown,max=65535,min=0)=>typeof n==="number"&&Number.isInteger(n)&&n>=min&&n<=max?String(n):"—";
const state=(value?:boolean)=>value===true?"yes":value===false?"no":"—";
export function summary(r:Readings){
 const totals=new Map<string,number>();
 for(const [key,count] of r.csp){
  const safe=directives.includes(key)?key:"other";
  totals.set(safe,Math.min(9999,(totals.get(safe)??0)+(number(count,9999,1)==="—"?1:count)));
 }
 const dims=(values:number[],length:number)=>Array.from({length},(_,i)=>number(values[i]));
 return [
  "Handshake OK   "+state(r.ready),
  "Ticket         "+number(r.ticketStatus,599,100),
  "Socket         "+(typeof r.negotiated==="boolean"?"101":"—")+"  ·  Protocol "+state(r.negotiated),
  "CSP            "+([...totals].map(([k,c])=>k+" "+c).join(", ")||"0"),
  "Worker OK      "+state(r.worker)+"  ·  Blob "+state(r.blob),
  "Audio unlocked "+state(r.audio),
  "Frame px       "+dims(r.frame,2).join(" × "),
  "Safe T R B L   "+dims(r.insets,4).join(" "),
  "Thermal        "+(number(r.thermal,3)==="—"?"—":["nominal","fair","serious","critical"][r.thermal!]),
  "Proxy count    "+number(r.proxies,24)
 ].join("\n");
}
