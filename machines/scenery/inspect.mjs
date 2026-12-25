// Measures one finished model against spec.json. It only reads bytes.
const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4},bytes={5121:1,5123:2,5125:4,5126:4};

/** Everything wrong with one file, in plain words, and its measurements. */
export function inspect(file,name,{pieces,limits}){
 const wrong=[],say=t=>wrong.push(t),far=/-far\.glb$/.test(name);
 const piece=name.replace(/\.glb$/,"").replace(/-far$/,"").replace(/-[2-6]$/,""),want=pieces[piece];
 if(!want)return {wrong:["no slot is called "+piece]};
 const b=Buffer.from(file.buffer,file.byteOffset,file.length);
 if(b.length<28||b.readUInt32LE(0)!==0x46546c67||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length||b.readUInt32LE(16)!==0x4e4f534a)return {wrong:["not a whole .glb file"]};
 const end=20+b.readUInt32LE(12);let g;
 try{g=JSON.parse(b.subarray(20,end).toString("utf8"))}catch{return {wrong:["its contents list can't be read"]}}
 const bin=b.subarray(end+8);
 if(b.length>(far?limits.farBytes:limits.nearBytes))say(`file is ${Math.round(b.length/1000)} KB, limit ${(far?limits.farBytes:limits.nearBytes)/1000}`);
 if(g.extensionsRequired?.length)say("needs add-ons the game does not load: "+g.extensionsRequired.join(", "));
 if((g.buffers??[]).length!==1||g.buffers[0].uri)say("its data is not all inside the file");
 if((g.images??[]).some(i=>i.uri||i.bufferView===undefined))say("a picture is outside the file");
 if(g.animations?.length||g.skins?.length)say("has animations or bones");
 const names=(g.materials??[]).map(m=>m.name);
 for(const n of names)if(!limits.materials.includes(n))say(`material "${n}" is not one of ${limits.materials.join(", ")}`);
 if((g.materials??[]).some(m=>m.alphaMode==="BLEND"))say("has a see-through material");
 for(const i of g.images??[]){
  const v=g.bufferViews?.[i.bufferView];if(!v)continue;
  const p=bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);
  if(p.length>24&&p.readUInt32BE(0)===0x89504e47&&Math.max(p.readUInt32BE(16),p.readUInt32BE(20))>limits.texture)say(`picture is ${p.readUInt32BE(16)} by ${p.readUInt32BE(20)}, limit ${limits.texture}`);
 }
 const read=i=>{
  const a=g.accessors?.[i],v=g.bufferViews?.[a?.bufferView],n=width[a?.type],s=bytes[a?.componentType];
  if(!a||!v||!n||!s||a.sparse)throw Error("a part's points can't be read");
  const at=(v.byteOffset??0)+(a.byteOffset??0),step=v.byteStride??n*s,out=new Float64Array(a.count*n);
  if(at+(a.count-1)*step+n*s>bin.length)throw Error("a part's points run past the end of the file");
  for(let k=0;k<a.count;k++)for(let c=0;c<n;c++){
   const o=at+k*step+c*s;
   out[k*n+c]=a.componentType===5126?bin.readFloatLE(o):s===4?bin.readUInt32LE(o):s===2?bin.readUInt16LE(o):bin[o];
  }
  return out;
 };
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];let triangles=0,draws=0,flat=0,astray=0;
 const by=(m,n)=>Array.from({length:16},(_,i)=>[0,1,2,3].reduce((t,k)=>t+m[i%4+4*k]*n[4*Math.floor(i/4)+k],0));
 const own=n=>{
  if(n.matrix)return n.matrix;
  const [x,y,z,w]=n.rotation??[0,0,0,1],[a,b,c]=n.scale??[1,1,1],[u,v,t]=n.translation??[0,0,0];
  return [(1-2*(y*y+z*z))*a,2*(x*y+z*w)*a,2*(x*z-y*w)*a,0,2*(x*y-z*w)*b,(1-2*(x*x+z*z))*b,2*(y*z+x*w)*b,0,2*(x*z+y*w)*c,2*(y*z-x*w)*c,(1-2*(x*x+y*y))*c,0,u,v,t,1];
 };
 const seen=new Set(),walk=(i,m)=>{
  const n=g.nodes?.[i];if(!n||seen.has(i))return;seen.add(i);
  const at=by(m,own(n));
  for(const p of g.meshes?.[n.mesh]?.primitives??[]){
   draws++;
   if((p.mode??4)!==4){say("a part is not made of triangles");continue}
   if(p.material===undefined)say("a part has no material");
   if(p.attributes.NORMAL===undefined)say("a part has no surface directions (normals)");
   const xyz=read(p.attributes.POSITION),idx=p.indices===undefined?Array.from({length:xyz.length/3},(_,k)=>k):read(p.indices);
   triangles+=idx.length/3;
   const w=Array.from({length:xyz.length/3},(_,k)=>[0,1,2].map(c=>at[c]*xyz[3*k]+at[4+c]*xyz[3*k+1]+at[8+c]*xyz[3*k+2]+at[12+c]));
   if(w.some(q=>q.some(v=>!Number.isFinite(v)))){say("a point is not a number");continue}
   if(want.solids)for(const [x,up,z] of w)if(up<4.5&&!want.solids.some(([u,v,r])=>Math.abs(x-u)<=r+.1&&Math.abs(-z-v)<=r+.1))astray++;
   for(const k of idx){const q=w[k];if(!q){say("a triangle uses a point that isn't there");break}for(let c=0;c<3;c++){lo[c]=Math.min(lo[c],q[c]);hi[c]=Math.max(hi[c],q[c])}}
   for(let k=0;k+2<idx.length;k+=3){
    const [a,b,c]=[w[idx[k]],w[idx[k+1]],w[idx[k+2]]];if(!a||!b||!c)break;
    const e=b.map((v,j)=>v-a[j]),f=c.map((v,j)=>v-a[j]);
    if(Math.hypot(e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0])<1e-9)flat++;
   }
  }
  for(const c of n.children??[])walk(c,at);
 };
 try{for(const i of g.scenes?.[g.scene??0]?.nodes??[])walk(i,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1])}catch(e){say(e.message)}
 if(!triangles)return {wrong:[...wrong,"nothing to draw"]};
 if(triangles>want[far?"far":"near"])say(`${triangles} triangles, limit ${want[far?"far":"near"]}`);
 const most=far?want.farDraws??limits.farDraws:limits.nearDraws;
 if(draws>most)say(`${draws} separate parts to draw, limit ${most}`);
 if(flat>triangles*.02)say(`${flat} triangles have no area`);
 // glTF is y up and z toward the viewer. x stays x.
 const out=2e-3,x=Math.max(-lo[0],hi[0]),y=Math.max(-lo[2],hi[2]);
 if(x>want.size[0]/2+out)say(`reaches ${x.toFixed(2)} m from the middle, limit ${want.size[0]/2} (side to side)`);
 if(y>want.size[1]/2+out)say(`reaches ${y.toFixed(2)} m from the middle, limit ${want.size[1]/2} (front to back)`);
 if(hi[1]>want.top)say(`is ${hi[1].toFixed(2)} m high, limit ${want.top}`);
 if(hi[1]<(want.least??want.top*.7))say(`is only ${hi[1].toFixed(2)} m high, expected near ${want.top}`);
 if(lo[1]<-.3||lo[1]>.1)say(`its lowest point is at ${lo[1].toFixed(2)} m, expected the ground`);
 if(astray)say(`${astray} points below 4.5 m stand where trucks drive`);
 const have=new Set((g.nodes??[]).map(n=>n.name));
 if(!far||piece==="crane")for(const n of want.nodes??[])if(!have.has(n))say(`has no part named ${n}`);
 return {wrong,piece,far,triangles,draws,kb:Math.round(b.length/1000),size:[hi[0]-lo[0],hi[2]-lo[2],hi[1]-lo[1]].map(v=>+v.toFixed(2))};
}
