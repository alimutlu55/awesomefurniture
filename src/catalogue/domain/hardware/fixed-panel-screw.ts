import { MIN_WALL } from '../../../furniture/domain/boards/bore-clearance';
import { SCREW_ENTRY } from './connectors-hardware';

function stockScrew() {
  const variant = SCREW_ENTRY.variants?.find(variant => variant.key === '4x30');
  const length = variant?.sizesMm?.[0];
  if (variant === undefined || length === undefined) throw new Error('The fixed-panel screw needs a stock length');
  return { sizeLabel: variant.sizeLabel, length };
}
const { sizeLabel, length } = stockScrew();

/** The screw Make fixes a filler, blind panel or end panel with, from inside the carcass beside it. */
export const FIXED_PANEL_SCREW_SIZE = sizeLabel;

/**
 * The thinnest panel that screw can hold without its tip showing: it passes through `throughMm` of carcass board
 * first, and MIN_WALL of the panel must stay in front of the tip. Callers pass the piece's own carcass thickness.
 */
export function fixedPanelScrew(throughMm: number) {
  return { key: SCREW_ENTRY.key, sizeLabel, min: length - throughMm + MIN_WALL, max: Infinity };
}
