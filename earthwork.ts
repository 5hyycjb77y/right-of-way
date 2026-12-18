import { executeCommand, withUpgradePolicy, type Command, type ModelState } from "../../moves-answer/packages/bim-kernel/src/index";
import { checkSweptPath, type Vehicle } from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { installFirstPartyPacks } from "../../moves-answer/packages/bim-kernel/src/packs";
import { CIVIL_PACK } from "../../moves-answer/packages/bim-pack-civil/src/pack";
import type { BuildGradingSurfaceCommand } from "../../moves-answer/packages/bim-pack-civil/src/tin-builder";
import { TICK_HZ, type Call, type Match, type Spine } from "./spine/contract";
import { DIG_SITE, TRENCH_BOX, trenchBoxCommands, planDigSite, backfillDigSite } from "./dig/site";
import { NO_GROUND, localGradePlanner, pitBarricades, sameDigHeadExceptSheetMarkups, submitGradeRevalidated, type PreparedGrade } from "./mech/dig";
import { excavatorPace } from "./mech/zones";
import { crewBoxes } from "./mech/bodies";
import { obstaclesFromModel } from "./world";
import { guardPreparedCut, type DigZoneRegistries } from "./zone-host";

installFirstPartyPacks([CIVIL_PACK]);

export type Prepared = { call: Call; command?: Command; cut?: number; fill?: number; prepared?: PreparedGrade };
export type Survey = (start: ModelState, head: ModelState, registries?: DigZoneRegistries) => Promise<Prepared>;

export const EMPTY_DIG_ZONE_REGISTRIES: DigZoneRegistries = {
  locatedRunSegmentIds: [],
  protection: { boxZoneIds: [], railZoneIds: [], unsloped: true },
  trenchBoxParts: [],
};

function cloneRegistries(source: DigZoneRegistries): DigZoneRegistries {
  if (!source || !Array.isArray(source.locatedRunSegmentIds) || !source.protection ||
      !Array.isArray(source.protection.boxZoneIds) || !Array.isArray(source.protection.railZoneIds) ||
      typeof source.protection.unsloped !== "boolean") throw new Error("Dig-zone registration is unreadable; ground held.");
  return {
    locatedRunSegmentIds: [...source.locatedRunSegmentIds],
    ...(source.locatedRuns === undefined ? {} : {
      locatedRuns: source.locatedRuns.map(({id,start,end}) => ({id,start:{...start},end:{...end}})),
    }),
    protection: {
      boxZoneIds: [...source.protection.boxZoneIds],
      railZoneIds: [...source.protection.railZoneIds],
      unsloped: source.protection.unsloped,
    },
    trenchBoxParts: (source.trenchBoxParts ?? []).map((entry) => ({ zoneId: entry.zoneId, partIds: [...entry.partIds] as unknown as typeof entry.partIds,
      ...(entry.heightMm !== undefined ? { heightMm: entry.heightMm } : {}), ...(entry.wallMm !== undefined ? { wallMm: entry.wallMm } : {}) })),
  };
}

function sameRegistries(a: DigZoneRegistries, b: DigZoneRegistries): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function guardCall(decision: ReturnType<typeof guardPreparedCut>): Call | undefined {
  if (decision.allowed) return undefined;
  const refusal = "refusal" in decision ? decision.refusal : undefined;
  return { basis: "game-rule", text: refusal ?? "Trench zone check unknown; dig held.", detail: decision };
}

export const inspectDig: Survey = async (start, head, registryInput = EMPTY_DIG_ZONE_REGISTRIES) => {
  const registries = cloneRegistries(registryInput);
  if (pitBarricades(head).length) {
    const plan = await backfillDigSite(head, localGradePlanner);
    if (!plan.ok) return { call: plan.call };
    return {
      command: plan.command as unknown as Command,
      fill: Number(plan.prepared.volume.fill), prepared: plan.prepared,
      call: { basis: "game-rule", text: "Backfill ready · " + Number(plan.prepared.volume.fill).toFixed(3) + " m³ TIN fill · lane reopens" },
    };
  }
  const plan = await planDigSite(start, head, localGradePlanner, undefined, registries);
  if (!plan.ok) return { call: plan.call };
  const zoneCall = guardCall(guardPreparedCut(start, plan.prepared, registries));
  if (zoneCall) return { call: zoneCall };
  return {
    command: plan.command as unknown as Command,
    cut: Number(plan.prepared.volume.cut), prepared: plan.prepared,
    call: { basis: "game-rule", text: "Bite ready · " + Number(plan.prepared.volume.cut).toFixed(3) + " m³ TIN cut · trench closes lane", detail: plan.prepared.volume },
  };
};

type PendingDig = {
  kind: "cut";
  crew: string;
  startedTick: number;
  dueTick: number;
  cutM3: number;
  label: string;
  command: Command;
};
type ActiveDig = { pending: PendingDig; head: ModelState; answer: Prepared; registries: DigZoneRegistries };

function placePartCall(partId: string, result: ReturnType<typeof checkSweptPath>): Call {
  const state = result.state;
  return {
    basis: state === "blocked" ? "certified" : "game-rule",
    ref: "bim-lint/src/geometry/swept-path.ts:1040",
    text: "Trench box placement held · " + partId + " · " + (state === "blocked" ? "contact witnessed" : "placement not proven"),
    detail: { partId, state, firstContact: result.firstContact, clearance: result.clearance, touchPossible: result.touchPossible },
  };
}

function checkTrenchBoxPlacement(m: Match, commands: readonly Command[]): Call | undefined {
  try {
    const obstacles = [...obstaclesFromModel(m.model), ...m.crews.flatMap(crewBoxes)];
    for (const raw of commands) {
      const command = raw as unknown as {
        partId: string; position: { x: number; y: number }; rotationDeg?: number; offsetMm?: number;
        partType: { geometry: readonly { kind: string; center?: readonly number[]; size?: readonly number[] }[] };
      };
      for (const primitive of command.partType.geometry) {
        if (primitive.kind !== "box" || !primitive.center || primitive.center.length !== 3 || !primitive.size || primitive.size.length !== 3) {
          return { basis: "game-rule", text: "Trench box placement held · panel geometry unknown.", detail: command.partId };
        }
        const [cx, cy, cz] = primitive.center, [sx, sy, sz] = primitive.size;
        if (![cx, cy, cz, sx, sy, sz, command.position.x, command.position.y, command.offsetMm ?? 0].every(Number.isFinite) || sx! <= 0 || sy! <= 0 || sz! <= 0) {
          return { basis: "game-rule", text: "Trench box placement held · panel geometry invalid.", detail: command.partId };
        }
        const probe: Vehicle = {
          wheelbase: 1, track: 1, maxSteerDeg: 90,
          layers: [{ id: command.partId, x: [cx! - sx! / 2, cx! + sx! / 2], y: [cy! - sy! / 2, cy! + sy! / 2],
            z: [(command.offsetMm ?? 0) + cz! - sz! / 2, (command.offsetMm ?? 0) + cz! + sz! / 2] }],
        };
        const result = checkSweptPath({ vehicle: probe, start: { x: command.position.x, y: command.position.y, headingDeg: command.rotationDeg ?? 0 },
          segments: [{ kind: "straight", length: 1 }], obstacles });
        if (result.state !== "clear" || result.clearance.some((gap) => gap.lower < 60)) return placePartCall(command.partId, result);
      }
    }
    return undefined;
  } catch (error) {
    return { basis: "game-rule", text: "Trench box placement held · model geometry could not be checked.", detail: String(error) };
  }
}

function preflightParts(model: ModelState, commands: readonly Command[]): ModelState {
  return commands.reduce((head, command) => {
    const result = withUpgradePolicy(() => true, () => executeCommand(head, command));
    if (!result.ok) throw new Error(result.error.message);
    return result.model;
  }, model);
}

export function makeExcavation(m: Match, apply: Spine["apply"]) {
  const start = m.model;
  if (m.state.digZoneRegistries === undefined) m.state.digZoneRegistries = cloneRegistries(EMPTY_DIG_ZONE_REGISTRIES);
  let staged: { head: ModelState; answer: Prepared; registries: DigZoneRegistries } | undefined;
  let active: ActiveDig | undefined;
  const report = (crew: string, call: Call) => m.log.push({ tick: m.tick, crew, call });
  const registry = () => cloneRegistries(m.state.digZoneRegistries as DigZoneRegistries);
  const work = () => m.state.earthwork ??= { cut: 0, fill: 0, open: false };

  async function prepare(survey: Survey) {
    const head = m.model;
    const registries = registry();
    const answer = await survey(start, head, registries);
    if (head !== m.model && !sameDigHeadExceptSheetMarkups(head, m.model))
      throw Error("Terrain changed. Check the pad again.");
    if (!sameRegistries(registries, registry())) throw Error("Dig-zone registration changed. Check the pad again.");
    staged = { head, answer, registries };
  }

  async function actuate(crew: string) {
    if (m.state.earthwork?.pending) return; // UI reads the countdown; repeated Use never restarts or fast-forwards a cycle.
    const currentRegistries = registry();
    const useStaged = staged && sameRegistries(staged.registries, currentRegistries) &&
      (staged.head === m.model || sameDigHeadExceptSheetMarkups(staged.head, m.model));
    const head = useStaged ? staged!.head : m.model;
    const registries = useStaged ? staged!.registries : currentRegistries;
    const answer = useStaged ? staged!.answer : await inspectDig(start, m.model, currentRegistries);
    staged = undefined;
    if (!answer.command) { report(crew, answer.call); return; }
    const cut = Number(answer.cut ?? 0), fill = Number(answer.fill ?? 0);
    if (![cut, fill].every(Number.isFinite) || cut < 0 || fill < 0 || (cut > 0) === (fill > 0)) {
      report(crew, { ...NO_GROUND, text: "Dig held · checked earthwork volume is unreadable." }); return;
    }
    if (cut > 0) {
      if (!answer.prepared) { report(crew, { ...NO_GROUND, text: "Dig held · surveyed terrain result is missing." }); return; }
      const zoneCall = guardCall(guardPreparedCut(start, answer.prepared, registries));
      if (zoneCall) { report(crew, zoneCall); return; }
      const pace = excavatorPace(cut, 0.25);
      const dueTick = m.tick + Math.max(1, Math.ceil(pace.seconds * TICK_HZ));
      const label = "Game rule · 4× compressed from the sourced 18 s";
      const pending: PendingDig = { kind: "cut", crew, startedTick: m.tick, dueTick, cutM3: cut, label, command: answer.command };
      work().pending = pending;
      active = { pending, head, answer, registries };
      report(crew, { basis: "game-rule", text: `Dig started · ${cut.toFixed(3)} m³ · ${pace.seconds.toFixed(2)} s · ${label}`, detail: { pace, startedTick: m.tick, dueTick } });
      return;
    }

    // Backfill is deliberately immediate: it is the escape hatch that reopens a route.
    if (m.model !== head && !sameDigHeadExceptSheetMarkups(head, m.model)) {
      report(crew, { ...NO_GROUND, text: "Backfill held · terrain changed; check the pad again." }); return;
    }
    try {
      await apply([answer.command], crew);
      const state = work(); state.fill += fill; state.open = pitBarricades(m.model).length > 0;
      report(crew, answer.call);
    } catch (error) {
      report(crew, { ...NO_GROUND, text: "Backfill held · " + (error instanceof Error ? error.message : String(error)) });
    }
  }

  async function advance() {
    const pending = m.state.earthwork?.pending as PendingDig | undefined;
    if (!pending || m.tick < pending.dueTick) return;
    const job = active;
    const refuse = (call: Call) => {
      delete work().pending; active = undefined; report(pending.crew, call);
    };
    if (!job || job.pending.startedTick !== pending.startedTick || job.pending.dueTick !== pending.dueTick) {
      refuse({ ...NO_GROUND, text: "Dig cancelled · surveyed continuation is unavailable; check the pad again." }); return;
    }
    if (m.model !== job.head && !sameDigHeadExceptSheetMarkups(job.head, m.model)) {
      refuse({ ...NO_GROUND, text: "Dig cancelled · terrain changed while the machine was working; check the pad again." }); return;
    }
    let currentRegistries: DigZoneRegistries;
    try { currentRegistries = registry(); }
    catch (error) { refuse({ ...NO_GROUND, text: "Dig cancelled · zone registration is unreadable.", detail: String(error) }); return; }
    if (!sameRegistries(job.registries, currentRegistries)) {
      refuse({ ...NO_GROUND, text: "Dig cancelled · zone registration changed while the machine was working; check the pad again." }); return;
    }
    if (!job.answer.prepared) { refuse({ ...NO_GROUND, text: "Dig cancelled · surveyed terrain result is missing." }); return; }
    try {
      const zoneCall = guardCall(guardPreparedCut(start, job.answer.prepared, job.registries));
      if (zoneCall) { refuse(zoneCall); return; }
      // Applies the same checked Civil command to the live model after proving that only nonphysical sheet ink changed.
      await submitGradeRevalidated({ apply }, m, job.head, job.pending.command as unknown as BuildGradingSurfaceCommand, pending.crew);
      const state = work(); state.cut += pending.cutM3; state.open = pitBarricades(m.model).length > 0;
      delete state.pending; active = undefined; report(pending.crew, job.answer.call);
    } catch (error) {
      refuse({ ...NO_GROUND, text: "Dig cancelled · " + (error instanceof Error ? error.message : String(error)) });
    }
  }

  async function useTrenchBox(crew: string) {
    if (m.state.earthwork?.pending) { report(crew, { ...NO_GROUND, text: "Trench box held · wait for the current dig cycle to finish." }); return; }
    const operator = m.crews.find((candidate) => candidate.id === crew);
    const edgeDistance = operator ? Math.hypot(
      Math.max(Math.abs(operator.pose.x - DIG_SITE.pad.x) - DIG_SITE.pad.halfX, 0),
      Math.max(Math.abs(operator.pose.y - DIG_SITE.pad.y) - DIG_SITE.pad.halfY, 0),
    ) : Number.POSITIVE_INFINITY;
    if (!operator || operator.pose.level !== DIG_SITE.levelId || edgeDistance > 5000) {
      report(crew, { basis: "game-rule", text: "Trench box held · stand on the south dig pad to use it." }); return;
    }
    const registries = registry(), ids = TRENCH_BOX.partIds;
    const present = ids.filter((id) => m.model.elements[id]?.kind === "part");
    if (present.length === ids.length) {
      const registered = (registries.trenchBoxParts ?? []).some((entry) => entry.zoneId === TRENCH_BOX.zoneId && entry.partIds.every((id, i) => id === ids[i]));
      if (!registered) {
        const next: DigZoneRegistries = {
          ...cloneRegistries(registries),
          protection: { ...registries.protection, boxZoneIds: [...new Set([...registries.protection.boxZoneIds, TRENCH_BOX.zoneId])] },
          trenchBoxParts: [...(registries.trenchBoxParts ?? []), { zoneId: TRENCH_BOX.zoneId, partIds: ids, heightMm: TRENCH_BOX.heightMm, wallMm: TRENCH_BOX.wallMm }],
        };
        m.state.digZoneRegistries = next;
      }
      report(crew, { basis: "game-rule", text: "Trench box already placed · model protection registered." }); return;
    }
    if (present.length) {
      report(crew, { ...NO_GROUND, text: "Trench box held · its four-panel assembly is incomplete.", detail: present }); return;
    }
    const commands = trenchBoxCommands(), placementCall = checkTrenchBoxPlacement(m, commands);
    if (placementCall) { report(crew, placementCall); return; }
    try {
      preflightParts(m.model, commands); // Kernel validation and the Moves swept placement check both precede the host edit.
      await apply(commands, crew);
      const next: DigZoneRegistries = {
        ...cloneRegistries(registries),
        protection: { ...registries.protection, boxZoneIds: [...new Set([...registries.protection.boxZoneIds, TRENCH_BOX.zoneId])] },
        trenchBoxParts: [...(registries.trenchBoxParts ?? []), { zoneId: TRENCH_BOX.zoneId, partIds: ids, heightMm: TRENCH_BOX.heightMm, wallMm: TRENCH_BOX.wallMm }],
      };
      m.state.digZoneRegistries = next;
      report(crew, { basis: "game-rule", text: "Trench box placed · four checked model panels · south dig pad", detail: { partIds: ids, zoneId: TRENCH_BOX.zoneId } });
    } catch (error) {
      report(crew, { ...NO_GROUND, text: "Trench box held · " + (error instanceof Error ? error.message : String(error)) });
    }
  }

  return { prepare, actuate, advance, useTrenchBox };
}
