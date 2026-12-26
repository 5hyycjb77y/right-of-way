// The checks bundle for the newest Node, which reads base64 itself. Node 22 needs a hand.
const U=Uint8Array as unknown as {fromBase64?:(s:string)=>Uint8Array};
U.fromBase64??=s=>new Uint8Array(Buffer.from(s,"base64"));
// Just enough of a browser for three's model loader. Pictures are measured, not decoded.
const G=globalThis as Record<string,unknown>;
G.self??=globalThis;
G.createImageBitmap??=async(b:Blob)=>{
 const d=new DataView(await b.arrayBuffer());let i=2;
 if(d.getUint32(0)===0x89504e47)return {width:d.getUint32(16),height:d.getUint32(20),close(){}};
 while(i<d.byteLength&&!(d.getUint8(i+1)>=0xc0&&d.getUint8(i+1)<=0xc2))i+=2+d.getUint16(i+2);
 return {width:d.getUint16(i+7),height:d.getUint16(i+5),close(){}};
};
export {};
