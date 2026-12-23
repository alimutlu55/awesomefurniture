import { METHODS } from '../../domain/construction/methods';
import { pieceMethods, withMethod } from '../../domain/construction/piece-methods';
import { choiceRefusal } from '../../domain/construction/method-choice';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { allows } from '../../../catalogue/domain/construction/parameter-limit';
import type { ParameterKey } from '../../domain/construction/parameters';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

/** A piece with one method chosen, or why it is not: the editor's Make switches and an agent's spec both ask here. */
export type MethodChange = { readonly design: EditorDesign } | { readonly refusal: string };

/** How a piece is built, chosen within what the studio offers, its new parameters at the studio's defaults. */
export function createMethodChoices({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createMethodChoices');

  /**
   * The piece with `method` chosen in `family`, for a family a person chooses (`inMake`): one the business offers, that
   * applies to the piece's kind and can build this piece (`methodRefusal`: a rail top with no worktop over it, a nailed back
   * thicker than a nail holds). The same piece back when it is already its method.
   */
  /** The piece with the business's default for each of the method's own parameters (`Method.parameters`) it has not saved
   * one for, within its limits: what the stamp gives a new piece built with the method. `skip`: parameters the caller sets. */
  function withMethodDefaults(design: EditorDesign, family: string, method: string,
    skip: readonly string[] = []): EditorDesign {
    const kind = furnitureTraits(design).key;
    let next = design;
    for (const key of METHODS.method(family, method).parameters) {
      const setting = studioCtx.stamp.parameters.get(key as ParameterKey), entry = setting.parameter, value = setting.defaultFor(kind);
      if (skip.includes(key) || value === undefined || !entry.assign || entry.saved(next, studioCtx) !== undefined) continue;
      if (value === entry.fallback(next, studioCtx) || !allows(setting.limitFor(next, studioCtx), value)) continue;
      next = entry.assign(next, value, studioCtx) ?? next;
    }
    return next;
  }

  function chooseMethod(design: EditorDesign, family: string, method: string): MethodChange {
    if (!METHODS.isFamily(family) || !METHODS.family(family).inMake) return { refusal: `${family} is not a way of building a person chooses` };
    const entry = METHODS.family(family);
    if (!METHODS.isMethod(family, method)) return { refusal: `${entry.label}: no method ${method}` };
    const chosen = METHODS.method(family, method);
    if (!studioCtx.offeredMethods(family).some(offered => offered.key === method)) return { refusal: `${chosen.label} is not offered here` };
    if (!METHODS.applies(chosen, furnitureTraits(design))) return { refusal: `${chosen.label} does not apply to this piece` };
    if (pieceMethods(design)[family] === method) return { design };
    const refusal = choiceRefusal(studioCtx, design, family, method);
    return refusal ? { refusal: `${chosen.label}: ${refusal}` } : { design: withMethodDefaults(withMethod(design, family, method), family, method) };
  }
  return { withMethodDefaults, chooseMethod };
}
