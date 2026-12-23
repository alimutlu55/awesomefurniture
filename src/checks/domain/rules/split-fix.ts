import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { planBaySplit } from '../../../furniture/domain/geometry/wardrobe-rules/bay-split';
import type { BuiltPiece } from '../../../build/domain/build-model';
import { bayAt } from '../../../furniture/domain/strength/contents';
import type { Fix } from './engine-rules';

/** The bay a board of the piece spans; -1 where it is over none. */
export const bayUnder = (studioCtx: StudioContext, { piece }: BuiltPiece, board: { readonly x0: number; readonly x1: number } | undefined): number =>
  board ? bayAt(studioCtx, piece.design, (board.x0 + board.x1) / 2) : -1;

/** The fix that splits a bay with a partition under its middle; none where what is in the bay does not go in its halves (a
 * rail too short in each, a seventh bay): the button would only say so. */
export const splitFix = (studioCtx: StudioContext, { piece: { id, design } }: BuiltPiece, bay: number): Fix[] =>
  bay >= 0 && planBaySplit(studioCtx, design, bay).ok ? [{ label: 'Split the bay', action: { kind: 'split-bay', piece: id, bay } }] : [];
