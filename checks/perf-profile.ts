import assert from "node:assert/strict";
import inspector from "node:inspector";
import { newMatch } from "../spine/match";

type Profile = {
  nodes: Array<{
    id: number;
    children?: number[];
    hitCount?: number;
    callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number };
  }>;
};

function post<T>(session: inspector.Session, method: string, params: Record<string, unknown> = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    session.post(method as never, params as never, (error, result) => {
      if (error) reject(error);
      else resolve(result as T);
    });
  });
}

async function main() {
  const targetTick = Number(process.argv[2] ?? 97);
  assert(Number.isInteger(targetTick) && targetTick >= 0, "target tick must be a non-negative integer");
  const game = await newMatch();
  const session = new inspector.Session();
  session.connect();
  try {
    game.warmup();
    await post(session, "Profiler.enable");
    await post(session, "Profiler.setSamplingInterval", { interval: 250 });
    let beforeTarget=game.m.model;
    for (let tick = 0; tick < targetTick; tick++) {
      beforeTarget=game.m.model;
      await game.step();
    }
    await post(session, "Profiler.start");
    const started = performance.now();
    await game.step();
    const elapsedMs = performance.now() - started;
    const { profile } = await post<{ profile: Profile }>(session, "Profiler.stop");
    const byId = new Map(profile.nodes.map((node) => [node.id, node]));
    const parentOf = new Map<number, number>();
    for (const node of profile.nodes) for (const child of node.children ?? []) parentOf.set(child, node.id);
    const stackFor = (id: number) => {
      const stack: string[] = [];
      for (let current: number | undefined = id; current !== undefined; current = parentOf.get(current)) {
        const node = byId.get(current);
        if (!node) break;
        const { callFrame } = node;
        stack.push(`${callFrame.functionName || "<anonymous>"}@${callFrame.lineNumber + 1}`);
      }
      return stack.reverse();
    };
    const hottest = profile.nodes
      .filter((node) => (node.hitCount ?? 0) > 0)
      .sort((a, b) => (b.hitCount ?? 0) - (a.hitCount ?? 0))
      .slice(0, 35)
      .map(({ hitCount, callFrame }) => ({
        samples: hitCount,
        fn: callFrame.functionName || "<anonymous>",
        file: callFrame.url.split("/").at(-1),
        line: callFrame.lineNumber + 1,
        column: callFrame.columnNumber + 1,
      }));
    const sortedStacks = profile.nodes
      .filter((node) => node.callFrame.functionName === "sortKeys" && (node.hitCount ?? 0) > 0)
      .sort((a, b) => (b.hitCount ?? 0) - (a.hitCount ?? 0))
      .slice(0, 5)
      .map((node) => ({ samples: node.hitCount, stack: stackFor(node.id) }));
    const afterPrevious=game.m.model;
    const changedElements=[...new Set([...Object.keys(beforeTarget.elements),...Object.keys(afterPrevious.elements)])]
      .filter((id)=>beforeTarget.elements[id]!==afterPrevious.elements[id])
      .map((id)=>[id,beforeTarget.elements[id]?.kind??null,afterPrevious.elements[id]?.kind??null]);
    const changedElementFields=changedElements.map(([id])=>{
      const before=beforeTarget.elements[id as string] as unknown as Record<string,unknown>|undefined;
      const after=afterPrevious.elements[id as string] as unknown as Record<string,unknown>|undefined;
      const fields=[...new Set([...Object.keys(before??{}),...Object.keys(after??{})])]
        .filter((key)=>JSON.stringify(before?.[key])!==JSON.stringify(after?.[key]));
      const referenceChanges=[...new Set([...Object.keys(before??{}),...Object.keys(after??{})])]
        .filter((key)=>before?.[key]!==after?.[key]);
      return {id,fields,referenceChanges,values:[before?.values,after?.values],valuesJsonEqual:JSON.stringify(before?.values)===JSON.stringify(after?.values)};
    });
    const previousTransition={revision:[beforeTarget.revision,afterPrevious.revision],changedElements,
      changedElementFields,connectionsChanged:beforeTarget.connections!==afterPrevious.connections,settingsChanged:beforeTarget.settings!==afterPrevious.settings};
    console.log(JSON.stringify({ tick: targetTick, elapsedMs, previousTransition, hottest, sortedStacks }, null, 2));
  } finally {
    session.disconnect();
    game.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
