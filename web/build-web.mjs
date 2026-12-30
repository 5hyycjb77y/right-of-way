import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, extname, join, relative, resolve } from 'node:path';
import { deflateSync, inflateSync, gzipSync } from 'node:zlib';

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

// Same switches as build.sh: the Astrodome's north hollow, its first tooth and the roaming machines.
const DOME = { 'globalThis.ROW_TOOTH': 'true', 'globalThis.ROW_SW1': 'true', 'globalThis.ROW_ROAM': 'true' };

// The Build Day site's address, for the gate on North Road. Without one there is no gate.
const SITE = { 'globalThis.ROW_BUILD_DAY': JSON.stringify(process.env.ROW_BUILD_DAY ? new URL(process.env.ROW_BUILD_DAY).origin : '') };

const webProviderPlugin = {
  name: 'row-web-providers',
  setup(build) {
    // Like the dedicated Demo entry below, supply the transport's simulation
    // at its import boundary. The renderer stays behind the Activity room join.
    build.onResolve({filter:/^\.\/simulation$/},args=>args.importer===join(ROOT,'net/client.ts')?
      {path:join(ROOT,'discord/simulation.ts')}:undefined);
    build.onResolve({filter:/\/voice\/runtime$/},()=>({path:join(ROOT,'voice/player.ts')}));
    build.onLoad({ filter: /\/web\/menu-routes\.ts$/ }, async ({path}) => {
      const source = await esbuild.build({entryPoints:[path],bundle:true,format:'esm',write:false});
      const {districts,trips} = await import('data:text/javascript;base64,' + Buffer.from(source.outputFiles[0].contents).toString('base64'));
      return {contents:JSON.stringify({districts,trips}),loader:'json'};
    });
    const swaps = {
      'yard-assets': resolve(ROOT, 'web/yard-assets.web.ts'),
      'response-assets': resolve(ROOT, 'web/response-assets.web.ts'),
      'crew-assets-src': resolve(ROOT, 'web/crew-assets-src.web.ts'),
      'lightmap-src': resolve(ROOT, 'web/lightmap-src.web.ts'),
      'works-site-init': resolve(ROOT, 'web/works-site-init.web.ts'),
      'prix-loader': resolve(ROOT, 'web/prix-loader.web.ts'),
      'family-src': resolve(ROOT, 'web/family-src.web.ts'),
      'station9-src': resolve(ROOT, 'web/station9-src.web.ts'),
      'scenery-src': resolve(ROOT, 'web/scenery-src.web.ts'),
    };
    build.onResolve({ filter: /\/web\/(yard-assets|response-assets|crew-assets-src|lightmap-src|works-site-init|prix-loader|family-src|station9-src|scenery-src)(\.ts)?$/ }, args => {
      const match = args.path.match(/\/web\/(yard-assets|response-assets|crew-assets-src|lightmap-src|works-site-init|prix-loader|family-src|station9-src|scenery-src)/);
      if (match && swaps[match[1]]) return { path: swaps[match[1]] };
      return null;
    });
    build.onResolve({ filter: /\/room-base$/ }, () => ({ path: resolve(ROOT, 'web/works-site.web.ts') }));
    build.onResolve({ filter: /(?:^|\/)works-site(\.ts)?$/ }, args => {
      if (args.importer.endsWith('works-site.web.ts')) return null;
      return { path: resolve(ROOT, 'web/works-site.web.ts') };
    });
  },
};

function bakeWorksSiteAndConstants() {
  const res = esbuild.buildSync({
    entryPoints: [join(ROOT, 'works-site.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    logLevel: 'error',
    nodePaths: [resolve(ROOT, '../../moves-answer/node_modules')],
  });
  const mod = { exports: {} };
  const req = createRequire(import.meta.url);
  new Function('exports', 'require', 'module', '__filename', '__dirname', res.outputFiles[0].text)(
    mod.exports, req, mod, join(ROOT, 'works-site.ts'), ROOT
  );
  const data = mod.exports.worksSite();
  const siteDeflated = deflateSync(Buffer.from(JSON.stringify(data)), { level: 9 });

  const rampRes = esbuild.buildSync({
    entryPoints: [join(ROOT, 'works-patches/haul-ramp.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    logLevel: 'error',
    nodePaths: [resolve(ROOT, '../../moves-answer/node_modules')],
  });
  const rampMod = { exports: {} };
  new Function('exports', 'require', 'module', '__filename', '__dirname', rampRes.outputFiles[0].text)(
    rampMod.exports, req, rampMod, join(ROOT, 'works-patches/haul-ramp.ts'), ROOT
  );
  return { siteDeflated, haulRampJson: JSON.stringify(rampMod.exports.HAUL_RAMP) };
}

function makePrixRuntimePlugin(haulRampJson) {
  // Prix now reaches the shared simulation. Use its real kernel and chair collision exports.
  const worksDrivePath = resolve(ROOT, 'works-drive.ts');
  return {
    name: 'row-prix-runtime',
    setup(build) {
      build.onResolve({ filter: /(?:^|\/)works-patches\/haul-ramp(\.ts)?$/ }, () => ({
        path: 'prix-haul-ramp',
        namespace: 'prix-slim',
      }));
      build.onResolve({ filter: /^\.\.\/spine\/referee(\.ts)?$/ }, args => {
        if (args.importer.endsWith('items/dispatch.ts')) {
          return { path: 'prix-referee-slim', namespace: 'prix-slim' };
        }
        return null;
      });
      build.onResolve({ filter: /^\.\.\/spine\/bots(\.ts)?$/ }, args => {
        if (args.importer.endsWith('prix/race.ts')) {
          return { path: 'prix-bots-roster', namespace: 'prix-slim' };
        }
        return null;
      });
      build.onResolve({ filter: /^\.\.\/world(\.ts)?$/ }, args => {
        if (args.importer.endsWith('mech/bodies.ts')) {
          return { path: 'prix-crossdock-stub', namespace: 'prix-slim' };
        }
        return null;
      });
      build.onResolve({ filter: /^\.\/(world-shed|mech\/safety|dig\/site)(\.ts)?$/ }, args => {
        if (args.importer.endsWith('view.ts')) {
          return { path: 'prix-crossdock-stub', namespace: 'prix-slim' };
        }
        return null;
      });
      build.onLoad({ filter: /^prix-bots-roster$/, namespace: 'prix-slim' }, () => ({
        resolveDir: ROOT,
        contents: `
import { machine, walker } from "./garage.ts";
import script from "./scripts/v02-reference.json";
const modelIds = {"yard-flatbed":"flatbed","counterbalance-forklift":"telehandler","skid-steer-loader":"broom","crash-tender":"tender","runway-broom":"broom","reach-stacker":"reach"};
export function roster() {
  return script.crews.map(c => {
    const def = c.machineType === "walker" ? walker : machine(modelIds[c.machineType]);
    const y = ({"amber-1":-9800,"amber-2":-18000,"amber-3":-22500,"teal-1":-18000,"teal-2":-10100,"teal-3":-22400})[c.id] ?? c.spawn.y;
    const pose = {...c.spawn, y, ...(def.type !== "walker" ? {x: c.team ? 32700 : -32700} : {})};
    return {id:c.id, team:c.team, def, human:false, pose, zones:[pose.level], v:0, steer:0, mast:def.mast?.loweredTop ?? 0, holdUntil:0, pinnedSince:null, carrying:false};
  });
}
`,
      }));
      build.onLoad({ filter: /^prix-haul-ramp$/, namespace: 'prix-slim' }, () => ({
        contents: `export const HAUL_RAMP = ${haulRampJson};`,
      }));
      build.onLoad({ filter: /^prix-referee-slim$/, namespace: 'prix-slim' }, () => ({
        resolveDir: resolve(ROOT, '../../moves-answer/packages/bim-kernel/src'),
        contents: `
import { rayIntersectsAabb } from "./spatial-occlusion.ts";
import { worksSight } from ${JSON.stringify(worksDrivePath)};
const rad = Math.PI / 180;
function intersect(o, a, b) {
  if (o.kind !== "box") return false;
  const h = -(o.rotDeg ?? 0) * rad, C = Math.cos(h), S = Math.sin(h), cx = (o.x[0] + o.x[1]) / 2, cy = (o.y[0] + o.y[1]) / 2;
  const x = a.x - cx, y = a.y - cy, dx = b.x - a.x, dy = b.y - a.y;
  return rayIntersectsAabb(...o.x, ...o.y, ...o.z, cx + C * x - S * y, cy + S * x + C * y, a.z, C * dx - S * dy, S * dx + C * dy, b.z - a.z);
}
export function worksBeam(base, live) {
  return { id: "works-beam", sight(_m, { from, to }) {
    const transmission = worksSight(typeof base === "function" ? base() : base, from, to);
    return { transmission: transmission && live().some(o => intersect(o, from, to)) ? 0 : transmission };
  } };
}
export function sight(m, mechanics, from, to, purpose) {
  let t = 1;
  for (const mech of mechanics) t *= mech.sight?.(m, { from, to }, purpose).transmission ?? 1;
  return t;
}
`,
      }));
      build.onLoad({ filter: /^prix-crossdock-stub$/, namespace: 'prix-slim' }, () => ({
        contents: `
export const shedParkedAngles = {};
export function shedDoorLeaves() { return []; }
export function doorViews() { return []; }
export const portals = [];
export const DIG_SITE = { pad: { x: 0, y: 0, halfX: 0, halfY: 0 } };
export function obstaclesFromModel() { throw new Error("Crossdock obstacles unavailable in Works Grand Prix runtime"); }
`,
      }));
    },
  };
}

async function main() {
  const t0 = performance.now();
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(ASSETS_DIR, { recursive: true });
  mkdirSync(join(ROOT, 'checks', 'out'), { recursive: true });

  const assetMap = {};
  const filesMap = {};

  // Models go up already deflated, in case the host sends them as they are. They end in .z.glb, and web/assets.ts opens them.
  const emitModel = (key, prefix, file, assets) =>
    emitHashedAsset(key, prefix, '.z.glb', deflateSync(readFileSync(file), { level: 9 }), assets, filesMap);

  // Station 9's exhibits, the hollow's soil and the family. XL fetches each one when it needs it, so the
  // addresses go into XL's own code and the menu page stays as light as it was.
  const xlFiles = {};
  for (const [key, file] of [['station9/civil.html', 'overnight/civil/viewer.html'], ['station9/replay.html', 'overnight/night-replay-01/fixed.html'],
    ['station9/ferry.html', 'station9/last-ferry.html'], ['station9/moon.html', 'station9/moon.html'], ['station9/ring.html', 'station9/ring-exhibit.html'],
    ['station9/yard.html', 'station9/yard.html'], ['station9/clay.jpg', 'station9/clay.jpg'],
    ...['hero', 'high-vis', 'night', 'mara', 'hero-far'].map(name => [`family/${name}.glb`, `family/hero/${name}.glb`]),
    ...['arthur', 'esme', 'aly', 'ethel'].map(name => [`family/${name}.glb`, `family/${name}.glb`]),
    ...['dome-1-outside-far.bin', 'dome-1-outside.bin', 'dome-2-bowl.bin', 'dome-3-chairs-far.bin', 'dome-3-chairs.bin', 'dome-4-roof-steel-far.bin', 'dome-4-roof-steel.bin', 'dome-contacts.bin'].map(name => [`dome/${name}`, `station9/rain-dome/data/${name}`]),
    ...['near.bin','far.bin','atlas.png'].map(name => [`woods/${name}`, `machines/woods/${name}`]),
    // Models that stand in for the map's boxes. Drop a pair in machines/scenery and it is on the map.
    ['scenery/t04-enamel.png', 'machines/scenery/t04-enamel.png'],
    ['scenery/mixer.glb', 'machines/yard/mixer.glb'], ['scenery/mixer-far.glb', 'machines/yard/mixer-lod1.glb'],
    ...readdirSync(join(ROOT, 'machines/scenery')).filter(name => name.endsWith('.glb')).sort().map(name => [`scenery/${name}`, `machines/scenery/${name}`])]) {
    const ext = extname(file), prefix = key.slice(0, -ext.length).replace('/', '-');
    if (ext === '.glb') emitModel(key, prefix, join(ROOT, file), xlFiles);
    else emitHashedAsset(key, prefix, ext, readFileSync(join(ROOT, file)), xlFiles, filesMap);
  }

  const xlFilesPlugin = {
    name: 'row-xl-files',
    setup(build) {
      const slot = 'declare const XL_FILES:Record<string,string>;';
      build.onLoad({ filter: /\/web\/xl-files\.ts$/ }, ({ path }) => {
        const source = readFileSync(path, 'utf8');
        if (!source.includes(slot)) throw new Error('web/xl-files.ts lost its slot for the addresses');
        return { loader: 'ts', contents: source.replace(slot, `const XL_FILES=${JSON.stringify(xlFiles)};`) };
      });
    },
  };

  // 1. ESM code-split app bundle (menu entry + lazy mode chunks).
  const appResult = await esbuild.build({
    entryPoints: [join(ROOT, 'ui.ts')],
    loader: { '.css': 'text' },
    define: { 'globalThis.ROW_HOSTED': 'true', ...DOME, ...SITE },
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
    plugins: [webProviderPlugin, xlFilesPlugin],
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

  // 1b. Pre-baked deterministic Works site model + standalone lean Works Grand Prix runtime.
  const { siteDeflated, haulRampJson } = bakeWorksSiteAndConstants();
  emitHashedAsset('works/site.bin', 'works-site', '.bin', siteDeflated, assetMap, filesMap);

  const prixResult = await esbuild.build({
    entryPoints: [join(ROOT, 'web/prix-entry.ts')],
    define: { 'globalThis.ROW_HOSTED': 'true' },
    bundle: true,
    splitting: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    outdir: ASSETS_DIR,
    entryNames: 'prix-runtime-[hash]',
    chunkNames: 'prix-lazy-[name]-[hash]',
    metafile: true,
    logLevel: 'error',
    plugins: [makePrixRuntimePlugin(haulRampJson), webProviderPlugin],
    nodePaths: [resolve(ROOT, '../../moves-answer/node_modules')],
  });
  let prixEntryRel = '';
  const prixPreloads = [];
  for (const [outFile, info] of Object.entries(prixResult.metafile.outputs)) {
    const abs = resolve(ROOT, outFile);
    const rel = relative(OUT, abs).replaceAll('\\', '/');
    const buf = readFileSync(abs);
    filesMap[rel] = { bytes: buf.length, sha256: sha256(buf), cache: 'immutable' };
    if (info.entryPoint === 'web/prix-entry.ts') {
      prixEntryRel = rel;
      for (const imp of info.imports) {
        if (imp.kind === 'import-statement') {
          prixPreloads.push(relative(OUT, resolve(ROOT, imp.path)).replaceAll('\\', '/'));
        }
      }
    }
  }
  if (!prixEntryRel) throw new Error('Failed to locate web/prix-entry.ts output');
  assetMap['runtime/prix.js'] = prixEntryRel;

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
      define: DOME,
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
      emitModel(`${prefix}/${name}`, `${prefix}-${basename(name, '.glb')}`, join(dir, name), assetMap);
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
  // Only the catalog URL enters the shell. Music bypasses the byte cache
  // and the offline/reel bundle. A partial production drop fails the build.
  const radioDir = join(ROOT, 'chump-fm');
  const fixture = process.env.ROW_RADIO_FIXTURE === '1' || !existsSync(radioDir);
  const catalog = fixture ? {
    version: 1, fixture: true,
    stations: {
      'site-radio': {name:'Site Radio', tracks:['test-clean']},
      'chump-fm': {name:'CHUMP FM', tracks:['test-clean','test-explicit']},
    },
    tracks: ['test-clean','test-explicit'].map((id,i) => ({
      id, title: i ? 'Explicit filter test' : 'Silent test signal', artist:'Right of Way',
      explicit: !!i, durationS:6, ogg:'radio-silence.ogg', m4a:'radio-silence.m4a',
    })),
  } : JSON.parse(readFileSync(join(radioDir,'tracks.json'),'utf8'));
  const ids = new Set();
  for (const t of catalog.tracks) {
    if (!/^[a-z0-9.-]{1,96}$/.test(t.id) || ids.has(t.id) || typeof t.explicit !== 'boolean' ||
        !Number.isFinite(t.durationS) || t.durationS <= 0 || !t.title || !t.artist) throw Error('Invalid radio track '+t.id);
    ids.add(t.id);
    for (const ext of ['ogg','m4a']) {
      const file = t[ext];
      if (file !== (fixture ? 'radio-silence' : t.id)+'.'+ext) throw Error('Invalid radio file '+file);
      const bytes = readFileSync(join(fixture ? join(ROOT,'checks/fixtures') : radioDir,file));
      if (!bytes.length) throw Error('Empty radio file '+file);
      t[ext] = emitHashedAsset(null,'radio-'+basename(file,'.'+ext),'.'+ext,bytes,assetMap,filesMap);
    }
  }
  for (const station of ['chump-fm','site-radio']) {
    const list = catalog.stations[station].tracks;
    const expected = catalog.tracks.filter(t => station === 'chump-fm' || !t.explicit);
    if (!list.length || list.length !== expected.length || expected.some(t => !list.includes(t.id)))
      throw Error('Invalid radio playlist '+station);
  }
  emitHashedAsset('radio/tracks.json','radio-tracks','.json',Buffer.from(JSON.stringify(catalog)),assetMap,filesMap);

  // Validate before publishing URLs. All fixture rows share two silent assets.
  const check = esbuild.buildSync({entryPoints:[join(ROOT,'checks/voice-assets.ts')],
    bundle:true,platform:'node',format:'esm',write:false});
  const {assets} = await import('data:text/javascript;base64,' + Buffer.from(check.outputFiles[0].contents).toString('base64'));
  const {dir,manifest:voices} = assets();
  const emitted = new Map();
  for (const clip of voices.clips) for (const codec of ['ogg','m4a']) {
    const file = clip[codec];
    if (!emitted.has(file)) emitted.set(file,emitHashedAsset(null,'voice-'+basename(file,'.'+codec).replace(/^radio-/, ''),
      '.'+codec,readFileSync(join(ROOT,dir,file)),assetMap,filesMap));
    clip[codec] = emitted.get(file);
  }
  emitHashedAsset('voice-clips/voice.json','voice','.json',Buffer.from(JSON.stringify(voices)),assetMap,filesMap);
  console.log(fixture ? 'Radio: silent fixture' : 'Radio: '+ids.size+' mastered songs');

  const audioDir = join(ROOT, 'audio');
  const exportMasters = {};
  for (const name of readdirSync(audioDir).sort()) {
    const ext = extname(name);
    if (ext !== '.ogg' && ext !== '.m4a') continue;
    const buf = readFileSync(join(audioDir, name));
    const stem = basename(name, ext);
    emitHashedAsset(`audio/${name}`, "a", ext, buf, assetMap, filesMap);
    if (['cue.reel-a.', 'sting.win.take1.', 'sting.lose.take1.', 'sting.blocked.take1.', 'sting.tag.take1.'].some(p => name.startsWith(p))) {
      exportMasters[name] = buf.toString('base64');
    }
  }
  // The map's own sounds load with the map. Only their list's address enters the shell.
  const xlDir = join(audioDir, 'xl'), xlSounds = {};
  if (existsSync(xlDir)) for (const name of readdirSync(xlDir).sort()) {
    const ext = extname(name);
    if (ext === '.ogg' || ext === '.m4a') xlSounds[name] = emitHashedAsset(null, `xl-${basename(name, ext)}`, ext, readFileSync(join(xlDir, name)), assetMap, filesMap);
  }
  emitHashedAsset('audio/xl.json', 'audio-xl', '.json', Buffer.from(JSON.stringify(xlSounds)), assetMap, filesMap);
  const exportJs = Buffer.from('window.reelMasters=' + JSON.stringify(exportMasters) + ';');
  emitHashedAsset('audio/export.js', 'audio-export', '.js', exportJs, assetMap, filesMap);

  // 6. Generate dist/web/index.html (menu-first shell).
  const lockerCss = readFileSync(join(ROOT, 'locker.css'), 'utf8');
  let html = readFileSync(join(ROOT, 'template.html'), 'utf8').replace('/*LOCKER_CSS*/', lockerCss);
  // A normal link, outside the GP mode selector and its arrow-key cycle.
  if (!html.includes('id="moreStation"')) throw Error('Station 9 entry missing');
  html = html.replace('<button type="button" id="moreStation"', '<a href="/access" style="padding:12px;color:var(--amber);font-weight:700">Station 9 · Access lab ↗</a><a href="credits.html" style="padding:12px;color:var(--amber)">Credits</a>$&')
    .replace('</title>', ' · v2</title>');
  for (const [name, source] of [['access','bay'], ['reach','reach']]) {
    let page = readFileSync(join(ROOT,'web',source+'.html'),'utf8');
    if (name === 'access') {
      const rows = JSON.parse(readFileSync(join(ROOT,'web/bay.json'),'utf8'));
      if (rows.length!==5 || rows.some(row=>row.cases.length!==7)) throw Error('Missing bay checks');
      page = page.replace('__ROWS__',()=>JSON.stringify(rows).replaceAll('<','\\u003c'));
    } else page = page.replace('<main>', '<main><a href="/access">← Station 9 · Access lab</a>');
    const file = name+'.html', bytes = Buffer.from(page);
    writeFileSync(join(OUT,file),bytes);
    filesMap[file] = {bytes:bytes.length,sha256:sha256(bytes),cache:'short'};
  }
  // The site is a copy that people share, so the notices and licences go with it.
  const notices = ['NOTICE', 'CREDITS.md', 'LICENSE', 'bench/NOTICE.txt', 'bench/LICENSE.txt', ...readdirSync(join(ROOT, 'licenses')).sort().map(f => 'licenses/' + f),
    'vendor/discord-sdk/LICENSE.md', 'vendor/discord-sdk/THIRD-PARTY.txt'];
  const credits = Buffer.from('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Right of Way · Credits</title>' +
    '<body style="background:#091925;color:#e2f4f6;font:15px/1.5 system-ui;padding:1em"><a style="color:#8af3d8" href="/">← Right of Way</a>' +
    notices.map(f => `<h2>${f}</h2><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${readFileSync(join(ROOT, f), 'utf8').replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>`).join('') + '</body></html>');
  writeFileSync(join(OUT, 'credits.html'), credits);
  filesMap['credits.html'] = { bytes: credits.length, sha256: sha256(credits), cache: 'short' };
  html = html.replaceAll('.mode-tile{', '.mode-tile,#demo-tile{')
    .replace('#modeGrid{grid-template-columns:repeat(4,', '#modeGrid{grid-template-columns:repeat(5,')
    .replace(/<button [^>]*id="net-create"/, '<a id="demo-tile" style="text-decoration:none;color:var(--amber)" href="demo-day.html">Demolition Day ↗</a>$&');
  // Hosting can set the canonical origin without putting it in a room link.
  const origin = process.env.ROW_PUBLIC_ORIGIN ? new URL(process.env.ROW_PUBLIC_ORIGIN).origin : '';
  const art = name => '/' + emitHashedAsset(null, name.split('.')[0], extname(name),
    readFileSync(join(ROOT, 'web', name)), assetMap, filesMap);
  const image = art('crew-grid.jpg');
  // A stable social link. Leave the normal garage and room URLs alone.
  // The trip: the dig at the Dome, the hill, the ferry, and a drive that carries on where it was left.
  const drive = '/?map=works-xl&mode=solo&shift=free&pick=flatbed&start=dig-west';
  const frontDoor=process.env.ROW_XL_FRONT_DOOR==='1';
  // Resolve an unqualified web visit before the game reads the query. Preserve
  // invites, Discord SDK frames, replay links and the explicit garage exit.
  if(frontDoor) html=html.replace('<html lang="en">','<html lang="en" data-drive="'+drive.replaceAll('&','&amp;')+'">');
  const card = Buffer.from(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Right of Way · XL Free Drive</title>
<meta property="og:title" content="Right of Way · XL Free Drive">
<meta property="og:description" content="Start outside Station 9. Dig under the Astrodome, drive up to 519 Chester, or take the ferry.">
<meta property="og:type" content="website">
<meta property="og:url" content="${origin}/drive">
<meta property="og:image" content="${origin}${art('free-drive.jpg')}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A flatbed and a fire engine outside Station 9.">
<meta name="twitter:card" content="summary_large_image">
<body style="background:#091925;color:white;font:20px system-ui;padding:2rem">
<a style="color:#8af3d8" href="${drive.replaceAll('&','&amp;')}">Start XL Free Drive at Station 9</a>
<script>location.replace(${JSON.stringify(drive)})</script></body></html>`);
  writeFileSync(join(OUT,'drive.html'),card);
  filesMap['drive.html']={bytes:card.length,sha256:sha256(card),cache:'short'};
  // Silent excerpt of the game's Works camera path, seconds 6–15.
  emitHashedAsset('yard-flight.mp4', 'yard-flight', '.mp4', readFileSync(join(ROOT, 'web/yard-flight.mp4')), assetMap, filesMap);
  // What plays while the XL Map loads. Filmed in the game; cine/xl-film.ts keeps its shot list.
  emitHashedAsset('xl-flight.mp4', 'xl-flight', '.mp4', readFileSync(join(ROOT, 'web/xl-flight.mp4')), assetMap, filesMap);
  const description = frontDoor ? 'Start outside Station 9. Dig under the Astrodome, drive up to 519 Chester, or take the ferry.' : 'Race heavy machines through The Works. Share one link with up to eight drivers, or watch from the sidelines.';
  html = html.replace('</title>', `</title>
<meta name="description" content="${description}">
<meta property="og:title" content="Right of Way · ${frontDoor?"XL Free Drive":"The Works"}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="${origin}/">
<meta property="og:image" content="${origin}${frontDoor?art("free-drive.jpg"):image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${frontDoor?"A flatbed and fire engine at Station 9.":"Eight machines line up on the Batch Release grid at The Works."}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ff9448">
<link rel="icon" type="image/svg+xml" href="${art('flag.svg')}">
<link rel="apple-touch-icon" href="${art('touch-icon.png')}">`);
  const preloads = entryImports.map(p => `<link rel="modulepreload" href="${p}">`).join('');
  const assetsTag = `<script id="row-assets" type="application/json">${JSON.stringify(assetMap)}</script>`;
  const prixDepsTag = `<script id="row-prix-deps" type="application/json">${JSON.stringify(prixPreloads)}</script>`;
  const entryTag = `${preloads}${assetsTag}${prixDepsTag}<script type="module" src="${entryRelPath}"></script>`;
  html = html.replace('<script>/*APP*/</script>', entryTag);
  html = html.replace(/^ +(?=<)/gm, '');
  // Keep the menu inside the cold-start budget without touching the inline script.
  html = html.replace(/<style>([\s\S]*?)<\/style>/g, (_, css) =>
    '<style>' + esbuild.transformSync(css,{loader:'css',minify:true,target:'es2022'}).code + '</style>');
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

  // An independent entry keeps the garage and single-file legacy page byte-identical.
  const buildings={}, bakes={};
  for(const id of ['silo','deck','portal']){
    const raw=readFileSync(join(ROOT,'modes/demo-day/buildings',id+'.json'));
    const url=emitHashedAsset(null,'demolition-'+id,'.json',raw,assetMap,filesMap);
    buildings[id]={url,hash:sha256(raw),physics:sha256(JSON.stringify({...JSON.parse(raw),clips:[]}))};
    bakes[id]=raw.toString();
  }
  const demo = await esbuild.build({
    entryPoints:['modes/demo-day/screen.ts'], bundle:true, minify:true, write:false, format:'iife',metafile:true,
    define:{'globalThis.ROW_HOSTED':'false'},
    target:'es2022',nodePaths:[resolve(ROOT,'../../moves-answer/node_modules')],
    plugins:[{name:'demo-runtime',setup(build){
      build.onLoad({filter:/demo-day\/buildings\/data\.ts$/},()=>({
        contents:'export const catalogue={};export const files='+JSON.stringify(buildings),loader:'js'
      }));
      build.onResolve({filter:/^\.\/simulation$/},args=>args.importer===join(ROOT,'net/client.ts')?
        {path:join(ROOT,'modes/demo-day/runtime.ts')}:undefined);
    }}]
  });
  const js=demo.outputFiles[0].contents, compressed=gzipSync(js).length;
  writeFileSync(join(ROOT,'checks/out/demo-meta.json'),JSON.stringify(demo.metafile));
  if(compressed>=300000)throw Error('Demo Day chunk exceeds budget: '+compressed);
  const src=emitHashedAsset(null,'demolition','.js',js,assetMap,filesMap);
  const demoPage=readFileSync(join(ROOT,'modes/demo-day/index.html'),'utf8');
  const page=Buffer.from(demoPage.replace('<script>/*DEMO*/</script>',`<script src="${src}"></script>`));
  writeFileSync(join(OUT,'demo-day.html'),page);
  filesMap['demo-day.html']={bytes:page.length,sha256:sha256(page),cache:'short'};
  const standalone=demoPage.replace('/*DEMO*/',()=>demo.outputFiles[0].text);
  writeFileSync(join(ROOT,'dist','Demolition-Day.html'),standalone);
  for(const [id,raw] of Object.entries(bakes)){
    if(/<\/script/i.test(raw))throw Error('Unexpected markup in '+id);
    const data='<script type="application/json" id="bake" data-site="'+id+'">'+raw+'</script>';
    writeFileSync(join(ROOT,'dist','Demolition-Day-'+id+'.html'),standalone.replace('<script>',()=>data+'<script>'));
  }
  console.log('Demolition Day',js.length,'bytes,',compressed,'gzip including clips');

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
