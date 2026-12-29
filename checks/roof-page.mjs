// Built-page roof flow, fullscreen world-camera views and persisted replay.
// Run from the XL checkout as: node checks/roof-page.mjs [--phone]
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withChrome } from './web.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const page = resolve(join(here, '../Right-of-Way.html'));
const phone = process.argv.includes('--phone');
const out = process.env.ROOF_SHOTS || `checks/out/roof-page-${phone ? 'phone' : 'desktop'}`;
mkdirSync(out, { recursive: true });

// Same in-game WebGL camera hook used by the dusk renderer rehearsal. It only
// changes the live game's camera for the shot; the exported JPEG is the canvas,
// so no DOM HUD is included.
const probe = `(()=>{const hub=window.__THREE_DEVTOOLS__=new EventTarget(),L=window.look={};
 hub.addEventListener('observe',({detail:o})=>{if(o.render&&o.info&&!L.r){L.r=o;const draw=o.render.bind(o);o.render=(s,c)=>{if(s.children.length>20)L.scene??=s;
  if(L.on&&s===L.scene){const [e,t]=L.on;c.position.set(e[0],e[2],-e[1]);c.lookAt(t[0],t[2],-t[1]);c.fov=50;c.updateProjectionMatrix();for(const k of s.children)if(k.material?.uniforms?.zenith)k.position.copy(c.position)}
  L.cam=c;draw(s,c)}}});
 L.image=()=>{hero.driveKeys([]);const c=document.querySelector('#scene');if(!(c instanceof HTMLCanvasElement))throw Error('scene canvas unavailable');return {w:c.width,h:c.height,jpg:c.toDataURL('image/jpeg',.97).split(',')[1]}};
})()`;

const address = pathToFileURL(page).href + '?light=dusk&intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&bench=constrained&test=1&start=dig-west&seed=5308'+(phone?'&touch=1':'');
const positive = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0;

await withChrome(async ({ call, evaluate: ev, errors, product, waitFor, pause }) => {
  console.log(product, out, phone ? 'emulated touch' : 'desktop');
  if (phone) {
    await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  } else {
    await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }
  await call('Page.addScriptToEvaluateOnNewDocument', { source: probe });

  async function ready() {
    await waitFor('!!window.hero && !!window.look?.r && !window.leaving', 85000);
    await pause(300);
    await ev('performance.now=()=>12345;hero.driveKeys([]);true');
  }
  await call('Page.navigate', { url: address });
  await ready();

  const state = () => ev('hero.state()');
  const stepTo = async (target) => {
    const before = await state();
    assert(target >= before.fairTick, `cannot step backward from ${before.fairTick} to ${target}`);
    const after = await ev(`hero.stepTicks(${target - before.fairTick})`);
    assert.equal(after.fairTick, target, `simulation age ${target}`);
    return after;
  };
  const tap = async (selector) => {
    const at = await ev(`(()=>{const b=document.querySelector(${JSON.stringify(selector)});if(!b)throw Error('missing ${selector}');b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(!r.width||!r.height||!b.contains(document.elementFromPoint(x,y)))throw Error('unreachable ${selector}');return {x,y}})()`);
    if (phone) {
      await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
      await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button: 'left', clickCount: 1 });
      await call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button: 'left', clickCount: 1 });
    }
    await pause(120);
  };
  async function town() {
    if (await ev("document.querySelector('#free').dataset.tray!=='town'")) {
      if (await ev("document.querySelector('#xlMenu').getAttribute('aria-expanded')==='false'")) await tap('#xlMenu');
      await tap('[data-xl-tab="town"]');
    }
    assert.equal(await ev("document.querySelector('#free').dataset.tray"), 'town');
  }
  async function save() {
    await town();
    if (!await ev("document.querySelector('#creek').open")) await tap('#creek > summary');
    if (!await ev("document.querySelector('#hillGauge').open")) await tap('#hillGauge > summary');
    await tap('#hillGauge button');
    const data = await ev("JSON.parse(JSON.parse(localStorage.getItem('row.xl.drive.1')).body)");
    assert(data?.north?.ledger?.roof, 'saved north roof ledger missing');
    return data;
  }
  async function shot(name, eye, target, age) {
    await ev(`look.on=${JSON.stringify([eye, target])};hero.stepTicks(0);true`);
    await pause(180);
    const frame = await ev('look.image()');
    const bytes = Buffer.from(frame.jpg, 'base64');
    assert(frame.w > 300 && frame.h > 300, `${name} canvas is too small`);
    assert(bytes.length > 12000, `${name} canvas image looks blank (${bytes.length} bytes)`);
    writeFileSync(join(out, name + '.jpg'), bytes);
    const s = await state();
    assert.equal(s.fairTick, age, `${name} screenshot age`);
    console.log(name, `${frame.w}x${frame.h}`, bytes.length, 'bytes', 'tick', s.fairTick);
  }
  function checkWetRow(label, data) {
    const roof = data.north.ledger.roof;
    for (const field of ['delivered', 'pending', 'held', 'rain']) assert(positive(roof[field]), `${label}: roof.${field} must be positive; got ${JSON.stringify(roof[field])}`);
    assert(positive(roof.received), `${label}: roof.received must be positive`);
    return roof;
  }

  const initial = await state();
  assert.equal(initial.fairTick, 0, 'fixture should start at tick zero');
  assert.equal(initial.units?.[0]?.t, 'flatbed', 'the requested same flatbed should be active');
  const ordinaryCamera = structuredClone(initial.cameras?.[0]);
  assert(ordinaryCamera, 'ordinary game camera not exposed');

  const source = { e: -72, n: 24.4, u: 5.39 };
  const outfall = { e: -87, n: 18.25, u: -0.0974 };
  // South-facing downspout: eye south of the source. North-bank outfall:
  // eye south of the outlet, looking north across the ditch.
  const views = {
    source: [[-76.2, 17.1, 3.3], [-70, source.n, source.u-.94]],
    outfall: [[-86.55, 17.01, 0.59], [outfall.e, outfall.n+.30, outfall.u+.20]],
  };
  const images = [
    { tick: 300, label: 'before-wet', wet: false },
    { tick: 1968, label: 'peak', wet: true },
    { tick: 2424, label: 'after-rain', wet: false },
  ];
  let at2424;
  for (const age of images) {
    const s = await stepTo(age.tick);
    assert.equal(!!s.weather?.raining, age.wet, `${age.label} rain phase at ${age.tick}`);
    for (const [feature, [eye, target]] of Object.entries(views)) {
      await shot(`${age.label}-${feature}`, eye, target, age.tick);
    }
    const saved = await save();
    assert.equal(saved.fair, age.tick, `${age.label} saved game age`);
    const roof = saved.north.ledger.roof;
    if (!age.wet && age.tick === 300) assert.equal(roof.rain, 0, 'before-wet fixture should have no collected rain');
    if (age.wet) assert(positive(roof.rain), 'peak sample should record roof rain');
    if (age.tick === 2424) {
      checkWetRow('after-rain', saved);
      at2424 = { data: saved, raw: await ev("localStorage.getItem('row.xl.drive.1')") };
    }
    assert.equal(roof.rain,roof.held+roof.pending+roof.received);
    const visible = await ev("look.scene.getObjectByName('Roof drain · discharge stream').visible");
    assert.equal(visible,roof.delivered>0);
    console.log(age.label, JSON.stringify({ roof, raining: s.weather.raining }));
  }

  // Clear the world-camera override, restore the exact normal game camera and
  // prove it is still available before taking one ordinary-frame reference.
  await ev(`look.on=null;hero.setCamera(0,${JSON.stringify(ordinaryCamera)});hero.stepTicks(0);true`);
  const resetCamera = await ev('hero.state().cameras[0]');
  assert.deepEqual(resetCamera, ordinaryCamera, 'ordinary camera did not restore exactly');
  await pause(180);
  const ordinaryImage = await ev('look.image()');
  writeFileSync(join(out, 'after-rain-ordinary-camera.jpg'), Buffer.from(ordinaryImage.jpg, 'base64'));

  assert(at2424, 'missing post-rain checkpoint');
  const preRestoreTruck = at2424.data.units[0];
  const branchA = await stepTo(2544);
  const uninterrupted = await save();
  assert.equal(branchA.units[0].t, preRestoreTruck.t, 'truck identity changed during continuation');
  const uninterruptedNorth = uninterrupted.north;

  // Rewind only to the complete checkpoint produced by the game's own save
  // button at tick 2424, reload the actual file page, and replay the same ticks.
  await ev(`localStorage.setItem('row.xl.drive.1',${JSON.stringify(at2424.raw)});window.leaving=true;true`);
  await call('Page.reload');
  await ready();
  assert.equal((await state()).fairTick, 2424, 'actual reload did not restore the saved tick');
  const restored = await save();
  assert.deepEqual(restored.north, at2424.data.north, 'north roof ledger differs after reload');
  assert.equal(restored.units[0].t, preRestoreTruck.t, 'saved truck identity changed on reload');
  const branchB = await stepTo(2544);
  const replayed = await save();
  assert.deepEqual(replayed.north, uninterruptedNorth, 'replayed roof/watershed differs from uninterrupted continuation');
  assert.equal(branchB.units[0].t, preRestoreTruck.t, 'restored truck identity changed during continuation');

  const beforeDrive = await state();
  await ev("hero.driveKeys([[120,1,0]]);true");
  const afterDrive = await state();
  assert.equal(afterDrive.units[0].t, preRestoreTruck.t, 'same truck did not remain in control');
  assert.notDeepEqual(afterDrive.units[0].pose, beforeDrive.units[0].pose, 'same truck failed to respond to drive input');
  assert.deepEqual(errors, [], 'Chrome errors');
  console.log('Roof source/outfall views, actual save/reload, deterministic continuation and same-truck drive passed.');
});
