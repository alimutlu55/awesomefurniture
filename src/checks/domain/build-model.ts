import { decorOf } from '../../furniture/domain/boards/board-decor';
import type { DrawingInput, PlacedPiece } from '../../furniture/domain/placed-piece';
import { modelRevision } from './drawings/manufacturing-validation';
import { derivingOnce } from '../../kit/domain/drawings/derive-once';
import { placedOnce } from '../../layout/domain/room-pieces';
import { type RunPart, runParts } from '../../build/domain/drawings/run-parts';
import type { Construction } from '../../design/domain/make/make-construction';
import { type MakePiece, makePlacedPiece } from '../../build/domain/make-parts';
import { supportsNailedBack } from '../../furniture/domain/wardrobe/carcass';
import { type Content, piecesContents } from '../../furniture/domain/strength/contents';
import { type LoadCheck, loadChecks, weightOf } from './physics/structure';
import { SUBSTRATES, boardMass, substrateOf } from '../../catalogue/domain/materials/substrate';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * The build model: every piece in a scene as it is built, in one place. It is the engine's single source of truth:
 * passports, prices, load checks, rules and exports all read it, so they agree with one another and with the drawings
 * and Make by construction.
 *
 * It does not derive the furniture again. Each piece comes from Make (`makePlacedPiece`), which builds from the same
 * board list as the cutting list, the drawings and the manufacturing check (`pieceBoards` → `cabinetBoards`). The model
 * adds what Make does not know: what is kept in the piece and what carries it (physics/contents.ts), how hard each
 * part works (physics/structure.ts) and what the piece weighs. It also holds the parts a kitchen run shares and no
 * piece owns (worktop, backsplash, plinth), from the same list the cutting list writes them from (`runParts`), so the
 * scene's weight and price count them.
 *
 * A builder profile can lower the model: build every piece with the profile's joints and back (`construction`), the
 * way a workshop with that equipment would. Without one, each piece keeps its own construction.
 */

export interface BuiltPiece {
  readonly piece: PlacedPiece;
  readonly make: MakePiece;
  readonly contents: readonly Content[];
  readonly loads: readonly LoadCheck[];
  /** The piece's own weight, empty, kilograms (boards only; hardware is a few percent more). */
  readonly kg: number;
}

/** A part a kitchen run shares (drawings/run-parts.ts), with its weight, kilograms. */
export interface BuiltRunPart extends RunPart { readonly kg: number }

export interface BuildModel {
  readonly input: DrawingInput;
  /** A fingerprint of everything the model is made from, including a construction it was lowered with. */
  readonly revision: string;
  readonly placed: readonly PlacedPiece[];
  readonly pieces: readonly BuiltPiece[];
  /** The worktops, backsplashes and plinths of the scene's kitchen runs. */
  readonly runs: readonly BuiltRunPart[];
  readonly construction: Construction | undefined;
}

export interface BuildOptions {
  /** Build every piece with these joints and back instead of its own (a builder profile's). */
  readonly construction?: Construction | undefined;
}

/** The scene as a builder would build it with `construction` (or each piece's own). */
function lowered(studioCtx: StudioContext, input: DrawingInput, construction: Construction | undefined): DrawingInput {
  if (!construction) return input;
  const { joints, back } = construction, backOf = (studioCtx: StudioContext, design: DrawingInput['pieces'][number]['design']) => supportsNailedBack(studioCtx, design) ? back : 'grooved';
  // Every piece already built that way: the scene as it stands, so a pass that built it does not build it again.
  if (input.pieces.every(p => p.design.construction?.joints === joints && p.design.construction?.back === backOf(studioCtx, p.design))) return input;
  return { ...input, pieces: input.pieces.map(p => ({ ...p, design: {
    ...p.design, construction: { ...p.design.construction, joints, back: backOf(studioCtx, p.design) },
  } })) };
}

/** One placed piece taken down to its parts, its contents and its loads; null for a fixture (a sink, a hob). */
export function buildPiece(studioCtx: StudioContext, piece: PlacedPiece, placed: readonly PlacedPiece[], onTopKg = 0): BuiltPiece | null {
  const make = makePlacedPiece(studioCtx, piece, placed);
  if (!make) return null;
  const contents = piecesContents(studioCtx, piece.design, make.boards, make);
  const kg = make.boards.reduce((s, b) => s + weightOf(studioCtx, b, decorOf(studioCtx, b, piece.design)), 0);
  return { piece, make, contents, loads: loadChecks(studioCtx, make, contents, { kg, onTopKg }), kg };
}

/** A run part with its weight: in its decor's substrate, or chipboard where none is chosen (a laminate worktop's core). */
function builtRun(studioCtx: StudioContext, part: RunPart): BuiltRunPart {
  const substrate = part.decorId ? substrateOf(studioCtx, part.decorId, part.thickness) : SUBSTRATES.chipboard;
  return { ...part, kg: boardMass(substrate, part.length * part.width * part.thickness) };
}

/** What each piece carries of the worktops over it: a worktop's weight shared by the units under it, by their width. */
function worktopShares(runs: readonly BuiltRunPart[], placed: readonly PlacedPiece[]): Map<PlacedPiece['id'], number> {
  const shares = new Map<PlacedPiece['id'], number>();
  for (const run of runs) {
    if (run.kind !== 'worktop') continue;
    const under = placed.filter(p => run.units.includes(p.id) && !p.fixture), width = under.reduce((s, p) => s + p.design.w, 0);
    for (const p of under) if (width > 0) shares.set(p.id, (shares.get(p.id) ?? 0) + run.kg * p.design.w / width);
  }
  return shares;
}

export function buildModel(studioCtx: StudioContext, input: DrawingInput, options: BuildOptions = {}): BuildModel {
  return derivingOnce(() => {
    const source = lowered(studioCtx, input, options.construction), placed = placedOnce(studioCtx, source);
    const runs = runParts(studioCtx, placed).map(part => builtRun(studioCtx, part)), onTop = worktopShares(runs, placed);
    const pieces = placed.flatMap(p => buildPiece(studioCtx, p, placed, onTop.get(p.id)) ?? []);
    const revision = modelRevision(input) + (options.construction ? ':' + options.construction.joints + '-' + options.construction.back : '');
    return { input: source, revision, placed, pieces, runs, construction: options.construction };
  });
}
