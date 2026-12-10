import type { FieldProblem } from '../construction/field-descriptors';
import { SIZE_AXES, SIZE_KINDS, type SizeAxis } from '../furniture/size-kinds';
import { sizeLimitKeys } from '../furniture/size-limit-parameters';
import { presetSize, type KITCHEN_PRESETS } from '../kitchen/kitchen-design';
import { kitchenUnit } from '../kitchen/kitchen-units';
import type { ProfileRegistries } from './profile-sections';
import type { ResolvedCollections } from './collections-section';
import type { ResolvedParameters } from './parameters-section';

/**
 * Checks across sections, run by `resolveCatalog` once every section has resolved: what one section offers must agree
 * with what another sets. Each returns the profile's problems, with paths from the profile's root. A new one is one entry
 * in `CATALOG_CHECKS`.
 */

/** What a catalog-wide check reads: the resolved sections it needs, when the profile has them. */
export interface CatalogSections {
  readonly parameters?: ResolvedParameters;
  readonly collections?: ResolvedCollections;
}
export type CatalogCheck = (catalog: CatalogSections, registries: Required<ProfileRegistries>) => FieldProblem[];

const AXIS_WORDS = { w: ['wide', 'widths'], h: ['high', 'heights'], d: ['deep', 'depths'] } as const satisfies Record<SizeAxis, readonly [string, string]>;
type KitchenPreset = typeof KITCHEN_PRESETS[number];

/** Every offered kitchen preset whose unit has a size kind lies inside that kind's business defaults for kitchens (B15),
 * on every axis: its own size, else its unit's. Otherwise the stamp would skip the limit a new one does not fit, and
 * the preset would silently keep the platform's limits. */
export const offeredPresetsFitSizeLimits: CatalogCheck = ({ parameters, collections }, registries) => {
  if (!parameters || !collections || !registries.collections.some(collection => collection.key === 'kitchen-presets')) return [];
  const known = new Set(registries.parameters.map(parameter => parameter.key));
  const offered = collections.get('kitchen-presets').offered.map(entry => entry.item as KitchenPreset);
  return offered.flatMap(preset => {
    const unit = kitchenUnit(preset.unit), kind = SIZE_KINDS.find(kind => kind.unit === unit.key);
    if (!kind) return [];
    const own: { readonly w?: number; readonly h?: number; readonly d?: number } = presetSize(preset);
    return SIZE_AXES.flatMap(axis => {
      const keys = sizeLimitKeys(kind.key)[axis];
      if (!known.has(keys.min) || !known.has(keys.max)) return [];
      const size = own[axis] ?? unit[axis], mm = Math.round(size * 10);
      const min = parameters.get(keys.min).defaultFor('kitchen'), max = parameters.get(keys.max).defaultFor('kitchen');
      const key = min !== undefined && mm < min ? keys.min : max !== undefined && mm > max ? keys.max : undefined;
      if (!key) return [];
      const [low, high] = kind.platform[axis], [word, plural] = AXIS_WORDS[axis];
      const range = `${(min ?? low * 10) / 10}–${(max ?? high * 10) / 10}`;
      return [{
        path: 'collections.kitchen-presets',
        message: `offers ${preset.name} at ${size} cm ${word}, outside ${kind.name} ${plural} ${range} cm (parameters.${key}): leave it out or widen the limit`,
      }];
    });
  });
};

/** Every catalog-wide check, in the order its problems are reported. */
export const CATALOG_CHECKS: readonly CatalogCheck[] = [offeredPresetsFitSizeLimits];
