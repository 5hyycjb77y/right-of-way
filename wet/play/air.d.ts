// The two types water.ts took from DIG-08's roam/look/air, which didn't come with it. Read off water.ts and its caller.
import type { BufferGeometry, Material } from "three";
/** Remembers something so that it can be disposed of later, and hands it back. */
export type Keep = <T extends BufferGeometry | Material>(v: T) => T;
export interface Air { /** Gives a material the weather. water.ts asks for 0.06; what the number did in DIG-08 isn't known here, and the Works ignores it. */ patch<M extends Material>(m: M, amount: number): M; readonly uniforms: { readonly uTime: { value: number } } }
