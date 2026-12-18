import {decode, encode} from "./history";
import {importReplayArchive, type ReplayArchive} from "./replay-import";
import type {saveRecord} from "./record";
import {garage, walker} from "../garage";
import {chair} from "../chair";
import {roster} from "./bots";

export const MAX_BYTES = 24 * 1024 * 1024;
const MAX_DEPTH = 48, MAX_STRUCTURE = 2_500_000;
const DEFAULT_CREW_IDS = roster().map(crew => crew.id);
const DEFAULT_MACHINE_IDS = [...garage, walker, chair].map(machine => machine.type);
function fail(message: string): never { throw new Error(message); }

function utf8WithinLimit(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const pair = code >= 0xd800 && code <= 0xdbff && i + 1 < text.length && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff;
    bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : pair ? 4 : 3;
    if (pair) i++;
    if (bytes > MAX_BYTES) fail("Replay exceeds the file size limit.");
  }
  return bytes;
}

/** Read bounded binary input without trusting Blob.size as the stream limit. */
export async function readReplayBlob(blob: Blob): Promise<Uint8Array> {
  if (blob.size > MAX_BYTES) fail("Replay exceeds the file size limit.");
  const reader = blob.stream().getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) fail("Replay exceeds the file size limit.");
      chunks.push(value);
    }
    const output = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
    return output;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function boundText(text: string) {
  let depth = 0, structure = 0, inside = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inside) {
      if (ch === "\\") i++;
      else if (ch === '"') inside = false;
    } else if (ch === '"') inside = true;
    else if (ch === "{" || ch === "[") {
      if (++depth > MAX_DEPTH) fail("Replay structure is too deep.");
      structure++;
    } else if (ch === "}" || ch === "]") {
      if (--depth < 0) fail("Replay structure is malformed.");
    } else if (ch === ":" || ch === ",") structure++;
    if (structure > MAX_STRUCTURE) fail("Replay structure exceeds the item budget.");
  }
  if (depth !== 0 || inside) fail("Replay is incomplete or not valid JSON.");
}

function decodeArchive(text: string): unknown {
  return JSON.parse(text, (key: string, value: unknown) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const row = value as Record<string, unknown>;
      const markers = ["$rowMap", "$rowSet", "$rowNumber"].filter(marker => Object.prototype.hasOwnProperty.call(row, marker));
      if (markers.length) {
        if (markers.length !== 1 || Object.keys(row).length !== 1) fail("Replay contains an unsupported set encoding.");
        if (markers[0] === "$rowMap" && (!Array.isArray(row.$rowMap) || row.$rowMap.some(entry => !Array.isArray(entry) || entry.length !== 2)))
          fail("Replay contains an unsupported map encoding.");
        if (markers[0] === "$rowSet" && !Array.isArray(row.$rowSet)) fail("Replay contains an unsupported set encoding.");
        if (markers[0] === "$rowNumber" && !["-0", "NaN", "Infinity", "-Infinity"].includes(String(row.$rowNumber)))
          fail("Replay contains an unsupported number encoding.");
      }
    }
    return decode(key, value);
  });
}

function textFromReplay(input: Uint8Array | string): string {
  if (typeof input === "string") {
    if (input.length > MAX_BYTES) fail("Replay exceeds the file size limit.");
    utf8WithinLimit(input);
    return input;
  }
  if (!(input instanceof Uint8Array)) fail("Choose a JSON replay.");
  if (input.byteLength > MAX_BYTES) fail("Replay exceeds the file size limit.");
  try { return new TextDecoder("utf-8", {fatal: true}).decode(input); }
  catch { return fail("Replay is not valid UTF-8."); }
}

export function parseReplay(input: Uint8Array, crewIds?: readonly string[], machineIds?: readonly string[]): ReplayArchive;
export function parseReplay(input: string, crewIds?: readonly string[], machineIds?: readonly string[]): ReplayArchive;
export function parseReplay(input: Uint8Array | string, crewIds: readonly string[] = DEFAULT_CREW_IDS, machineIds: readonly string[] = DEFAULT_MACHINE_IDS): ReplayArchive {
  const text = textFromReplay(input);
  boundText(text);
  const value = decodeArchive(text);
  return importReplayArchive(value, crewIds, machineIds);
}

/** Serialize a live save only if this exact output passes the same bounded reader. */
export function serializeReplay(record: ReturnType<typeof saveRecord>): string {
  const text = JSON.stringify(record, encode);
  if (typeof text !== "string") fail("Replay could not be serialized.");
  if (text.length > MAX_BYTES) fail("Replay exceeds the file size limit.");
  const crewIds = record.roster.map(row => row.id);
  const machineIds = [...garage, walker, chair].map(machine => machine.type);
  parseReplay(text, crewIds, machineIds);
  return text;
}
