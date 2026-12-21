import type { ParameterDesign } from '../construction/parameter-registry';
import { type Construction, type MmConstructionField, constructionOf } from './make-construction';
import type { StudioContext } from '../catalog/studio-context';

/**
 * A whole-mm parameter saved under `design.construction` (B14's pattern): how it is written and read on a piece where it
 * applies. Shared by the parameter files that save such a field, so none keeps its own copy.
 */

/** Write the field on a piece it applies to (a new design), or null where it does not. */
export const saveField = (field: MmConstructionField, applies: (d: ParameterDesign) => boolean) => (_studioCtx: StudioContext, design: ParameterDesign, mm: number): ParameterDesign | null => {
  if (!applies(design)) return null;
  const construction: Construction = constructionOf({ construction: { ...constructionOf(design), [field]: mm } });
  return { ...structuredClone(design), construction };
};
/** The field a piece saves, where it applies, read without a studio: the field is the piece's own. */
export const fieldOf = (field: MmConstructionField, applies: (d: ParameterDesign) => boolean) => (design: ParameterDesign) =>
  applies(design) ? constructionOf(design)[field] : undefined;
/** The field a piece saves, where it applies, as a parameter's `saved`. */
export const savedField = (field: MmConstructionField, applies: (d: ParameterDesign) => boolean) => {
  const read = fieldOf(field, applies);
  return (_studioCtx: StudioContext, design: ParameterDesign) => read(design);
};
