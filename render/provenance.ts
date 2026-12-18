import * as THREE from "three";
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import type {MachineSpec as Machine} from "../machines/spec";
import { dressMachine } from "./materials";

const effects=new Set(["pickup","drop","laser","laser-hit","foam-spray","hold","sky","wet-apron","rain","dig-dust",
  "yard-dressing","machine-rig","machine-detail","crew-avatar","beacon","ping"]);
const allowedEffects=effects;
const issuedEffects=new WeakMap<THREE.Object3D,string>();
export function effect<T extends THREE.Object3D>(o:T,name:string) {
  if(!allowedEffects.has(name)) throw Error("Unknown effect "+name);
  issuedEffects.set(o,name);o.userData.gfxEffect=name; return o;
}
export function machine(g:THREE.Group,key:string,m:Machine,team:number,halo:THREE.Mesh) {
  dressMachine(g,m,team);
  // R2 is not in the packet. Keep the real packet rigs distinguishable from
  // certified layers. A part index is local to that type's buildRig traversal.
  let part=0;
  g.traverse(o=>{
    if (o===halo) effect(o,"hold");
    else if (o instanceof THREE.Mesh) o.userData.legacyPart={key,part:part++};
  });
}
export function audit(scene:THREE.Object3D,model:ModelState,machines:Record<string,Machine>) {
  const unmapped:string[]=[], site=model.elements.site;
  const decals=new Set(site?.kind==="site"?site.visualContext?.decals?.map(d=>d.id):[]);
  let legacyParts=0,meshes=0;
  scene.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return;
    meshes++;
    const d=o.userData;
    if (d.elementId && Object.hasOwn(model.elements,d.elementId)) return;
    if (o instanceof THREE.InstancedMesh && Array.isArray(d.owners) && d.owners.length===o.count &&
      d.owners.every((id:string)=>Object.hasOwn(model.elements,id))) return;
    if (Array.isArray(d.owners) && d.triangleOwner instanceof Uint32Array &&
      d.triangleOwner.length===o.geometry.index?.count/3 &&
      d.owners.every((id:string)=>Object.hasOwn(model.elements,id)) &&
      d.triangleOwner.every((i:number)=>i<d.owners.length)) return;
    if (decals.has(d.decalId) || (effects.has(d.gfxEffect)&&issuedEffects.get(o)===d.gfxEffect)) return;
    if (d.legacyPart && Object.hasOwn(machines,d.legacyPart.key) && Number.isInteger(d.legacyPart.part)) {
      legacyParts++; return;
    }
    unmapped.push(o.name||o.uuid);
  });
  return {meshes,legacyParts,unmapped};
}
// Dispose transient GPU buffers immediately. Registered materials belong to a
// shared cache and may still be in use by another scene or later view.
export function retire(scene:THREE.Scene,...objects:THREE.Object3D[]) {
  const materials=new Set<THREE.Material>();
  const textures=new Set<THREE.Texture>();
  for (const o of objects) {
    scene.remove(o);
    o.traverse(c=>{
      if(c instanceof THREE.Mesh || c instanceof THREE.Line || c instanceof THREE.Sprite) {
        if("geometry" in c && c.geometry instanceof THREE.BufferGeometry)c.geometry.dispose();
        for (const m of Array.isArray(c.material)?c.material:[c.material]) materials.add(m);
      }
    });
  }
  const liveMaterials=new Set<THREE.Material>(),liveTextures=new Set<THREE.Texture>();
  scene.traverse(o=>{
    if(!(o instanceof THREE.Mesh||o instanceof THREE.Line||o instanceof THREE.Sprite))return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]) {
      liveMaterials.add(m);
      for(const value of Object.values(m))if(value instanceof THREE.Texture)liveTextures.add(value);
      if(m instanceof THREE.ShaderMaterial)for(const uniform of Object.values(m.uniforms)) {
        const value=uniform.value;if(value instanceof THREE.Texture)liveTextures.add(value);
      }
    }
  });
  for(const m of materials)if(!sharedMaterials.has(m)&&!liveMaterials.has(m)) {
    for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);
    if(m instanceof THREE.ShaderMaterial)for(const uniform of Object.values(m.uniforms)) {
      const value=uniform.value;if(value instanceof THREE.Texture)textures.add(value);
    }
    m.dispose();sharedMaterials.delete(m);
  }
  for(const t of textures)if(!liveTextures.has(t))t.dispose();
}
const sharedMaterials=new Set<THREE.Material>();
export function registerSharedMaterials(...materials:THREE.Material[]) {
  for(const material of materials) sharedMaterials.add(material);
}
