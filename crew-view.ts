import * as THREE from "three";
import { CrewAvatar, type ActionName, type CrewKit } from "./avatar/runtime";
import { normalizeSpec, specHash, type AvatarSpec } from "./avatar/spec";
import { MACHINE_SPECS, type MachineSpec } from "./machines/spec";
import { effect } from "./render/provenance";
import type { CrewState } from "./spine/contract";

type CrewRender = { avatar: CrewAvatar; machineDriven: boolean; pendingDt: number; skipCount: number };
const up = new THREE.Vector3();
const cameraPoint = new THREE.Vector3();
const CAB_CULL_DIST_SQ = 40 * 40;
const FAR_THROTTLE_DIST_SQ = 28 * 28;


function cabOf(machine: MachineSpec) {
  return machine.parts.find(p => p.id === "cab" || p.id === "offset cab");
}

function showDriverThroughCab(group: THREE.Group) {
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material;
    if (!(m instanceof THREE.MeshStandardMaterial)) return;
    if (o.name === "cab" || o.name === "offset cab") {
      m.transparent = true;
      m.opacity = .32;
      m.depthWrite = false;
      m.needsUpdate = true;
    } else if (o.name === "windscreen" || o.name === "left side glass" || o.name === "right side glass") {
      m.transparent = true;
      m.opacity = .16;
      m.depthWrite = false;
      m.needsUpdate = true;
    }
  });
}

function actionFor(state: CrewState, entry: CrewRender): ActionName {
  if (entry.machineDriven) return "drive";
  if (entry.avatar.spec.mobility.mode === "manual-wheelchair") {
    if (Math.abs(state.v) < .05 && Math.abs(state.steer) < .03) return "sit";
    return Math.abs(state.steer) > .08 ? "chair_turn" : "chair_push";
  }
  return Math.abs(state.v) > .05 ? "walk" : "idle";
}

/** Owns the skinned, animated people; host groups retain the game's existing placement and machine meshes. */
export class CrewView {
  private readonly crews = new Map<string, CrewRender>();
  private readonly byId = new Map<string, CrewState>();


  constructor(private readonly kit: CrewKit) {}

  detach(id: string) {
    const old = this.crews.get(id);
    if (old) old.avatar.root.removeFromParent();
  }

  attach(host: THREE.Group, state: CrewState, spec: AvatarSpec, machine?: MachineSpec): CrewAvatar {
    const old = this.crews.get(state.id);
    const nextHash = specHash(normalizeSpec(spec));
    let avatar: CrewAvatar;
    if (old && old.avatar.hash === nextHash) {
      avatar = old.avatar;
      avatar.root.removeFromParent();
      avatar.root.position.set(0, 0, 0);
      avatar.root.visible = true;
    } else {
      if (old) { old.avatar.root.removeFromParent(); old.avatar.dispose(); }
      avatar = new CrewAvatar(this.kit, spec);
      avatar.root.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        effect(o, "crew-avatar");
      });
    }
    const machineDriven = !!machine;
    if (machine) {
      const cab = cabOf(machine);
      if (cab) {
        const b = cab.bounds;
        avatar.root.position.set((b.x[0] + b.x[1]) / 2000 - .42,
          b.z[1] / 1000 - 1.3 * avatar.scale,
          -(b.y[0] + b.y[1]) / 2000);
      } else avatar.root.position.set(machine.cab / 1000 - .42, .55, 0);
      // Machine geometry faces +x; the avatar rig and its wheelchair face +z.
      avatar.root.rotation.y = Math.PI / 2;
      showDriverThroughCab(host);
    } else {
      // Yard heading zero is +x. Preserve the same orientation for pedestrians and chair users.
      avatar.root.rotation.y = Math.PI / 2;
    }
    host.add(avatar.root);
    this.crews.set(state.id, { avatar, machineDriven, pendingDt: 0, skipCount: 0 });
    return avatar;
  }

  update(states: readonly CrewState[], dt: number, cameras: readonly THREE.Camera[]) {
    this.byId.clear();
    for (let i = 0; i < states.length; i++) this.byId.set(states[i]!.id, states[i]!);
    for (const [id, entry] of this.crews) {
      const state = this.byId.get(id);
      if (!state) continue;
      const host = entry.avatar.root.parent;
      if (host && !host.visible) continue;
      const position = entry.avatar.root.getWorldPosition(up);
      let camera: THREE.Camera | undefined, nearest = Infinity;
      for (let c = 0; c < cameras.length; c++) {
        const candidate = cameras[c]!;
        const distance = candidate.getWorldPosition(cameraPoint).distanceToSquared(position);
        if (distance < nearest) { nearest = distance; camera = candidate; }
      }
      // Drivers seated inside distant cabs (> 40 m) are invisible behind tinted cab panels;
      // hiding them avoids redundant SkinnedMesh boneTexture uploads and shadow draws.
      if (entry.machineDriven && cameras.length > 0 && nearest > CAB_CULL_DIST_SQ) {
        entry.avatar.root.visible = false;
        entry.pendingDt += dt;
        continue;
      }
      entry.avatar.root.visible = true;
      const next = actionFor(state, entry);
      const changed = entry.avatar.actionName !== next;
      if (changed) entry.avatar.setAction(next);
      entry.pendingDt += dt;
      if (!changed && nearest > FAR_THROTTLE_DIST_SQ && ++entry.skipCount < 4) continue;
      entry.skipCount = 0;
      const stepDt = entry.pendingDt;
      entry.pendingDt = 0;
      entry.avatar.update(stepDt, camera);
    }
  }

  dispose() {
    for (const { avatar } of this.crews.values()) {
      avatar.root.parent?.remove(avatar.root);
      avatar.dispose();
    }
    this.crews.clear();
  }

  get size() { return this.crews.size; }
}

export function machineForCrew(state: CrewState): MachineSpec | undefined {
  return MACHINE_SPECS[state.def.type];
}
