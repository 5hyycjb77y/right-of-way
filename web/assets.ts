// Runtime asset resolver and loading progress bar for the hosted web build.
// In the offline single-file build, no #row-assets manifest tag is injected and
// every helper cleanly falls back to offline behavior.

let cachedManifest: Record<string, string> | null | undefined;

function manifest(): Record<string, string> | null {
  if (cachedManifest !== undefined) return cachedManifest;
  if (typeof document === "undefined") { cachedManifest = null; return null; }
  const tag = document.getElementById("row-assets");
  if (!tag?.textContent) { cachedManifest = null; return null; }
  try { cachedManifest = JSON.parse(tag.textContent) as Record<string, string>; }
  catch { cachedManifest = null; }
  return cachedManifest;
}

export function isWebBuild(): boolean {
  return manifest() !== null;
}

export function assetUrl(key: string): string | undefined {
  return manifest()?.[key];
}

/** A downloaded file's bytes. The web build sends models deflated (.z.glb), and they open here as they arrive. */
export async function fileBytes(url: string, response: Response): Promise<Uint8Array> {
  const open = url.endsWith(".z.glb") ? new Response(response.body!.pipeThrough(new DecompressionStream("deflate"))) : response;
  return new Uint8Array(await open.arrayBuffer());
}

const byteCache: Map<string, Promise<Uint8Array>> =
  ((globalThis as { __rowByteCache?: Map<string, Promise<Uint8Array>> }).__rowByteCache ??= new Map());

export function fetchAssetBytes(key: string, opts?: { priority?: "high" | "low" }): Promise<Uint8Array> {
  const existing = byteCache.get(key);
  if (existing) return existing;
  const url = assetUrl(key);
  if (!url) return Promise.reject(new Error(`Missing web asset: ${key}`));
  const init: RequestInit & { priority?: string } = opts?.priority ? { priority: opts.priority } : {};
  const task = fetch(url, init).then(async response => {
    if (!response.ok) throw new Error(`Failed to fetch ${key} (${response.status})`);
    return fileBytes(url, response);
  });
  byteCache.set(key, task);
  task.catch(() => { byteCache.delete(key); });
  return task;
}

export function prefetchAssetBytes(key: string): void {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData || !assetUrl(key) || byteCache.has(key)) return;
  void fetchAssetBytes(key, { priority: "low" }).catch(() => {});
}

export function fetchAssetGroup(
  keys: readonly string[],
  onStep?: (done: number, total: number) => void,
): Promise<Uint8Array[]> {
  let done = 0;
  const total = keys.length;
  onStep?.(0, total);
  return Promise.all(keys.map(k => fetchAssetBytes(k).then(bytes => {
    done++;
    onStep?.(done, total);
    return bytes;
  })));
}

export async function inflateDeflate(bytes: Uint8Array): Promise<ArrayBuffer> {
  const view = new Uint8Array(bytes.byteLength);
  view.set(bytes);
  return new Response(new Blob([view]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer();
}

export function showBootProgress(label: string, fraction: number, fullScreen = true): void {
  if (typeof document === "undefined") return;
  const pct = Math.max(0, Math.min(100, Math.round(fraction * 100)));
  const load = document.getElementById("load");
  if (load) load.textContent = `${label} (${pct}%)`;
  const bar = document.getElementById("webProgress");
  const fill = document.getElementById("webProgressFill");
  const text = document.getElementById("webProgressLabel");
  if (bar && fill && text) {
    bar.hidden = false;
    bar.classList.toggle("fullscreen", fullScreen);
    fill.style.width = `${pct}%`;
    text.textContent = `${label} · ${pct}%`;
  }
}

export function hideBootProgress(): void {
  if (typeof document === "undefined") return;
  const bar = document.getElementById("webProgress");
  if (bar) {
    bar.hidden = true;
    bar.classList.remove("fullscreen");
  }
}

/** Yield one paint frame so the progress bar updates visibly before heavy sync work. */
export function yieldToPaint(): Promise<void> {
  if (typeof requestAnimationFrame === "undefined") return Promise.resolve();
  return new Promise(resolve => requestAnimationFrame(() => resolve()));
}
