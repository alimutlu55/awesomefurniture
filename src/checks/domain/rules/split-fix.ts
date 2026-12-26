import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { planBayParts } from '../../../furniture/domain/geometry/wardrobe-rules/bay-split';
import { type BuildModel, type BuiltPiece, buildPiece } from '../../../build/domain/build-model';
import type { LoadCheckKind } from '../../../build/domain/physics/structure';
import { MAX_BAYS } from '../../../design/domain/wardrobe/bays';
import { bayAt } from '../../../furniture/domain/strength/contents';
import type { PartitionClears } from '../drawings/manufacturing-validation';
import { leafSizeOf } from '../drawings/manufacturing-rules/leaf-size';
import { shelfSpanOf } from '../drawings/manufacturing-rules/shelf-span';
import { overheadOf } from '../drawings/manufacturing-rules/overhead';
import type { Studio } from '../../../design/domain/studio/studio';
import { derivingOnce } from '../../../kit/domain/drawings/derive-once';
import type { Fix } from './engine-rules';

/** The bay a board of the piece spans; -1 where it is over none. */
export const bayUnder = (studioCtx: StudioContext, { piece }: BuiltPiece, board: { readonly x0: number; readonly x1: number } | undefined): number =>
  board ? bayAt(studioCtx, piece.design, (board.x0 + board.x1) / 2) : -1;

/** What an upright in a bay helps: a load that is over its limit, or what a manufacturing rule says a partition clears. */
type Problem = LoadCheckKind | PartitionClears;
/** Of a piece's top: it lies over every bay, so splitting one lightens it without always being enough. */
const OF_TOP: ReadonlySet<Problem> = new Set(['top-sag', 'top-strength']);
const HELPED: ReadonlySet<Problem> = new Set(['shelf-sag', ...OF_TOP, 'rail-span', 'rail-load', 'hinge-load']);
export const splitHelps = (kind: LoadCheckKind) => HELPED.has(kind);

/** What more partitions would help in these bays of a piece as it is built, among the others placed with it. */
function problemsIn(studioCtx: StudioContext, studio: Studio | undefined, built: BuiltPiece, placed: BuildModel['placed'], from: number, to: number): ReadonlySet<Problem> {
  const { boards } = built.make, inside = (bay: number) => bay >= from && bay <= to, found = new Set<Problem>();
  for (const l of built.loads) if (l.utilisation > 1 && HELPED.has(l.kind)
    && (OF_TOP.has(l.kind) || inside(l.bay ?? bayUnder(studioCtx, built, l.board === undefined ? undefined : boards[l.board])))) found.add(l.kind);
  // Make's board list starts with the piece's cut boards in `pieceBoards` order, the order the rules name boards by.
  const broken = [...shelfSpanOf(studioCtx, built.piece, placed), ...leafSizeOf(studioCtx, built.piece, placed), ...overheadOf(studioCtx, studio, built.piece, placed)];
  for (const f of broken)
    if (f.partition && inside(bayUnder(studioCtx, built, boards[f.at!.board!]))) found.add(f.partition.clears);
  return found;
}

/** Said of a finding whose bay takes no partition, in place of the button. */
export const noPartition = (why: string) => `A partition from top to bottom does not go here: ${why}`;
/** Said where some partitions go in the bay, but not enough of them to solve the finding. */
const tooFewPartitions = (why: string) => `The partitions it takes do not fit here: ${why}`;

/** How a bay is split: in `parts` equal bays, or `refused`, the words why it is not. */
export type Split = { readonly parts: number } | { readonly refused: string };
export type SplitFor = (built: BuiltPiece, bay: number, problem: Problem) => Split;

/**
 * In how many bays a bay is split so that one tap solves a finding: the fewest that leave nothing in them a partition would
 * help, else the fewest that solve the finding itself. Tried on the piece as it would be built, once for all the findings of a
 * bay. Refused where that many do not go in (a rail too short in each, a seventh bay): the button would only say so.
 */
export function splitOnce(studioCtx: StudioContext, model: BuildModel): SplitFor {
  interface Tried { readonly splits: readonly { readonly parts: number; readonly left: ReadonlySet<Problem> }[]; readonly refused: string }
  const known = new Map<string, Tried>();
  function tryOn({ piece }: BuiltPiece, bay: number): Tried {
    const splits: { parts: number; left: ReadonlySet<Problem> }[] = [];
    for (let parts = 2; parts <= MAX_BAYS + 1; parts++) {
      const plan = planBayParts(studioCtx, piece.design, bay, parts);
      if (plan.ok === false) return { splits, refused: plan.reason };
      const left = derivingOnce(() => {
        const built = buildPiece(studioCtx, { ...piece, design: plan.design }, model.placed);
        return built ? problemsIn(studioCtx, model.input.studio, built, model.placed, bay, bay + parts - 1) : new Set<Problem>();
      });
      splits.push({ parts, left });
      if (!left.size) break;
    }
    return { splits, refused: '' };
  }
  return (built, bay, problem) => {
    const at = built.piece.id + ':' + bay;
    if (!known.has(at)) known.set(at, tryOn(built, bay));
    const { splits, refused } = known.get(at)!;
    return splits.find(({ left }) => !left.size) ?? splits.find(({ left }) => !left.has(problem)) ?? (OF_TOP.has(problem) ? splits[0] : undefined)
      ?? { refused: (splits.length ? tooFewPartitions : noPartition)(refused) };
  };
}

/** The fix that splits a bay with partitions, as a button; or in words why there is none. */
export function splitFix(splitFor: SplitFor, built: BuiltPiece, bay: number, problem: Problem): { readonly fixes: readonly Fix[]; readonly why?: string } {
  if (bay < 0) return { fixes: [] };
  const split = splitFor(built, bay, problem);
  if ('refused' in split) return { fixes: [], why: split.refused };
  return { fixes: [{ label: 'Split the bay', action: { kind: 'split-bay', piece: built.piece.id, bay, ...(split.parts > 2 ? { parts: split.parts } : {}) } }] };
}
