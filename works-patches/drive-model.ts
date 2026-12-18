import { aabbOfPoints } from "../../../moves-answer/packages/bim-lint/src/geometry/convex";
import { chainMoveScene } from "../../../moves-answer/packages/bim-lint/src/moves";
import { turnedBox } from "../../../moves-answer/packages/bim-lint/src/move-vehicle";
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

/** These are support surfaces. They remain in the native model and renderer;
 * a vehicle stands on them, so feeding their slab volumes to collision would
 * put the avatar inside its own floor. */
export const WORKS_ROUTE_SUPPORT_IDS = new Set([
  "forge-ramp-mid-landing",
  "forge-ramp-top-landing",
  "forge-gallery-walkway",
  "pulpit-floor",
]);

export interface WorksObstacleSnapshot {
  readonly obstacles: readonly PathObstacle[];
  readonly elementCount: number;
  readonly nativeBodyCount: number;
  readonly excludedGround: readonly { id: string; kind: string; reason: string }[];
  readonly excludedRouteSupport: readonly { id: string; kind: string; reason: string }[];
  readonly nonSolidReferences: readonly { id: string; kind: string; reason: string }[];
}

/** Adapt the read-only W2B native body reader for the game. All solid Works
 * bodies are kept. Only identified terrain/yard support and the named Forge
 * route floors are outside the obstacle set. Unknown solids fail closed. */
export function worksObstacleSnapshot(model: ModelState): WorksObstacleSnapshot {
  const { obstacleBodies } = chainMoveScene(model, { partId: "" }, [], []);
  const obstacles: PathObstacle[] = [];
  const levelsAtZero = new Set(Object.values(model.elements)
    .filter((element) => element.kind === "level" && element.elevationMm === 0)
    .map((element) => element.id));
  const excludedGround: { id: string; kind: string; reason: string }[] = [];
  const excludedRouteSupport: { id: string; kind: string; reason: string }[] = [];
  const nonSolidReferences: { id: string; kind: string; reason: string }[] = [];

  for (const [id, body] of obstacleBodies) {
    const element = model.elements[id];
    const kind = element ? String(element.kind) : "unresolved";
    if (kind === "civil.grading_surface") {
      excludedGround.push({ id, kind, reason: "identified terrain support; its surface is not an obstacle body" });
      continue;
    }
    if (element?.kind === "slab" && element.placement && levelsAtZero.has(element.placement.levelId) &&
        body.pieces.length > 0 && body.pieces.every((piece) => piece.points.every((point) => point.z <= 0))) {
      excludedGround.push({ id, kind, reason: "level-zero pavement or ground slab; support is outside the obstacle-only vehicle check" });
      continue;
    }
    if (element?.kind === "slab" && WORKS_ROUTE_SUPPORT_IDS.has(id)) {
      excludedRouteSupport.push({ id, kind, reason: "named Forge access floor; retained in model as walker/chair support" });
      continue;
    }
    if (body.grade === "reference") {
      nonSolidReferences.push({ id, kind, reason: body.reason });
      continue;
    }
    if (body.grade === "unknown" || body.pieces.length === 0) {
      throw new Error(`Cannot build Works driving obstacles for ${id}: body is ${body.grade} (${body.reason})`);
    }

    for (const [index, piece] of body.pieces.entries()) {
      const { min, max } = aabbOfPoints(piece.points);
      const corners = new Set(piece.points.map((point) => `${point.x}|${point.y}|${point.z}`));
      const axisBox = piece.points.length === 8 && corners.size === 8 && piece.points.every((point) =>
        (point.x === min.x || point.x === max.x) && (point.y === min.y || point.y === max.y) &&
        (point.z === min.z || point.z === max.z));
      const rotated = !axisBox && body.grade === "exact" ? turnedBox(piece.points) : null;
      const obstacleId = body.pieces.length === 1 ? id : `${id}#${index}`;
      if (axisBox) {
        obstacles.push({ id: obstacleId, kind: "box", x: [min.x, max.x], y: [min.y, max.y], z: [min.z, max.z],
          grade: body.grade === "exact" ? "exact" : "outer" });
      } else if (rotated) {
        obstacles.push({ id: obstacleId, kind: "box", ...rotated, grade: "exact" });
      } else {
        // An AABB encloses the whole source solid. It can reject a path but
        // never promotes an unproved shape to exact geometry.
        obstacles.push({ id: obstacleId, kind: "box", x: [min.x, max.x], y: [min.y, max.y], z: [min.z, max.z], grade: "outer" });
      }
    }
  }
  return {
    obstacles,
    elementCount: Object.keys(model.elements).length,
    nativeBodyCount: obstacleBodies.length,
    excludedGround,
    excludedRouteSupport,
    nonSolidReferences,
  };
}
