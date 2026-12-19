import {authorize} from "../net/invite";
import type {Tape} from "../net/protocol";

// ZIP method 0 stores each HTTP body verbatim. The local and central headers
// share the fields from "version needed" through the filename length.
function header(name:Uint8Array,size:number,crc:number,offset?:number){
 const central=offset!==undefined,base=central?6:4;
 const h=new DataView(new ArrayBuffer(central?46:30));
 h.setUint32(0,central?0x02014b50:0x04034b50,true);
 if(central){
  h.setUint16(4,20,true);
  h.setUint32(42,offset,true);
 }
 h.setUint16(base,20,true);
 h.setUint16(base+8,33,true); // 1 Jan 1980, the earliest DOS date
 h.setUint32(base+10,crc,true);
 h.setUint32(base+14,size,true);
 h.setUint32(base+18,size,true);
 h.setUint16(base+22,name.length,true);
 return h.buffer;
}

export async function saveTapes(code:string,ticket:string,rounds:number[]):Promise<void>{
 if(!rounds.length||rounds.length>=65535||new Set(rounds).size!==rounds.length||
    rounds.some(n=>!Number.isSafeInteger(n)||n<1))throw Error("Invalid race list");
 const table=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^(n&1?0xedb88320:0);
  return n;
 });
 const files:BlobPart[]=[],directory:BlobPart[]=[];
 let offset=0,length=0;
 for(const round of rounds){
  const response=await fetch("/room/"+code+"/tape?race="+round,{headers:authorize(ticket)});
  if(!response.ok)throw Error("Tape unavailable");
  const bytes=new Uint8Array(await response.arrayBuffer());
  const tape:Tape=JSON.parse(new TextDecoder().decode(bytes));
  if(tape.reason!=="finish"||tape.split||!tape.frames?.length||tape.frames.length*3!==tape.hashes?.length)
   throw Error("Incomplete tape");
  const name=new TextEncoder().encode("Right-of-Way-"+round+".json");
  let crc=-1;
  for(const b of bytes)crc=table[(crc^b)&255]^(crc>>>8);
  files.push(header(name,bytes.length,~crc),name,bytes);
  directory.push(header(name,bytes.length,~crc,offset),name);
  offset+=30+name.length+bytes.length;
  length+=46+name.length;
  if(offset+length>=0xffffffff)throw Error("Night too large");
 }
 const end=new DataView(new ArrayBuffer(22));
 end.setUint32(0,0x06054b50,true);
 end.setUint16(8,rounds.length,true);end.setUint16(10,rounds.length,true);
 end.setUint32(12,length,true);end.setUint32(16,offset,true);
 const link=document.createElement("a");
 link.download="Right-of-Way-night.zip";
 link.href=URL.createObjectURL(new Blob([...files,...directory,end.buffer],{type:"application/zip"}));
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
