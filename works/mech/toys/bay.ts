import type { PathObstacle } from "../../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { fourFold } from "../../../../../moves-answer/packages/bim-lint/src/geometry/chain-templates";
import type { Command } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import type { Match } from "../../spine/contract";
import { bayDoor, doorSight, fourFoldDoor, posedDoorLeaves, type DoorRig, type FourFoldConfig } from "../door";
import { ToyRig, type ToyDriver } from "./rig";
import { transmittance } from "../../world";

const RAD = Math.PI / 180;
const EPS = 1e-10;

/** Two independent AS6 four-fold leaves, each proved by the source chain solver. */
export function fourLeafBay(config:FourFoldConfig) {
  const leaf=config.leafMm??1066.8,thick=config.thicknessMm??50,e=config.trackOffsetMm??40;
  if(!(e>=0&&e<leaf))throw new RangeError("Expected an outward offset track");
  const [x,y]=config.originMm,span=leaf+Math.sqrt(leaf*leaf-e*e);
  const setback=thick/2+5,halfOpening=span-thick/4;
  const left=fourFoldDoor({...config,id:config.id+"-left",originMm:[x-halfOpening,y+setback]});
  const right=fourFoldDoor({...config,id:config.id+"-right",originMm:[x+halfOpening,y-setback]});
  const rig=right.rig,template=fourFold({a:-leaf,b:-leaf,e:-e});
  const [ox,oy]=rig.spec.frame.originMm;
  const commands=right.commands.map((c):Command=>{
    if(c.type!=="place_part"||!c.partType)throw new Error("Expected a box leaf");
    return {...c,position:{x:2*ox-c.position.x,y:2*oy-c.position.y},
      partType:{...c.partType,geometry:[{kind:"box",center:[-leaf/2,0,(config.heightMm??4267.2)/2],
        size:[leaf,thick,config.heightMm??4267.2]}],
        symbol:[{kind:"rect",center:[-leaf/2,0],size:[leaf,thick]}]}};
  });
  for(const l of rig.leaves)l.local={min:{...l.local.min,x:-leaf},max:{...l.local.max,x:0}};
  const startAt:NonNullable<DoorRig["startAt"]>=angle=>{
    const q=angle*Math.PI/180,fx=-leaf*Math.cos(q),fy=-leaf*Math.sin(q);
    const slide=Math.sqrt(leaf*leaf-(e+fy)**2);
    return {jambLeaf:{x:0,y:0,deg:angle},farLeaf:{x:fx,y:fy,
      deg:Math.atan2(e+fy,slide)*180/Math.PI},carriage:{x:fx-slide,y:-e,deg:0}};
  };
  const start=template.start;
  rig.spec={...rig.spec,start,drawn:start,chain:template.chain};
  rig.pose=Object.fromEntries(Object.entries(start).map(([id,p])=>[id,
    {x:[p.x,p.x] as const,y:[p.y,p.y] as const,deg:[p.deg,p.deg] as const}]));
  return {commands:[...left.commands,...commands],rigs:[left.rig,{...rig,startAt}]};
}

/** Give the existing two-leaf bay mechanism its own independently scheduled ToyRig. */
export function bayToys(rigs: readonly DoorRig[]): ToyRig[] {
  return rigs.map(rig => {
    const mechanic = bayDoor({ rigs: [rig], prewarmSteps: true });
    let initialized = false;
    let dirty = true;
    rig.lastEnvelope = staticEnvelope(rig);

    const commandTarget = (m: Match) => {
      const jamb = rig.leaves.find(leaf => leaf.linkId === "jambLeaf");
      const target = jamb && m.mech.get(jamb.elementId)?.target;
      return typeof target === "number" && Number.isFinite(target) ? target : rig.target;
    };
    const atTarget = (a: number, b: number) => Math.abs(a - b) <= EPS;
    const driver: ToyDriver = {
      id: `bay-door:${rig.id}`,
      ready(m) {
        if (rig.problem) return !initialized || dirty;
        const target = commandTarget(m);
        return !initialized || dirty || !atTarget(target, rig.target) || !atTarget(target, rig.angle) ||
          !!rig.unresolved || (!!rig.stoppedBy && atTarget(target, rig.angle));
      },
      step(m, _ctx) {
        const logs = mechanic.preStep?.(m) ?? [];
        initialized = true;
        dirty = false;
        // The legacy mechanic keeps its last contact witness through an idle command.
        // A zero-delta scheduled pass is the point at which that stale hold can clear.
        if (atTarget(rig.target, rig.angle)) {
          rig.stoppedBy = undefined;
          rig.unresolved = undefined;
        }
        return logs;
      },
      obstaclesFor(_m, _crew) {
        return rig.lastEnvelope.length ? rig.lastEnvelope : staticEnvelope(rig);
      },
      sight(m, a, b) {
        return doorSight(m, rig, a, b);
      },
      onModelChange(m) {
        mechanic.onModelChange?.(m);
        dirty = true;
        rig.lastEnvelope = staticEnvelope(rig);
        seedMechanismState(m, rig);
      },
      hud(m, crew) {
        return mechanic.hud?.(m, crew) ?? [];
      },
    };
    return new ToyRig(driver);
  });
}

function seedMechanismState(m: Match, rig: DoorRig): void {
  const jamb = rig.leaves.find(leaf => leaf.linkId === "jambLeaf");
  const storedTarget = jamb && m.mech.get(jamb.elementId)?.target;
  const target = typeof storedTarget === "number" && Number.isFinite(storedTarget) ? storedTarget : rig.target;
  const targetPose = rig.startAt?.(target);
  for (const leaf of rig.leaves) {
    const old = m.mech.get(leaf.elementId);
    const angle = rig.pose[leaf.linkId]?.deg;
    const value = angle ? (angle[0] + angle[1]) / 2 : rig.angle;
    m.mech.set(leaf.elementId, {
      elementId: leaf.elementId,
      kind: "fold-door",
      value,
      target: old?.target ?? targetPose?.[leaf.linkId]?.deg ?? target,
    });
  }
}

/** Static accepted-pose bounds cover idle slots; an invalid edited model gets the full outer sweep. */
function staticEnvelope(rig: DoorRig): PathObstacle[] {
  if (rig.problem) return [unresolvedBound(rig)];
  const out: PathObstacle[] = [];
  for (const leaf of posedDoorLeaves(rig)) {
    const angle = leaf.pose.deg, c = Math.cos(angle * RAD), s = Math.sin(angle * RAD), x = leaf.local;
    const cx = leaf.pose.x + ((x.min.x + x.max.x) / 2) * c - ((x.min.y + x.max.y) / 2) * s;
    const cy = leaf.pose.y + ((x.min.x + x.max.x) / 2) * s + ((x.min.y + x.max.y) / 2) * c;
    const radius = leaf.pose.uncertaintyMm;
    out.push({ id: `door:${rig.id}:${leaf.elementId}:held`, kind: "box",
      x: [cx - (x.max.x - x.min.x) / 2 - radius, cx + (x.max.x - x.min.x) / 2 + radius],
      y: [cy - (x.max.y - x.min.y) / 2 - radius, cy + (x.max.y - x.min.y) / 2 + radius],
      z: [leaf.base.z + x.min.z, leaf.base.z + x.max.z], rotDeg: angle, grade: "outer" });
  }
  return out.length ? out : [unresolvedBound(rig)];
}

function unresolvedBound(rig: DoorRig): PathObstacle {
  return { id: `door:${rig.id}:unresolved-model-bound`, kind: "box",
    x: [rig.sweepBound.min.x, rig.sweepBound.max.x], y: [rig.sweepBound.min.y, rig.sweepBound.max.y],
    z: [rig.sweepBound.min.z, rig.sweepBound.max.z], grade: "outer" };
}
