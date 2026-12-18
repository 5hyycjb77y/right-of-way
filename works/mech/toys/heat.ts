import { checkSweptPath, type PathObstacle, type PathSegment } from "../../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { TICK_HZ, type CrewState, type LogEntry } from "../../spine/contract";
import { posedVehicle } from "../bodies";

export const HEAT_RULE = {
  basis: "game-rule", seconds: 2,
  zone: { id: "hot-work", kind: "box", x: [21800,26200], y: [800,5200], z: [0,6000] } as const satisfies PathObstacle,
} as const;

/** Event gate for an otherwise accepted drive command. A refused drive stays at its start.
 * Use a separate clock so a heat event cannot tag a player, drop the beacon or award points.
 * The zone is ONLY passed to this test. No liquid or heat enters the rigid world or sight index. */
export class HeatGate {
  private readonly release = new Map<string, number>();
  private readonly latched = new Set<string>();
  held(tick: number, crew: CrewState) { return tick < (this.release.get(crew.id) ?? 0); }
  check(tick: number, pouring: boolean, c: CrewState, drive: readonly PathSegment[]): { allow: boolean; event?: LogEntry } {
    if (this.held(tick, c)) return { allow: false };
    if (!pouring) { this.latched.delete(c.id); return { allow: true }; }
    const query = (segments: readonly PathSegment[]) => checkSweptPath({ vehicle: posedVehicle(c),
      start: { x: c.pose.x, y: c.pose.y, headingDeg: c.pose.h }, segments, obstacles: [HEAT_RULE.zone] });
    if (this.latched.has(c.id)) {
      // A player already inside when the pour started can back out after one hold.
      if (query([{ kind: "straight", length: 0 }]).state === "blocked") return { allow: true };
      this.latched.delete(c.id);
    }
    const answer = query(drive);
    if (answer.state === "clear") return { allow: true };
    if (answer.state !== "blocked") return { allow: false, event: { tick, crew: c.id,
      call: { basis: "game-rule", text: "Heat zone entry unresolved", detail: answer.halt } } };
    this.latched.add(c.id);
    this.release.set(c.id, tick + TICK_HZ * HEAT_RULE.seconds);
    return { allow: false, event: { tick, crew: c.id, call: { basis: "game-rule", text: "Too hot, back off · 2 s",
      detail: { zone: HEAT_RULE.zone.id, until: this.release.get(c.id) } } } };
  }
}
