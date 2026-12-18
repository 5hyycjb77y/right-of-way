import type { Vehicle, PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Pose } from "../spine/contract";
import { proveTrap, type TrapResult } from "./trap";

interface Job { crew?: string; vehicle: Vehicle; pose: Pose; obstacles: readonly PathObstacle[] }
type Request = Job & { serial: number };
type Reply = { serial: number; result: TrapResult };
export type TrapDispatch = (job: Job, done: (result: TrapResult) => void) => void;

const MAX_PENDING = 8; // one wave of the largest supported match roster
const DEADLINE_MS = 30_000;
export type OwnedTrapDispatch = TrapDispatch & { close(): void };

/** A dedicated worker has a bounded outstanding window and an explicit owner. */
type WorkerPort = Pick<Worker, "postMessage" | "addEventListener" | "removeEventListener"> & Partial<Pick<Worker, "terminate">>;
export function workerDispatch(worker: WorkerPort): OwnedTrapDispatch {
  let serial = 0;
  let closed = false;
  const waiting = new Map<number, { crew?:string; done: (result: TrapResult) => void; timer: ReturnType<typeof setTimeout> }>();
  const unavailable = (): TrapResult => ({ status: "not-proven", reason: "worker-unavailable", radiusMm: 3000,
    visited: 0, blocked: 0, refined: 0, work: 0 });
  const finish = (serial: number, result: TrapResult) => {
    const pending = waiting.get(serial);
    if (!pending) return;
    waiting.delete(serial);
    clearTimeout(pending.timer);
    pending.done(result);
  };
  const receive = ({ data }: MessageEvent<Reply>) => {
    if (data && typeof data.serial === "number" && data.result) finish(data.serial, data.result);
  };
  const close = () => {
    if (closed) return;
    closed = true;
    worker.removeEventListener("message", receive);
    worker.removeEventListener("error", close);
    worker.removeEventListener("messageerror", close);
    // Remain closed on timeout: the unknown worker queue cannot be reused just
    // because the host stopped waiting for it.
    const abandoned = [...waiting.values()];
    waiting.clear();
    for (const request of abandoned) clearTimeout(request.timer);
    worker.terminate?.();
    for (const request of abandoned) request.done(unavailable());
  };
  worker.addEventListener("message", receive);
  worker.addEventListener("error", close);
  worker.addEventListener("messageerror", close);
  const submit: TrapDispatch = (job, done) => {
    if (closed || waiting.size >= MAX_PENDING || (job.crew!==undefined && [...waiting.values()].some(slot=>slot.crew===job.crew))) return done(unavailable());
    const id = ++serial;
    waiting.set(id, { crew:job.crew, done, timer: setTimeout(close, DEADLINE_MS) });
    try { worker.postMessage({ ...job, serial: id }); }
    catch { finish(id, unavailable()); }
  };
  return Object.assign(submit, { close });
}

export function answerTrap({ serial, vehicle, pose, obstacles }: Request): Reply {
  return { serial, result: proveTrap(vehicle, pose, obstacles) };
}
