import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { ModelBootLabel, ModelBootLine, ModelBootReply, ModelBootRequest } from "./model-worker";
import { assetUrl } from "../web/assets";

const labels: readonly ModelBootLabel[] = ["IFC export", "IFC round trip", "Sight lines"];

export interface AfterPaintOptions {
  /** Test seam; production waits for two animation frames before snapshotting. */
  readonly afterPaint?: () => Promise<void>;
  /** Optional base64 worker source; production reads the source injected by build.sh. */
  readonly workerSourceBase64?: string;
  readonly timeoutMs?: number;
}

/** The second animation callback runs after the browser had a paint opportunity. */
export function afterFirstPaint(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

function embeddedWorkerSource(): string {
  const source = document.getElementById("row-boot-worker")?.textContent?.trim();
  if (!source) throw new Error("missing offline model-check worker source");
  return source;
}

function startWorker(
  model: ModelState,
  onLine: (line: ModelBootLine) => void,
  options: AfterPaintOptions,
): Promise<void> {
  const webWorkerUrl = options.workerSourceBase64 ? undefined : assetUrl("worker/model-worker.js");
  let url: string | undefined;
  let worker: Worker;
  try {
    if (webWorkerUrl) {
      worker = new Worker(webWorkerUrl);
    } else {
      const encoded = options.workerSourceBase64 ?? embeddedWorkerSource();
      const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
      url = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
      worker = new Worker(url);
    }
  } catch (error) {
    if (url) URL.revokeObjectURL(url);
    throw error;
  }

  return new Promise((resolve, reject) => {
    let nextLabel = 0;
    let closed = false;
    const close = (problem?: unknown) => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      worker.terminate();
      if (url) URL.revokeObjectURL(url);
      if (problem === undefined) resolve();
      else reject(problem);
    };
    const timer = setTimeout(
      () => close(new Error("model-check worker timed out")),
      options.timeoutMs ?? 60_000,
    );
    worker.onerror = event => {
      event.preventDefault();
      close(new Error(event.message || "model-check worker error"));
    };
    worker.onmessageerror = () => close(new Error("model-check worker response could not be decoded"));
    worker.onmessage = ({ data }: MessageEvent<ModelBootReply>) => {
      try {
        if ("line" in data) {
          if (nextLabel >= labels.length || data.line.label !== labels[nextLabel]) {
            throw new Error("unexpected model-check worker line");
          }
          nextLabel++;
          onLine(data.line);
        } else if ("done" in data && data.done === true) {
          if (nextLabel !== labels.length) throw new Error("model-check worker omitted a diagnostic line");
          close();
        } else {
          close(new Error("failure" in data ? data.failure : "invalid model-check worker response"));
        }
      } catch (error) {
        close(error);
      }
    };
    try {
      // A plain JSON snapshot is made only after the paint boundary; model element
      // maps can be proxies and are not structured-cloneable as-is.
      const snapshot = JSON.parse(JSON.stringify(model)) as ModelState;
      worker.postMessage({ model: snapshot } satisfies ModelBootRequest);
    } catch (error) {
      close(error);
    }
  });
}

/** Run the IFC checks off-thread against the current saved model after first paint. */
export async function runAfterPaintModelChecks(
  model: ModelState,
  onLine: (line: ModelBootLine) => void,
  options: AfterPaintOptions = {},
): Promise<void> {
  await (options.afterPaint ?? afterFirstPaint)();
  return startWorker(model, onLine, options);
}
