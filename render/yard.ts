import * as THREE from "three";
import { levelOf,hostVoidsOf, executeCommand, withUpgradePolicy, type Command, type ModelState, type Wall } from "../../../moves-answer/packages/bim-kernel/src/index";
import { modelSolids, type Solid } from "../../../moves-answer/packages/bim-viewer-3d/src/native-geometry";
import { batchMeshSolids } from "../../../moves-answer/packages/bim-viewer-3d/src/mesh-batches";
import type { YardMaterials } from "./materials";

export const APRON = "gfx-apron";
function geometry(s:Solid, wall:Wall | undefined) {
  // modelSolids returns local geometry in scene metres. Project UVs in wall
  // station / height, so each container course is 2.59 m, even at a corner.
  let g:THREE.BufferGeometry;
  if (s.mesh) {
    g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.BufferAttribute(s.mesh.positions,3));
    g.setIndex(new THREE.BufferAttribute(s.mesh.indices,1));
    g.computeVertexNormals();
  } else g=new THREE.BoxGeometry(...s.size);
  const p=g.getAttribute("position"),uv=new Float32Array(p.count*2);
  const axis=wall ? Math.atan2(wall.end.y-wall.start.y,wall.end.x-wall.start.x)-s.yaw : 0;
  const fence=wall?.id.startsWith("fence-");
  const tile=fence ? .35 : s.elementId.startsWith("stack-") ? 12.2 : 2.4;
  for(let i=0;i<p.count;i++) {
    const u=p.getX(i)*Math.cos(axis)-p.getZ(i)*Math.sin(axis);
    uv[2*i]=u/tile+.5;
    uv[2*i+1]=wall?(p.getY(i)+s.center[1])/(fence ? .35 : 2.59):p.getZ(i)/tile;
  }
  g.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  return g;
}

// Use the same wall solid as the kernel for the entire lifetime of the foam.
// Only opacity changes during washout. The outline keeps its true size.
export function foamWall(model:ModelState,id:string,texture:THREE.Texture,team:number,debug:boolean) {
  const wall=model.elements[id];
  const solid=modelSolids(model).find(s=>s.elementId===id && s.group==="wall");
  if (wall?.kind!=="wall" || !solid) throw Error("No live foam wall "+id);
  const group=new THREE.Group(),g=geometry(solid,wall);
  const mat=new THREE.MeshStandardMaterial({map:texture,roughness:1,transparent:true});
  const body=new THREE.Mesh(g,mat);
  body.userData.elementId=id;
  body.castShadow=body.receiveShadow=true;
  group.position.set(...solid.center); group.rotation.y=solid.yaw;
  const edges=new THREE.LineSegments(new THREE.EdgesGeometry(g),new THREE.LineBasicMaterial({color:team}));
  edges.name="edges";edges.visible=debug;
  group.add(body,edges);
  return group;
}

export function buildYardMeshes(model:ModelState,m:YardMaterials) {
  const root=new THREE.Group(); root.name="model-yard";
  const stacks=new Map<string,THREE.MeshStandardMaterial>();
  const finishes=[0xb54728,0x367687,0x446490,0xb78136,0x687a60,0xa83d34,0x638087,0xcc6434];
  function add(g:THREE.BufferGeometry,material:THREE.Material,id:string) {
    const mesh=new THREE.Mesh(g,material);
    mesh.name="model:"+id; mesh.userData.elementId=id;
    mesh.castShadow=material!==m.glass && material!==m.asphalt;
    mesh.receiveShadow=true; root.add(mesh); return mesh;
  }
  const solids=modelSolids(model);
  const furnished=new Set(solids.filter(s=>s.group==="glazing").map(s=>s.elementId));
  const groups=new Map<string,{s:Solid,g:THREE.BufferGeometry,mat:THREE.MeshStandardMaterial}[]>();
  for (const s of solids) {
    const el=model.elements[s.elementId];
    if (!el || (el.kind!=="wall" && el.kind!=="slab" && s.group!=="glazing")) continue;
    const wall=el.kind==="wall"?el:undefined;
    let mat=s.group==="glazing"?m.glass:el.id===APRON?m.asphalt:m.concrete;
    if (wall?.id.startsWith("fence-")) mat=m.fence;
    if (el.id.startsWith("stack-")) {
      const id=el.id.replace(/-(?:[nsew]|lid)$/,"");
      if (!stacks.has(id)) {
        const paint=m.steel.clone();
        paint.color.setHex(finishes[stacks.size%finishes.length]!);
        stacks.set(id,paint);
      }
      mat=stacks.get(id)!;
    }
    const g=geometry(s,wall);
    if (wall && s.mesh && !s.yaw && !s.pitch && !s.vertical) {
      const key=mat===m.fence?"fence":mat===m.concrete?"office":"steel";
      const list=groups.get(key)??[];
      list.push({s,g,mat}); groups.set(key,list);
      continue;
    }
    const mesh=add(g,mat,el.id);
    mesh.position.set(...s.center); mesh.rotation.y=s.yaw;
  }
  // Batch opaque walls by finish, retaining Mutiny's per-triangle source map.
  // Preserve each wall's original UVs and per-stack tint in vertex order.
  for(const [key,parts] of groups) {
    const {batches,rest}=batchMeshSolids(parts.map(p=>p.s),()=>key);
    if (rest.length || batches.length!==1) {
      // Geometry disagreement must not make the yard disappear. Keep the
      // original checked solids and expose the fallback count for diagnostics.
      root.userData.unbatched=(root.userData.unbatched??0)+parts.length;
      for(const part of parts) {
        const mesh=add(part.g,part.mat,part.s.elementId);
        mesh.position.set(...part.s.center);mesh.rotation.y=part.s.yaw;
      }
      continue;
    }
    const b=batches[0]!, g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.BufferAttribute(b.positions,3));
    g.setIndex(new THREE.BufferAttribute(b.indices,1));
    const uv=new Float32Array(b.positions.length/3*2), colors=new Float32Array(b.positions.length);
    let j=0;
    for(const part of parts) {
      const src=part.g.getAttribute("uv");
      uv.set(src.array,j*2);
      for(let i=0;i<src.count;i++) part.mat.color.toArray(colors,(j+i)*3);
      j+=src.count;
      part.g.dispose();
    }
    g.setAttribute("uv",new THREE.BufferAttribute(uv,2));
    g.setAttribute("color",new THREE.BufferAttribute(colors,3)); g.computeVertexNormals();
    const mat=parts[0]!.mat.clone();mat.color.setHex(0xffffff);mat.vertexColors=true;
    const mesh=add(g,mat,b.owners[0]!);
    mesh.name="batch:"+key;
    mesh.userData={owners:b.owners,triangleOwner:b.triangleOwner};
  }
  // The packet has no registered window class body. Use its actual cut profile
  // once, in the same coordinate frame as the viewer's host wall.
  for (const wall of Object.values(model.elements)) if (wall.kind==="wall") {
    for (const v of hostVoidsOf(model.elements,wall.id)) {
      const op=model.elements[v.elementId];
      if (op?.kind!=="opening" || op.openingType!=="window" || furnished.has(op.id)) continue;
      const shape=new THREE.Shape(v.profile.map(p=>new THREE.Vector2(p.x/1000,p.y/1000)));
      const pane=add(new THREE.ShapeGeometry(shape),m.glass,op.id);
      pane.position.set(wall.start.x/1000,(levelOf(model.elements,wall)?.elevationMm??0)/1000,-wall.start.y/1000);
      pane.rotation.y=Math.atan2(wall.end.y-wall.start.y,wall.end.x-wall.start.x);
    }
  }
  return root;
}
