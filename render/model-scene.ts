import * as THREE from "three";
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { modelSolids, type Solid } from "../../../moves-answer/packages/bim-viewer-3d/src/native-geometry";
import { to } from "../../../moves-answer/packages/bim-units/src/index";
import { readGradingSurfaces } from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";

export interface ModelScene {
  readonly group: THREE.Group;
  readonly partIds: ReadonlySet<string>;
  readonly bayLeafMeshes: ReadonlyMap<string, readonly THREE.Mesh[]>;
  readonly gradingIds: ReadonlySet<string>;
  readonly towerMaterials: ReadonlyMap<string, readonly THREE.MeshStandardMaterial[]>;
  readonly instancedParts: number;
  readonly individualParts: number;
}

function materialStyle(id: string, category: string | undefined, tower = false) {
  let color = 0xaeb3b4;
  if (id.startsWith("north-rail-upper-")) color = 0xd7a13d;
  else if (id.startsWith("north-rail-")) color = 0x536775;
  else if (id.startsWith("d9-arm-")) color = 0xd18b27;
  else if (id.startsWith("d9-")) color = 0xf08a35;
  else if (id === "d10-bridge-leaf") color = 0x436a7e;
  else if (id.startsWith("d10-scissor-")) color = id.includes("gate") ? 0xf1b343 : 0x2a947f;
  else if (id.startsWith("d18-")) color = id.includes("container") ? 0xcf5531 : id.includes("truck") ? 0x2d8086 : 0xeeb246;
  else if (id.startsWith("d15-") || id.startsWith("d17-")) color = 0xf58d37;
  else if (id.startsWith("forge-") || id.startsWith("d16-")) color = id.includes("ladle") ? 0xd46a39 : 0x596974;
  else if (id.startsWith("shed-guard-")) color = 0x566873;
  else if (id.startsWith("shed-crew-lockers")) color = 0x4b7885;
  else if (id.startsWith("shed-crew-bench")) color = 0x8b6948;
  else if (id.startsWith("shed-")) color = 0x887d6e;
  else if (id.startsWith("rack-")) color = 0xd7a13d;
  else if (id === "wl-w" || id === "wl-e") color = 0xffd489;
  else if (category === "mechanical_equipment") color = 0x687a83;
  else if (category === "railing" || category === "structure") color = 0x687982;
  const emissive = tower ? color : 0x000000;
  return {
    color,
    emissive,
    emissiveIntensity: tower ? 0.8 : 0,
    metalness: category === "mechanical_equipment" || category === "railing" ? 0.42 : 0.12,
    roughness: 0.62,
  };
}

function materialFor(id: string, category: string | undefined, tower = false): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial(materialStyle(id, category, tower));
}

function solidGeometry(solid: Solid): THREE.BufferGeometry {
  if (solid.mesh) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(solid.mesh.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(solid.mesh.indices, 1));
    geometry.computeVertexNormals();
    return geometry;
  }
  if (solid.shape === "cylinder") {
    const geometry = new THREE.CylinderGeometry(solid.size[1] / 2, solid.size[1] / 2, solid.size[0], 16);
    if (!solid.vertical) geometry.rotateZ(Math.PI / 2);
    return geometry;
  }
  return new THREE.BoxGeometry(...solid.size);
}

/**
 * A renderer-only projection of the saved model. Native part solids and the
 * D9 stored TIN are read into scene objects; no model records are edited.
 */
export function buildModelScene(model: ModelState): ModelScene {
  const group = new THREE.Group();
  group.name = "saved-model-extras";
  const bayLeafMeshes=new Map<string,THREE.Mesh[]>();
  const partIds = new Set<string>();
  const gradingIds = new Set<string>();
  const towerMaterials = new Map<string, THREE.MeshStandardMaterial[]>();
  const materialCache = new Map<string, THREE.MeshStandardMaterial>();
  const boxes = new Map<string, { material: THREE.MeshStandardMaterial; owners: string[]; matrices: THREE.Matrix4[] }>();
  let instancedParts = 0, individualParts = 0;
  const directIds = new Set([
    // Moving Works mechanisms are repositioned by the game-side view.
    "d10-bridge-leaf", "d10-scissor-platform", "d10-scissor-gate-mezz", "d10-scissor-gate-yard",
    "wl-w", "wl-e",
  ]);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const scratchPosition = new THREE.Vector3(), scratchScale = new THREE.Vector3(), scratchQuaternion = new THREE.Quaternion();
  const scratchMatrix = new THREE.Matrix4();

  for (const solid of modelSolids(model)) {
    if (model.elements[solid.elementId]?.kind !== "part") continue;
    const id = solid.elementId;
    const type = model.elements[(model.elements[id] as { typeId?: string }).typeId ?? ""];
    const category = type?.kind === "part_type" ? type.definition.category : undefined;
    const tower = id === "wl-w" || id === "wl-e";
    const style = materialStyle(id, category, tower);
    const key = tower ? id : JSON.stringify(style);
    let material = materialCache.get(key);
    if (!material) {
      material = new THREE.MeshStandardMaterial(style);
      materialCache.set(key, material);
    }
    const authoredLeaf=id.startsWith("bay-")&&id.endsWith("-leaf");
    const liveId = authoredLeaf || directIds.has(id) || /^(?:d10|d11|d13|d14|d15|d16|d17|d18|forge|works-mixer)-/.test(id) || /(?:crossing-arm|bay-leaf|door-leaf|works-as6-freestanding-bay-.*-leaf)/i.test(id);
    const canInstance = !liveId && solid.shape !== "cylinder" && !solid.mesh && !solid.pitch;
    if (canInstance) {
      // The Works has hundreds of authored box parts with different sizes.
      // A unit box plus instance transforms keeps their full dimensions while
      // collapsing identical finishes to a handful of draw calls.
      const key = `${material.color.getHexString()}:${material.metalness}:${material.roughness}:${material.emissive.getHexString()}:${material.emissiveIntensity}`;
      let batch = boxes.get(key);
      if (!batch) { batch = { material, owners: [], matrices: [] }; boxes.set(key, batch); }
      scratchPosition.set(...solid.center);
      scratchScale.set(...solid.size);
      scratchQuaternion.setFromEuler(new THREE.Euler(0, solid.yaw, 0));
      batch.owners.push(id);
      batch.matrices.push(scratchMatrix.compose(scratchPosition, scratchQuaternion, scratchScale).clone());
      instancedParts++;
    } else {
      const mesh = new THREE.Mesh(solidGeometry(solid), material);
      // D15's authored turn has two rigid pieces on one native part.
      const movedId=id==="d15-hook-load"?(solid.center[1]>4?"d15-hook":"d15-load"):id;
      mesh.name = `model:${movedId}`;
      mesh.position.set(...solid.center);
      mesh.rotation.y = solid.yaw;
      if (solid.pitch) mesh.rotation.z = solid.pitch;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.elementId = id;
      mesh.userData.modelBacked = true;
      group.add(mesh);
      if(authoredLeaf){
        const leaves=bayLeafMeshes.get(id)??[];
        leaves.push(mesh);
        bayLeafMeshes.set(id,leaves);
      }
      individualParts++;
    }
    partIds.add(id);
    if (tower) {
      const entries = towerMaterials.get(id) ?? [];
      if (!entries.includes(material)) entries.push(material);
      towerMaterials.set(id, entries);
    }
  }

  for (const [key, batch] of boxes) {
    const mesh = new THREE.InstancedMesh(unitBox, batch.material, batch.matrices.length);
    mesh.name = `model-instances:${key}`;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.modelBacked = true;
    mesh.userData.owners = batch.owners;
    for (let i = 0; i < batch.matrices.length; i++) mesh.setMatrixAt(i, batch.matrices[i]!);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }

  for (const grade of readGradingSurfaces(model.elements).surfaces) {
    const ramp = /ramp|haul/i.test(grade.id+" "+grade.name);
    if (!ramp && grade.id!=="d9-yard-grade") continue;
    const positions = new Float32Array(grade.points.length * 3);
    grade.points.forEach((point, i) => {
      positions.set([to(point.easting, "mm") / 1000, to(point.elevation, "mm") / 1000, -to(point.northing, "mm") / 1000], i * 3);
    });
    const indices = new Uint32Array(grade.faces.length * 3);
    grade.faces.forEach((face, i) => indices.set([face.a, face.b, face.c], i * 3));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();
    const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: ramp ? 0x69777b : 0x806747,
      roughness: 0.96,
      metalness: 0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }));
    ground.name = `model:${grade.id}`;
    ground.userData.elementId = grade.id;
    ground.userData.modelBacked = true;
    ground.receiveShadow = true;
    group.add(ground);
    gradingIds.add(grade.id);
  }

  return { group, partIds, bayLeafMeshes, gradingIds, towerMaterials, instancedParts, individualParts };
}

// RT3. Keep the saved body for fallback, including when a live pose expires.
export function syncBayLeafProjection(scene:ModelScene,posed:ReadonlySet<string>,moving:ReadonlyMap<string,THREE.Object3D>){
  for(const [id,meshes] of scene.bayLeafMeshes)
    for(const mesh of meshes)mesh.visible=!(posed.has(id)&&moving.has(id));
  for(const [id,mesh] of moving)mesh.visible=posed.has(id);
}
export function setTowerPower(scene: ModelScene, id: string, powered: boolean): void {
  for (const material of scene.towerMaterials.get(id) ?? []) {
    material.emissiveIntensity = powered ? 1.25 : 0;
  }
}
