import { LINES } from "../tooth/arm"; import { bucketOf } from "./pose"; import type { P3, Stance } from "./types";
/** The bucket's digging lines in the world: five tooth tips, the cutting edge and six across the shell. */
export const edgesOf = (s: Stance): { id: string; kind: "tooth" | "lip" | "shell"; a: P3; b: P3 }[] => { const b = bucketOf(s); return LINES.map(l => ({ id: l.id, kind: l.kind, a: b.put(l.p, l.z0), b: b.put(l.p, l.z1) })); };
