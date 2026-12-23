import { purposesOf } from '../../../design/domain/wardrobe/fittings';
import { POSSESSIONS } from '../../../design/domain/wardrobe/possessions';
import type { CollectionLookup, FieldProblem } from '../../../catalogue/domain/construction/field-descriptors';
import type { LegTurn } from './furniture-set';
import type { SpecWardrobe } from '../design-spec';

/**
 * The shape of a set's legs as a business profile writes them (an own set's `legs`, `set-legs` field), checked without
 * any package, so a profile can hold a set of its own and say where it is wrong. Each piece is written as a set's own are
 * (furniture-set.ts `SetPiece`): its item by id, looked up in the business's catalog (`lookup`: its own storage pieces and
 * kitchen units included), and its sizes and steps. What a piece's steps do is checked when it is built, step by step, as
 * an agent's are; how the legs lay out (lengths, corners) is checked by `layoutSet` when the set is placed.
 *
 * An own set's pieces take their fronts, handles and layout from their preset and the steps that follow it: a piece written
 * with its own `fronts`, `handle`, `layout` or `corners` is refused here.
 */

/** The collections a set's pieces name items of: resolved before a business's own sets, so they can be looked up. */
export const SET_PIECE_COLLECTIONS = ['kitchen-presets', 'piece-presets', 'wardrobe-shapes', 'fittings'] as const;

const TURNS = ['left', 'right', 'facing'] as const satisfies readonly LegTurn[];
/** A storage piece's or wardrobe's doors, as the spec writes them (`doors`). */
const DOORS = ['none', 'hinged', 'glass'] as const satisfies readonly NonNullable<SpecWardrobe['doors']>[];
const LEG_KEYS = new Set(['turn', 'aisle', 'clear', 'floor', 'tops', 'wall']);
/** The most legs and slots a profile's set may have: a U with an island is four legs. */
const MAX_LEGS = 4, MAX_SLOTS = 16, MAX_STEPS = 40;
/** The largest size a piece may be written at, cm: the builders hold each to its own limits. */
const LARGEST_CM = 600;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isCm = (value: unknown, least = 0) => typeof value === 'number' && Number.isFinite(value) && value >= least && value <= LARGEST_CM;

/** What each kind of piece may say about itself, beside its item: sizes, empty, steps, what a storage piece's shelves
 * are for, and a wardrobe's shape and what it holds. The item's own field (`unit`, `piece`) and the collection it is looked up in. */
const PIECES = {
  kitchen: { item: ['unit', 'kitchen-presets'], keys: ['unit', 'empty', 'width', 'height', 'depth', 'panels', 'steps'] },
  storage: { item: ['piece', 'piece-presets'], keys: ['piece', 'empty', 'keeps', 'width', 'height', 'depth', 'doors', 'steps'] },
  wardrobe: { item: undefined, keys: ['width', 'height', 'depth', 'shape', 'for', 'autoDesign', 'doors', 'steps'] },
} as const satisfies Record<string, { item: readonly [string, typeof SET_PIECE_COLLECTIONS[number]] | undefined; keys: readonly string[] }>;

function pieceProblems(value: unknown, path: string, lookup: CollectionLookup, kitchenOnly = false): FieldProblem[] {
  const kinds = kitchenOnly ? ['kitchen'] as const : Object.keys(PIECES) as (keyof typeof PIECES)[];
  if (!isRecord(value)) return [{ path, message: `must be a piece: { ${kinds.join(' | ')}: {...} }` }];
  const named = Object.keys(value);
  const kind = named[0] as keyof typeof PIECES;
  if (named.length !== 1 || !(kinds as readonly string[]).includes(kind)) return [{ path, message: `must name one piece: ${kinds.join(', ')}` }];
  const piece = value[kind], at = `${path}.${kind}`;
  if (!isRecord(piece)) return [{ path: at, message: 'must be an object' }];
  const { item, keys } = PIECES[kind], out: FieldProblem[] = [];
  for (const key of Object.keys(piece)) if (!(keys as readonly string[]).includes(key)) out.push({ path: `${at}.${key}`, message: `is not a field of a set's ${kind} piece` });
  if (item) {
    const [field, collection] = item, id = piece[field];
    if (typeof id !== 'string') out.push({ path: `${at}.${field}`, message: 'is required' });
    else if (!lookup(collection, id)) out.push({ path: `${at}.${field}`, message: `is not an item of ${collection}` });
  }
  for (const size of ['width', 'height', 'depth']) {
    if (piece[size] !== undefined && !isCm(piece[size], 1)) out.push({ path: `${at}.${size}`, message: `must be a size in centimetres up to ${LARGEST_CM}` });
  }
  const panels = piece['panels'];
  if (panels !== undefined) {
    if (!isRecord(panels)) out.push({ path: `${at}.panels`, message: 'must be its end panels: { left, right }' });
    else for (const [side, thickness] of Object.entries(panels)) {
      if (side !== 'left' && side !== 'right') out.push({ path: `${at}.panels.${side}`, message: 'is not a side: left or right' });
      else if (thickness !== true && !isCm(thickness)) out.push({ path: `${at}.panels.${side}`, message: 'must be a thickness in centimetres, or true for the unit\'s own' });
    }
  }
  if (piece['doors'] !== undefined && !(DOORS as readonly unknown[]).includes(piece['doors'])) out.push({ path: `${at}.doors`, message: `must be one of: ${DOORS.join(', ')}` });
  for (const flag of ['empty', 'autoDesign']) if (piece[flag] !== undefined && typeof piece[flag] !== 'boolean') out.push({ path: `${at}.${flag}`, message: 'must be true or false' });
  if (piece['keeps'] !== undefined && !(purposesOf('shelf') as readonly unknown[]).includes(piece['keeps'])) out.push({ path: `${at}.keeps`, message: `must be what a shelf may be for: ${purposesOf('shelf').join(', ')}` });
  if (piece['shape'] !== undefined && (typeof piece['shape'] !== 'string' || !lookup('wardrobe-shapes', piece['shape']))) out.push({ path: `${at}.shape`, message: 'is not an item of wardrobe-shapes' });
  const holds = piece['for'];
  if (holds !== undefined) {
    if (!isRecord(holds)) out.push({ path: `${at}.for`, message: 'must be what it holds, by possession: { shirts: 20 }' });
    else for (const [key, count] of Object.entries(holds)) {
      const possession = POSSESSIONS.find(p => p.key === key);
      if (!possession) out.push({ path: `${at}.for.${key}`, message: 'is not a possession' });
      else if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || count > possession.need.max) out.push({ path: `${at}.for.${key}`, message: `must be a whole number from 0 to ${possession.need.max}` });
    }
  }
  const steps = piece['steps'];
  if (steps !== undefined) {
    if (!Array.isArray(steps) || steps.length > MAX_STEPS) out.push({ path: `${at}.steps`, message: `must be a list of at most ${MAX_STEPS} steps` });
    else steps.forEach((step, k) => {
      const where = `${at}.steps[${k}]`;
      if (!isRecord(step) || typeof step['do'] !== 'string') { out.push({ path: where, message: 'must be a step: { do, ... }' }); return; }
      for (const [key, field] of Object.entries(step)) if (typeof field !== 'string' && (typeof field !== 'number' || !Number.isFinite(field))) out.push({ path: `${where}.${key}`, message: 'must be text or a number' });
      if (typeof step['kind'] === 'string' && !lookup('fittings', step['kind'])) out.push({ path: `${where}.kind`, message: 'is not an item of fittings' });
    });
  }
  return out;
}

const index = (value: unknown, below: number) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < below;
const pair = (value: unknown) => Array.isArray(value) && value.length === 2 && value.every(n => isCm(n));

/** Every problem with `value` as a set's legs, each at its path (`legs[1].floor[2].piece.kitchen.unit`); none when they are good. */
export function setLegsShapeProblems(value: unknown, path: string, lookup: CollectionLookup): FieldProblem[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_LEGS) return [{ path, message: `must be a list of 1 to ${MAX_LEGS} legs` }];
  return value.flatMap((leg, l): FieldProblem[] => {
    const at = `${path}[${l}]`;
    if (!isRecord(leg)) return [{ path: at, message: 'must be a leg: { floor, tops?, wall? }' }];
    const out: FieldProblem[] = [];
    for (const key of Object.keys(leg)) if (!LEG_KEYS.has(key)) out.push({ path: `${at}.${key}`, message: 'is not a field of a leg' });
    if (l === 0 && leg['turn'] !== undefined) out.push({ path: `${at}.turn`, message: 'the first leg stands on the set\'s back line: it has no turn' });
    if (l > 0 && !(TURNS as readonly unknown[]).includes(leg['turn'])) out.push({ path: `${at}.turn`, message: `must be one of: ${TURNS.join(', ')}` });
    if (leg['aisle'] !== undefined && (leg['turn'] !== 'facing' || !isCm(leg['aisle'], 1))) out.push({ path: `${at}.aisle`, message: 'is the clear floor of a facing leg, in centimetres' });
    if (leg['clear'] !== undefined && !pair(leg['clear'])) out.push({ path: `${at}.clear`, message: 'must be two lengths in centimetres: [before, after]' });
    const floor = leg['floor'];
    if (!Array.isArray(floor) || !floor.length || floor.length > MAX_SLOTS) return [...out, { path: `${at}.floor`, message: `must be a list of 1 to ${MAX_SLOTS} slots` }];
    floor.forEach((slot, k) => {
      const where = `${at}.floor[${k}]`;
      if (!isRecord(slot)) { out.push({ path: where, message: 'must be a piece { piece } or open floor { open: [least, most] }' }); return; }
      for (const key of Object.keys(slot)) if (!['piece', 'open', 'flex'].includes(key) || ('piece' in slot && 'open' in slot)) out.push({ path: `${where}.${key}`, message: 'is not a field of this slot' });
      if (slot['flex'] !== undefined && slot['flex'] !== true) out.push({ path: `${where}.flex`, message: 'must be true where given' });
      if ('open' in slot) { if (!pair(slot['open'])) out.push({ path: `${where}.open`, message: 'must be [least, most] in centimetres' }); }
      else out.push(...pieceProblems(slot['piece'], `${where}.piece`, lookup));
    });
    const onPiece = (k: unknown) => index(k, floor.length) && isRecord(floor[k as number]) && 'piece' in (floor[k as number] as object);
    const rows = { tops: leg['tops'], wall: leg['wall'] };
    for (const [row, slots] of Object.entries(rows)) {
      if (slots === undefined) continue;
      if (!Array.isArray(slots) || slots.length > MAX_SLOTS) { out.push({ path: `${at}.${row}`, message: `must be a list of at most ${MAX_SLOTS} pieces` }); continue; }
      slots.forEach((slot, k) => {
        const where = `${at}.${row}[${k}]`;
        if (!isRecord(slot)) { out.push({ path: where, message: 'must be an object' }); return; }
        const keys = row === 'tops' ? ['piece', 'on'] : ['piece', 'over', 'at'];
        for (const key of Object.keys(slot)) if (!keys.includes(key)) out.push({ path: `${where}.${key}`, message: `is not a field of a ${row === 'tops' ? 'worktop' : 'wall'} piece` });
        if (row === 'tops' && !onPiece(slot['on'])) out.push({ path: `${where}.on`, message: 'must be the index of a piece in this leg\'s floor' });
        if (row === 'wall' && slot['over'] !== undefined && !index(slot['over'], floor.length)) out.push({ path: `${where}.over`, message: 'must be the index of a slot in this leg\'s floor' });
        if (row === 'wall' && slot['at'] !== undefined && !isCm(slot['at'])) out.push({ path: `${where}.at`, message: 'must be centimetres from the leg\'s start' });
        out.push(...pieceProblems(slot['piece'], `${where}.piece`, lookup, row === 'tops'));
      });
    }
    return out;
  });
}
