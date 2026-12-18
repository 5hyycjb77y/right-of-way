import type { ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import { checkChainMoveCached, type ChainMove, type ChainMoveAnswer, type ChainMoveRun, type HeldBody } from "../../../../../moves-answer/packages/bim-lint/src/move-chain";
import { checkStraightMove, type MoveAnswer, type MoveLink, type StraightMove, checkTurnMove, type TurnMove, type TurnMoveAnswer } from "../../../../../moves-answer/packages/bim-lint/src/moves";
import { checkPaveMove, type PaveMove, type PaveMoveAnswer } from "../../../../../moves-answer/packages/bim-lint/src/move-pave";
import { checkLatchMove, type LatchMove, type LatchMoveAnswer } from "../../../../../moves-answer/packages/bim-lint/src/move-latch";
import { checkModalMove, type ModalMove, type ModalMoveAnswer } from "../../../../../moves-answer/packages/bim-lint/src/move-modes";
import { checkSequenceMove, type SequenceMove, type SequenceMoveAnswer } from "../../../../../moves-answer/packages/bim-lint/src/move-sequence";

const TOY_MOVE_KINDS: ReadonlySet<string> = new Set(["chain", "turn", "straight", "pave", "latch", "modal", "sequence"]);

/** The model checker's straight move is renamed here so every toy spec has a top-level dispatcher kind. */
export type ToyStraightMove = Omit<StraightMove, "kind"> & {
  readonly kind: "straight";
  /** "unsupported" is represented explicitly and is refused without asking the slide checker to guess. */
  readonly mode: StraightMove["kind"];
};

/** Every model-level Moves checker that can drive a toy in the yard. */
export type ToyMove = ChainMove | TurnMove | ToyStraightMove | PaveMove | LatchMove | ModalMove | SequenceMove;
export type ToyMoveKind = ToyMove["kind"];
export type ToyState = "clear" | "blocked" | "not-proven" | "refused";

type AcceptedState = Exclude<ToyState, "refused">;
type Accepted<K extends ToyMoveKind, A> = {
  readonly kind: K;
  readonly state: AcceptedState;
  /** The model checker's unmodified answer. Its evidence and detailed fields remain available. */
  readonly answer: A;
  /** The actual Moves witness when this checker produces one. */
  readonly witness?: unknown;
  /** Nested witnesses, such as the per-mode and per-step witnesses of higher-level movers. */
  readonly witnesses?: readonly { readonly source: string; readonly witness: unknown }[];
};
type Refused<K extends ToyMoveKind> = {
  readonly kind: K;
  readonly state: "refused";
  readonly reason: string;
  readonly detail?: string;
};

export type ToyVerdict =
  | (Accepted<"chain", ChainMoveAnswer> & { readonly run: ChainMoveRun }) | Refused<"chain">
  | Accepted<"turn", TurnMoveAnswer> | Refused<"turn">
  | Accepted<"straight", MoveAnswer> | Refused<"straight">
  | Accepted<"pave", PaveMoveAnswer> | Refused<"pave">
  | Accepted<"latch", LatchMoveAnswer> | Refused<"latch">
  | Accepted<"modal", ModalMoveAnswer> | Refused<"modal">
  | Accepted<"sequence", SequenceMoveAnswer> | Refused<"sequence">
  | { readonly kind: "refused"; readonly state: "refused"; readonly requestedKind: string; readonly reason: string; readonly detail?: string };

function acceptedState(state: unknown): AcceptedState | null {
  return state === "clear" || state === "blocked" || state === "not-proven" ? state : null;
}

function rawWitness(answer: unknown): unknown {
  if (!answer || typeof answer !== "object") return undefined;
  const row = answer as { readonly proof?: { readonly witness?: unknown }; readonly witness?: unknown };
  return row.proof?.witness ?? row.witness;
}

function nestedWitnesses(answer: unknown, kind: "modal" | "sequence"): { readonly source: string; readonly witness: unknown }[] {
  if (!answer || typeof answer !== "object") return [];
  if (kind === "modal") {
    const modes = (answer as ModalMoveAnswer).modes;
    return modes.flatMap((mode) => mode.answer?.proof.witness
      ? [{ source: `mode:${mode.id}`, witness: mode.answer.proof.witness }]
      : []);
  }
  const steps = (answer as SequenceMoveAnswer).steps;
  return steps.flatMap((step) => step.answer?.proof.witness
    ? [{ source: `step:${step.id}`, witness: step.answer.proof.witness }]
    : []);
}

function refused<K extends ToyMoveKind>(kind: K, reason: string, detail?: string): Refused<K> {
  return { kind, state: "refused", reason, ...(detail ? { detail } : {}) };
}

function normalize<K extends ToyMoveKind, A extends { readonly state: unknown }>(kind: K, answer: A) {
  const state = acceptedState(answer.state);
  if (!state) return refused(kind, "checker-returned-unknown-state", String(answer.state));
  const witness = rawWitness(answer);
  const witnesses = kind === "modal" || kind === "sequence" ? nestedWitnesses(answer, kind) : [];
  return {
    kind,
    state,
    answer,
    ...(witness !== undefined ? { witness } : {}),
    ...(witnesses.length ? { witnesses } : {}),
  };
}

/**
 * Dispatch a typed toy spec to its model-level Moves checker. `held` is deliberately available
 * only for chain moves: straight, turn, pave, latch, modal and sequence must receive the preposed
 * model scene so their checker sees stationary machinery as ordinary model bodies.
 *
 * The returned `state` is the checker's state unchanged. In particular, `not-proven` is never
 * promoted, and an unavailable or unsupported request is a `refused` verdict with no answer.
 */
export function dispatchToyMove(model: ModelState, spec: ChainMove, links: readonly MoveLink[], held?: readonly HeldBody[]): ToyVerdict;
export function dispatchToyMove(model: ModelState, spec: Exclude<ToyMove, ChainMove>, links: readonly MoveLink[]): ToyVerdict;
export function dispatchToyMove(model: ModelState, spec: ToyMove, links: readonly MoveLink[], held?: readonly HeldBody[]): ToyVerdict {
  const kind = spec?.kind;
  if (!TOY_MOVE_KINDS.has(String(kind))) {
    return { kind: "refused", state: "refused", requestedKind: String(kind), reason: "unsupported-move-kind" };
  }
  if (!Array.isArray(links)) return refused(kind, "move-links-unavailable");
  if (kind !== "chain" && held !== undefined) return refused(kind, "held-prisms-are-chain-only");
  try {
    switch (kind) {
      case "chain": {
        const run = checkChainMoveCached(model, spec, links, held !== undefined ? { held } : {});
        return { ...normalize("chain", run.answer), run } as ToyVerdict;
      }
      case "turn":
        return normalize("turn", checkTurnMove(model, spec, links)) as ToyVerdict;
      case "straight": {
        if (spec.mode === "unsupported") return refused("straight", "unsupported-straight-path");
        if (spec.mode !== "slide") return refused("straight", "straight-mode-unavailable", String(spec.mode));
        const move: StraightMove = { ...spec, kind: "slide" };
        return normalize("straight", checkStraightMove(model, move, links)) as ToyVerdict;
      }
      case "pave":
        return normalize("pave", checkPaveMove(model, spec, links)) as ToyVerdict;
      case "latch":
        return normalize("latch", checkLatchMove(model, spec, links)) as ToyVerdict;
      case "modal":
        return normalize("modal", checkModalMove(model, spec, links)) as ToyVerdict;
      case "sequence":
        return normalize("sequence", checkSequenceMove(model, spec, links)) as ToyVerdict;
      default:
        return { kind: "refused", state: "refused", requestedKind: String(kind), reason: "unsupported-move-kind" };
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return refused(kind, "checker-refused-invalid-or-unavailable-input", detail);
  }
}
