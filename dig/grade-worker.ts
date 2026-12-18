// Dedicated worker entry for the off-tick Civil grading preview.
import { gradeWorkerReply, type GradeWorkerRequest } from "../mech/dig";

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<GradeWorkerRequest>) => void) | null;
  postMessage(value: unknown): void;
};

scope.onmessage = (event) => scope.postMessage(gradeWorkerReply(event.data));

