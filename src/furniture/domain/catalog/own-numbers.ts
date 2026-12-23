import { familyDefault } from '../../../catalogue/domain/construction/method-registry';
import { METHODS } from '../construction/methods';
import { limitEnds } from '../../../catalogue/domain/construction/parameter-limit';
import { FURNITURE } from '../furniture';
import { UNSAVED } from '../../../setup/domain/business-profile';
import { firstNewDesignFor, withNewDesigns } from './new-designs';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

const known = new WeakMap<StudioContext, boolean>();

/**
 * Whether a studio builds with numbers of its own: a setting a new piece starts at (a size, a board, a plinth), what a
 * setting may be, or how a piece is built, other than the registries state. What is drawn at fixed sizes, with the
 * registries' numbers (the gallery's rooms), is not certain to be built as drawn there. Looks, names and what is offered
 * are no numbers. Read once per studio.
 */
export function hasOwnNumbers(studioCtx: StudioContext): boolean {
  const read = known.get(studioCtx);
  if (read !== undefined) return read;
  const own = withNewDesigns(() => ownMethods(studioCtx) || ownSettings(studioCtx));
  known.set(studioCtx, own);
  return own;
}

const ownMethods = (studioCtx: StudioContext) => METHODS.families.some(family => FURNITURE.some(module =>
  family.appliesTo(module) && studioCtx.defaultMethod(family.key, module.key) !== familyDefault(family, module.key)));

function ownSettings(studioCtx: StudioContext): boolean {
  return studioCtx.stamp.parameters.list.some(({ parameter, limit, stated }) => {
    const { min, max } = limitEnds(limit), { platform } = parameter;
    if (limit.kind === 'list' || min > platform.min || max < platform.max) return true;
    return FURNITURE.some(module => {
      const start = stated(module.key);
      if (start === undefined || start === UNSAVED) return false;
      const piece = firstNewDesignFor(parameter, module, METHODS, studioCtx);
      return !!piece && start !== (parameter.saved(piece, studioCtx) ?? parameter.fallback(piece, studioCtx));
    });
  });
}
