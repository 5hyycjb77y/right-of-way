import http from 'node:http';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

// Headless Chrome performance & loading harness for Right of Way.
// Run under `zsh heavy.sh`:
//   zsh heavy.sh node checks/perf.mjs [--single] [--web] [--tier=constrained|low|standard] [--profile] [--gl-stats] [--out=path]
const args = process.argv.slice(2);
const tierArg = args.find(a => a.startsWith('--tier='))?.split('=')[1] ?? 'constrained';
const wantSingle = args.includes('--single') || (!args.includes('--single') && !args.includes('--web'));
const wantWeb = args.includes('--web') || (!args.includes('--single') && !args.includes('--web'));
const doProfile = args.includes('--profile');
const doGlStats = args.includes('--gl-stats');
const onlyRolling = args.includes('--only-rolling');
const cpuThrottle = Number(args.find(a => a.startsWith('--cpu-throttle='))?.split('=')[1] ?? 1);
const sampleMs = Number(args.find(a => a.startsWith('--duration='))?.split('=')[1] ?? 5000);
const outPath = resolve(args.find(a => a.startsWith('--out='))?.split('=')[1] ?? 'checks/out/perf.json');
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wasm': 'application/wasm',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.glb', '.wasm']);

function parseHeadersFile(rootDir) {
  const path = join(rootDir, '_headers');
  if (!existsSync(path)) return [];
  const rules = [];
  let current = null;
  for (const raw of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (!raw.startsWith(' ') && !raw.startsWith('\t')) {
      current = { pattern: line, headers: {} };
      rules.push(current);
    } else if (current) {
      const idx = line.indexOf(':');
      if (idx > 0) current.headers[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }
  return rules;
}

function matchHeaderRule(pattern, pathname) {
  if (pattern === pathname) return true;
  if (pattern.endsWith('/*')) return pathname.startsWith(pattern.slice(0, -1));
  return false;
}

function startStaticServer(rootDir, { singleFile = false } = {}) {
  const headerRules = singleFile ? [] : parseHeadersFile(rootDir);
  const gzipCache = new Map();
  const etagCache = new Map();
  let log = [];

  const server = http.createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://127.0.0.1');
    let pathname = decodeURIComponent(u.pathname);
    if (pathname === '/') pathname = singleFile ? '/Right-of-Way.html' : '/index.html';
    const rel = normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
    if (singleFile && rel !== 'Right-of-Way.html' && !rel.startsWith('audio/')) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const filePath = join(rootDir, rel);
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const body = readFileSync(filePath);
    const ext = extname(filePath);
    let etag = etagCache.get(filePath);
    if (!etag) {
      etag = '"' + createHash('sha256').update(body).digest('hex').slice(0, 16) + '"';
      etagCache.set(filePath, etag);
    }
    let gzSize = gzipCache.get(filePath);
    if (gzSize === undefined) {
      gzSize = COMPRESSIBLE.has(ext) ? gzipSync(body, { level: 6 }).length : body.length;
      gzipCache.set(filePath, gzSize);
    }
    const headers = {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'ETag': etag,
      'Cache-Control': pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=60, must-revalidate',
    };
    for (const rule of headerRules) {
      if (matchHeaderRule(rule.pattern, pathname)) Object.assign(headers, rule.headers);
    }
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      res.end();
      log.push({ path: pathname, status: 304, rawBytes: 0, gzipBytes: 0 });
      return;
    }
    headers['Content-Length'] = String(body.length);
    res.writeHead(200, headers);
    res.end(body);
    log.push({ path: pathname, status: 200, rawBytes: body.length, gzipBytes: gzSize });
  });

  return new Promise((resolvePromise, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolvePromise({
        origin: `http://127.0.0.1:${addr.port}`,
        resetLog() { log = []; },
        snapshotLog() {
          const items = log.slice();
          return {
            requests: items.length,
            rawBytes: items.reduce((s, r) => s + r.rawBytes, 0),
            gzipBytes: items.reduce((s, r) => s + r.gzipBytes, 0),
            files: items,
          };
        },
        close() { return new Promise(r => server.close(() => r())); },
      });
    });
  });
}

function summarize(values) {
  if (!values.length) return { n: 0, p50: 0, p95: 0, p99: 0, max: 0, mean: 0 };
  const s = values.slice().sort((a, b) => a - b);
  const pick = q => Number(s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(2));
  const mean = Number((s.reduce((a, b) => a + b, 0) / s.length).toFixed(2));
  return {
    n: s.length,
    p50: pick(0.5),
    p95: pick(0.95),
    p99: pick(0.99),
    max: Number(s[s.length - 1].toFixed(2)),
    mean,
    over20ms: s.filter(v => v > 20).length,
    over50ms: s.filter(v => v > 50).length,
  };
}

function summarizeProfile(profile) {
  const nodes = new Map(profile.nodes.map(n => [n.id, n]));
  const totalHits = profile.nodes.reduce((s, n) => s + (n.hitCount ?? 0), 0) || 1;
  const byFn = new Map();
  for (const node of profile.nodes) {
    const hits = node.hitCount ?? 0;
    if (!hits) continue;
    const cf = node.callFrame;
    const file = cf.url ? cf.url.split('/').at(-1) : '';
    const key = `${cf.functionName || '(anonymous)'} @ ${file || '(native)'}:${cf.lineNumber + 1}`;
    byFn.set(key, (byFn.get(key) ?? 0) + hits);
  }
  const topSelf = [...byFn.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([fn, hits]) => ({ fn, hits, pct: Number((100 * hits / totalHits).toFixed(1)) }));
  return { totalHits, topSelf, nodeCount: nodes.size };
}

const GL_INSTRUMENT_SCRIPT = `(() => {
  if (window.__rowGlHooked) return;
  window.__rowGlHooked = true;
  const stats = {
    drawElements: 0, drawArrays: 0, drawElementsInstanced: 0, drawArraysInstanced: 0,
    useProgram: 0, bindFramebuffer: 0,
    texImage2D: 0, texSubImage2D: 0, texImage3D: 0, texSubImage3D: 0,
    frames: 0,
  };
  window.__rowGlStats = {
    reset() { for (const k of Object.keys(stats)) stats[k] = 0; },
    read() { return { ...stats }; },
    markFrame() { stats.frames++; },
  };
  for (const proto of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype]) {
    if (!proto) continue;
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced',
      'useProgram', 'bindFramebuffer', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']) {
      const orig = proto[name];
      if (typeof orig !== 'function') continue;
      proto[name] = function(...a) { stats[name]++; return orig.apply(this, a); };
    }
  }
})();`;

const LONGTASK_INIT_SCRIPT = `(() => {
  window.__rowPerf = { longTasks: [], mark: 0 };
  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const obs = new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          window.__rowPerf.longTasks.push({ start: e.startTime, duration: e.duration });
        }
      });
      obs.observe({ type: 'longtask', buffered: true });
    } catch {}
  }
})();`;

const pause = ms => new Promise(r => setTimeout(r, ms));

async function withChrome(label, origin, fn) {
  const profileDir = mkdtempSync(join(tmpdir(), `row-perf-${label}-`));
  const proc = spawn(chrome, [
    '--headless=new', '--enable-automation', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--log-level=3', '--enable-precise-memory-info',
    '--user-data-dir=' + profileDir, '--remote-debugging-pipe',
    '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows', '--disable-component-update',
    '--window-size=1280,800', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  proc.stderr.on('data', chunk => {
    const s = String(chunk);
    if (!s.includes('DEPRECATED_ENDPOINT') && !s.includes('DevTools listening') && !s.includes('GoogleUpdater') && !s.includes('Crashpad') && !s.includes('updater') && !s.includes('allocator') && !s.includes('sandbox_extension')) {
      console.error(`[chrome:${label}]`, s.slice(0, 400));
    }
  });

  let seq = 0, buffer = '';
  const exited = once(proc, 'exit');
  proc.stdio[4].setEncoding('utf8');
  const pending = new Map();
  const errors = [];
  const netEvents = new Map();
  let netCounter = { encodedBytes: 0, requests: 0, fromCache: 0 };

  proc.once('exit', (code, signal) => {
    if (pending.size) {
      const names = [...pending.values()].map(x => x.method).join(',');
      console.error(`[perf:${label}] Chrome exited code=${code} signal=${signal} pending=${pending.size} (${names})`);
    }
    for (const cb of [...pending.values()]) cb.fn({ error: { message: 'Chrome exited', code, signal } });
    pending.clear();
  });
  proc.stdio[4].on('data', chunk => {
    buffer += chunk;
    for (let i; (i = buffer.indexOf('\0')) >= 0;) {
      const msg = JSON.parse(buffer.slice(0, i));
      buffer = buffer.slice(i + 1);
      if (msg.id) { pending.get(msg.id)?.fn(msg); pending.delete(msg.id); continue; }
      if (msg.method === 'Network.responseReceived') {
        const r = msg.params.response;
        netEvents.set(msg.params.requestId, {
          url: r.url,
          fromCache: Boolean(r.fromDiskCache || r.fromMemoryCache),
        });
      } else if (msg.method === 'Network.loadingFinished') {
        const info = netEvents.get(msg.params.requestId);
        if (info && info.url.startsWith(origin)) {
          netCounter.requests++;
          if (info.fromCache) netCounter.fromCache++;
          netCounter.encodedBytes += msg.params.encodedDataLength ?? 0;
        }
        netEvents.delete(msg.params.requestId);
      } else if (msg.method === 'Inspector.detached' || msg.method === 'Target.targetCrashed') {
        console.error(`[cdp:${label}]`, msg.method, JSON.stringify(msg.params));
      } else if (msg.method === 'Runtime.exceptionThrown' || (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error')) {
        const detail = msg.params.exceptionDetails?.exception?.description
          || msg.params.args?.map(a => a.value ?? a.description).join(' ')
          || JSON.stringify(msg.params);
        errors.push(detail);
        console.error(`[browser-error:${label}]`, detail.slice(0, 800));
      }
    }
  });

  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    if (proc.exitCode !== null || proc.signalCode !== null) return rej(Error('Chrome exited'));
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); rej(Error(`${method} timed out`)); }, 120000);
    pending.set(id, { method, fn: m => { clearTimeout(timer); m.error ? rej(Error(JSON.stringify(m.error))) : res(m.result); } });
    proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });

  try {
    const product = (await send('Browser.getVersion')).product;
    let activeTargetId = null;
    let sessionId = null;
    const call = (method, params = {}) => send(method, params, sessionId);

    const evaluate = async expression => {
      const r = await call('Runtime.evaluate', { expression, userGesture: true, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'evaluation failed');
      return r.result.value;
    };
    const key = (code, type = 'keyDown') => call('Input.dispatchKeyEvent', {
      type, code, key: code.startsWith('Key') ? code.slice(3).toLowerCase() : code,
    });
    const waitFor = async (expr, timeoutMs = 45000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (await evaluate(expr)) return;
        await pause(25);
      }
      throw Error(`Timed out waiting for: ${expr}`);
    };
    const heapMB = async () => {
      const h = await call('Runtime.getHeapUsage');
      return {
        usedMB: Number((h.usedSize / 1048576).toFixed(2)),
        totalMB: Number((h.totalSize / 1048576).toFixed(2)),
      };
    };
    const readLongTasks = async sinceMs => evaluate(`(() => {
      const all = (window.__rowPerf?.longTasks ?? []).filter(t => t.start >= ${sinceMs});
      const d = all.map(t => t.duration);
      return {
        count: d.length,
        maxMs: d.length ? Number(Math.max(...d).toFixed(2)) : 0,
        totalMs: Number(d.reduce((a, b) => a + b, 0).toFixed(2)),
      };
    })()`);

    async function freshTab() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const attached = await send('Target.attachToTarget', { targetId, flatten: true });
      const prev = activeTargetId;
      activeTargetId = targetId;
      sessionId = attached.sessionId;
      if (prev) await send('Target.closeTarget', { targetId: prev }).catch(() => {});
      await call('Runtime.enable');
      await call('Page.enable');
      await call('Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0 });
      await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
      if (cpuThrottle > 1) await call('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
      await call('Page.addScriptToEvaluateOnNewDocument', { source: LONGTASK_INIT_SCRIPT });
      if (doGlStats) await call('Page.addScriptToEvaluateOnNewDocument', { source: GL_INSTRUMENT_SCRIPT });
    }

    const ctx = {
      product, call, evaluate, key, waitFor, heapMB, readLongTasks, freshTab, errors,
      resetNet() { netCounter = { encodedBytes: 0, requests: 0, fromCache: 0 }; },
      readNet() { return { ...netCounter }; },
    };
    return await fn(ctx);
  } finally {
    if (proc.exitCode === null) await send('Browser.close').catch(() => {});
    await exited;
    proc.stderr.destroy();
    rmSync(profileDir, { force: true, recursive: true, maxRetries: 4, retryDelay: 250 });
  }
}

async function runSuite(label, rootDir, { singleFile, tier }) {
  const srv = await startStaticServer(rootDir, { singleFile });
  const entryBase = singleFile ? `${srv.origin}/Right-of-Way.html` : `${srv.origin}/`;
  const stepLog = msg => console.error(`[perf:${label}] ${msg}`);
  const allErrors = [];
  let product = '';

  const makeHelpers = ctx => ({
    async loadPage(url, waitExpr, { cold }) {
      await ctx.freshTab();
      await pause(60);
      if (cold) await ctx.call('Network.clearBrowserCache');
      srv.resetLog();
      ctx.resetNet();
      const t0 = performance.now();
      await ctx.call('Page.navigate', { url });
      await ctx.waitFor(waitExpr);
      await ctx.evaluate('new Promise(r => requestAnimationFrame(() => r(true)))');
      const elapsedMs = Number((performance.now() - t0).toFixed(1));
      const httpSnap = srv.snapshotLog();
      const net = ctx.readNet();
      const longTasks = await ctx.readLongTasks(0);
      const heap = await ctx.heapMB();
      return {
        elapsedMs,
        httpRawBytes: httpSnap.rawBytes,
        httpGzipBytes: httpSnap.gzipBytes,
        httpRequests: httpSnap.requests,
        cdpEncodedBytes: net.encodedBytes,
        cdpRequests: net.requests,
        cdpCacheHits: net.fromCache,
        longTasks,
        heap,
      };
    },
    async measureSteadyFrames(durationMs = 5000, preRunJs = '') {
      const startMark = await ctx.evaluate('performance.now()');
      if (doGlStats) await ctx.evaluate('window.__rowGlStats?.reset()');
      if (doProfile) {
        await ctx.call('Profiler.enable');
        await ctx.call('Profiler.setSamplingInterval', { interval: 250 });
        await ctx.call('Profiler.start');
      }
      const rafRes = await ctx.evaluate(`(async () => {
        const extra = ${preRunJs || 'Promise.resolve(null)'};
        const dt = [];
        let last = 0, start = 0;
        while (true) {
          const now = await new Promise(r => requestAnimationFrame(r));
          window.__rowGlStats?.markFrame();
          if (!start) { start = now; last = now; continue; }
          dt.push(now - last);
          last = now;
          if (now - start >= ${durationMs}) break;
        }
        await extra;
        return { dt, elapsedMs: last - start };
      })()`);
      let cpuProfile = null;
      if (doProfile) {
        const { profile } = await ctx.call('Profiler.stop');
        await ctx.call('Profiler.disable');
        cpuProfile = summarizeProfile(profile);
      }
      const glStats = doGlStats ? await ctx.evaluate('window.__rowGlStats?.read()') : null;
      const longTasks = await ctx.readLongTasks(startMark);
      const heap = await ctx.heapMB();
      const frames = summarize(rafRes.dt);
      const fps = Number((1000 * rafRes.dt.length / Math.max(1, rafRes.elapsedMs)).toFixed(1));
      const out = { fps, frames, longTasks, heap };
      if (glStats) {
        const f = Math.max(1, glStats.frames);
        const totalDraws = glStats.drawElements + glStats.drawArrays + glStats.drawElementsInstanced + glStats.drawArraysInstanced;
        out.gl = {
          frames: glStats.frames,
          drawsPerFrame: Number((totalDraws / f).toFixed(1)),
          instancedPerFrame: Number(((glStats.drawElementsInstanced + glStats.drawArraysInstanced) / f).toFixed(1)),
          programsPerFrame: Number((glStats.useProgram / f).toFixed(1)),
          fbosPerFrame: Number((glStats.bindFramebuffer / f).toFixed(1)),
          texUploadsTotal: glStats.texImage2D + glStats.texSubImage2D + glStats.texImage3D + glStats.texSubImage3D,
          texImage2D: glStats.texImage2D,
          texSubImage2D: glStats.texSubImage2D,
          texImage3D: glStats.texImage3D + glStats.texSubImage3D,
        };
      }
      if (cpuProfile) out.profile = cpuProfile;
      return out;
    },
  });

  try {
    let menuCold = null, menuWarm = null, prixCold = null, prixWarm = null, prixSolo = null, splitLoad = null, splitScreen = null;
    if (!onlyRolling) {
      // Browser session 1: Menu cold & warm (shared profile so warm hits disk cache)
      await withChrome(`${label}-menu`, srv.origin, async ctx => {
        product = ctx.product;
        const { loadPage } = makeHelpers(ctx);
        const menuUrl = `${entryBase}?tier=${tier}`;
        stepLog('menuCold');
        menuCold = await loadPage(menuUrl, "Boolean(document.getElementById('solo') && !document.getElementById('solo').disabled)", { cold: true });
        stepLog(`menuCold done (${menuCold.elapsedMs}ms)`);
        menuWarm = await loadPage(menuUrl, "Boolean(document.getElementById('solo') && !document.getElementById('solo').disabled)", { cold: false });
        stepLog(`menuWarm done (${menuWarm.elapsedMs}ms)`);
        allErrors.push(...ctx.errors);
      });

      // Browser session 2: Grand Prix cold & warm first race frame
      const prixUrl = `${entryBase}?map=works&shift=prix&mode=solo&tier=${tier}&pick=flatbed`;
      const prixReadyExpr = "Boolean((document.getElementById('gp') && document.getElementById('stage')?.hidden) || document.querySelector('#actions .go'))";
      await withChrome(`${label}-prixload`, srv.origin, async ctx => {
        const { loadPage } = makeHelpers(ctx);
        stepLog('prixCold');
        prixCold = await loadPage(prixUrl, prixReadyExpr, { cold: true });
        stepLog(`prixCold done (${prixCold.elapsedMs}ms)`);
        prixWarm = await loadPage(prixUrl, prixReadyExpr, { cold: false });
        stepLog(`prixWarm done (${prixWarm.elapsedMs}ms)`);
        allErrors.push(...ctx.errors);
      });

      // Browser session 3: Grand Prix solo live steady-state (8 crews)
      await withChrome(`${label}-prix`, srv.origin, async ctx => {
        const { loadPage, measureSteadyFrames } = makeHelpers(ctx);
        await loadPage(prixUrl, prixReadyExpr, { cold: false });
        await ctx.evaluate("if (document.querySelector('#actions .go') && !document.getElementById('stage')?.hidden) document.querySelector('#actions .go').click()");
        await pause(250);
        await ctx.key('KeyE', 'keyDown'); await pause(80); await ctx.key('KeyE', 'keyUp');
        await pause(1200);
        await ctx.key('KeyW', 'keyDown');
        await pause(1000);
        stepLog('prixSolo measure');
        prixSolo = await measureSteadyFrames(sampleMs);
        await ctx.key('KeyW', 'keyUp');
        allErrors.push(...ctx.errors);
      });

      // Browser session 4: Split-screen (2P Works)
      await withChrome(`${label}-split`, srv.origin, async ctx => {
        const { loadPage, measureSteadyFrames } = makeHelpers(ctx);
        const splitUrl = `${entryBase}?map=works&shift=driven&mode=split&tier=${tier}&pick=flatbed&other=broom&seed=384`;
        stepLog('splitLoad');
        splitLoad = await loadPage(splitUrl, "Boolean(document.querySelector('#drive .go'))", { cold: false });
        await ctx.evaluate("document.querySelector('#drive .go').click()");
        await pause(250);
        await ctx.key('KeyW', 'keyDown'); await ctx.key('ArrowUp', 'keyDown');
        await pause(1200);
        stepLog('splitScreen measure');
        splitScreen = await measureSteadyFrames(sampleMs);
        await ctx.key('KeyW', 'keyUp'); await ctx.key('ArrowUp', 'keyUp');
        allErrors.push(...ctx.errors);
      });
    }

    // Browser session 5: Last Crew Rolling at a busy moment (t = 232 s)
    let rollingBusy = null;
    await withChrome(`${label}-rolling`, srv.origin, async ctx => {
      if (!product) product = ctx.product;
      const { loadPage, measureSteadyFrames } = makeHelpers(ctx);
      const rollingUrl = `${entryBase}?map=works&shift=driven&mode=watch&test=1&bench=${tier}&seed=384`;
      stepLog('rollingLoad');
      await loadPage(rollingUrl, "Boolean(window.row?.sample && window.row?.bench)", { cold: false });
      stepLog('rollingSample(232)');
      await ctx.evaluate('window.row.sample(232).length');
      await pause(300);
      stepLog('rollingBusy measure');
      rollingBusy = await measureSteadyFrames(sampleMs, 'window.row.bench()');
      stepLog('rollingBusy done');
      allErrors.push(...ctx.errors);
    });

    return {
      label,
      product,
      tier,
      cpuThrottle,
      status: 'ran',
      errors: allErrors,
      menuCold,
      menuWarm,
      prixCold,
      prixWarm,
      prixSolo,
      splitLoad,
      splitScreen,
      rollingBusy,
    };
  } finally {
    await srv.close();
  }
}

function fmtMB(bytes) {
  return (bytes / 1048576).toFixed(2) + ' MB';
}

function printSummary(r) {
  const thr = r.cpuThrottle > 1 ? `, cpu=${r.cpuThrottle}x` : '';
  console.log(`\n=== ${r.label.toUpperCase()} (tier=${r.tier}${thr}, status=${r.status}, errors=${r.errors.length}) ===`);
  if (r.menuCold) console.log(`  Menu cold:   ${fmtMB(r.menuCold.httpRawBytes)} raw (${fmtMB(r.menuCold.httpGzipBytes)} gz, ${r.menuCold.httpRequests} req) | ${r.menuCold.elapsedMs} ms | LT=${r.menuCold.longTasks.count} (max ${r.menuCold.longTasks.maxMs} ms) | heap=${r.menuCold.heap.usedMB} MB`);
  if (r.menuWarm) console.log(`  Menu warm:   ${fmtMB(r.menuWarm.httpRawBytes)} raw (${r.menuWarm.httpRequests} req, ${r.menuWarm.cdpCacheHits} cached) | ${r.menuWarm.elapsedMs} ms | LT=${r.menuWarm.longTasks.count} (max ${r.menuWarm.longTasks.maxMs} ms) | heap=${r.menuWarm.heap.usedMB} MB`);
  if (r.prixCold) console.log(`  Race cold:   ${fmtMB(r.prixCold.httpRawBytes)} raw (${fmtMB(r.prixCold.httpGzipBytes)} gz, ${r.prixCold.httpRequests} req) | first frame ${r.prixCold.elapsedMs} ms`);
  if (r.prixWarm) console.log(`  Race warm:   ${fmtMB(r.prixWarm.httpRawBytes)} raw (${r.prixWarm.httpRequests} req, ${r.prixWarm.cdpCacheHits} cached) | first frame ${r.prixWarm.elapsedMs} ms`);
  for (const [name, s] of [['Grand Prix solo (8 crews)', r.prixSolo], ['Split-screen (2P Works)', r.splitScreen], ['Last Crew Rolling (busy t=232s)', r.rollingBusy]]) {
    if (!s) continue;
    const gl = s.gl ? ` | draws/f=${s.gl.drawsPerFrame} (inst=${s.gl.instancedPerFrame}) prog/f=${s.gl.programsPerFrame} texUp=${s.gl.texUploadsTotal} (2D=${s.gl.texImage2D}/sub=${s.gl.texSubImage2D}/3D=${s.gl.texImage3D})` : '';
    console.log(`  ${name.padEnd(32)} p50=${s.frames.p50} p95=${s.frames.p95} p99=${s.frames.p99} max=${s.frames.max} ms (${s.fps} fps) | LT=${s.longTasks.count} (max ${s.longTasks.maxMs} ms) | heap=${s.heap.usedMB} MB${gl}`);
    if (s.profile) {
      console.log(`    Top CPU (${s.profile.totalHits} samples): ` + s.profile.topSelf.slice(0, 6).map(x => `${x.fn} (${x.pct}%)`).join(', '));
    }
  }
}

async function main() {
  if(args.includes('--cine')){await import('./cine.mjs');return}
  mkdirSync(resolve('checks/out'), { recursive: true });
  const results = {};
  if (wantSingle && existsSync(resolve('Right-of-Way.html'))) {
    results.single = await runSuite('single', resolve('.'), { singleFile: true, tier: tierArg });
    printSummary(results.single);
  }
  if (wantWeb && existsSync(resolve('dist/web/index.html'))) {
    results.web = await runSuite('web', resolve('dist/web'), { singleFile: false, tier: tierArg });
    printSummary(results.web);
  }
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(`\nSaved performance report to ${outPath}`);
  const errs = Object.values(results).flatMap(r => r.errors);
  if (errs.length) {
    console.error('Perf run encountered browser errors:', errs);
    process.exitCode = 1;
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
