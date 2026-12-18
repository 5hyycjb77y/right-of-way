import { spatialOcclusionOf } from "../../../moves-answer/packages/bim-kernel/src/index";
import { Button, type CrewState, type Match, type Mechanic } from "../spine/contract";

type Point = { x: number; y: number; z: number };
export interface Beam { from: Point; to: Point }
/** Supply the beam that really fired, clipped to the machine, leaf or last clear point.
 * No aim or cooldown inference from Button.Laser. Tag eligibility is a separate game rule. */
export function glassOffice(resolvedBeam: (m: Match, crew: CrewState) => Beam | undefined): Mechanic {
  return {
    id: "#32 glass-office",
    onAction(m, c, button) {
      if (button !== Button.Laser) return {};
      const beam = resolvedBeam(m, c);
      if (!beam) return {};
      const { from: a, to: b } = beam;
      const t = spatialOcclusionOf(m.model).rayTransmittance(a.x, a.y, a.z, b.x, b.y, b.z);
      if (!(t > 0 && t < 1)) return {};
      return { calls: [{ basis: "certified", ref: "bim-kernel/src/spatial-occlusion.ts:839",
        text: "Through glass (" + Math.round(100 * t) + " %)", detail: { beam, transmittance: t } }] };
    }
  };
}
