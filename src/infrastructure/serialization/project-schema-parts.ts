import { z } from 'zod';
import { POSSESSIONS, possession } from '../../domain/wardrobe/possessions';
import { PIECE_ENVELOPE } from '../../domain/furniture/piece-envelope';
import { parameter, type ParameterKey } from '../../domain/construction/parameters';
import { parameterSchema } from './parameter-schema';
import { PIECE_USERS, type PieceUser, type PieceUserDef } from '../../domain/ergonomics/piece-users';
import { MAX_REACH, MIN_REACH } from '../../domain/wardrobe/max-reach';
import { LONG_DROP, MAX_GROWTH_PERCENT } from '../../domain/wardrobe/profile-limits';
import { ALL_PURPOSES } from '../../domain/wardrobe/purposes';
import type { Needs } from '../../domain/wardrobe/possessions';
import type { ItemKind, StoragePurpose } from '../../domain/wardrobe/wardrobe';
import { FITTING_KINDS, HEIGHT_SET_KINDS, fittingHeightPlatformMm } from '../../domain/wardrobe/fittings';
import { fittingHeightKeys } from '../../domain/make/fitting-size-parameters';
import type { FittingHeightsMm, SizeLimitsMm } from '../../domain/make/make-construction';
import { OPENING_KINDS } from '../../domain/studio/wall-utilities';
import { KITCHEN_UNIT_KEYS } from '../../domain/kitchen/kitchen-units';
import { SHAPE_TEMPLATE_IDS } from '../../domain/wardrobe/shape/wardrobe-shape';


/** The project schema's parts that do not depend on the studio: numbers, names, the piece's preferences and shape, a room's outline. */
export const id = z.string().trim().min(1);
export const finite = z.number().finite();
export const positive = finite.positive();
export const nonnegative = finite.nonnegative();
export const count = nonnegative.int();
// Fitting kinds, purposes and needs come from the registries: a new entry is accepted here with no edit.
export const kindEnum = z.enum(FITTING_KINDS as unknown as [string, ...string[]]) as unknown as z.ZodEnum<{ [K in ItemKind]: K }>;
export const purposeEnum = z.enum(ALL_PURPOSES as unknown as [string, ...string[]]) as unknown as z.ZodEnum<{ [K in StoragePurpose]: K }>;
// No one owns more of a thing than its possession allows (the same limit as the inventory fields).
export const needCount = (max: number, required: boolean) => required ? count.max(max) : count.max(max).optional();
export const needsSchema = z.strictObject(Object.fromEntries(POSSESSIONS.map(p => [p.key, needCount(p.need.max, p.engine === 'bespoke')]))) as unknown as z.ZodType<Needs>;
/** A construction setting: never beyond what can be built, as its registry entry says (domain/construction). Older designs
 * saved thinner fronts or worktops than any real board; they open at the thinnest real one. A corner strip of 0 is "not
 * set" (the usual 4 cm), and stays so. */
export const construction = (key: ParameterKey) => parameterSchema(parameter(key));
/** One length inside a piece: no longer than the largest piece. */
/** Each fitting kind's saved heights (B50), generated from the kinds with height settings: each side as its parameter
 * accepts it, the lowest no higher than the highest (a missing side reads the entry's). */
export const fittingHeightsMm = z.strictObject(Object.fromEntries(HEIGHT_SET_KINDS.map(kind => {
  const keys = fittingHeightKeys(kind), platform = fittingHeightPlatformMm(kind);
  return [kind, z.strictObject({ min: construction(keys.min), max: construction(keys.max) })
    .refine(h => (h.min ?? platform.min) <= (h.max ?? platform.max), 'The lowest height may not be above the highest.').optional()];
}))) as unknown as z.ZodType<FittingHeightsMm>;
/** A piece's saved size limits (B15): the size kind they were written for, and whole positive mm on each axis, the
 * narrowest no wider than the widest. Whether they fit the kind is the leaf's to say (furniture/size-limit-values.ts). */
export const sizeLimitMm = z.strictObject({ min: finite.int().positive().optional(), max: finite.int().positive().optional() })
  .refine(l => l.min === undefined || l.max === undefined || l.min <= l.max, 'The smallest size may not be above the largest.').optional();
export const sizeLimitsMm = z.strictObject({ kind: z.string().refine(kind => kind.trim().length > 0), w: sizeLimitMm, h: sizeLimitMm, d: sizeLimitMm }) as unknown as z.ZodType<SizeLimitsMm>;
export const pieceLength = (axis: 'w' | 'h') => finite.max(PIECE_ENVELOPE[axis][1]);
export const reach = finite.min(MIN_REACH).max(MAX_REACH);
export const name = z.string().trim().min(1).max(120);
export const panelThicknessMm = construction('shelfThickness');
/** Projects read, checked and written under the studio's items. */
export const area = z.strictObject({x0:nonnegative,x1:positive,y0:nonnegative,y1:positive});
export const editorLayout = z.strictObject({
  cabinetId:count.positive(), weights:z.array(positive).length(6), reachStd:reach.optional(), engaged:z.boolean().optional(), reachLine:z.boolean().optional(),
  doorHang:z.enum(['left','right']).optional(),
  proposal:z.strictObject({title:z.string(),summary:z.string()}).nullable(),
});
export const shape = z.strictObject({
  template: z.enum(SHAPE_TEMPLATE_IDS),
  back: z.array(positive).min(2).max(40).optional(),
  top: z.array(z.strictObject({ x: nonnegative, y: positive, partition: count.max(4).optional() })).min(2).max(40),
});
export const preferences = z.strictObject({
  boxWidth:positive.max(100).optional(), boxHeight:positive.max(60).optional(), boxDepth:positive.max(100).optional(),
  composition:z.enum(['balanced','storage']).optional(),
  needs: needsSchema,
  reach, longDrop: finite.min(LONG_DROP.min).max(LONG_DROP.max),
  upper: z.enum(['none', 'auto', 'more', 'fill']),
  drawers: z.enum(['none', 'auto', 'more']),
  allowLift: z.boolean(), density: z.enum(['compact', 'comfort', 'spacious']),
  growth: nonnegative.max(MAX_GROWTH_PERCENT), jackets: count.max(possession('short')!.need.max), coats: count.max(possession('long')!.need.max),
  accessible: z.boolean(), budget: nonnegative,
});
/** Who uses a piece (ergonomics/piece-users.ts): the fields each user's entry asks. */
export const usedBy = z.union(PIECE_USERS.map((user: PieceUserDef) => z.strictObject({ key: z.literal(user.key),
  ...user.height ? { height: z.number().min(user.height.least).max(user.height.most).optional() } : {} })) as unknown as [z.ZodType<PieceUser>, z.ZodType<PieceUser>]);
/** No unit, or a platform one: an unknown or own id is refused by path, never read (`kitchenUnit` throws for it). */
export const isPlatformUnit = (unit: string | undefined) => unit === undefined || (KITCHEN_UNIT_KEYS as readonly string[]).includes(unit);
// A saved room must be buildable by the same rules the editor uses.
export const openingKind = z.enum(OPENING_KINDS as unknown as [string, ...string[]]) as unknown as z.ZodEnum<{ [K in typeof OPENING_KINDS[number]]: K }>;
export const outlinePoints = z.array(z.strictObject({ t: finite, y: finite, roof: z.boolean().optional(), pinned: z.boolean().optional() })).min(3);
export const boundary = {
  outline: outlinePoints.optional(),
  section: outlinePoints.optional(),
  boundaryControls: z.array(z.strictObject({ index: z.number().int().nonnegative(), u: finite.min(0).max(1) })).optional(),
};
