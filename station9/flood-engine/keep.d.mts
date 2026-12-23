import type { Site } from './water.mjs';
type Plain = 'terrainId' | 'generation' | 'revision' | 'synthetic' | 'nx' | 'ny' | 'dx' | 'place' | 'tick' | 'ms' | 'step' | 'spareMs' | 'stepMs' | 'chezy' | 'filmUm' | 'soakUmS' | 'soakCapUm' | 'topUm' | 'rainUmS' | 'carried' | 'runon' | 'pumps' | 'outlets' | 'pipes' | 'edges' | 'carry' | 'total' | 'refusals';
/** A site as plain JSON, signed. */
export interface Moment extends Pick<Site, Plain>, Record<'kind' | 'z' | 'V' | 'M' | 'qx' | 'qy' | 'was', number[]> { schema: typeof SCHEMA; units: { ground: 'um'; water: 'uL'; flow: 'uL/s'; time: 'ms'; dx: 'm' }; seal: string }
export const SCHEMA: 'duet-civil/moment@2';
export function keep(s: Site): Moment;
/** Why this can't be opened, or null. */
export function whyNot(m: Moment | null | undefined): string | null;
/** Throws unless every part is still what was kept. */
export function open(m: Moment): Site;
export function twin(s: Site): Site;
export const nameOf: (s: Site) => string;
