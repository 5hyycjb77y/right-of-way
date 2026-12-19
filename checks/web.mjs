import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, relative, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

// Hosted web build gate (WEB-1):
// 1. Verifies every file in dist/web is strictly < 25 MiB (Cloudflare limit).
// 2. Verifies manifest.json and _headers completeness and sha256/size integrity.
// 3. Serves dist/web via local Node http and verifies in headless Chrome:
//    - Menu shell < 256 KiB raw and /?room=<code> query preservation (NET-1 contract)
//    - Low preset + touch overlay (?tier=low&touch=1)
//    - Grand Prix full 18,158-tick replay matches pinned checks/fixtures/prix*.json.gz byte-for-byte
const ROOT = resolve('dist/web');
const MAX_CF_BYTES = 25 * 1024 * 1024;
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
};

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (entry.isFile()) out.push(p);
  }
  return out;
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function verifyStaticOutput() {
  assert.ok(existsSync(join(ROOT, 'index.html')), 'dist/web/index.html missing');
  assert.ok(existsSync(join(ROOT, 'manifest.json')), 'dist/web/manifest.json missing');
  assert.ok(existsSync(join(ROOT, '_headers')), 'dist/web/_headers missing');

  const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));
  const headersText = readFileSync(join(ROOT, '_headers'), 'utf8');
  assert.match(headersText, /\/assets\/\*[\s\S]*immutable/, '_headers must mark /assets/* immutable');
  assert.match(headersText, /\/index\.html[\s\S]*max-age=/, '_headers must set short cache on /index.html');

  const diskFiles = walk(ROOT).map(p => relative(ROOT, p).replaceAll('\\', '/')).sort();
  let maxBytes = 0;
  let maxFile = '';
  for (const rel of diskFiles) {
    const abs = join(ROOT, rel);
    const bytes = statSync(abs).size;
    assert.ok(bytes < MAX_CF_BYTES, `File ${rel} (${bytes} bytes) exceeds 25 MiB Cloudflare limit`);
    if (bytes > maxBytes) { maxBytes = bytes; maxFile = rel; }
    if (rel === 'manifest.json') continue;
    const entry = manifest.files[rel];
    assert.ok(entry, `Disk file ${rel} missing from manifest.json`);
    assert.equal(entry.bytes, bytes, `Size mismatch in manifest for ${rel}`);
    assert.equal(entry.sha256, sha256(readFileSync(abs)), `SHA-256 mismatch in manifest for ${rel}`);
  }

  // Every manifest file and asset must exist on disk.
  for (const rel of Object.keys(manifest.files)) {
    assert.ok(existsSync(join(ROOT, rel)), `Manifest file ${rel} missing on disk`);
  }
  for (const [key, rel] of Object.entries(manifest.assets)) {
    assert.ok(existsSync(join(ROOT, rel)), `Manifest asset ${key} -> ${rel} missing on disk`);
    assert.ok(manifest.files[rel], `Manifest asset ${key} -> ${rel} missing from manifest.files`);
  }
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes(manifest.entry), `index.html does not reference manifest entry ${manifest.entry}`);
  assert.ok(html.includes('id="row-assets"'), 'index.html missing #row-assets manifest tag');

  return { fileCount: diskFiles.length, maxFile, maxBytes, manifest };
}

function startServer() {
  let reqBytes = 0;
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
    const rel = normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
    const abs = join(ROOT, rel);
    if (!existsSync(abs) || !statSync(abs).isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const body = readFileSync(abs);
    reqBytes += body.length;
    res.writeHead(200, {
      'Content-Type': MIME[extname(abs)] ?? 'application/octet-stream',
      'Cache-Control': pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=60, must-revalidate',
      'Content-Length': String(body.length),
    });
    res.end(body);
  });
  return new Promise((res, rej) => {
    server.on('error', rej);
    server.listen(0, '127.0.0.1', () => res({
      origin: `http://127.0.0.1:${server.address().port}`,
      resetBytes() { reqBytes = 0; },
      getBytes() { return reqBytes; },
      close() { return new Promise(r => server.close(() => r())); },
    }));
  });
}

async function withChrome(fn,{visible=false,software=false}={}) {
  const profile = mkdtempSync(join(tmpdir(), 'row-web-gate-'));
  const proc = spawn(chrome, [
    visible?'--new-window':'--headless=new', '--enable-automation', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--log-level=3',
    ...(software?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]),
    '--user-data-dir=' + profile, '--remote-debugging-pipe',
    '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows', '--disable-component-update',
    '--window-size=1280,800', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  let seq = 0, buffer = '';
  const exited = once(proc, 'exit');
  const pending = new Map();
  const errors = [];
  proc.stdio[4].setEncoding('utf8');
  proc.once('exit', (code, signal) => {
    for (const cb of [...pending.values()]) cb({ error: { message: 'Chrome exited', code, signal } });
    pending.clear();
  });
  proc.stdio[4].on('data', chunk => {
    buffer += chunk;
    for (let i; (i = buffer.indexOf('\0')) >= 0;) {
      const msg = JSON.parse(buffer.slice(0, i));
      buffer = buffer.slice(i + 1);
      if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); continue; }
      if (msg.method === 'Runtime.exceptionThrown' || (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error')) {
        const detail = msg.params.exceptionDetails?.exception?.description
          || msg.params.args?.map(a => a.value ?? a.description).join(' ')
          || JSON.stringify(msg.params);
        errors.push(detail);
        console.error('Browser error:', detail.slice(0, 1000));
      }
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    if (proc.exitCode !== null || proc.signalCode !== null) return rej(Error('Chrome exited'));
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); rej(Error(`${method} timed out`)); }, 120000);
    pending.set(id, m => { clearTimeout(timer); m.error ? rej(Error(JSON.stringify(m.error))) : res(m.result); });
    proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
  const pause = ms => new Promise(r => setTimeout(r, ms));
  try {
    const product = (await send('Browser.getVersion')).product;
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params = {}) => send(method, params, sessionId);
    await call('Runtime.enable');
    await call('Page.enable');
    await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    const evaluate = async expression => {
      const r = await call('Runtime.evaluate', { expression, userGesture: true, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'evaluation failed');
      return r.result.value;
    };
    const waitFor = async (expr, timeoutMs = 45000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (await evaluate(expr)) return;
        await pause(40);
      }
      throw Error(`Timed out waiting for ${expr}`);
    };
    async function profile(){
      const {browserContextId}=await send("Target.createBrowserContext");
      const {targetId}=await send("Target.createTarget",{url:"about:blank",browserContextId,newWindow:true});
      const {sessionId}=await send("Target.attachToTarget",{targetId,flatten:true});
      const call=(m,p)=>send(m,p,sessionId);
      const evaluate=async expression=>{
        const r=await call("Runtime.evaluate",{expression,userGesture:true,returnByValue:true,awaitPromise:true});
        if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);
        return r.result.value;
      };
      async function waitFor(expr,timeout=45000){
        const end=Date.now()+timeout;
        while(Date.now()<end){if(await evaluate(expr))return;await pause(50)}
        throw Error("Timeout "+expr+" "+await evaluate("document.body.innerText.slice(-400)"));
      }
      await call("Page.enable");await call("Runtime.enable");
      return {call,evaluate,waitFor,product,pause,close:()=>send("Target.disposeBrowserContext",{browserContextId})};
    }
    await fn({ product, call, evaluate, waitFor, pause, errors, profile });
    assert.deepEqual(errors, [], `Browser errors encountered: ${errors.join('; ')}`);
  } finally {
    if (proc.exitCode === null) await send('Browser.close').catch(() => {});
    await exited;
    proc.stderr.destroy();
    rmSync(profile, { force: true, recursive: true, maxRetries: 4, retryDelay: 250 });
  }
}

export async function checkPreview(origin){
  const headers={'User-Agent':'Discordbot/2.0'};
  const request=async suffix=>(await fetch(origin+suffix,{headers})).text();
  const page=await request('/?room='+'a'.repeat(32)+'#ticket=never-on-the-wire');
  assert.equal(page,await request('/'));
  const tags=page.split('</head>')[0].split('\n').filter(l=>/^<(meta|link) .*?(og:|twitter:|description|theme-color|icon)/.test(l));
  for(const key of ['og:title','og:description','og:url','og:image','twitter:card','theme-color','apple-touch-icon','icon'])
    assert(tags.some(line=>line.includes('"'+key+'"')),key);
  assert(!tags.join('').includes('ticket'));
  for(const line of tags.filter(t=>/="(og:image|icon|apple-touch-icon)"/.test(t))){
    const url=new URL(line.match(/(?:href|content)="([^"]+)"/)[1],origin);
    const response=await fetch(origin+url.pathname,{headers});
    assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/^image\//);
  }
  console.log(tags.join('\n'));
}

async function main() {
  const staticReport = verifyStaticOutput();
  const srv = await startServer();
  try {
    await checkPreview(srv.origin);
    let menuBytes = 0;
    let gpTicks = 0;
    let gpEvents = 0;
    let product = '';

    // Session 1: Menu shell size + /?room= preservation + Low preset & touch controls smoke
    await withChrome(async ctx => {
      product = ctx.product;
      srv.resetBytes();
      await ctx.call('Page.navigate', { url: `${srv.origin}/` });
      await ctx.waitFor("Boolean(window.row?.ready && document.getElementById('solo') && !document.getElementById('solo').disabled)");
      menuBytes = srv.getBytes();
      assert.ok(menuBytes < 256 * 1024, `Menu initial transfer too large: ${menuBytes} bytes`);
      assert.ok(await ctx.evaluate("Boolean(document.getElementById('net-create'))"), 'menu must offer Online rooms');
      // Verify Low preset option exists in #tier dropdown.
      const tierValues = await ctx.evaluate("Array.from(document.getElementById('tier').options).map(o => o.value)");
      assert.ok(tierValues.includes('low') && tierValues.includes('auto'), 'Menu quality selector must include auto and low');

      await ctx.call('Page.navigate',{url:srv.origin+'/?touch=1&mode=solo&shift=free&intro=0'});
      await ctx.waitFor("window.row?.ready && !document.getElementById('lobby').hidden");
      assert(await ctx.evaluate("!document.querySelector('[data-mode-tile=free],#event option[value=free],#free') && !!document.getElementById('net-create')"));
      // A room link skips the menu and opens the room lobby (NET-1/2, ROYALE-NET).
      // The lobby chunk loads only here; this static server has no room Worker behind it.
      await ctx.call('Page.navigate', { url: `${srv.origin}/?room=TEST42` });
      await ctx.waitFor("Boolean(document.getElementById('net') && document.getElementById('lobby').hidden)");
      assert.equal(await ctx.evaluate("new URLSearchParams(location.search).get('room')"), 'TEST42', '/?room=<code> must be preserved');

      // Smoke test Low preset + touch controls overlay in Grand Prix solo (MENU-1: straight to grid, no pre-race wall).
      await ctx.call('Page.navigate', { url: `${srv.origin}/?map=works&shift=prix&mode=solo&tier=low&touch=1&pick=flatbed` });
      await ctx.waitFor("Boolean(!document.getElementById('cineHud') && document.getElementById('gp') && document.getElementById('stage')?.hidden && document.getElementById('touchPad') && !document.getElementById('touchPad').hidden)");
    });

    // Session 2: Grand Prix replay determinism from dist/web over local Node HTTP
    await withChrome(async ctx => {
      await ctx.call('Page.navigate', {
        url: `${srv.origin}/?map=works&mode=watch&test=1&bench=constrained&shift=prix&pick=flatbed`,
      });
      await ctx.waitFor('Boolean(window.row?.ready && window.row?.prix)');
      const endTick = await ctx.evaluate('window.row.endTick()');
      await ctx.evaluate(`window.row.prix(${endTick}).length`);
      const actualTrace = await ctx.evaluate('window.row.trace');
      const actualTape = JSON.parse(await ctx.evaluate('window.row.tape()'));

      const expectedTrace = JSON.parse(gunzipSync(readFileSync(resolve('checks/fixtures/prix-ticks.json.gz'))));
      const expectedTape = JSON.parse(gunzipSync(readFileSync(resolve('checks/fixtures/prix.json.gz'))));

      assert.equal(actualTrace.length, expectedTrace.length, 'Grand Prix tick count mismatch');
      assert.deepEqual(actualTrace, expectedTrace, 'Grand Prix per-tick hashes diverged on dist/web');
      assert.equal(actualTape.final, expectedTape.final, 'Grand Prix final fingerprint diverged on dist/web');
      assert.deepEqual(actualTape.events, expectedTape.events, 'Grand Prix events diverged on dist/web');
      gpTicks = actualTrace.length;
      gpEvents = actualTape.events.length;
    });

    // Session 3: Launch Crossdock 8 Capture the Beacon and every other mode x map in dist/web
    // so no blank screen or circular-init failure can get past all.sh.
    const matchReady = "Boolean(document.getElementById('lobby')?.hidden && !document.getElementById('hud')?.hidden && window.row?.ready && document.getElementById('scene')?.width > 0)";
    const matrix = [
      ['crossdock/capture-the-beacon', '/?mode=solo&map=crossdock&shift=capture-the-beacon&tier=low', matchReady],
      ['crossdock/yard-tag', '/?mode=solo&map=crossdock&shift=yard-tag&tier=low', matchReady],
      ['crossdock/infection', '/?mode=solo&map=crossdock&shift=infection&tier=low', matchReady],
      ['crossdock/commissioning', '/?mode=solo&map=crossdock&shift=commissioning&tier=low', matchReady],
      ['works/driven', '/?mode=solo&map=works&shift=driven&tier=low', "Boolean(document.getElementById('lobby')?.hidden && document.getElementById('drive') && document.getElementById('scene')?.width > 0)"],
      ['works/royale', '/?mode=solo&map=works&shift=royale&tier=low', "Boolean(document.getElementById('lobby')?.hidden && document.getElementById('rolling')?.querySelector('canvas'))"],
      ['works/free', '/?mode=solo&map=works&shift=free&tier=low&pick=ambulance&other=pumper', "Boolean(document.getElementById('lobby')?.hidden && document.getElementById('free') && document.getElementById('scene')?.width > 0)"],
      ['works/toys', '/?mode=solo&map=works&shift=toys&tier=low', "Boolean(document.getElementById('lobby')?.hidden && document.querySelector('section#signals canvas') && document.getElementById('scene')?.width > 0)"],
      ['works/capture-the-beacon', '/?mode=solo&map=works&shift=capture-the-beacon&tier=low', matchReady],
      ['works/yard-tag', '/?mode=solo&map=works&shift=yard-tag&tier=low', matchReady],
      ['works/infection', '/?mode=solo&map=works&shift=infection&tier=low', matchReady],
      ['works/the-pour', '/?mode=solo&map=works&shift=the-pour&tier=low', matchReady],
      ['works/certified-time-trial', '/?mode=solo&map=works&shift=certified-time-trial&tier=low', matchReady],
      ['works/relay', '/?mode=watch&map=works&shift=relay&tier=low', matchReady],
      ['works-xl', '/?map=works-xl', "Boolean(document.getElementById('lobby')?.hidden && document.getElementById('xl'))"],
    ];
    for (const [label, path, readyExpr] of matrix) {
      await withChrome(async ctx => {
        // Keep each launch cold and advance the intro clock only. The dedicated
        // cinema gate in all.sh runs the full-length cut and checks the fold.
        await ctx.call('Page.navigate', { url: `${srv.origin}${path}&cine=1&cineSpeed=4` });
        try {
          await ctx.waitFor(`!document.getElementById('cineHud') && (${readyExpr})`, 45000);
        } catch (err) {
          throw new Error(`${label} failed (${err.message})`);
        }
        const centerErr = await ctx.evaluate("document.getElementById('center')?.textContent || ''");
        assert.ok(!/Error:/i.test(centerErr), `${label} surfaced error in #center: ${centerErr}`);
      });
    }

    console.log(
      `web gate ok (${product}): ${staticReport.fileCount} files (<25 MiB, max ${staticReport.maxFile} ${(staticReport.maxBytes / 1048576).toFixed(2)} MiB), ` +
      `menu ${(menuBytes / 1024).toFixed(1)} KiB, room link opens the lobby, Low+touch ok, ${matrix.length + 1} mode x map launches ok, Grand Prix ${gpTicks} ticks & ${gpEvents} events matched`
    );
  } finally {
    await srv.close();
  }
}

export {startServer,withChrome};
if(resolve(process.argv[1]??"")===import.meta.filename)main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
