import { DEFAULT_BOARD_MM } from '../make/board-stock';
import { MIN_WALL } from '../make/bore-clearance';
import { SCREW_ENTRY } from './connectors-hardware';

const variant = SCREW_ENTRY.variants?.find(variant => variant.key === '4x30');
const length = variant?.sizesMm?.[0];
if (variant === undefined || length === undefined) throw new Error('The fixed-panel screw needs a stock length');

/** Make drives this screw through the adjacent kitchen carcass board. The tip must stay behind the finished face. */
export const FIXED_PANEL_SCREW = {
  key: SCREW_ENTRY.key,
  sizeLabel: variant.sizeLabel,
  min: length - DEFAULT_BOARD_MM + MIN_WALL,
  max: Infinity,
};
