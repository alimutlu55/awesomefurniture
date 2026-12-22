import { z } from 'zod';
import { WIDTHS_APART_MAX } from '../../domain/studio/wall-widths';
import { STRIP_SIDES, WALL_STRIP_MM, type StripSide } from '../../domain/wardrobe/wall-strips';
import { positive } from './project-schema-parts';

/** A piece's filler strips (wall-strips.ts): each side's width in centimetres, a gap a strip closes. Absent in every design
 * saved before them. */
const LEAST = WALL_STRIP_MM.min / 10, MOST = WALL_STRIP_MM.max / 10;
const width = z.number().finite().min(LEAST).max(MOST);
const sides = <Side extends z.ZodType>(side: (key: StripSide) => Side) =>
  z.strictObject(Object.fromEntries(STRIP_SIDES.map(key => [key, side(key)])) as Record<StripSide, Side>);
export const wallStripsSchema = sides(() => width.optional());
/** How much wider the ones at the side walls are cut there (wall-strips.ts), and the three widths of the wall it comes from
 * (studio/wall-widths.ts), centimetres. */
const apart = z.number().finite().min(0).max(WIDTHS_APART_MAX);
export const stripsWiderSchema = z.strictObject({ left: apart.optional(), right: apart.optional() });
export const wallWidthsSchema = z.strictObject({ top: positive, middle: positive, bottom: positive });

const AT = { left: 'The strip to the wall on its left', right: 'The strip to the wall on its right', top: 'The strip to the ceiling' } as const satisfies Readonly<Record<StripSide, string>>;
/** The same in a design spec, where true is the gap there is, else the usual width, and 0 is none. */
const asked = z.union([
  width.describe(`Its width in cm, ${LEAST} to ${MOST}`),
  z.literal(true).describe('The gap there is, else the usual width'),
  z.literal(0).describe('None there, where one would be put on'),
]);
export const specStripsSchema = sides(key => asked.describe(AT[key]).optional())
  .describe('Filler strips: narrow boards in the fronts\' colour that close the gap to a wall within 15 cm or to the ceiling, cut on site to follow it. '
    + 'The piece\'s width and height stay its carcass; where the gap is not the strip\'s width the carcass gives way on that side, the other side staying');
