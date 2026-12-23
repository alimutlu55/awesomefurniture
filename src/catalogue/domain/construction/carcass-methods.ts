import { defineMethodFamily, methodsWithMaking } from './method-registry';
import { carriesWorktop } from '../../../design/domain/furniture/piece-stand';
import { hasRoundedCorner } from '../../../design/domain/wardrobe/shape/piece-corners';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

/**
 * How the carcass's top meets its sides: the top laid over the sides (every kind's default, so nothing is stamped and no
 * saved piece changes); a front and a rear rail between the sides under a worktop that covers them, as kitchen base units
 * are made; or the sides running the full height with the top between them. Each method other than the default reshapes
 * the top and the sides through its builder (`METHOD_PARTS`, make/method-parts.ts); the joints between them are found
 * from the boards as they stand (make-joints.ts), so no joint code knows the method. Keys are permanent.
 */
export const CARCASS = defineMethodFamily({
  key: 'carcass', label: 'Carcass',
  appliesTo: () => true,
  default: 'top-over-sides',
  inMake: true,
});

/** Whether the piece's top is one level board across its width: no steps or slope, no slope front to back, no rounded
 * corner. Read from the saved shape, never resolved, so the family loads before the shape code. */
export function hasLevelTop(design: Pick<EditorDesign, 'shape' | 'corners'>): boolean {
  const shape = design.shape;
  if (hasRoundedCorner(design)) return false;
  if (!shape) return true;
  const first = shape.top[0]?.y;
  return !shape.back && shape.top.every(point => Math.abs(point.y - first!) < 1e-9);
}

const LEVEL_TOP = 'Needs a level top: no steps, slope or rounded corner';

/** What a carcass method is to the piece's top (`carcassMaking`): `topOverSides`, its top lies over the sides, so nothing
 * stands beside its ends or in front of it and it can stand out past them (wardrobe/top-reach.ts). */
export interface CarcassMaking { readonly topOverSides: boolean }

const CARCASS_ENTRIES = methodsWithMaking<'carcass', CarcassMaking>([
  { family: 'carcass', key: 'top-over-sides', label: 'Top over the sides', short: 'Top over', model3d: 'carcass-boards', making: { topOverSides: true } },
  {
    family: 'carcass', key: 'rail-top', label: 'Rails under the worktop', short: 'Rails', model3d: 'carcass-boards', parts: 'rail-top',
    parameters: ['topRailDepth'],
    // A worktop lies on the rails and hides the open top between them; a piece without one keeps its full top.
    cannotBuild: (design: EditorDesign) => !carriesWorktop(design) ? 'Needs a worktop over it'
      : !hasLevelTop(design) ? LEVEL_TOP : undefined,
    making: { topOverSides: false },
  },
  {
    family: 'carcass', key: 'sides-through', label: 'Sides through, top between', short: 'Top between', model3d: 'carcass-boards', parts: 'sides-through',
    cannotBuild: (design: EditorDesign) => hasLevelTop(design) ? undefined : LEVEL_TOP,
    making: { topOverSides: false },
  },
]);

export const CARCASS_METHODS = CARCASS_ENTRIES.methods;
/** What the carcass method `key` is to the piece's top. */
export function carcassMaking(key: string): CarcassMaking {
  const making = Object.hasOwn(CARCASS_ENTRIES.making, key) ? CARCASS_ENTRIES.making[key] : undefined;
  if (!making) throw new Error(`Unknown carcass method ${key}`);
  return making;
}
