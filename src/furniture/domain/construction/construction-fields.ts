import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import type { ParameterDesign } from './parameter-registry';
import { type Construction, type MmConstructionField } from '../../../design/domain/make/make-construction';

/**
 * A whole-mm parameter saved under `design.construction` (B14's pattern): how it is written and read on a piece where it
 * applies. Shared by the parameter files that save such a field, so none keeps its own copy.
 */

/** Write the field on a piece it applies to (a new design), or null where it does not. */
export const saveField = (field: MmConstructionField, applies: (d: ParameterDesign) => boolean) => (design: ParameterDesign, mm: number): ParameterDesign | null => {
  if (!applies(design)) return null;
  const construction: Construction = constructionOf({ construction: { ...constructionOf(design), [field]: mm } });
  return { ...structuredClone(design), construction };
};
/** The field a piece saves, where it applies, read without a studio: the field is the piece's own. */
export const fieldOf = (field: MmConstructionField, applies: (d: ParameterDesign) => boolean) => (design: ParameterDesign) =>
  applies(design) ? constructionOf(design)[field] : undefined;
/** The field a piece saves, where it applies, as a parameter's `saved` (named apart from `fieldOf`: a reader that skips
 * the fallback is found by this name, scripts/architecture/saved-fields.mjs). */
export const savedField = (field: MmConstructionField, applies: (d: ParameterDesign) => boolean) => fieldOf(field, applies);
