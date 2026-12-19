import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, extname, join, relative, resolve } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'dist', 'web');
const ASSETS_DIR = join(OUT, 'assets');
const MAX_CF_BYTES = 25 * 1024 * 1024; // 25 MiB Cloudflare static asset limit

const engineRequire = createRequire(resolve(ROOT, '../../moves-answer/package.json'));
const esbuild = engineRequire('esbuild');

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function hashName(prefix, ext, buf) {
  const h = sha256(buf).slice(0, 10);
  return `${prefix}-${h}${ext}`;
}

function emitHashedAsset(key, prefix, ext, buf, assetMap, filesMap) {
  const filename = hashName(prefix, ext, buf);
  const relPath = `assets/${filename}`;
  writeFileSync(join(ASSETS_DIR, filename), buf);
  if (key) assetMap[key] = relPath;
  filesMap[relPath] = {
    bytes: buf.length,
    sha256: sha256(buf),
    cache: 'immutable',
  };
  return relPath;
}

/** Coverage-aware 2x2 RG8 downsample matching render/yard-bake/pack.py. */
function downsampleRg8(src, srcEdge) {
  const dstEdge = srcEdge >> 1;
  const out = new Uint8Array(dstEdge * dstEdge * 2);
  const cov = new Uint8Array(dstEdge * dstEdge);
  for (let y = 0; y < dstEdge; y++) {
    const y0 = y * 2, y1 = y0 + 1;
    for (let x = 0; x < dstEdge; x++) {
      const x0 = x * 2, x1 = x0 + 1;
      let r = 0, g = 0, c = 0;
      const p00 = (y0 * srcEdge + x0) * 2;
      const p01 = (y0 * srcEdge + x1) * 2;
      const p10 = (y1 * srcEdge + x0) * 2;
      const p11 = (y1 * srcEdge + x1) * 2;
      if (src[p00] | src[p00 + 1]) { r += src[p00]; g += src[p00 + 1]; c++; }
      if (src[p01] | src[p01 + 1]) { r += src[p01]; g += src[p01 + 1]; c++; }
      if (src[p10] | src[p10 + 1]) { r += src[p10]; g += src[p10 + 1]; c++; }
      if (src[p11] | src[p11 + 1]) { r += src[p11]; g += src[p11 + 1]; c++; }
      const idx = y * dstEdge + x;
      if (c) {
        out[idx * 2] = Math.round(r / c);
        out[idx * 2 + 1] = Math.round(g / c);
        cov[idx] = 1;
      }
    }
  }
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let y = 0; y < dstEdge; y++) {
    for (let x = 0; x < dstEdge; x++) {
      const idx = y * dstEdge + x;
      if (cov[idx]) continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < dstEdge && ny >= 0 && ny < dstEdge && cov[ny * dstEdge + nx]) {
          const n = (ny * dstEdge + nx) * 2;
          out[idx * 2] = out[n];
          out[idx * 2 + 1] = out[n + 1];
          break;
        }
      }
    }
  }
  return out;
}

const webProviderPlugin = {
  name: 'row-web-providers',
  setup(build) {
    const swaps = {
      'yard-assets': resolve(ROOT, 'web/yard-assets.web.ts'),
      'response-assets': resolve(ROOT, 'web/response-assets.web.ts'),
      'crew-assets-src': resolve(ROOT, 'web/crew-assets-src.web.ts'),
      'lightmap-src': resolve(ROOT, 'web/lightmap-src.web.ts'),
    };
    build.onResolve({ filter: /\/web\/(yard-assets|response-assets|crew-assets-src|lightmap-src)(\.ts)?$/ }, args => {
      const match = args.path.match(/\/web\/(yard-assets|response-assets|crew-assets-src|lightmap-src)/);
      if (match && swaps[match[1]]) return { path: swaps[match[1]] };
      return null;
    });
  },
};

async function main() {
  const t0 = performance.now();
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(ASSETS_DIR, { recursive: true });
  mkdirSync(join(ROOT, 'checks', 'out'), { recursive: true });

  const assetMap = {};
  const filesMap = {};

  // 1. ESM code-split app bundle (menu entry + lazy mode chunks).
  const appResult = await esbuild.build({
    entryPoints: [join(ROOT, 'ui.ts')],
    bundle: true,
    splitting: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    outdir: ASSETS_DIR,
    entryNames: '[name]-[hash]',
    chunkNames: 'chunk-[name]-[hash]',
    metafile: true,
    logLevel: 'error',
    plugins: [webProviderPlugin],
    nodePaths: [resolve(ROOT, '../../moves-answer/node_modules')],
  });
  writeFileSync(join(ROOT, 'checks', 'out', 'web.meta.json'), JSON.stringify(appResult.metafile));

  let entryRelPath = '';
  const entryImports = [];
  for (const [outFile, info] of Object.entries(appResult.metafile.outputs)) {
    const abs = resolve(ROOT, outFile);
    const rel = relative(OUT, abs).replaceAll('\\', '/');
    const buf = readFileSync(abs);
    filesMap[rel] = { bytes: buf.length, sha256: sha256(buf), cache: 'immutable' };
    if (info.entryPoint === 'ui.ts') {
      entryRelPath = rel;
      for (const imp of info.imports) {
        if (imp.kind === 'import-statement') {
          entryImports.push(relative(OUT, resolve(ROOT, imp.path)).replaceAll('\\', '/'));
        }
      }
    }
  }
  if (!entryRelPath) throw new Error('Failed to locate ui.ts entry output');

  // 2. Standalone content-hashed Web Worker bundles (loaded only when invoked).
  const workerTargets = [
    ['worker/trap-entry.js', 'worker-trap', 'mech/trap-entry.ts'],
    ['worker/model-worker.js', 'worker-model', 'boot/model-worker.ts'],
    ['worker/earthworker.js', 'worker-earth', 'earthworker.ts'],
    ['worker/toys-worker.js', 'worker-toys', 'toys/worker.ts'],
  ];
  await Promise.all(workerTargets.map(async ([key, prefix, entry]) => {
    const res = await esbuild.build({
      entryPoints: [join(ROOT, entry)],
      bundle: true,
      format: 'iife',
      target: 'es2022',
      minify: true,
      write: false,
      logLevel: 'error',
      nodePaths: [resolve(ROOT, '../../moves-answer/node_modules')],
    });
    const buf = Buffer.from(res.outputFiles[0].contents);
    emitHashedAsset(key, prefix, '.js', buf, assetMap, filesMap);
  }));

  // 3. Raw binary GLBs (yard fleet, Station 9 response, crew avatars).
  const glbGroups = [
    ['yard', join(ROOT, 'machines/yard')],
    ['art', join(ROOT, 'machines/art')],
    ['avatar', join(ROOT, 'avatar/assets')],
  ];
  for (const [prefix, dir] of glbGroups) {
    for (const name of readdirSync(dir).sort()) {
      if (!name.endsWith('.glb')) continue;
      const buf = readFileSync(join(dir, name));
      const stem = basename(name, '.glb');
      emitHashedAsset(`${prefix}/${name}`, `${prefix}-${stem}`, '.glb', buf, assetMap, filesMap);
    }
  }

  // 4. Baked Works lightmaps: pre-deflated layout + 5x 2K tiles + 5x 1K half-res tiles.
  const bake = JSON.parse(readFileSync(join(ROOT, 'render/yard-bake/data.json'), 'utf8'));
  const layoutCompressed = Buffer.from(bake.layout.join(''), 'base64');
  emitHashedAsset('lightmap/layout.bin', 'lightmap-layout', '.bin', layoutCompressed, assetMap, filesMap);
  for (let k = 0; k < bake.tiles.length; k++) {
    const tile2kDeflated = Buffer.from(bake.tiles[k].join(''), 'base64');
    emitHashedAsset(`lightmap/2k/${k}.bin`, `lightmap-2k-${k}`, '.bin', tile2kDeflated, assetMap, filesMap);
    const raw2k = inflateSync(tile2kDeflated);
    const raw1k = downsampleRg8(new Uint8Array(raw2k.buffer, raw2k.byteOffset, raw2k.byteLength), 2048);
    const tile1kDeflated = deflateSync(raw1k, { level: 9 });
    emitHashedAsset(`lightmap/1k/${k}.bin`, `lightmap-1k-${k}`, '.bin', tile1kDeflated, assetMap, filesMap);
  }

  // 5. Audio files + replay export.js (on-demand).
  const audioDir = join(ROOT, 'audio');
  const exportMasters = {};
  for (const name of readdirSync(audioDir).sort()) {
    const ext = extname(name);
    if (ext !== '.ogg' && ext !== '.m4a') continue;
    const buf = readFileSync(join(audioDir, name));
    const stem = basename(name, ext);
    emitHashedAsset(`audio/${name}`, `audio-${stem}`, ext, buf, assetMap, filesMap);
    if (['cue.reel-a.', 'sting.win.take1.', 'sting.lose.take1.', 'sting.blocked.take1.', 'sting.tag.take1.'].some(p => name.startsWith(p))) {
      exportMasters[name] = buf.toString('base64');
    }
  }
  const exportJs = Buffer.from('window.reelMasters=' + JSON.stringify(exportMasters) + ';');
  emitHashedAsset('audio/export.js', 'audio-export', '.js', exportJs, assetMap, filesMap);

  // 6. Generate dist/web/index.html (menu-first shell).
  const lockerCss = readFileSync(join(ROOT, 'locker.css'), 'utf8');
  let html = readFileSync(join(ROOT, 'template.html'), 'utf8').replace('/*LOCKER_CSS*/', lockerCss);
  const preloads = entryImports.map(p => `<link rel="modulepreload" href="${p}">`).join('');
  const assetsTag = `<script id="row-assets" type="application/json">${JSON.stringify(assetMap)}</script>`;
  const entryTag = `${preloads}${assetsTag}<script type="module" src="${entryRelPath}"></script>`;
  html = html.replace('<script>/*APP*/</script>', entryTag);
  if (html.includes('/*APP*/')) throw new Error('Failed to inject web entry into template.html');
  const htmlBuf = Buffer.from(html);
  writeFileSync(join(OUT, 'index.html'), htmlBuf);
  filesMap['index.html'] = { bytes: htmlBuf.length, sha256: sha256(htmlBuf), cache: 'short' };

  // 7. Cloudflare static asset cache headers (_headers).
  const headersText = [
    '# Cache policy for Right of Way hosted web build (Cloudflare Workers/Pages static assets)',
    '/',
    '  Cache-Control: public, max-age=60, must-revalidate',
    '/index.html',
    '  Cache-Control: public, max-age=60, must-revalidate',
    '/manifest.json',
    '  Cache-Control: public, max-age=60, must-revalidate',
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ].join('\n');
  const headersBuf = Buffer.from(headersText);
  writeFileSync(join(OUT, '_headers'), headersBuf);
  filesMap['_headers'] = { bytes: headersBuf.length, sha256: sha256(headersBuf), cache: 'short' };

  // 8. Validate every file strictly < 25 MiB and write dist/web/manifest.json.
  let maxFile = { path: '', bytes: 0 };
  let totalBytes = 0;
  for (const [rel, meta] of Object.entries(filesMap)) {
    const actual = statSync(join(OUT, rel)).size;
    if (actual !== meta.bytes) throw new Error(`Size mismatch for ${rel}`);
    if (actual >= MAX_CF_BYTES) {
      throw new Error(`File ${rel} is ${actual} bytes (>= 25 MiB Cloudflare limit)`);
    }
    totalBytes += actual;
    if (actual > maxFile.bytes) maxFile = { path: rel, bytes: actual };
  }

  const manifestObj = {
    version: 1,
    entry: entryRelPath,
    entryPreloads: entryImports,
    cachePolicy: {
      short: 'public, max-age=60, must-revalidate',
      immutable: 'public, max-age=31536000, immutable',
    },
    fileCount: Object.keys(filesMap).length,
    totalBytes,
    maxFile,
    assets: assetMap,
    files: filesMap,
  };
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifestObj, null, 2) + '\n');

  const menuInitialBytes = htmlBuf.length + filesMap[entryRelPath].bytes +
    entryImports.reduce((s, p) => s + (filesMap[p]?.bytes ?? 0), 0);
  const elapsed = (performance.now() - t0).toFixed(0);
  console.log(`Web build dist/web: ${manifestObj.fileCount} files, ${(totalBytes / 1048576).toFixed(2)} MiB total, largest ${maxFile.path} (${(maxFile.bytes / 1048576).toFixed(2)} MiB), menu shell ${(menuInitialBytes / 1024).toFixed(1)} KiB in ${elapsed} ms`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
