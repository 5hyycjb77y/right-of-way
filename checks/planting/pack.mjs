// From game root: node checks/planting/pack.mjs /path/to/woods/shared
// Concatenate the unmodified GLBs in manifest order. Their GLB headers
// already carry lengths. Separate packs keep near detail off the phone.
import fs from "node:fs";
import {createHash} from "node:crypto";
const read=f=>fs.readFileSync(f);
const atlas=createHash('sha256').update(read('machines/woods/atlas.png')).digest('hex');
const index=JSON.parse(read('checks/planting/manifest.json'));
for(const lod of ["near","far"]){
 const bytes=index.map(({id})=>{
  const b=read(process.argv[2]+"/"+id+(lod==="near"?"":"-far")+".glb");
  const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  if(b.readUInt32LE(8)!==b.length||g.extras.dotSharedAtlas.sha256!==atlas)throw Error(id+" has a different atlas or length");
  return b;
 });
 fs.writeFileSync("machines/woods/"+lod+".bin",Buffer.concat(bytes));
 console.log(lod,bytes.length,Buffer.concat(bytes).length,atlas);
}
