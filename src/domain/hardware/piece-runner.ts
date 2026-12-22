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

/** The runner a piece's drawers run on: the one it is set to, else the app's. */
export const runnerProduct = (studioCtx: StudioContext, design: HardwareChoiceDesign): HardwareVariantSpec => pieceVariant(studioCtx, design, RUNNER_ENTRY);

/** The collection a business's runners are in. */
export const runnersCollection = RUNNER_ENTRY.collection!.key;

/** The runners the business offers, in its order. */
export const offeredRunners = (studioCtx: Pick<StudioContext, 'offered'>): readonly HardwareVariantSpec[] =>
  studioCtx.offered(runnersCollection).map(entry => entry.item as HardwareVariantSpec);

/** The boards a runner takes, millimetres: the cabinet sides it is screwed to and the drawer walls it carries. */
export const runnerBoards = (product: HardwareVariantSpec) => ({ sideMm: product.boardThicknessMm ?? RUNNER_ENTRY.rules.boardThicknessMm, wallMm: runnerGeometry(product).wallMm });

/** Its numbers. Everything that sizes, drills or draws a drawer reads them here, never from the hardware entry. */
export const pieceRunner = (studioCtx: StudioContext, design: HardwareChoiceDesign): RunnerGeometry => runnerGeometry(runnerProduct(studioCtx, design));
