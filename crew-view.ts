import * as THREE from "three";
import { CrewAvatar, type ActionName, type CrewKit } from "./avatar/runtime";
import type { AvatarSpec } from "./avatar/spec";
import { MACHINE_SPECS, type MachineSpec } from "./machines/spec";
import { effect } from "./render/provenance";
import type { CrewState } from "./spine/contract";

type CrewRender = { avatar: CrewAvatar; machineDriven: boolean };
const up = new THREE.Vector3();
const cameraPoint = new THREE.Vector3();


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


  constructor(private readonly kit: CrewKit) {}

  attach(host: THREE.Group, state: CrewState, spec: AvatarSpec, machine?: MachineSpec): CrewAvatar {
    const old=this.crews.get(state.id);
    if(old){old.avatar.root.removeFromParent();old.avatar.dispose()}
    const avatar = new CrewAvatar(this.kit, spec), machineDriven = !!machine;
    avatar.root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      effect(o, "crew-avatar");

    });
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
    this.crews.set(state.id, { avatar, machineDriven });
    return avatar;
  }

  update(states: readonly CrewState[], dt: number, cameras: readonly THREE.Camera[]) {

    const byId = new Map(states.map(c => [c.id, c]));
    for (const [id, entry] of this.crews) {
      const state = byId.get(id);
      if (!state) continue;
      const next = actionFor(state, entry);
      if (entry.avatar.actionName !== next) entry.avatar.setAction(next);
      const position = entry.avatar.root.getWorldPosition(up);
      let camera: THREE.Camera | undefined, nearest = Infinity;
      for (const candidate of cameras) {
        const distance = candidate.getWorldPosition(cameraPoint).distanceToSquared(position);
        if (distance < nearest) { nearest = distance; camera = candidate; }
      }
      entry.avatar.update(dt, camera);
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
