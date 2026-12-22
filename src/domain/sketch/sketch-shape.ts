import type { SketchFill, SketchFront, SketchGlass, SketchAxis } from './sketch';
import { CABLE_BOARDS } from '../wardrobe/cable-hole';
import { FITTING_KINDS } from '../wardrobe/fittings';

/**
 * The shape of a sketch's tree as a design spec writes it (`layout`), checked without any package: the same rule as the
 * spec's `sketchNodeSchema` (infrastructure/serialization/sketch-schema.ts), so a business profile (B74: an own preset's
 * layout) can hold a layout and say where it is wrong. `sketch-shape.test.ts` holds the two to one rule on a table of
 * samples. A `fittings` space names its fittings (`items`: kind, height and place up from the space's floor, C5: a shoe
 * cabinet's racks); a board across may have its own thickness (`thicknessMm`).
 */
const FILLS = ['empty', 'shelves', 'drawers', 'rail', 'fittings'] as const satisfies readonly SketchFill[];
const FRONTS = ['open', 'door', 'pair'] as const satisfies readonly SketchFront[];
const HINGES = ['left', 'right'] as const;
const GLASS = ['glass', 'mirror'] as const satisfies readonly SketchGlass[];
const AXES = ['v', 'h'] as const satisfies readonly SketchAxis[];
/** The most shelves or drawers a spec may ask of one space, as the spec's schema holds it. */
const MAX_COUNT = 40;
/** The thinnest and thickest board across a spec may name, millimetres. */
const THINNEST_MM = 16, THICKEST_MM = 40;

const CELL_KEYS = new Set(['fill', 'count', 'front', 'hinge', 'glass', 'items', 'cable']);
const ITEM_KEYS = new Set(['k', 'h', 'y']);
const SPLIT_KEYS = new Set(['axis', 'at', 'thicknessMm', 'a', 'b']);

export interface SketchShapeProblem { readonly path: string; readonly message: string }

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const oneOf = (list: readonly string[]) => `must be one of: ${list.join(', ')}`;

/** Every problem with `value` as a sketch node, each at `<path>.<key>` (`<path>.a.b.count`); none when it is one. A node
 * with `axis`, `at`, `a` or `b` is read as a board across a space, any other as a space. */
export function sketchNodeShapeProblems(value: unknown, path: string): SketchShapeProblem[] {
  if (!isRecord(value)) return [{ path, message: 'must be a space ({ fill, front }) or a board ({ axis, at, a, b })' }];
  const out: SketchShapeProblem[] = [];
  const at = (key: string) => `${path}.${key}`;
  const present = (key: string) => value[key] !== undefined;
  const choice = (key: string, list: readonly string[], required: boolean) => {
    if (!present(key)) { if (required) out.push({ path: at(key), message: 'is required' }); return; }
    if (typeof value[key] !== 'string' || !list.includes(value[key] as string)) out.push({ path: at(key), message: oneOf(list) });
  };
  const split = [...SPLIT_KEYS].some(key => key in value);
  const keys = split ? SPLIT_KEYS : CELL_KEYS;
  for (const key of Object.keys(value)) if (!keys.has(key)) out.push({ path: at(key), message: split ? 'is not a field of a board' : 'is not a field of a space' });
  if (split) {
    choice('axis', AXES, true);
    const position = value['at'];
    if (!present('at')) out.push({ path: at('at'), message: 'is required' });
    else if (typeof position !== 'number' || !Number.isFinite(position) || position <= 0) out.push({ path: at('at'), message: 'must be a positive number of centimetres' });
    const thick = value['thicknessMm'];
    if (present('thicknessMm') && (typeof thick !== 'number' || !Number.isSafeInteger(thick) || thick < THINNEST_MM || thick > THICKEST_MM)) {
      out.push({ path: at('thicknessMm'), message: `must be a whole number of millimetres from ${THINNEST_MM} to ${THICKEST_MM}` });
    }
    for (const side of ['a', 'b'] as const) {
      if (!present(side)) out.push({ path: at(side), message: 'is required' });
      else out.push(...sketchNodeShapeProblems(value[side], at(side)));
    }
    return out;
  }
  choice('fill', FILLS, true);
  choice('front', FRONTS, true);
  choice('hinge', HINGES, false);
  choice('glass', GLASS, false);
  const count = value['count'];
  if (present('count') && (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 1 || count > MAX_COUNT)) {
    out.push({ path: at('count'), message: `must be a whole number from 1 to ${MAX_COUNT}` });
  }
  const cable = value['cable'];
  if (present('cable') && !(Array.isArray(cable) && cable.length > 0 && cable.length <= CABLE_BOARDS.length && cable.every(board => CABLE_BOARDS.some(one => one === board)))) {
    out.push({ path: at('cable'), message: `must list one or more of: ${CABLE_BOARDS.join(', ')}` });
  }
  const items = value['items'];
  if (present('items')) {
    if (!Array.isArray(items) || items.length > MAX_COUNT) out.push({ path: at('items'), message: `must be a list of at most ${MAX_COUNT} fittings` });
    else items.forEach((item: unknown, n) => {
      const where = `${at('items')}.${n}`;
      if (!isRecord(item)) { out.push({ path: where, message: 'must be a fitting ({ k, h, y })' }); return; }
      for (const key of Object.keys(item)) if (!ITEM_KEYS.has(key)) out.push({ path: `${where}.${key}`, message: 'is not a field of a fitting' });
      if (typeof item['k'] !== 'string' || !FITTING_KINDS.some(kind => kind === item['k'])) out.push({ path: `${where}.k`, message: 'must be a fitting kind' });
      for (const key of ['h', 'y'] as const) {
        const n = item[key];
        const message = key === 'h' ? 'must be a positive number of centimetres' : 'must be a number of centimetres, 0 or more';
        if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || (key === 'h' && n === 0)) out.push({ path: `${where}.${key}`, message });
      }
    });
  }
  return out;
}
