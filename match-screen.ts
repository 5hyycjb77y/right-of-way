import {WALK_CIRCLE_RULE} from "./avatar/walk-rule";
import {fleet,closest,BOARD_TICKS,signs,controls as switches} from "./spine/boarding";
import {newMatch,idle,type Game,type MatchOptions} from "./spine/match";
import {crewPanel,personalSpec} from "./crew-panel";
import {crewLooks,type BodyMode} from "./crew-state";
import {loadMatchKit} from "./crew-assets";
import {roster} from "./spine/bots";
import {SURF_VERSION} from "./physics/surface";
import {lastSurface} from "./physics/yard-surface";
import {WorkerReceiptNotRechecked} from "./mech/replay-worker";
import {parseReplay,readReplayBlob,serializeReplay} from "./spine/replay-bounds";
import {encode,checkpoint,digest,continuation} from "./spine/history";
import {collectSpine} from "./spine/findings-spine";
import {findingsJson} from "./spine/findings";
import {Button,type Input,type CrewState,type Match} from "./spine/contract";
import {garage,walker} from "./garage";
import {workerDispatch} from "./mech/trap-worker";
import {rebuildOverwatch,svgClientToPaper,modelPointToPaper} from "./mech/overwatch";
import {createView} from "./view";
import {portals} from "./mech/safety";
import {PADS} from "./game";
import {startingGrid,seatDef} from "./seats";
import {chair} from "./chair";
import {drawWorksPlan} from "./works-hud";
import {drawWorksSheet} from "./works-plan";
import {saveRecord,validateArena} from "./spine/record";
import {mountHighlight} from "./highlights/player";
import {yardHighlight} from "./highlights/yard";
import type {YardRadio} from "./sound";
import {setVerdict,type setupAccess} from "./access/panel";
import {actions,keyboard,applyDriveLatch,keyLabel,translateKey,verdictOf,type Action} from "./access/settings";
import {signal} from "./access/cues";
import {runAfterPaintModelChecks} from "./boot/after-paint";
import type {Survey} from "./earthwork";
import {DIG_SITE} from "./dig/site";
import {readBox} from "./mech/toys/solids";
import {modeLeaderboards,modeResult} from "./mode-host";
import {createDirectorState,updateWatchDirector} from "./director";
import {assetUrl,hideBootProgress,showBootProgress,yieldToPaint} from "./web/assets";
import type {QualityPreset} from "./render/quality";
import {mountTouchControls,touchHelp} from "./web/touch";
import {bearing,yardAction,type Target} from "./web/actions";
import {crossdockToyTargets} from "./toybox/crossdock";
import {BRIDGE_SITE} from "./mech/toys/bridge";
import {SCISSOR_SITE} from "./mech/toys/scissor";

export interface MatchHostContext {
  arena: "works" | "crossdock";
  isWorks: boolean;
  mode: string;
  bench: string | null;
  testing: boolean;
  quality: QualityPreset | "auto";
  shiftValue: string;
  bodyModeValue: BodyMode;
  pickValue: string;
  otherValue: string;
  matchChoice: () => MatchOptions;
  districtNames: Record<string, string>;
  radio: YardRadio;
  access: ReturnType<typeof setupAccess>;
  setAccessHandlers: (onChange: () => void, onOpen: () => void) => void;
  query: URLSearchParams;
  navigate: (mode: string, map?: string) => void;
  venueControls: (works: boolean) => void;
  showRules: () => void;
  updateStats: () => void;
  initialReplayFile?: File;
}

const $=(id:string)=>document.getElementById(id)!;
const select=(id:string)=>$(id) as HTMLSelectElement;
const arenaName=(m:Match)=>m.state.options.map==="works"?"The Works":"Crossdock 8";

function spawnTrapWorker(): Worker {
  const hosted = assetUrl("worker/trap-entry.js");
  if (hosted) return new Worker(hosted);
  const url = URL.createObjectURL(new Blob(["__TRAP_BUNDLE__"], { type: "text/javascript" }));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  return worker;
}

export async function launchMatch(host: MatchHostContext) {
  const { arena, isWorks, mode, bench, testing, quality, radio, access, query, districtNames, navigate, venueControls, showRules, updateStats } = host;
  const postLines: unknown[] = [];
  let firstLitMs = 0, disposePortrait: (() => void) | undefined;
  let direct = mode === "watch" && !bench && host.shiftValue !== "relay";
  let director = createDirectorState("amber-1");
  const dispatchTrap = workerDispatch(spawnTrapWorker());
  let overtimePlayed = false;
  let game: Game, view: ReturnType<typeof createView>, ids = ["amber-1"];
  let started = false, paused = false, ended = false, blackout = false, ready = false, demo = false;
  let countdown = mode && !bench ? 3 : 0, last = 0, debt = 0, frames = 0;
  const keys = new Set<string>(), taps = new Set<string>(), driveLatches = new Set<string>();
  const crankLatches: (string | undefined)[] = [];
  let lookYaw = 0, lookPitch = 0, lookDrag: { id: number; x: number; y: number } | undefined;
  let cueSeen = 0, cueUntil = 0, lastCue = "", lastCount = -1, cuePriority = 0;
  const cueAnchors = new Map(portals.map(p => [p.id, { x: p.x, y: p.y }]));
  const team = ["#ff9448", "#58ecd7"];
  const canvas = $("scene") as HTMLCanvasElement;
  let playback: any = null, review = "";
  let paper: { x: number; y: number } | undefined;
  let returnToCab = 0, activeTool = "", busy = false;

  function releaseControls() { keys.clear(); taps.clear(); driveLatches.clear(); crankLatches.length = 0; lookDrag = undefined; }
  const key = (a: Action) => keyLabel(access.options.bindings[a]);
  function shortcut(code: string) {
    const a = actions.find(k => keyboard[k][1] === code);
    return a ? key(a) : keyLabel(code);
  }
  function syncCamera() { view?.setAccessCamera({ fov: access.options.fov, reduceMotion: access.options.reduceMotion, yaw: lookYaw, pitch: lookPitch }); }
  function syncSound() { radio.setEnabled(access.options.soundEnabled); radio.voice?.captions(access.options.captions); $("sound").textContent = radio.enabled ? "Sound on" : "Sound off"; }
  function sound() { access.setSound(!radio.enabled); syncSound(); }
  function refreshShortcuts() {
    showRules();
    for (const [id, label, code] of [["crossing", "Train", "KeyX"], ["bay", "Bays", "KeyO"], ["batch", "Mixer", "KeyP"], ["transfer", "Transfer", "KeyT"], ["towerPick", "Pick", "KeyB"], ["trench", "Cut", "KeyG"], ["ladle", "Ladle", "KeyY"], ["forgePower", "Power", "KeyU"]]) {
      $(id).textContent = label + " " + shortcut(code);
    }
    const controls = $("bindingHint"), works = game?.m.state.options.map === "works" || (!game && isWorks);
    const line = (title: string, names: Action[]) => title + " · " + names.map(a => key(a)).join("  /  ");
    controls.textContent = [
      line("Board or leave · Amber / Teal", ["board", "board2"]),
      works ? line("Amber · drive, steer, laser, use, mast", ["forward", "back", "left", "right", "laser", "use", "mast"]) : line("Amber · drive, steer, laser, foam, use, mast", ["forward", "back", "left", "right", "laser", "foam", "use", "mast"]),
      works ? line("Teal · drive, steer, laser, use, mast", ["forward2", "back2", "left2", "right2", "laser2", "use2", "mast2"]) : line("Teal · drive, steer, laser, foam, use, mast", ["forward2", "back2", "left2", "right2", "laser2", "foam2", "use2", "mast2"]),
      works ? line("Plan, sound, pause, watcher, director", ["plan", "sound", "pause", "spectator", "director"]) : line("Plan, mains, tower, sound, pause, watcher, director", ["plan", "mains", "tower", "sound", "pause", "spectator", "director"]),
      works ? line("Bridge, lift, gate", ["bridge", "lift", "gate"]) : line("Dig, bridge, lift, gate, trench box", ["dig", "bridge", "lift", "gate", "shield"]),
      works ? "Works · " + [["Train", "KeyX"], ["Bay", "KeyO"], ["Mixer", "KeyP"], ["Transfer", "KeyT"], ["Pick", "KeyB"], ["Trench", "KeyG"], ["Ladle", "KeyY"], ["Power", "KeyU"]].map(([label, code]) => label + " " + shortcut(code)).join("  /  ") : ""
    ].join("\n").trimEnd();
    for (const [id, label, a] of [["map", "Plan", "plan"], ["pause", "Pause", "pause"], ["bridge", "Bridge", "bridge"], ["lift", "Lift", "lift"], ["gate", "Gate", "gate"], ["shield", "Trench box", "shield"]] as const) $(id).textContent = label + " · " + key(a);
    $("director").textContent = (access.options.reduceMotion ? "Auto cuts off" : direct ? "Auto" : "Manual") + " · " + key("director");
    ($("director") as HTMLButtonElement).disabled = access.options.reduceMotion;
    $("closeplan").title = "Plan · " + key("plan");
    $("dig").textContent = (game?.m.state.earthwork?.open ? "Backfill" : "Dig") + " · " + key("dig");
  }

  host.setAccessHandlers(() => { releaseControls(); syncCamera(); syncSound(); refreshShortcuts(); }, () => { releaseControls(); radio.quiet(); });

  const canLook = () => started && !paused && !ended && !access.open && $("sheet").hidden;
  canvas.addEventListener("pointerdown", e => {
    if (e.button !== 0 || !canLook() || lookDrag) return;
    if (activeTool) view.focus();
    lookDrag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", e => {
    if (!lookDrag || lookDrag.id !== e.pointerId || !canLook()) return;
    lookYaw = Math.max(-1.65, Math.min(1.65, lookYaw - (e.clientX - lookDrag.x) * .003 * access.options.lookX / 100));
    lookPitch = Math.max(-.65, Math.min(.65, lookPitch - (e.clientY - lookDrag.y) * .003 * access.options.lookY / 100 * (access.options.invertY ? -1 : 1)));
    lookDrag.x = e.clientX; lookDrag.y = e.clientY; syncCamera();
  });
  canvas.addEventListener("lostpointercapture", () => { lookDrag = undefined; });
  canvas.addEventListener("dblclick", () => { if (!canLook()) return; if (activeTool) view.focus(); lookYaw = 0; lookPitch = 0; syncCamera(); });

  const fileInput = $("take") as HTMLInputElement;
  async function loadReplayFile(file: File) {
    if (busy || started) return;
    busy = true;
    try {
      const crews = roster(), record = parseReplay(await readReplayBlob(file), crews.map(c => c.id), [...garage, walker, chair].map(d => d.type));
      if (record.format === "right-of-way/3") throw Error("Historical v0.3 archive · use the included Node verifier to check the original rules.");
      if (!["right-of-way/4", "right-of-way/4-surface-1"].includes(record.format) || !Number.isInteger(record.seed) || record.roster?.length !== crews.length || !record.inputs?.length || record.inputs.length > 25200 || !record.final || !Array.isArray(record.worker) || record.policy !== game.m.state.policy || !Array.isArray(record.events) || record.hashes?.length !== Math.floor(record.inputs.length / 300)) throw Error("Choose a v0.4 replay with at least one tick.");
      for (const [i, c] of crews.entries()) {
        const r = record.roster[i]; if (r.id !== c.id) throw Error("The replay uses a different roster.");
        c.def = seatDef(r.type, record.map); c.human = !!r.human; c.mast = c.def.mast?.loweredTop ?? 0;
      }
      if (record.inputs.some((f: any) => crews.some(c => !f[c.id] || !Number.isFinite(f[c.id].throttle) || !Number.isFinite(f[c.id].steer)))) throw Error("Missing recorded controls.");
      const next = await newMatch(record.seed, crews, undefined, record.worker, record.options);
      try { validateArena(record, next.m); next.warmup(); } catch (e) { next.close(); throw e; }
      game.close(); view.dispose(); game = next; playback = record;$("hud").classList.remove("thumb");
      ids = crews.filter(c => c.human).map(c => c.id).slice(0, 2); if (!ids.length) ids = [crews[0].id];
      const chosen = select("tier").value;
      const tierForView: QualityPreset | "auto" = chosen === "low" || chosen === "constrained" || chosen === "standard" || chosen === "auto" ? chosen : quality;
      view = createView($("scene") as HTMLCanvasElement, tierForView, game.m);
      syncCamera(); releaseControls(); cueSeen = 0; cueUntil = 0; lastCue = ""; lastCount = -1; cuePriority = 0; radio.reset(); overtimePlayed = false;
      venueControls(record.map === "works"); refreshShortcuts(); started = true; $("lobby").hidden = true; $("hud").hidden = false; $("yard").hidden = true; $("stationLabel").textContent = "REPLAY   /   " + arenaName(game.m); makePanels();
    } catch (e) { $("load").textContent = String(e); }
    finally { fileInput.value = ""; busy = false; }
  }
  $("loadReplay").onclick = () => fileInput.click();
  fileInput.onchange = () => { const f = fileInput.files?.[0]; if (f) void loadReplayFile(f); };

  function dialog(show: boolean) {
    paused = show; releaseControls(); $("dialog").hidden = !show; if (show) {radio.quiet();if(!ended){radio.voice?.hush();radio.score.pause()}} else radio.score.resume();
    $("title").textContent = ended ? (game.m.scores[0] === game.m.scores[1] ? "Draw" : game.m.scores[0] > game.m.scores[1] ? "Amber wins" : "Teal wins") + "   " + game.m.scores.join(" – ") : started ? "Shift paused" : "How to play";
    if (ended && game.m.modeState.mode === "commissioning") $("title").textContent = game.m.scores[0] + " stamps earned";
    if (ended) {
      const result = modeResult(game.m);
      if (result.winner === "surveyors") $("title").textContent = "Surveyors win";
      if (game.m.modeState.mode === "yard-tag" && game.m.modeState.config.variant === "infection" && result.winner !== "surveyors")
        $("title").textContent = result.draw ? "Runners survive" : (result.winner === "0" ? "Amber" : "Teal") + " survives";
    }
    $("finishes").replaceChildren(); $("finishes").hidden = true;
    if (ended && game.m.modeState.mode === "certified-time-trial") {
      const r = game.m.modeState.state.runs[ids[0]];
      const byClass = modeLeaderboards(game.m) ?? {};
      $("finishes").hidden = false;
      for (const [type, entries] of Object.entries(byClass)) {
        const row = document.createElement("p"); row.className = "small";
        row.textContent = seatDef(type, "works").name + "  /  " + (entries.map(x => x.crew + " · " + (x.ticks / 60).toFixed(2) + " s").join("   ·   ") || "No verified finish");
        $("finishes").append(row);
      }
      $("title").textContent = r?.verifiedTicks != null ? "Verified · " + (r.verifiedTicks / 60).toFixed(2) + " s" : (r?.gates ?? 0) + " of 10 gates";
    }
    if (review) $("title").textContent = review;
    $("resume").hidden = ended || !started; $("resume").textContent = "Resume";
    for (const id of ["restart", "save", "findings"]) $(id).hidden = !started;
    if (ended) $("restart").hidden = true;
    if (started && !game.m.tick) $("save").hidden = true;
    if (playback) { $("save").hidden = true; $("findings").hidden = true; }
    const compact=!!pad?.touch && started && !ended && !playback;
    $("dialog").classList.toggle("thumb",compact);
    touchGuide.hidden=restart.hidden=!compact;
    if(show&&compact) $("resume").focus(); else if (show) $("dialogBack").focus(); else if (started) canvas.focus(); else $("guide").focus();
  }
  $("resume").onclick = () => dialog(false); $("guide").onclick = () => dialog(true); $("pause").onclick = () => dialog(true);
  const back = () => { if (ended) navigate(""); else dialog(false); };
  $("dialogBack").onclick = back;
  $("restart").onclick = () => navigate("");
  const restart=document.createElement("button"),touchGuide=document.createElement("div");
  restart.hidden=touchGuide.hidden=true;restart.textContent="Restart";
  restart.onclick=()=>location.reload();$("restart").before(restart);
  touchGuide.innerHTML=touchHelp("Use the arrow to find your objective. Hold a swipe to turn. Stop beside a cab to board or leave. A operates nearby equipment or fires the laser. Tap the map to send a ping.");
  $("controls").before(touchGuide);
  function download(file: string, value: any) {
    const a = document.createElement("a"), u = URL.createObjectURL(new Blob([file === "match-findings.json" ? findingsJson(value) : serializeReplay(value)], { type: "application/json" }));
    a.href = u; a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
  }
  $("save").onclick = () => {
    if (!game.m.tick || busy || playback) return;
    try { download(game.m.state.options.map + "-replay.json", saveRecord(game.m)); }
    catch (error) { $("title").textContent = "Replay not saved · " + (error instanceof Error ? error.message : String(error)); }
  };
  // FINDINGS-1: the match's own punch list, findings/v1 (certified calls only, grouped by element; the rest counted).
  $("findings").onclick = () => download("match-findings.json", collectSpine(game.m, { family: "spine", map: game.m.state.options.map, mode: game.m.modeState.mode,
    seed: game.m.seed, ticks: game.m.tick, modelChecks: postLines }).write());

  function plan() {
    if (!started || paused) return;
    $("sheet").hidden = !$("sheet").hidden; releaseControls(); radio.quiet();
    if ($("sheet").hidden) canvas.focus(); else $("closeplan").focus();
    if (!$("sheet").hidden) {
      const m = game.m; $("paper").innerHTML = rebuildOverwatch(m.state.plan, m.model, m.tick, true);
      const svg = $("paper").querySelector("svg")!;
      if (m.state.options.map === "works") { drawWorksSheet(svg, m, ids, districtNames, access.options.alternatePalette); return; }
      for (const t of svg.querySelectorAll("text")) if (/bay-[ew]-|rack-post|trim-|PIPE RACK|apron-guardrail|wl-[we]/i.test(t.textContent ?? "")) t.setAttribute("display", "none");
      const pin = (point: { x: number; y: number }, r: number, color: string, label: string) => {
        const p = modelPointToPaper(m.model, m.state.plan, point), ns = "http://www.w3.org/2000/svg";
        const circle = document.createElementNS(ns, "circle"); circle.setAttribute("cx", String(p.x)); circle.setAttribute("cy", String(p.y));
        circle.setAttribute("r", String(r)); circle.setAttribute("fill", color); circle.setAttribute("stroke", "#132534"); circle.setAttribute("stroke-width", "1.1"); svg.append(circle);
        if (label) { const t = document.createElementNS(ns, "text"); t.textContent = label; t.setAttribute("x", String(p.x + r + 2)); t.setAttribute("y", String(p.y + 2)); t.setAttribute("font-size", "6.5"); t.setAttribute("font-weight", "700"); t.setAttribute("fill", "#122839"); svg.append(t); }
      };
      portals.forEach(p => pin(p, 2.6, "#212e3d", p.id.replace("bay-", "").toUpperCase()));
      PADS.forEach((p, i) => pin(p, 8, team[i], i ? "TEAL PAD" : "AMBER PAD"));
      pin(DIG_SITE.pad, 3.6, m.state.earthwork?.open ? "#ff6544" : "#f49a36", m.state.earthwork?.open ? "PIT" : "DIG");
      pin({ x: 0, y: DIG_SITE.bypass.y }, 2.8, "#85dc99", "DETOUR");
      m.crews.forEach(c => pin(c.pose, 4, team[c.team], ids.includes(c.id) ? "YOU" : c.team ? "T" : "A"));
      if (m.modeState.mode === "capture-the-beacon") pin(m.state.beacon, 5, "#ffe451", "BEACON");
      for (const [id, name] of [["d10-bridge-leaf", "BRIDGE"], ["d10-scissor-platform", "LIFT"]]) {
        if (m.model.elements[id]) { const [x, y] = readBox(m.model, id).centre; pin({ x, y }, 3, "#fbad67", name); }
      }
    }
  }
  $("map").onclick = plan; $("closeplan").onclick = plan;
  $("paper").onclick = e => {
    const svg = $("paper").querySelector("svg"); if (!svg) return;
    paper = svgClientToPaper(svg, e.clientX, e.clientY) ?? undefined; plan();
  };

  const gradeInWorker: Survey = (start, head, registries) => new Promise((resolve, reject) => {
    const hosted = assetUrl("worker/earthworker.js");
    let digger: Worker;
    if (hosted) {
      digger = new Worker(hosted);
    } else {
      const encoded = $("row-earth-worker").textContent!;
      const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
      digger = new Worker(url);
      URL.revokeObjectURL(url);
    }
    const close = () => { clearTimeout(timeout); digger.terminate(); };
    const timeout = setTimeout(() => { close(); reject(Error("The survey took too long. Try again.")); }, 30000);
    digger.onmessage = ({ data }) => { close(); if (data.error) reject(Error(data.error)); else resolve(data.result); };
    digger.onerror = e => { close(); reject(Error(e.message)); };
    try {
      const initial = JSON.parse(JSON.stringify(start));
      digger.postMessage({ start: initial, head: start === head ? initial : JSON.parse(JSON.stringify(head)), registries });
    } catch (e) { close(); reject(e); }
  });

  const digCamera = () => { if (!access.options.reduceMotion) view.focus([-7.5, DIG_SITE.pad.y / 1000 - 4.1, 5.1], [-2.4, DIG_SITE.pad.y / 1000, 1.1]); };
  function equipmentCaption(text: string) {
    $("equipment").hidden = !text; $("earthCaption").textContent = text; setVerdict($("toolVerdict"));
    if (!text) { $("statusExtra").textContent = ""; activeTool = ""; }
  }
  async function survey() {
    activeTool = "d9-dig"; $("equipmentName").textContent = "South pad   /   Excavator";
    digCamera(); equipmentCaption("Checking the bucket path…");
    view.draw(game.m, ids, blackout || !!game.m.state.outage); radio.quiet();
    try { await game.prepareDig(gradeInWorker); return true; }
    catch (error) { equipmentCaption("Survey unavailable · no ground changed"); console.warn(String(error)); return false; }
    finally { returnToCab = performance.now() + 4400; last = performance.now(); debt = 1; }
  }
  function showVolume() {
    const work = game.m.state.earthwork;
    const lastCall = game.m.log.slice(-90).reverse().find(e => e.crew === ids[0] && e.call)?.call;
    const label = lastCall?.text ?? "Equipment busy";
    equipmentCaption(label + "  ·  " + (lastCall?.basis ?? "game-rule") + (work ? "   /   " + work.cut.toFixed(3) + " m³ cut   " + work.fill.toFixed(3) + " m³ filled" : ""));
    setVerdict($("toolVerdict"), lastCall && verdictOf(lastCall));
  }
  $("dig").onclick = () => { if (started && !playback && !busy && !paused && $("sheet").hidden) taps.add("KeyG"); };
  const tools = [["bridge", "KeyH", "d10-bridge-leaf"], ["lift", "KeyJ", "d10-scissor-platform"], ["gate", "KeyK", "d10-scissor-gate"], ["shield", "KeyT", "d9-trench-box"],
    ["crossing", "KeyX", "works-train"], ["bay", "KeyO", "works-bay"], ["batch", "KeyP", "works-mixer"],
    ["transfer", "KeyT", "d18-transfer"], ["towerPick", "KeyB", "works-pick"], ["trench", "KeyG", "works-trench"],
    ["ladle", "KeyY", "works-ladle"], ["forgePower", "KeyU", "works-forge-power"]] as const;
  for (const [id, k] of tools) $(id).onclick = () => { if (started && !playback && !busy && !paused && $("sheet").hidden) taps.add(k); };
  function watchTool(id: string) {
    activeTool = id; returnToCab = performance.now() + 4400;
    if (id === "d18-transfer" || id === "works-pick" || id === "works-ladle" || id === "works-forge-power" || id === "works-trench") {
      const spot = id === "d18-transfer" ? readBox(game.m.model, "d13-flatcar-1").centre : undefined;
      const [x, y, label, zoom] = spot ? [spot[0] / 1000, spot[1] / 1000 + 5, "West terminal   /   Rail to truck", 1.75] as const :
        id === "works-pick" ? [-208, 150, "Crane Yard   /   Tower pick", 1.9] as const :
        id === "works-trench" ? [145, 132, "East Ring   /   Trench", .55] as const :
        [216, 4, "Forge   /   Ladle", 1.65] as const;
      if (!access.options.reduceMotion) view.focus([x - 12 * zoom, y - 15 * zoom, 11 * zoom], [x, y, id === "works-pick" ? 7 : id === "works-trench" ? 0 : 3]);
      $("equipmentName").textContent = label; equipmentCaption("Request sent"); return;
    }
    if (id.startsWith("works-")) {
      const train = id === "works-train", bay = id === "works-bay";
      const mix = game.m.state.worksYard?.mixer;
      const [x, y] = train ? [-204, -164] : bay ? [-284, 193] : ["arrived", "delivered"].includes(mix?.stage) ? [207, 0] : [222, -135];
      if (!access.options.reduceMotion) view.focus(train ? [x - 27, y - 42, 24] : [x - 13, y - 18, 11], [x, y, 2]);
      $("equipmentName").textContent = train ? "Rail spur   /   Crossing" : bay ? "Crane Yard   /   Folding bay" : "Batch   /   Mixer";
      equipmentCaption("Request sent"); return;
    }
    if (id.startsWith("d9-")) {
      digCamera(); $("equipmentName").textContent = "South pad   /   Trench box";
      equipmentCaption(game.m.log.slice(-20).reverse().find(e => e.crew === ids[0] && e.call)?.call?.text ?? "Move to the pad to place a trench box");
      return;
    }
    const bridge = id === "d10-bridge-leaf";
    const [x, y] = readBox(game.m.model, bridge ? id : "d10-scissor-platform").centre.map(n => n / 1000);
    if (!access.options.reduceMotion) view.focus(bridge ? [x + 6.5, y - 6.6, 8.4] : [x - 5.6, y - 6.5, 5.1], bridge ? [x - 4, y, 5.1] : [x, y, 2.7]);
    $("equipmentName").textContent = bridge ? "Channel   /   Lift bridge" : "Landing   /   Scissor lift";
    equipmentCaption("Checking movement…");
  }
  function toggleDirector() {
    if (mode !== "watch" || playback || access.options.reduceMotion) return;
    direct = !direct; director = createDirectorState(ids[0], game.m.tick, game.m.log.length);
    refreshShortcuts();
  }
  $("director").onclick = toggleDirector;
  $("sound").onclick = sound;

  function currentAction(){
    const m=game.m,c=m.crews.find(p=>p.id===ids[0])!,rides=fleet(m);
    const {x,y}=c.pose,foot=c.def.type==="walker"||c.def.type==="chair";
    const nearby:Target[]=[];
    const target=(code:string,label:string,x:number,y:number,radius=15000)=>nearby.push({code,label,x,y,radius});
    const kiosk=!foot||rides?.stations.some(p=>Math.hypot(x-p.x,y-p.y)<=8300);
    if(kiosk||!isWorks){
      const signal=(j:number,code:string,label:string,x:number,y:number)=>{
        if(!(rides?.signals[switches[j]]?.ready!>m.tick))target(code,label,x,y,isWorks?55000:9000);
      };
      if(isWorks){
        signal(0,"KeyH","BRIDGE",-6000,10000);
        signal(1,"KeyX","TRAIN",-204000,-164000);
        signal(2,"KeyO","BAY",-284000,193000);
      }else signal(0,"KeyH","BRIDGE",BRIDGE_SITE.nearX,BRIDGE_SITE.y);
    }
    if(isWorks){
      const stage=m.state.worksTrench?.stage;
      target("KeyG",stage==="cut"?"BOX":stage==="boxed"?"FILL":"DIG",145000,Math.max(10000,Math.min(150000,y)),30000);
      target("KeyB","PICK",-208000,150000,30000);
      target("KeyP","MIXER",222000,-135000,30000);
      target("KeyY","LADLE",214000,-18200,30000);
    }else{
      if(!m.state.earthwork?.pending)target("KeyG",m.state.earthwork?.open?"FILL":"DIG",DIG_SITE.pad.x,DIG_SITE.pad.y,11000);
      for(const p of portals)target("KeyF","USE",p.x,p.y,6000);
      // Toy targets use metres. Yard poses and other controls use millimetres.
      for(const t of crossdockToyTargets(m))nearby.push({...t,x:t.x*1000,y:t.y*1000,radius:t.radius*1000});
    }
    const lift=isWorks?{x:-284000,y:169750}:SCISSOR_SITE;
    const opened=["yard","mezz"].some(s=>m.mech.get("d10-scissor-gate-"+s)?.value===1);
    const aboard=Math.hypot(x-lift.x,y-lift.y)<1200;
    const gate=opened||(!aboard&&foot);
    target(gate?"KeyK":"KeyJ",gate?"GATE":"LIFT",lift.x,lift.y,8000);
    return yardAction({x,y,nearby,boarding:!!rides?.boarding[c.id],
      canBoard:!!rides&&foot&&!rides.riding[c.id]&&!!closest(m,c),
      canExit:!!rides&&!!(rides.driver[c.id]||rides.riding[c.id])&&c.v===0,
      pouring:m.modeState.mode==="the-pour"&&c.team===attackingCrew(m)});
  }

  window.addEventListener("keydown", e => {
    if (e.repeat || e.defaultPrevented || access.open || document.querySelector("dialog[open]") || e.metaKey || e.altKey || (e.ctrlKey && !e.code.startsWith("Control"))) return;
    const code = translateKey(access.options, e.code);
    if (code === "Escape" || (e.code === "Escape" && (!$("dialog").hidden || !$("sheet").hidden))) {
      if (!started && $("dialog").hidden) return;
      e.preventDefault();
      if (!$("sheet").hidden) plan();
      else if (!$("dialog").hidden) back();
      else if (!ended) dialog(true);
      return;
    }
    if (!started || paused || !code) return;
    const nativeControl = e.target instanceof HTMLElement && e.target.closest("button,select,input,[contenteditable],summary");
    if (nativeControl && ["Enter", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) return;
    radio.wake(); e.preventDefault();
    if (code === "KeyM") { plan(); return; }
    if (!$("sheet").hidden) return;
    if (code === "KeyN") { sound(); return; }
    if (code === "KeyC") { toggleDirector(); return; }
    if (code === "KeyV" && mode === "watch") { if (direct && !access.options.reduceMotion) toggleDirector(); const list = game.m.crews; ids[0] = list[(list.findIndex(c => c.id === ids[0]) + 1) % list.length].id; return; }
    if(pad&&!playback&&(code==="Space"||code==="Enter"&&mode!=="split")){
      const chosen=currentAction().code;
      if(chosen!=="Space"){taps.add(chosen);return}
      if(code==="Enter"){taps.add("Space");return}
    }
    if (access.options.toggleDrive && applyDriveLatch(driveLatches, code)) return;
    keys.add(code); taps.add(code);
  });
  window.addEventListener("keyup", e => { const code = translateKey(access.options, e.code); if (code) keys.delete(code); });
  window.addEventListener("blur", () => { releaseControls(); if (started && !bench && !ended && !access.open) dialog(true); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { releaseControls(); radio.quiet(); } });

  function controls(c: CrewState, i: number): Input {
    const [f, b, l, r, laser, foam, use, mast] = i ? ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Comma", "Period", "Enter", "ShiftRight"] : ["KeyW", "KeyS", "KeyA", "KeyD", "Space", "KeyQ", "KeyF", "KeyR"];
    const assisted=i===0&&pad?.touch?pad.drive():0;
    const on = (s: string) => {
      if(assisted){
        if(s===f&&!(keys.has(b)||driveLatches.has(b)))return Number(!!(assisted&1));
        if(s===b&&(assisted&2))return Number(c.v>0);
        if(s===l&&(assisted&4)||s===r&&(assisted&8))return 1;
      }
      return Number(keys.has(s)||taps.has(s)||driveLatches.has(s));
    };
    if (taps.has(i ? "Slash" : "KeyE")) return { ...idle, buttons: Button.Use, action: { elementId: "cab" } };
    const switchId = !isWorks && i === 0 && (taps.has("KeyB") ? "lp-y" : taps.has("KeyL") ? (c.pose.x < 0 ? "wl-w" : "wl-e") : null);
    if (switchId) return { throttle: on(f) - on(b), steer: on(l) - on(r), buttons: Button.Use, action: { elementId: switchId } };
    const jamb = isWorks ? undefined : portals.find(p => !game.m.state.doors[p.id].powered && Math.hypot(p.x - c.pose.x, p.y - c.pose.y) < 4200)?.id;
    if (crankLatches[i] !== jamb) crankLatches[i] = undefined;
    let useTap = taps.has(use);
    if(useTap&&i===0&&game.m.state.crossdockToybox){
      const elementId=currentAction().actionId;
      if(elementId)return {throttle:on(f)-on(b),steer:on(l)-on(r),buttons:Button.Use,action:{elementId}};
    }
    if (access.options.toggleCrank && useTap && jamb) {
      crankLatches[i] = crankLatches[i] === jamb ? undefined : jamb; useTap = false;
    }
    const crank = !!jamb && (access.options.toggleCrank ? crankLatches[i] === jamb : keys.has(use));
    const buttons = on(laser) * Button.Laser + on(foam) * Button.Foam + Number(crank || useTap) * (!isWorks && c.def.type === "walker" && (c.pose.level === "mezzanine" || c.pose.level === "dock" && Math.abs(Math.abs(c.pose.x) - 4200) < 650 && Math.abs(c.pose.y - 7100) < 900 || Math.abs(Math.abs(c.pose.x) - 9000) < 2400 && Math.abs(c.pose.y - 4400) < 900) ? Button.Walk : Button.Use) + Number(taps.has(mast)) * Button.Mast + (paper && i === 0 ? Button.Ping : 0);
    return { throttle: on(f) - on(b), steer: on(l) - on(r), buttons, aimPitch: Math.atan2(1450 - c.pose.z - c.def.cab, 19500) * 180 / Math.PI, action: paper && i === 0 ? { paper } : crank ? { crank: true } : undefined };
  }

  const panels: any[] = [];
  function makePanels() {
    $("panels").replaceChildren(); panels.length = 0; $("divider").hidden = ids.length < 2;
    for (const _id of ids) {
      const box = document.createElement("div"); box.className = "driver";
      box.innerHTML = '<div class="tile"><span class="squad"></span><div><span class="speed"></span> <span class="mono">km/h</span></div><div class="status"></div><span class="verdict" hidden></span><span class="badge"></span><div class="surface small" hidden></div></div><canvas class="map" width="456" height="326"></canvas>';
      $("panels").append(box);
      panels.push({ name: box.querySelector(".squad"), speed: box.querySelector(".speed"), status: box.querySelector(".status"), basis: box.querySelector(".badge"), surface: box.querySelector(".surface"), verdict: box.querySelector(".verdict"), map: box.querySelector("canvas")!.getContext("2d") });
    }
  }
  function map(g: CanvasRenderingContext2D, m: Match, c: CrewState) {
    g.clearRect(0, 0, 456, 326);
    if (m.state.options.map === "works") { drawWorksPlan(g, m, c, access.options.alternatePalette ? team : undefined); return; }
    g.save();
    const east = c.pose.x > 26000 && !!m.model.elements["shed-front"];
    const scale = east ? .005 : .00565;
    g.translate(east ? 228 - 35000 * scale : 228, 131); g.scale(scale, -scale);
    for (const o of game.obstaclesFor(c)) {
      if (o.kind !== "box" || o.id.startsWith("[") || o.z[0] > 4000) continue;
      g.save(); g.translate((o.x[0] + o.x[1]) / 2, (o.y[0] + o.y[1]) / 2); g.rotate((o.rotDeg ?? 0) * Math.PI / 180);
      const w = Math.max(385, o.x[1] - o.x[0]), d = Math.max(385, o.y[1] - o.y[0]); g.fillStyle = o.id.startsWith("foam") ? "white" : "#8294a2"; g.fillRect(-w / 2, -d / 2, w, d); g.restore();
    }
    for (const [i, p] of PADS.entries()) { g.fillStyle = team[i] + "66"; g.fillRect(p.x - 4000, p.y - 4000, 8000, 8000); }
    const { bypass, pad } = DIG_SITE;
    g.fillStyle = m.state.earthwork?.open ? "#ff6235c9" : "#ffc04d85";
    g.fillRect(pad.x - pad.halfX, pad.y - pad.halfY, pad.halfX * 2, pad.halfY * 2);
    g.save(); g.setLineDash([900, 720]); g.lineWidth = 440; g.strokeStyle = "#94edac";
    g.beginPath(); g.moveTo(bypass.x[0], bypass.y); g.lineTo(bypass.x[1], bypass.y); g.stroke(); g.restore();
    for (const k of m.crews) { g.save(); g.translate(k.pose.x, k.pose.y); g.rotate(k.pose.h * Math.PI / 180); g.fillStyle = team[k.team]; g.beginPath(); g.moveTo(1400, 0); if (k.team) g.lineTo(100, 850); g.lineTo(-800, 800); g.lineTo(-800, -800); if (k.team) g.lineTo(100, -850); g.closePath(); g.fill(); if (k === c) { g.lineWidth = 320; g.strokeStyle = "white"; g.stroke(); } g.restore(); }
    for (const p of m.state.pings) if (p.team === c.team) { g.strokeStyle = team[c.team]; g.lineWidth = 350; g.beginPath(); g.arc(p.x, p.y, 2000, 0, Math.PI * 2); g.stroke(); }
    if (m.modeState.mode === "capture-the-beacon") { const b = m.state.beacon; g.beginPath(); g.arc(b.x, b.y, 1450, 0, Math.PI * 2); g.fillStyle = "#ffe769"; g.fill(); }
    g.restore();
  }
  function attackingCrew(m: Match) {
    const leg = m.tick < 10800 ? 0 : m.tick < 21600 ? 1 : m.tick < 23400 ? 2 : 3;
    return Number(m.modeState.state.teams[leg % 2]);
  }
  const priority = (kind: string) => kind === "alarm" ? 3 : kind === "verdict" ? 2 : 1;

  function hud(m: Match) {
    team[0] = access.options.alternatePalette ? "#e69f00" : "#ff9448";
    team[1] = access.options.alternatePalette ? "#56b4e9" : "#58ecd7";
    const rides = fleet(m), alerts = Object.entries(rides?.signals ?? {}).filter(([, s]) => s.ready > m.tick).map(([id, s]) => signs[switches.indexOf(id)] + (s.due > m.tick ? "  ⚠ " + Math.ceil((s.due - m.tick) / 60) + " s" : "  ↻ " + Math.ceil((s.ready - m.tick) / 60) + " s"));
    $("signals").hidden = !alerts.length; $("signals").textContent = alerts.join("   /   ");
    const tag = m.modeState.mode === "yard-tag", commission = m.modeState.mode === "commissioning";
    const works = m.state.options.map === "works", pour = m.modeState.mode === "the-pour", trial = m.modeState.mode === "certified-time-trial";
    if (tag && m.modeState.state.overtime && !overtimePlayed) { overtimePlayed = true; radio.score.fire("match.overtime", "game-rule"); }
    const endTick = pour ? (m.tick >= 21600 ? 25200 : 21600) : trial ? 10800 : tag ? (m.modeState.state.overtime ? 16200 : 14400) : 18000;
    const left = Math.max(0, Math.ceil((endTick - m.tick) / 60)), b = m.state.beacon;
    $("clock").textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
    $("amber").textContent = String(m.scores[0]); $("teal").textContent = String(m.scores[1]);
    const outage = !!m.state.outage || blackout;
    $("objective").textContent = demo ? "Safety reverse  ·  game rule" : outage && !works ? "Mains off  ·  " + (access.options.toggleCrank ? "tap" : "hold") + " Use at a manual chain  ·  game rule" : b.carrier ? b.carrier.toUpperCase() + " has the Beacon  ·  game rule" : "Stop inside the gold ring  ·  game rule";
    const side = m.crews.find(c => c.id === ids[0])!.pose.x < 0 ? "West" : "East";
    if (tag) $("objective").textContent = "Surveyors   /   " + m.modeState.state.seekers.map((id: string) => id.toUpperCase()).join("   ·   ");
    if (pour) $("objective").textContent = (attackingCrew(m) === 0 ? "Amber" : "Teal") + " pours   /   Batch → Forge   ·   8 m³ each";
    if (trial) $("objective").textContent = "Time trial   /   " + (m.modeState.state.runs[ids[0]]?.gates ?? 0) + " of 10 gates   ·   stop at 5";
    if (commission) $("objective").textContent = "Practice   /   " + (m.modeState.state.stamps.join("  ·  ") || "Crank a bay by hand or interrupt the photo-eye");
    const pending = m.state.earthwork?.pending;
    if (pending && activeTool === "d9-dig") {
      $("earthCaption").textContent = "Bucket cycle  ·  " + Math.max(0, (pending.dueTick - m.tick) / 60).toFixed(1) + " s left";
      $("statusExtra").textContent = "Game rule   /   4.5 s per m³   /   4× speed";
    }
    if (activeTool.startsWith("works-") || activeTool === "d18-transfer") {
      const match = activeTool === "d18-transfer" ? /D18|transfer|spreader|rail\.depart/i : activeTool === "works-pick" ? /crane|tower|pick|slew|D15/i :
        activeTool === "works-trench" ? /trench|backfill|ring|cut|D17/i : activeTool === "works-ladle" || activeTool === "works-forge-power" ? /ladle|charge|forge|power|D16/i :
        /train|crossing|rail|batch|mixer|bay|arm|pour|haul|load|charg|belt|deliver|chute/i;
      const call = m.log.slice(-180).reverse().find(e => e.call && m.tick - e.tick < 320 && match.test(e.call.text))?.call;
      $("earthCaption").textContent = call?.text ?? "Waiting for a clear path";
      $("statusExtra").textContent = call?.basis.replace("-", " ") ?? "Game rule";
      setVerdict($("toolVerdict"), call && verdictOf(call));
    }
    if (activeTool.startsWith("d10-")) {
      const bridge = activeTool === "d10-bridge-leaf", motion = m.mech.get(bridge ? activeTool : "d10-scissor-platform")!;
      const unit = (n: number) => bridge ? n.toFixed(0) + "°" : (n / 1000).toFixed(1) + " m";
      const lastEntry = m.log.slice(-35).reverse().find(e => e.call && m.tick - e.tick < 110 && /^(Lift|Bridge|Gate)/.test(e.call.text))?.call;
      const gates = ["yard", "mezz"].some(s => m.mech.get("d10-scissor-gate-" + s)?.value === 1);
      $("earthCaption").textContent = unit(motion.value) + "   →   " + unit(motion.target) + (bridge ? "" : gates ? "   /   Gate open" : "   /   Gates closed");
      $("statusExtra").textContent = lastEntry ? lastEntry.text + "   ·   " + lastEntry.basis.replace("-", " ") : "Game rule";
      setVerdict($("toolVerdict"), lastEntry && verdictOf(lastEntry));
    }
    $("circuit").textContent = (outage ? "Emergency" : "Mains on") + "   /   " + side + " tower " + (m.state.towerOff?.[side === "West" ? "wl-w" : "wl-e"] ? "off" : "on");
    if (works) {
      const leaf = m.mech.get("d10-bridge-leaf"), angle = Math.max(leaf?.value ?? 0, leaf?.target ?? 0);
      const rail = m.state.crossingClock;
      const phase = m.state.worksYard?.rail.phase;
      $("crossing").textContent = (phase === "idle" ? "Train" : rail?.down >= 0 ? "Arms down" : rail?.proof >= 0 ? "Lowering" : "Warning") + " " + shortcut("KeyX");
      const trench = m.state.worksTrench?.stage;
      $("trench").textContent = (trench === "cut" ? "Box" : trench === "boxed" ? "Backfill" : "Cut") + " " + key("dig");
      $("circuit").textContent = "Dock → Forge   /   " + (angle > 0 ? "532 m via ring" : "376 m via bridge");
    }
    $("center").textContent = countdown > 0 ? String(Math.ceil(countdown)) : "";
    ids.forEach((id, i) => {
      const c = m.crews.find(k => k.id === id)!, panel = panels[i]; panel.name.style.color = team[c.team];
      panel.name.textContent = id + "   /   " + c.def.name; panel.speed.textContent = Math.round(Math.abs(c.v) * .0036);
      const call = m.log.slice(-90).reverse().find(e => e.crew === id && e.call && m.tick - e.tick < 135)?.call;
      const holding = c.holdUntil > m.tick, dwell = b.dwell[c.id], hint = holding ? "Survey hold · " + ((c.holdUntil - m.tick) / 60).toFixed(1) + " s" : dwell != null ? "Loading " + Math.min(100, Math.round((m.tick - dwell) / .42)) + "%" : c.carrying ? "Deliver to your team pad" : null;
      const near = !works && portals.find(p => Math.hypot(c.pose.x - p.x, c.pose.y - p.y) < 9000);
      const use = key(i ? "use2" : "use"), foot = c.def.type === "walker" || c.def.type === "chair";
      const climb = !works && foot && Math.abs(Math.abs(c.pose.x) - 9000) < 2400 && Math.abs(c.pose.y - 4400) < 900;
      const run = trial ? m.modeState.state.runs[id] : undefined;
      const target = trial ? m.state.worksMap.gates?.[run?.gates ?? 0] : pour ? { x: 222000, y: -135000 } : undefined;
      const dest = target ?? (c.carrying ? m.modeState.config.beaconBoard.pads[c.team] : b), dx = dest.x - c.pose.x, dy = dest.y - c.pose.y;
      const radians = Math.atan2(dy, dx) - c.pose.h * Math.PI / 180, turn = Math.atan2(Math.sin(radians), Math.cos(radians));
      if(!i&&pad?.touch&&!playback){
        const progress=trial?"Gate "+Math.min(10,(run?.gates??0)+1)+"/10":$("clock").textContent!;
        pad.status({place:trial?"TT":m.scores.join("–"),progress,speed:c.v*.0036,turn:bearing(c.pose,dest)});
        const count=Math.ceil(countdown);
        if(count!==lastCount)pad.toast(count?String(count):"Go!",true);
        else if(hint&&hint!==lastHint)pad.toast(hint);
        lastHint=hint;
      }
      const arrow = Math.abs(turn) < .25 ? "↑" : Math.abs(turn) > 2.7 ? "↓" : turn > 0 ? "←" : "→";
      panel.status.textContent = hint ?? call?.text ?? (climb ? use + "  ·  Dock stairs" : near ? use + "  ·  " + (game.m.state.doors[near.id].target ? "Close" : "Open") + " bay" : foot ? "Spot and ping for your team" : arrow + "  " + Math.round(Math.hypot(dx, dy) / 1000) + " m to Beacon");
      setVerdict(panel.verdict, !hint && call ? verdictOf(call) : undefined);
      const surf = m.state.options.physics === SURF_VERSION ? lastSurface(c) : undefined;
      panel.surface.hidden = m.state.options.physics !== SURF_VERSION;
      if (!panel.surface.hidden) panel.surface.textContent = "SURF/1 · Preview" + (surf ? " · " + surf.name + " · " + surf.regime + (query.has("surfaceDebug") ? " · μ " + surf.mu.toFixed(2) + " · RR " + (100 * surf.rr).toFixed(1) + "%" : "") : "");
      panel.basis.textContent = hint ? "game rule" : call?.basis?.replace("-", " ") ?? "game rule"; map(panel.map, m, c);
      if (trial && !call) panel.status.textContent = !run ? "Course marshal  ·  " + key("spectator") + " to switch" : run.invalid ? "Route unverified" : run?.verifiedTicks != null ? (run.verifiedTicks / 60).toFixed(2) + " s verified" : arrow + "  " + Math.round(Math.hypot(dx, dy) / 1000) + " m  ·  Gate " + (run.gates + 1) + (run.gates === 4 ? "  /  Stop to scan" : "");
      if (pour && !call) {
        const mixer = m.state.worksYard.mixer;
        const stages: Record<string, string> = { idle: "P  ·  Start the batch", preparing: "Moving belt and chute", charging: "Loading 8 m³  ·  Wait for dispatch", loaded: "P  ·  Haul 8 m³ to Forge", arrived: "P  ·  Pour into the receiver", delivered: "Delivered  ·  P for next load", blocked: "P  ·  Retry loading" };
        panel.status.textContent = c.team !== attackingCrew(m) && mode !== "watch" ? "Defense  ·  Protect the receiver" : (stages[mixer.stage] ?? "P  ·  Request mixer").replace(/\bP\b/g, shortcut("KeyP"));
      }
      if (works && foot && !call && !tag && !trial && !pour) {
        const lift = Math.hypot(c.pose.x + 284000, c.pose.y - 169750) < 12000;
        panel.status.textContent = lift ? key("gate") + "  ·  Landing gate     " + key("lift") + "  ·  Lift" : key("plan") + "  ·  Scout routes and ping your team";
      }
      if (!hint && !call && tag) panel.status.textContent = m.modeState.state.seekers.includes(id) ? "Surveyor · line up a tag" : "Runner · evade the Surveyors";
      if (rides) {
        const board = key(i ? "board2" : "board"), pendingBoard = rides.boarding[id], pass = rides.riding[id];
        let ring = panel.name.querySelector("i");
        if (pendingBoard) {
          ring = document.createElement("i"); ring.style.cssText = "display:inline-block;width:19px;height:19px;border-radius:50%;vertical-align:middle;margin-right:8px;mask:radial-gradient(transparent 44%,black 47%);background:conic-gradient(#ffdb51 " + (100 * (1 - (pendingBoard.end - m.tick) / BOARD_TICKS)) + "%,#ffffff44 0)";
          panel.name.prepend(ring); panel.status.textContent = "Boarding · " + (c.def.type === "chair" ? "platform lift" : "one second");
        } else if (!call && !hint && !trial && !pour) {
          const nearCab = foot && !pass ? closest(m, c) : undefined;
          panel.status.textContent = pass ? board + " · Leave when stopped   /   " + key(i ? "laser2" : "laser") + " · Tag" : nearCab ? board + (nearCab.slot < 0 ? " · Board cab" : " · Ride flatbed") : !foot && c.v === 0 ? board + " · Leave cab   /   " + key(i ? "laser2" : "laser") + " · Tag" : foot ? arrow + "  " + Math.round(Math.hypot(dx, dy) / 1000) + " m to Beacon" : panel.status.textContent;
        }
      }
      if (!hint && !call && commission) panel.status.textContent = "Commissioning  ·  " + m.scores[0] + " stamps";
    });
    if (!paused) {
      const driver=m.crews.find(c=>c.id===ids[0])!;
      radio.update(driver.v,countdown,m.log,ids,driver.def.type);
      const now = performance.now(), count = Math.ceil(countdown);
      let line = "";
      if (count !== lastCount && (count || lastCount > 0)) line = count ? "Starter · countdown " + count : "Starter · start bell";
      lastCount = count;
      let newest: ReturnType<typeof signal>;
      let certifiedBlocked=false,hold=false,walkerAdvisory=false;
      for (; cueSeen < m.log.length; cueSeen++) {
        const entry = m.log[cueSeen], event = entry.modeEvent;
        if (event?.kind === "tag" && event.method === "laser" && event.basis === "game rule") radio.score.fire("tag.laser", "game-rule");
        if (event?.kind === "tag" && event.basis === "certified") radio.score.fire("tag." + event.method, "certified");
        if (entry.call?.basis === "certified" && /^Proven boxed in\b/.test(entry.call.text)) radio.score.fire("call.boxed-in", "certified");
        const call=entry.call;
        certifiedBlocked ||= call?.basis==="certified"&&/^Blocked\b/i.test(call.text);
        hold ||= /^Held\b|^Hold[ :·!]|^Not proven\b/i.test(call?.text??"");
        walkerAdvisory ||= call?.basis==="game-rule"&&/^Walker inside moving machine zone\b/i.test(call.text);
        const next = signal(m, entry, ids, cueAnchors); if (next && (!newest || priority(next.kind) >= priority(newest.kind))) newest = next;
      }
      if(works&&!testing&&started&&!ended&&countdown<=0){
        const contested=m.crews.some(a=>a.zones.some(z=>m.crews.some(b=>a.team!==b.team&&b.zones.includes(z)))&&
          m.crews.some(b=>a.team!==b.team&&a.pose.level===b.pose.level&&Math.hypot(a.pose.x-b.pose.x,a.pose.y-b.pose.y)<=5000));
        radio.score.streamScene(query.get("lighting")==="night"?"night":"works",{tick:m.tick,endTick,certifiedBlocked,hold,
          walkerAdvisory,locked:driver.holdUntil>m.tick,contested});
      }
      if (newest && now < cueUntil - 2800 && priority(newest.kind) < cuePriority) newest = undefined;
      if (newest) {
        cuePriority = priority(newest.kind);
        line = newest.source + " · " + newest.label + (newest.where ? " · " + newest.where : "");
        if (line !== lastCue || cueUntil <= now) { radio.signal(newest); setVerdict($("liveVerdict"), newest.verdict); }
      }
      if (line && (line !== lastCue || cueUntil <= now)) { $("caption").textContent = line; lastCue = line; cueUntil = now + 3800; }
      $("caption").hidden = !access.options.captions || now >= cueUntil;
      const liveText = $("caption").hidden ? "" : $("caption").textContent;
      if ($("captionLive").textContent !== liveText) $("captionLive").textContent = liveText;
      if (now >= cueUntil) { cuePriority = 0; setVerdict($("liveVerdict")); }
    }
  }

  async function tick() {
    if (playback) {
      const m = game.m;
      if (m.state.options.map === "works") await game.prepareFrame(playback.inputs[m.tick]);
      try { await game.step(playback.inputs[m.tick], true); }
      catch (e) { if (!(e instanceof WorkerReceiptNotRechecked)) throw e; review = e.message; ended = true; dialog(true); return; }
      radio.voice?.spine(m,modeResult(m));
      paper = undefined; taps.clear();
      const done = m.tick === playback.inputs.length;
      if (m.tick % 300 === 0 && digest(m.hashes.at(-1)) !== digest(playback.hashes[m.hashes.length - 1])) review = "Replay differs at tick " + m.tick;
      if (done && !review) review = digest(checkpoint(m)) === digest(playback.final) && digest(m.log) === digest(playback.events) ? "Matches this runtime · origin not authenticated" + (playback.worker.length ? " · worker results independently rechecked" : "") : "Replay differs in this runtime";
      if (review) { ended = true; dialog(true); }
      return;
    }
    const inputs: Record<string, Input> = {}; for (const [i, id] of ids.entries()) { const c = game.m.crews.find(c => c.id === id)!; if (c.human) inputs[id] = controls(c, i); }
    if (paper && mode === "watch") inputs[ids[0]] = { ...idle, buttons: Button.Ping, action: { paper } };
    if (!isWorks && mode === "watch" && (taps.has("KeyB") || taps.has("KeyL"))) inputs[ids[0]] = controls(game.m.crews.find(c => c.id === ids[0])!, 0);
    const dig = !isWorks && taps.has("KeyG") && !game.m.state.earthwork?.pending;
    const tool = tools.find(([button, k]) => !$(button).hidden && taps.has(k));
    if (tool) {
      const current = game.m;
      const operator = tool[2] === "works-mixer" && current.modeState.mode === "the-pour"
        ? current.crews.find(c => c.team === attackingCrew(current) && (mode === "watch" || ids.includes(c.id)))?.id
        : ids[0];
      if (operator) inputs[operator] = { ...idle, buttons: Button.Use, action: { elementId: tool[2] } };
    }
    if (dig && await survey()) inputs[ids[0]] = { ...idle, buttons: Button.Use, action: { elementId: "d9-dig" } };
    const pending = game.m.state.earthwork?.pending;
    paper = undefined; taps.clear();
    if (tool?.[2] === "works-trench") {
      $("equipmentName").textContent = "East Ring   /   Rechecking the route";
      equipmentCaption("Preparing the next terrain and equipment checks…");
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      await game.prepareFrame(inputs);
      last = performance.now();
    }
    await game.step(inputs);
    radio.voice?.spine(game.m,modeResult(game.m),mode==="watch"?undefined:ids[0]);
    if (tool && !dig) watchTool(tool[2]);
    if ((dig && inputs[ids[0]]?.action?.elementId === "d9-dig") || (pending && !game.m.state.earthwork?.pending && activeTool === "d9-dig")) showVolume();
    if (mode === "watch" && direct && !access.options.reduceMotion) {
      const cut = updateWatchDirector(game.m, director, true);
      director = cut.state; if (cut.changed) ids[0] = cut.crewId;
    }
    if (modeResult(game.m).over || game.m.tick >= (game.m.modeState.mode === "the-pour" ? 25200 : 18000)) {
      const result = modeResult(game.m);
      if(!testing)radio.score.streamScene("results");
      if (!result.draw && result.winner != null) radio.score.fire(result.winner === "0" || demo ? "match.end.win" : "match.end.lose", "game-rule");
      ended = true; dialog(true);
      mountHighlight($("save").parentElement!, async () => yardHighlight(game.m, (canvas, replay) => {
        const camera = createView(canvas, quality, replay);
        camera.setAccessCamera({ fov: access.options.fov, reduceMotion: access.options.reduceMotion, yaw: 0, pitch: 0 });
        return camera;
      }));
    }
  }

  function fail(e: any) { console.error(e); $("load").textContent = String(e); $("center").textContent = String(e); $("center").style.fontSize = "20px"; }
  async function frame(now: number) {
    const dt = Math.min(.12, (now - (last || now)) / 1000); last = now;
    if (!busy && !paused && !access.open && returnToCab && returnToCab < now && !game.m.state.earthwork?.pending) { view.focus(); equipmentCaption(""); returnToCab = 0; }
    if (!paused && !access.open && !document.querySelector("dialog[open]") && $("sheet").hidden && !busy) {
      if (started && !ended) {
        if (countdown > 0) countdown = Math.max(0, countdown - dt);
        else { debt = Math.min(7, debt + dt * 60); while (debt >= 1 && !ended) { if (demo) { for (const k of game.mechanics.slice(0, 1)) game.m.log.push(...k.preStep!(game.m)); game.m.tick++; } else await tick(); debt--; } }
        hud(game.m); $("dig").textContent = (game.m.state.earthwork?.open ? "Backfill" : "Dig") + " " + key("dig"); $("dig").hidden = !!playback || isWorks;
      }
      view.draw(game.m, ids, blackout || !!game.m.state.outage, !started); frames++;
    }
    requestAnimationFrame(t => frame(t).catch(fail));
  }

  async function reversal() {
    busy = true;
    const m = game.m, d = game.mechanics[0], c = m.crews[0]; ids = [c.id]; makePanels();
    for (const other of m.crews) if (other !== c) other.pose = { ...m.state.spawn[m.crews.indexOf(other)] };
    c.pose = { x: -16000, y: -14000, h: 90, z: 0, level: "yard" }; c.v = 0;
    const q = m.state.doors["bay-w-south"]; q.target = 88;
    const advance = (n: number) => { for (let i = 0; i < n; i++) { m.log.push(...d.preStep!(m)); m.tick++; } };
    for (let i = 0; i < 240 && !q.halves.every((h: any) => h.angle === 88); i++) advance(1);
    if (!q.halves.every((h: any) => h.angle === 88)) throw Error("The bay did not open");
    q.target = 0; advance(113); c.pose.y = -13000; advance(1);
    if (!q.reversing) throw Error("Test beam failed"); demo = true; busy = false;
  }

  const times: number[] = [];
  async function endurance(first: number) {
    if (!testing || first !== game.m.tick || first >= 18000) throw Error("Out of order endurance request");
    for (let i = first; i < first + 300; i++) {
      const t = performance.now(); await game.step(); times.push(performance.now() - t);
      if (i % 100 === 99) await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
    const state = JSON.stringify(continuation(game.m), encode);
    if (game.m.tick < 18000) return { ticks: game.m.tick, state };
    times.sort((a, b) => a - b);
    const record = saveRecord(game.m);
    download(game.m.state.options.map + "-18000.json", record);
    return { state, ticks: game.m.tick, crews: game.m.crews.length, checkpoints: game.m.hashes.length, events: game.m.log.length, worker: game.m.workerResults.length, median: times[9000], p95: times[17100], max: times.at(-1), final: record.final, metrics: game.metrics };
  }

  async function stage(name: string) {
    if (!testing) throw Error("Benchmark controls disabled");
    busy = true;
    if (name === "works-events") {
      const actionsMap = new Map([[0, "KeyT"], [34, "KeyB"], [68, "KeyG"], [102, "KeyG"], [136, "KeyG"],
        [170, "KeyY"], [204, "KeyY"], [238, "KeyU"], [272, "KeyU"], [306, "KeyY"], [518, "KeyY"]]);
      const stages: string[] = [];
      for (let i = 0; i < 900; i++) {
        const k = actionsMap.get(i);
        if (k) taps.add(k);
        await tick();
        if (k === "KeyG") stages.push(game.m.state.worksTrench.stage);
      }
      if (stages.join(",") !== "cut,boxed,open") throw Error("Trench cycle incomplete " + JSON.stringify(stages));
      const result = saveRecord(game.m);
      download("works-events.json", result);
      watchTool("works-ladle");
      hud(game.m); view.draw(game.m, ids, false);
      return { stages, ticks: game.m.tick, transfer: game.m.state.worksYard.d18Transfer?.stage, pick: game.m.state.worksPick?.phase, forge: game.m.state.worksForge?.receipts?.length, events: game.m.log.length, final: result.final };
    }
    if (name === "reversal") { await reversal(); busy = true; }
    if (name === "blackout") blackout = true;
    if (name === "guardrail") view.focus([-18, 14.4, 2.4], [-12.2, 20.2, .62]);
    if (name === "annex") view.focus([38, -13, 8], [54, -3, 3]);
    if (name === "dig") {
      if (!await survey()) throw Error("Grading worker failed");
      await game.step({ [ids[0]]: { ...idle, buttons: Button.Use, action: { elementId: "d9-dig" } } });
      for (let i = 0; i < 300 && game.m.state.earthwork?.pending; i++) await game.step();
      if (!game.m.state.earthwork?.open) throw Error("No cut · " + JSON.stringify(game.m.log.slice(-2)).slice(0, 450));
      showVolume(); $("dig").textContent = "Backfill G";
    }
    if (name === "bridge" || name === "lift") {
      const id = name === "bridge" ? "d10-bridge-leaf" : "d10-scissor-platform";
      await game.step({ [ids[0]]: { ...idle, buttons: Button.Use, action: { elementId: id } } });
      const landing = name === "bridge" ? 90 : 5200;
      for (let i = 0; i < 180 && game.m.mech.get(id)?.value !== landing; i++) await game.step();
      if (game.m.mech.get(id)?.value !== landing) throw Error(name + " missed landing " + JSON.stringify(game.m.log.filter(e => e.call && /Bridge|Lift/.test(e.call.text)).slice(-1)).slice(0, 500));
      watchTool(id);
    }
    if (name === "laser") {
      const c = game.m.crews[0];
      await game.step({ [c.id]: { ...idle, buttons: Button.Foam | Button.Laser, aimPitch: -1 } });
      if (!game.m.state.shots.length || !game.m.state.foam.length) throw Error("Laser and foam must be live");
      view.focus([-37, -16.7, 5.3], [-23, -9.8, 2]);
    }
    hud(game.m); view.draw(game.m, ids, blackout || !!game.m.state.outage);
    await new Promise(requestAnimationFrame);
    return { tick: game.m.tick, shots: game.m.state.shots.length, foam: game.m.state.foam.length, bridge: game.m.mech.get("d10-bridge-leaf")?.value, lift: game.m.mech.get("d10-scissor-platform")?.value, cut: game.m.state.earthwork?.cut, ...view.stats() };
  }

  const trace: string[] = [];
  (window as any).row = {
    get ready() { return ready; },
    ...(testing ? {
      stage, endurance, trace,
      async relay(until: number) {
        const costs: number[] = [];
        while (game.m.tick < until) { const start = performance.now(); await game.step(); costs.push(performance.now() - start); trace.push(checkpoint(game.m).continuation); }
        hud(game.m); view.draw(game.m, ids, false, false); return costs;
      },
      tape: () => serializeReplay(saveRecord(game.m))
    } : {}),
    stats: () => ({ firstLitMs, bodyMode: game.m.state.options.bodyMode, physics: game.m.state.options.physics ?? "classic", map: game.m.state.options.map, mode: game.m.modeState.mode, scores: game.m.scores, tick: game.m.tick, crews: game.m.crews.length, pings: game.m.state.pings.length, review, frames, quality, postLines, ...view.stats() })
  };
  let lastHint:string|null=null;
  const pad=testing||!mode||mode==="watch"?undefined:mountTouchControls({
    blocked:()=>!started||paused||ended||!!playback||busy||access.open||!$("sheet").hidden,
    action:currentAction,press:code=>{radio.wake();taps.add(code)},
    map:plan,pause:()=>dialog(true),soundOn:()=>radio.enabled,sound:()=>{sound();return radio.enabled}
  });
  if(pad?.touch){
    $("hud").classList.add("thumb");$("closeplan").textContent="Back";
  }
  window.addEventListener("pagehide", () => { pad?.dispose(); disposePortrait?.(); game?.close(); dispatchTrap.close(); view?.dispose(); });

  const types = mode === "split" ? [host.pickValue, host.otherValue] : mode === "solo" ? [host.pickValue] : [];
  const grid = startingGrid(types, arena), crews = grid.crews;
  if (host.shiftValue === "relay") {
    crews[0].def = walker; crews[1].def = chair; crews[2].def = walker;
  }
  if (grid.ids.length) ids = grid.ids;
  if (mode) { showBootProgress("Loading crew kit…", 0.65, true); await yieldToPaint(); }
  const kitReady = loadMatchKit();
  const looks = crewLooks(crews, personalSpec(), grid.ids[0] ?? crews[0].id);
  const choice=host.matchChoice();
  game = await newMatch(5308, crews, dispatchTrap, undefined, { ...choice, ...(mode==="solo"&&host.pickValue==="walker"&&!testing&&choice.mode!=="certified-time-trial"?{walkRule:WALK_CIRCLE_RULE}:{}), bodyMode: host.bodyModeValue, crewLooks: looks });
  game.warmup();
  const kit = await kitReady;
  if (mode) { showBootProgress("Building 3D yard…", 0.9, true); await yieldToPaint(); }
  director = createDirectorState(ids[0], game.m.tick, game.m.log.length);
  $("director").hidden = mode !== "watch"; refreshShortcuts(); syncSound();
  view = createView($("scene") as HTMLCanvasElement, quality, game.m); syncCamera();
  started = !!mode; $("lobby").hidden = started; $("hud").hidden = !started;
  hideBootProgress();
  $("load").textContent = "8 crews ready   /   60 Hz referee";
  for (const id of ["solo", "split", "watch", "loadReplay"]) ($(id) as HTMLButtonElement).disabled = false;
  makePanels(); if (testing) busy = true;
  if (started && !testing) canvas.focus();
  view.draw(game.m, ids, false, !started); firstLitMs = performance.now();
  if (!started && kit) disposePortrait = crewPanel(kit, spec => {
    if (spec.mobility.mode === "manual-wheelchair") {
      if (isWorks) select("pick").value = "chair";
      else $("load").textContent = "Chair saved · choose The Works for step-free routes";
    } else if (select("pick").value === "chair") select("pick").value = "walker";
    updateStats();
  });
  await frame(performance.now()); ready = true;
  if (host.initialReplayFile) await loadReplayFile(host.initialReplayFile);
  void runAfterPaintModelChecks(game.m.model, line => {
    postLines.push(line);
    const status = postLines.map((x: any) => x.label + " " + (x.ok ? "✓" : "needs review")).join("   ·   ");
    $("modelChecks").textContent = status;
    $("modelChecks").title = postLines.map((x: any) => x.value).join("\n");
  }).catch(error => { postLines.push({ ok: false, value: String(error) }); $("modelChecks").textContent = "Model checks unavailable"; });
}
