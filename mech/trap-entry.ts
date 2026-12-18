// Bundle as an independent worker entry. Do not import into the main window.
import { answerTrap } from "./trap-worker";
const scope = globalThis as unknown as {
  onmessage: (event: MessageEvent<Parameters<typeof answerTrap>[0]>) => void;
  postMessage: (answer: ReturnType<typeof answerTrap>) => void;
};
scope.onmessage = ({ data }) => scope.postMessage(answerTrap(data));
