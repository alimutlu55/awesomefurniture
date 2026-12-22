import type { StudioContext } from '../catalog/studio-context';
import { RUNNER_ENTRY } from './drawer-hardware';
import { pieceVariant, type HardwareChoiceDesign } from './piece-variants';
import type { HardwareVariantSpec } from './hardware-types';
import type { RunnerGeometry } from './runner-geometry';

/** A drawer runner's numbers (runner-geometry.ts). Every product of the runner entry states them. */
export function runnerGeometry(product: HardwareVariantSpec): RunnerGeometry {
  if (!product.runner) throw new Error(`Drawer runner "${product.key}" states no geometry`);
  return product.runner;
}

/** The runner a piece's drawers run on: the one it is set to, else the app's. Everything that sizes, drills or draws a
 * drawer reads its numbers here, never from the hardware entry. */
export const pieceRunner = (studioCtx: StudioContext, design: HardwareChoiceDesign): RunnerGeometry =>
  runnerGeometry(pieceVariant(studioCtx, design, RUNNER_ENTRY));
