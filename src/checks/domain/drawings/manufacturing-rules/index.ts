import type { DrawingInput, PlacedPiece } from '../../../../furniture/domain/placed-piece';
import type { ManufacturingFinding } from '../manufacturing-validation';
import { hardwareThickness } from './hardware-thickness';
import { methodLimits } from './method-limits';
import { leafSize } from './leaf-size';
import { shelfSpan } from './shelf-span';
import { hangingDepth } from './hanging-depth';
import { frontClash } from './front-clash';
import { swing } from './swing';
import { overhead } from './overhead';
import { doorHeld } from './door-held';
import { hingeDrawer } from './hinge-drawer';
import { sliding } from './sliding';
import { fittingSeat } from './fitting-seat';
import { boardSlot } from './board-slot';
import { doorCover } from './door-cover';
import { roundedParts } from './rounded-parts';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * Engineering rules: what a piece must meet to be built, beyond the model being sound. Each rule reads the placed
 * pieces and reports a finding per breach with its `limit`, what the design `measured`, the part it is `at` and the
 * `fix` that clears it, so the editor can badge the part and the export can say what to change. A rule is one module
 * in this folder and one line in RULES; `validateForManufacture` runs them all after its own checks.
 */
export type Rule = (studioCtx: StudioContext, input: DrawingInput, pieces: readonly PlacedPiece[]) => ManufacturingFinding[];

export const RULES: readonly Rule[] = [
  leafSize,
  hardwareThickness,
  methodLimits,
  shelfSpan,
  hangingDepth,
  frontClash,
  swing,
  overhead,
  doorHeld,
  hingeDrawer,
  sliding,
  fittingSeat,
  boardSlot,
  doorCover,
  roundedParts,
];
