import type { ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import { readBox } from "./solids";
import { moved } from "./parts";

/** Collapse a rigid convoy into one multi-solid instance for the model's one-part slide.
 * Coordinates come from the current model. Only relative positions are frozen. Retain all
 * external obstacles. Never invoke the hand-built carried/lift fixture readers here. */
export function rigidSlideScene(model: ModelState, anchor: string, ids: readonly string[]): ModelState {
  const group = new Set(ids);
  if (!group.has(anchor) || group.size !== ids.length || model.connections.some(c =>
      group.has(c.a.elementId) || group.has(c.b.elementId))) throw new Error("Invalid or connected slide assembly");
  const p = model.elements[anchor], t = p?.kind === "part" && model.elements[p.typeId];
  if (!p || p.kind !== "part" || !t || t.kind !== "part_type" || p.rotationDeg !== 0 ||
      Object.values(model.elements).some(e => e.kind === "part" && e.id !== anchor && e.typeId === t.id))
    throw new Error("Carrier needs a private unrotated anchor type");
  const floor = model.elements[p.levelId];
  if (floor?.kind !== "level") throw new Error("Missing carrier level");
  const geometry = ids.map(id => {
    const { centre: [x,y,z], size, yaw } = readBox(model, id);
    if (yaw !== 0) throw new Error("An angled member needs its own driver");
    return { kind: "box" as const, center: [x-p.position.x, y-p.position.y, z-p.offsetMm-floor.elevationMm] as [number,number,number],
      size: [...size] as [number,number,number] };
  });
  const elements = { ...model.elements };
  for (const id of ids) if (id !== anchor) delete elements[id];
  elements[t.id] = { ...t, definition: { ...t.definition, geometry } };
  return { ...model, elements };
}

/** Reconstitute the same rigid group as individual parts before the independent turn. */
export function shifted(model: ModelState, ids: readonly string[], dx: number): ModelState {
  let result = model;
  for (const id of ids) {
    const p = model.elements[id];
    if (p?.kind !== "part") throw new Error("Missing carrier part " + id);
    const level = model.elements[p.levelId];
    if (level?.kind !== "level") throw new Error("Missing carrier level");
    result = moved(result, id, [p.position.x + dx, p.position.y, level.elevationMm + p.offsetMm], p.rotationDeg);
  }
  return result;
}
