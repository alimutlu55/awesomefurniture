import type { WardrobeShape } from '../../design/domain/wardrobe/shape/outline';
import type { PlannerConfig } from '../../furniture/domain/planner/planner-types';
import { carcassOf } from '../../furniture/domain/planner/planner-carcass';
import { ceilingMin, ceilingPieces, insidesOf } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';

/** Clear height of each bay of a shaped wardrobe, in millimetres above the base board (the configuration's
 * interior floor, planner-carcass.ts): the lowest point of the top over the bay, so everything planned in the bay fits
 * under a slope or a step without being cut. Undefined for a rectangular wardrobe (no `shape` in the config).
 * Bays are laid out left to right with a board between them, as the editor lays out sections.
 * @param widths Inner bay widths in centimetres. */
export function bayClearHeights(cfg: PlannerConfig, widths: readonly number[]): number[] | undefined {
  const shape = cfg.shape as WardrobeShape | undefined;
  if (!shape) return undefined;
  const { panel, floor } = carcassOf(cfg), pieces = ceilingPieces(shape, panel);
  return insidesOf(widths, panel).map(({ x0, x1 }) => Math.max(0, Math.floor((ceilingMin(pieces, x0, x1) - floor) * 1000 + 1e-6) / 100));
}
