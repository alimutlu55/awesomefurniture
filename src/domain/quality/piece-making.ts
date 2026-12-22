import type { StudioContext } from '../catalog/studio-context';
import { backMaking } from '../construction/back-methods';
import { METHODS } from '../construction/methods';
import { drawerBoxMakingOf } from '../construction/drawer-box-methods';
import { pieceMethods } from '../construction/piece-methods';
import type { Board } from '../drawings/cabinet-boards';
import { piecefronts } from '../drawings/fronts';
import { placePieces } from '../drawings/room-pieces';
import { pieceBoards } from '../drawings/unit-detail';
import { runnerProduct } from '../hardware/piece-runner';
import { hardwareVariantName } from '../hardware/piece-variants';
import { HINGE_ENTRY } from '../hardware/hinges-hardware';
import { hasDrawers } from '../make/board-values';
import { boxesOwnBoard } from '../make/drawer-stock';
import { USUAL_TAPE_MM } from '../make/make-construction';
import { drawerBoxesOf } from '../make/runner-fit';
import { findDecor } from '../materials/decor-catalog';
import type { EditorDesign } from '../wardrobe/editor-design';
import { leafClamped } from '../wardrobe/door-layout';
import { frontHangsOn } from '../wardrobe/front-types';
import { resolveHinge } from '../wardrobe/hinges';

/** What a quality level is about, as one piece is made: only what the piece has. */
export interface PieceMaking {
  readonly drawers?: {
    readonly runner: string; readonly soft: boolean; readonly loadKg?: number | undefined;
    /** The boxes: their board, its thickness, how they are put together, and whether that board is one for boxes alone. */
    readonly board: string; readonly wallsMm: readonly number[]; readonly built: string; readonly ownBoard: boolean;
  } | undefined;
  /** Its doors on hinges: how many, and how many of them close softly. */
  readonly doors?: { readonly count: number; readonly soft: number } | undefined;
  /** The thickest tape on its edges that hands reach, mm. */
  readonly edgesMm?: number | undefined;
  readonly back?: { readonly grooved: boolean; readonly label: string } | undefined;
}

const placed = (studioCtx: StudioContext, design: EditorDesign) => placePieces(studioCtx, { pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design }] });
const boardsOf = (studioCtx: StudioContext, design: EditorDesign): readonly Board[] => { const [piece] = placed(studioCtx, design); return piece ? pieceBoards(studioCtx, piece, [piece]) : []; };

/** Whether a piece has a back board: a filler, an end panel and a worktop on its own have none. */
export const hasBack = (studioCtx: StudioContext, design: EditorDesign): boolean => boardsOf(studioCtx, design).some(b => b.stock === 'back');

/** The piece's doors that hang on hinges, each with whether its hinges close it softly. */
export function hingedDoors(studioCtx: StudioContext, design: EditorDesign): readonly { readonly soft: boolean; readonly leaf?: string | undefined }[] {
  return piecefronts(studioCtx, design).fronts.filter(f => frontHangsOn(f.type, !!f.label) === HINGE_ENTRY.key)
    .map(f => ({ leaf: f.leaf, soft: resolveHinge(studioCtx, f, design, f.glass ?? leafClamped(studioCtx, design, f)).softClose }));
}

/** How the piece is made, read from the piece itself: its runner and boxes, its hinges, its edges, its back. */
export function pieceMaking(studioCtx: StudioContext, design: EditorDesign): PieceMaking {
  const boards = boardsOf(studioCtx, design), doors = hingedDoors(studioCtx, design), method = pieceMethods(design)['back'];
  const tapes = boards.flatMap(b => Object.values(b.banding ?? {}).map(edge => edge?.thicknessMm ?? 0)), back = method !== undefined && boards.some(b => b.stock === 'back');
  return {
    ...(hasDrawers(design) ? { drawers: drawersOf(studioCtx, design) } : {}),
    ...(doors.length ? { doors: { count: doors.length, soft: doors.filter(door => door.soft).length } } : {}),
    ...(tapes.length ? { edgesMm: Math.max(USUAL_TAPE_MM, ...tapes) } : {}),
    ...(back ? { back: { grooved: backMaking(method).grooved, label: METHODS.method('back', method).label } } : {}),
  };
}

function drawersOf(studioCtx: StudioContext, design: EditorDesign): PieceMaking['drawers'] {
  const runner = runnerProduct(studioCtx, design), { board, wallsMm, built } = drawerBoxesOf(studioCtx, design);
  return {
    runner: hardwareVariantName(runner), soft: !!runner.softClose, loadKg: runner.loadKg,
    board: findDecor(studioCtx, board)?.name ?? board, wallsMm, built: drawerBoxMakingOf(built).named, ownBoard: boxesOwnBoard(studioCtx, design) !== undefined,
  };
}
