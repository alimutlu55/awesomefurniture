import { z } from 'zod';
import { STRIP_SIDES, WALL_STRIP_MM } from '../../domain/wardrobe/wall-strips';

/** A piece's filler strips (wall-strips.ts): each side's width in centimetres, a gap a strip closes. Absent in every design
 * saved before them. */
const gap = z.number().finite().min(WALL_STRIP_MM.min / 10).max(WALL_STRIP_MM.max / 10).optional();
export const wallStripsSchema = z.strictObject(Object.fromEntries(STRIP_SIDES.map(side => [side, gap])) as Record<typeof STRIP_SIDES[number], typeof gap>);
