import { actions, bindingConflict, defaults, keyLabel, keyboard, limits, readOptions, storageKey,
  type AccessOptions, type Action, type Verdict, names } from "./settings";

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function setupAccess(onChange: () => void, onOpen: () => void) {
  let options: AccessOptions;
  try { options = readOptions(JSON.parse(localStorage.getItem(storageKey) ?? "null")); }
  catch { options = defaults(); }
  const panel = get<HTMLDialogElement>("accessPanel"), grid = get("bindings"), announce = get("bindingFeedback");
  const buttons = new Map<Action, HTMLButtonElement>(); let capture: Action | undefined, opener: HTMLElement | undefined;
  const flags = ["toggleDrive", "toggleCrank", "invertY", "reduceMotion", "captions", "soundEnabled", "alternatePalette"] as const;
  for (const flag of flags) get<HTMLInputElement>(flag).addEventListener("change", e => {
    options[flag] = (e.currentTarget as HTMLInputElement).checked; save();
  });
  for (const id of Object.keys(limits) as (keyof typeof limits)[]) {
    const slider = get<HTMLInputElement>(id);
    [slider.min, slider.max] = limits[id].map(String); slider.step = id === "textScale" ? "10" : "1";
    slider.addEventListener("input", () => { options[id] = Number(slider.value); save(); });
  }
  for (const action of actions) {
    const button = document.createElement("button"); button.type = "button"; buttons.set(action, button);
    const row = document.createElement("li"), title = document.createElement("span"); title.textContent = keyboard[action][0]; row.append(title, button); grid.append(row);
    button.onclick = () => { capture = action; announce.textContent = "Press a new key for " + keyboard[action][0] + ". Escape cancels."; refresh(); onOpen(); };
  }
  function save(notify = true) {
    let durable = true;
    try { localStorage.setItem(storageKey, JSON.stringify(options)); } catch { durable = false; }
    get("accessPersistence").textContent = durable ? "Saved on this device. This does not change match rules." : "Storage unavailable. Settings apply until you leave this page.";
    refresh(); if (notify) onChange();
  }
  function refresh() {
    for (const flag of flags) get<HTMLInputElement>(flag).checked = options[flag];
    for (const id of Object.keys(limits) as (keyof typeof limits)[]) {
      get<HTMLInputElement>(id).value = String(options[id]);
      get(id + "Value").textContent = id === "fov" ? (options[id] > 0 ? "+" : "") + options[id] + "°" : options[id] + "%";
    }
    for (const [action, button] of buttons) {
      const label = keyLabel(options.bindings[action]); button.textContent = capture === action ? "Listening…" : label;
      button.setAttribute("aria-label", keyboard[action][0] + ": " + label + ". Change binding");
    }
    document.body.classList.toggle("access-palette", options.alternatePalette);
    document.body.classList.toggle("access-reduced", options.reduceMotion);
    document.body.style.setProperty("--access-text", String(options.textScale / 100));
  }
  function open(e: MouseEvent) {
    capture = undefined; announce.textContent = ""; opener = e.currentTarget as HTMLElement; onOpen();
    panel.showModal(); get("closeAccess").focus();
  }
  for (const id of ["openAccess", "pauseAccess"]) get(id).addEventListener("click", open);
  get("closeAccess").onclick = () => panel.close();
  get("resetAccess").onclick = () => { options = defaults(); capture = undefined; announce.textContent = "Defaults restored."; save(); };
  panel.addEventListener("close", () => { capture = undefined; refresh(); onOpen(); opener?.focus(); });
  panel.addEventListener("focusout", () => {
    if (capture && document.activeElement !== buttons.get(capture)) queueMicrotask(() => {
      if (capture && document.activeElement !== buttons.get(capture)) { capture = undefined; announce.textContent = "Key change cancelled."; refresh(); }
    });
  });
  panel.addEventListener("keydown", e => {
    if (!capture || e.repeat) return;
    e.preventDefault(); e.stopPropagation(); const action = capture;
    if (e.code === "Escape") { capture = undefined; announce.textContent = "Key change cancelled."; refresh(); return; }
    const problem = bindingConflict(options, action, e.code);
    if (problem) { announce.textContent = problem; return; }
    options.bindings[action] = e.code; capture = undefined;
    announce.textContent = keyboard[action][0] + " is now " + keyLabel(e.code) + "."; save();
  });
  refresh();
  return { get options() { return options; }, get open() { return panel.open; }, setSound(enabled: boolean) { options.soundEnabled = enabled; save(false); } };
}

export function setVerdict(element: HTMLElement, kind?: Verdict) {
  element.hidden = !kind;
  if (!kind) return;
  if (element.dataset.verdict !== kind) { element.dataset.verdict = kind; element.textContent = names[kind]; }
}
