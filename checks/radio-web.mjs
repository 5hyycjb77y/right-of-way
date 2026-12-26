import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {startServer,withChrome} from "./web.mjs";

const read = rel => JSON.parse(readFileSync("dist/web/"+rel,"utf8"));
const data = read(read("manifest.json").assets["radio/tracks.json"]);
const at = (station,index) => {
  const ids=data.stations[station].tracks;
  const track=data.tracks.find(t=>t.id===ids[index%ids.length]);
  assert(track,"Missing track in "+station);
  return track;
};
const first=at("site-radio",0), chump=at("chump-fm",0), second=at("chump-fm",1);
const srv = await startServer();
try {
  for (const fallback of [false,true]) await withChrome(async ({call,evaluate,waitFor,product,errors}) => {
    await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:2,mobile:true});
    if (fallback) {
      await call("Network.enable");
      await call("Network.setBlockedURLs",{urls:["*radio-*.ogg"]});
    }
    await call("Page.addScriptToEvaluateOnNewDocument",{source:`
      const orig = AudioContext.prototype.createMediaElementSource;
      AudioContext.prototype.createMediaElementSource = function(media) {
        window.fmStreams ??= [];
        window.fmStreams.push(media);
        return orig.call(this,media);
      };
    `});
    await call("Page.navigate",{url:srv.origin+"/"});
    await waitFor("window.row?.ready && !document.getElementById('solo').disabled");
    const click = id => evaluate("document.getElementById("+JSON.stringify(id)+").click()");
    await click("gearBtn");
    await waitFor("!document.getElementById('fm').hidden && !document.getElementById('fmNext').disabled && document.getElementById('fmStatus').textContent.includes('Listen')");
    assert.equal(await evaluate("document.getElementById('site-radio').getAttribute('aria-pressed')"),"true");
    assert.equal(await evaluate("performance.getEntriesByType('resource').filter(r=>/radio-.*(ogg|m4a)$/.test(r.name)).length"),0);
    assert.equal(await evaluate("document.querySelector('#gearSheet .sheet-card').scrollWidth <= document.querySelector('#gearSheet .sheet-card').clientWidth"),true);
    const heap = async () => {
      await call("HeapProfiler.collectGarbage");
      const {usedSize,backingStorageSize} = await call("Runtime.getHeapUsage");
      return [usedSize,backingStorageSize].map(n=>(n/1048576).toFixed(2));
    };
    const before = await heap();
    await click("fmPlay");
    const radio = "window.fmStreams?.find(m=>/radio-/.test(m.currentSrc||m.src))";
    const score = "(window.fmStreams??[]).filter(m=>!/radio-/.test(m.currentSrc||m.src))";
    await waitFor("("+radio+")?.currentTime > .25 && !("+radio+").paused");
    // While the radio plays, the streamed score is quiet.
    await waitFor(score+".every(m=>m.paused)");
    const current = () => evaluate("("+radio+").currentSrc");
    assert.equal(await current(),srv.origin+"/"+first[fallback?"m4a":"ogg"]);
    assert.equal(await evaluate("navigator.mediaSession.metadata.title"),first.title);
    const after = await heap();
    await click("chump-fm");
    await waitFor("navigator.mediaSession.metadata?.title === "+JSON.stringify(chump.title)+" && !("+radio+").paused");
    await click("fmNext");
    await waitFor("navigator.mediaSession.metadata?.title === "+JSON.stringify(second.title));
    await click("site-radio");
    await waitFor("navigator.mediaSession.metadata?.title === "+JSON.stringify(first.title));
    await click("fmNext");
    await waitFor("navigator.mediaSession.metadata?.title === "+JSON.stringify(at("site-radio",1).title)+" && !("+radio+").paused");
    await click("fmPlay");
    assert.equal(await evaluate("window.fmStreams.filter(m=>/radio-/.test(m.currentSrc||m.src)).length === 1 && ("+radio+").paused"),true);
    // Radio off: the menu's garage loop comes back.
    await waitFor(score+".some(m=>['ogg','m4a'].some(x=>m.currentSrc.endsWith(JSON.parse(document.getElementById('row-assets').textContent)['audio/cue.garage.'+x])) && !m.paused)");
    assert.deepEqual(errors,[]);
    console.log(product, "390×844", fallback?"AAC fallback":"Ogg", "MiB [JS heap, backing storage]",before,"→",after,"→",await heap());
  });
} finally { await srv.close(); }
