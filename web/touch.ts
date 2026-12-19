// On-screen multi-touch driving controls for phones and tablets.
// Dispatches ordinary KeyboardEvents on window so all modes, accessibility
// remappings, and replay recorders see the exact same input pipeline.

export type TouchMode = "prix" | "driven" | "match";

export function isTouchViewport(): boolean {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(location.search);
  if (q.get("touch") === "1") return true;
  if (q.get("touch") === "0") return false;
  return Boolean(window.matchMedia?.("(pointer: coarse)").matches || (navigator.maxTouchPoints ?? 0) > 0);
}

function dispatchKey(type: "keydown" | "keyup", code: string) {
  const key = code.startsWith("Key") ? code.slice(3).toLowerCase() : code === "Space" ? " " : code;
  window.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true }));
}

interface ActionSpec {
  code: string;
  label: string;
  tap?: boolean;
  accent?: boolean;
}

const MODE_ACTIONS: Record<TouchMode, readonly ActionSpec[]> = {
  prix: [
    { code: "Space", label: "ORDER", tap: true, accent: true },
    { code: "KeyE", label: "CAB", tap: true },
    { code: "KeyP", label: "PIT", tap: true },
    { code: "KeyH", label: "H", tap: true },
    { code: "KeyX", label: "X", tap: true },
    { code: "KeyO", label: "O", tap: true },
  ],
  driven: [
    { code: "KeyE", label: "SWAP", tap: true, accent: true },
    { code: "KeyF", label: "REFUGE", tap: true },
    { code: "Tab", label: "MAP", tap: true },
  ],
  match: [
    { code: "Space", label: "LASER", accent: true },
    { code: "KeyE", label: "CAB", tap: true },
    { code: "KeyF", label: "USE" },
    { code: "KeyM", label: "PLAN", tap: true },
  ],
};

let styleInstalled = false;
function installStyle() {
  if (styleInstalled) return;
  styleInstalled = true;
  const style = document.createElement("style");
  style.textContent = `
  #touchPad{position:fixed;inset:0;z-index:65;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none}
  #touchPad[hidden]{display:none!important}
  #touchPad .cluster{position:absolute;bottom:max(14px,env(safe-area-inset-bottom));display:flex;gap:10px;pointer-events:none}
  #touchPad .left{left:max(14px,env(safe-area-inset-left))}
  #touchPad .right{right:max(14px,env(safe-area-inset-right));flex-direction:column;align-items:flex-end;gap:10px}
  #touchPad .pedals{display:flex;gap:10px}
  #touchPad .actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:7px;max-width:52vw}
  #touchPad button{pointer-events:auto;touch-action:none;min-width:62px;min-height:62px;padding:10px 14px;border-radius:12px;border:1.5px solid #e4f1ff52;background:#0a1824cc;color:#fbf5e9;font:800 13px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;backdrop-filter:blur(4px);box-shadow:0 6px 20px #0006}
  #touchPad button.pedal{min-width:70px;min-height:70px;font-size:15px}
  #touchPad button.accent{border-color:#ff9448aa;color:#ffd39e}
  #touchPad button.act{min-width:54px;min-height:44px;padding:8px 11px;font-size:11px;border-radius:9px}
  #touchPad button.down{background:#ff9448e8;color:#08141e;border-color:#fff5e0;transform:scale(.96)}
  `;
  document.head.append(style);
}

export function mountTouchControls(mode: TouchMode, isBlockingOverlay?: () => boolean): () => void {
  if (!isTouchViewport() || typeof document === "undefined") return () => {};
  installStyle();

  const root = document.createElement("div");
  root.id = "touchPad";
  root.setAttribute("aria-label", "Touch driving controls");

  const activePointers = new Map<number, { code: string; el: HTMLButtonElement }>();
  const codeRefCount = new Map<string, number>();

  const press = (code: string, el: HTMLButtonElement, pointerId: number, tap?: boolean) => {
    el.classList.add("down");
    const next = (codeRefCount.get(code) ?? 0) + 1;
    codeRefCount.set(code, next);
    if (next === 1) dispatchKey("keydown", code);
    activePointers.set(pointerId, { code, el });
    if (tap) {
      window.setTimeout(() => {
        if (activePointers.has(pointerId)) release(pointerId);
      }, 90);
    }
  };

  const release = (pointerId: number) => {
    const entry = activePointers.get(pointerId);
    if (!entry) return;
    activePointers.delete(pointerId);
    entry.el.classList.remove("down");
    const next = Math.max(0, (codeRefCount.get(entry.code) ?? 1) - 1);
    codeRefCount.set(entry.code, next);
    if (next === 0) dispatchKey("keyup", entry.code);
  };

  const releaseAll = () => {
    for (const pid of [...activePointers.keys()]) release(pid);
  };

  const makeButton = (spec: ActionSpec, cls: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls + (spec.accent ? " accent" : "");
    b.textContent = spec.label;
    b.dataset.code = spec.code;
    b.addEventListener("pointerdown", e => {
      e.preventDefault();
      e.stopPropagation();
      try { b.setPointerCapture(e.pointerId); } catch {}
      press(spec.code, b, e.pointerId, spec.tap);
    });
    const end = (e: PointerEvent) => {
      e.preventDefault();
      release(e.pointerId);
    };
    b.addEventListener("pointerup", end);
    b.addEventListener("pointercancel", end);
    b.addEventListener("lostpointercapture", end);
    return b;
  };

  const left = document.createElement("div");
  left.className = "cluster left";
  left.append(
    makeButton({ code: "KeyA", label: "◀" }, "pedal"),
    makeButton({ code: "KeyD", label: "▶" }, "pedal"),
  );

  const right = document.createElement("div");
  right.className = "cluster right";
  const actionsRow = document.createElement("div");
  actionsRow.className = "actions";
  for (const spec of MODE_ACTIONS[mode]) actionsRow.append(makeButton(spec, "act"));
  const pedals = document.createElement("div");
  pedals.className = "pedals";
  pedals.append(
    makeButton({ code: "KeyS", label: "▼ BRK" }, "pedal"),
    makeButton({ code: "KeyW", label: "▲ GO", accent: true }, "pedal"),
  );
  right.append(actionsRow, pedals);

  root.append(left, right);
  document.body.append(root);

  const syncVisibility = () => {
    const blocked = Boolean(
      isBlockingOverlay?.() ||
      document.querySelector("dialog[open]") ||
      !document.getElementById("dialog")?.hidden ||
      !document.getElementById("sheet")?.hidden ||
      !document.getElementById("lobby")?.hidden
    );
    if (blocked && !root.hidden) releaseAll();
    root.hidden = blocked;
  };
  syncVisibility();
  const poll = window.setInterval(syncVisibility, 180);
  const onBlur = () => releaseAll();
  window.addEventListener("blur", onBlur);

  return () => {
    window.clearInterval(poll);
    window.removeEventListener("blur", onBlur);
    releaseAll();
    root.remove();
  };
}
