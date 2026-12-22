import { BATTEN_DEPTH_CM, WALL_STRIP_MM, type StripSide } from '../wardrobe/wall-strips';
import { gapsAround, type Gap, type PlacedBox } from './scene-gaps';
import { ceilingAt } from './studio-ceiling';
import type { Studio } from './studio';

/**
 * The gap a filler strip stands in (wardrobe/wall-strips.ts): from the piece's carcass to the wall at its left or right,
 * or up to the ceiling, measured at the front, where the strip and its batten are. There is none where nothing stands
 * there, or another piece stands in between, or the ceiling is not level over the piece: a strip is one width along.
 */

/** How deep a strip and its batten stand in the gap, from the front of the carcass back: the batten and the strip's own
 * thickness where it is flush with the carcass. */
const DEPTH = BATTEN_DEPTH_CM + 2;
/** A ceiling that comes down by more than this from one end of the piece to the other is not level: more than a strip can
 * be cut to. */
const LEVEL = 1;
/** Nothing past this is beside the piece: no strip is wider. */
export const STRIP_REACH = WALL_STRIP_MM.max / 10;

const exact = ({ from, to }: Gap) => Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);

/** The gap from the front of the piece's carcass, where a strip stands, to the wall at this side or a level ceiling over it;
 * none where something else stands there, or nothing. */
export function gapBeside(box: PlacedBox, others: readonly PlacedBox[], studio: Studio | undefined, side: StripSide): Gap | undefined {
  if (!studio) return undefined;
  const turn = box.angle * Math.PI / 180, forward = box.d / 2 - DEPTH / 2;
  const front: PlacedBox = { ...box, x: box.x + Math.sin(turn) * forward, z: box.z + Math.cos(turn) * forward, d: DEPTH };
  if (side === 'top') {
    const ends = [-1, 1].map(end => ceilingAt(studio, { x: front.x + Math.cos(turn) * end * (box.w / 2 - 1), z: front.z - Math.sin(turn) * end * (box.w / 2 - 1) }));
    if (Math.abs(ends[0]! - ends[1]!) > LEVEL) return undefined;
  }
  const gap = gapsAround(front, others, studio, [side])[0];
  return gap?.target === (side === 'top' ? 'ceiling' : 'wall') ? gap : undefined;
}
/** How wide that gap is, centimetres. */
export function gapAtFront(box: PlacedBox, others: readonly PlacedBox[], studio: Studio | undefined, side: StripSide): number | undefined {
  const gap = gapBeside(box, others, studio, side);
  return gap && exact(gap);
}
/** The lowest there is over the piece (centimetres above the floor) where that is a ceiling level over all of it, front to
 * back too: what the carcass itself is fitted under. `uneven` where the ceiling is not level; none under another piece. */
export function levelCeiling(box: PlacedBox, others: readonly PlacedBox[], studio: Studio | undefined): number | 'uneven' | undefined {
  const over = gapsAround(box, others, studio, ['top'])[0];
  if (!studio || over?.target !== 'ceiling') return undefined;
  const front = gapAtFront(box, others, studio, 'top');
  return front === undefined || Math.abs(front - exact(over)) > LEVEL ? 'uneven' : over.to.y;
}

/** The gap on one side in centimetres, to a tenth rounded down; none past a strip's reach. */
export function stripGap(box: PlacedBox, others: readonly PlacedBox[], studio: Studio | undefined, side: StripSide): number | undefined {
  const gap = gapAtFront(box, others, studio, side), floored = gap === undefined ? Infinity : Math.floor(gap * 10 + 1e-6) / 10;
  return floored <= STRIP_REACH ? floored : undefined;
}
