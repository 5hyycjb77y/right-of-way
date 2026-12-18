import * as THREE from "three";
import { buildProceduralGlb, type ProceduralGlbMesh } from "../../../moves-answer/packages/bim-viewer-3d/src/visual-assets";
import { resolveParts, type MachineConfig, type MachinePart, type MachineSpec, type Surface } from "./spec";

/** Three and plain GLB are in metres, +x forward, +y up, -z left, like the shipped yard. */
export interface Livery {
  readonly paint?: THREE.ColorRepresentation;
  readonly trim?: THREE.ColorRepresentation;
  readonly beacon?: THREE.ColorRepresentation;
  readonly crewNumber?: number;
}
type Paint = { color: THREE.ColorRepresentation; metalness: number; roughness: number; emissive?: THREE.ColorRepresentation };
const DEFAULT: Record<Surface, Paint> = {
  "painted-steel":{ color:0xddaa28, metalness:.32, roughness:.47 },
  "hi-vis-trim":{ color:0xe5d041, metalness:.12, roughness:.39 },
  glass:{ color:0x142a34, metalness:.51, roughness:.17 },
  rubber:{ color:0x23282b, metalness:0, roughness:.88 },
  beacon:{ color:0xffb329, metalness:.06, roughness:.25, emissive:0xdd7019 },
};
const SEGMENTS = ["012345","12","01346","01236","1256","02356","023456","012","0123456","012356"];
function paintFor(part: MachinePart, spec: MachineSpec, livery: Livery): Paint {
  const p = DEFAULT[part.material];
  if (part.stencil) {
    const n = livery.crewNumber ?? 0;
    if (!Number.isInteger(n) || n<0 || n>99) throw new Error("Crew number must be an integer from 0–99");
    const digit = Number(String(n).padStart(2,"0")[part.stencil.digit]);
    const on = SEGMENTS[digit]!.includes(String(part.stencil.segment));
    return { color:on ? livery.trim ?? 0xe5d041 : DEFAULT.rubber.color, metalness:0, roughness:.77 };
  }
  if (part.material==="painted-steel") return {...p,color:livery.paint ?? spec.colour};
  if (part.material==="hi-vis-trim") return {...p,color:livery.trim ?? p.color};
  if (part.material==="beacon") return {...p,color:livery.beacon ?? p.color,emissive:livery.beacon ?? p.emissive};
  return p;
}
function primitive(part: MachinePart): { geometry: THREE.BufferGeometry; position: THREE.Vector3 } {
  const {x,y,z} = part.bounds, len=(r:readonly [number,number])=>(r[1]-r[0])/1000,
    mid=(r:readonly [number,number])=>(r[1]+r[0])/2000;
  const [dx,dy,dz] = [len(x),len(y),len(z)];
  let geometry: THREE.BufferGeometry;
  if (part.shape==="box") geometry = new THREE.BoxGeometry(dx,dz,dy);
  else {
    const side = part.axis==="y";
    geometry = new THREE.CylinderGeometry(1,1,side?dy:dz,16,1,false);
    geometry.scale(dx/2,1,(side?dz:dy)/2);
    if (side) geometry.rotateX(Math.PI/2);
  }
  return { geometry, position:new THREE.Vector3(mid(x),mid(z),-mid(y)) };
}
/** Every spec part gets one named mesh; tyres, trim and declared swept parts share transforms. */
export function toMesh(spec: MachineSpec, attachments: MachineConfig = {}, livery: Livery = {}): THREE.Group {
  const group = new THREE.Group();
  group.name=spec.name;
  for (const part of resolveParts(spec,attachments)) {
    const {geometry,position}=primitive(part);
    const material=new THREE.MeshStandardMaterial(paintFor(part,spec,livery));
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=part.id;
    mesh.position.copy(position);
    mesh.castShadow=true; mesh.receiveShadow=true;
    mesh.userData={partId:part.id,swept:part.swept,layer:part.layer};
    group.add(mesh);
  }
  return group;
}
/** Serializes the meshes from the same geometry/transform used by the scene. No texture or decoder dependency. */
export function toGlb(spec: MachineSpec, attachments: MachineConfig = {}, livery: Livery = {}): Uint8Array {
  const group=toMesh(spec,attachments,livery);
  try {
    const entries: ProceduralGlbMesh[]=group.children.map(object=>{
      const mesh=object as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
      const {geometry:g,position:p,material:m}=mesh, pos=g.getAttribute("position"), norm=g.getAttribute("normal");
      const positions=new Float32Array(pos.count*3), normals=new Float32Array(norm.count*3);
      for (let i=0;i<pos.count;i++) positions.set([pos.getX(i)+p.x,pos.getY(i)+p.y,pos.getZ(i)+p.z],i*3);
      for (let i=0;i<norm.count;i++) normals.set([norm.getX(i),norm.getY(i),norm.getZ(i)],i*3);
      const indices=g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({length:pos.count},(_,i)=>i);
      return { name:mesh.name, positions,normals,indices, material:{
        name:`${mesh.name} paint`,baseColorFactor:[m.color.r,m.color.g,m.color.b,1],metallicFactor:m.metalness,roughnessFactor:m.roughness,
      } };
    });
    return buildProceduralGlb(entries);
  } finally {
    for (const o of group.children) {
      const m=o as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
      m.geometry.dispose(); m.material.dispose();
    }
  }
}
