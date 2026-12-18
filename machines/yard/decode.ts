import type {V} from "./motion";
// A synchronous view of our embedded, uncompressed glTF subset. Keep XYZ in
// metres. Node tests and Three consume the very same typed position buffers.
export function decode(bytes:Uint8Array){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),word=(i:number)=>view.getUint32(i,true);
 if(word(0)!==0x46546c67||word(4)!==2||word(8)!==bytes.length||word(16)!==0x4e4f534a)throw Error("Invalid GLB header");
 const end=20+word(12),doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
 if(doc.extensionsRequired?.length||word(end+4)!==0x004e4942||word(end)+end+8!==bytes.length||doc.buffers.length!==1||doc.buffers[0].uri)throw Error("Expected embedded GLB");
 function buffer(i:number){
   const v=doc.bufferViews[i],at=end+8+(v.byteOffset||0);
   if(v.buffer||v.byteStride||at+v.byteLength>bytes.length)throw Error("Unsupported view");
   return bytes.subarray(at,at+v.byteLength);
 }
 function field(i:number,width:number,type:number){
   const a=doc.accessors[i],b=buffer(a.bufferView);
   if(a.componentType!==type||a.type!==(width===1?"SCALAR":"VEC"+width)||a.byteOffset||a.sparse||
      Boolean(a.normalized)!==(type!==5126&&width!==1)||a.count*width*(type===5126?4:type===5123?2:1)!==b.length)throw Error("Unexpected attribute");
   return b;
 }
 const uint=(i:number,k:number)=>{const b=field(i,k,5123);return new Uint16Array(b.buffer,b.byteOffset,b.length/2)};
 const floats=(i:number)=>{const b=field(i,3,5126);return new Float32Array(b.buffer,b.byteOffset,b.length/4)};
 type Node={name:string;translation:V;mesh:number;rotation?:unknown;matrix?:unknown;children?:unknown;scale?:unknown};
 const nodes=(doc.nodes as Node[]).map(n=>{
   const m=doc.meshes[n.mesh],p=m.primitives[0],a=p.attributes;
   if(m.primitives.length!==1||n.rotation||n.matrix||n.children||n.scale||p.extensions||p.material!==0)throw Error("Unexpected node");
   return {id:n.name,p:n.translation,positions:floats(a.POSITION),normals:floats(a.NORMAL),uv:uint(a.TEXCOORD_0,2),color:field(a.COLOR_0,4,5121),indices:uint(p.indices,1)};
 });
 const png=buffer(doc.images[0].bufferView);
 return {nodes,png};
}
