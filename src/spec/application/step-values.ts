import type { EditorState } from '../../editing/application/projects/editor-scene';
import type { FieldChoices } from '../../catalogue/domain/construction/field-choices';
import { offeredItem } from '../../catalogue/domain/offered-item';
import { fittingFit } from '../../furniture/domain/fitting-fit';
import { fitting, type FittingKind } from '../../design/domain/wardrobe/fittings';
import type { StepField, StepOffer } from './spec-step-types';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';

/** The most values a refusal or an action lists itself; a longer list is named by the catalog query that gives it. */
export const LISTED_VALUES = 30;

/** What a number field takes on this piece: its own range or list where it has one (B76), else its min–max. */
export function allowedRange(field: Extract<StepField, { is: 'number' }>, design: EditorState, offer: StepOffer): FieldChoices {
  return field.range?.(design, offer) ?? { kind: 'range', min: field.min, max: field.max, title: '', disabled: false };
}

/** The catalog query that lists a choice's values, where they are a catalog topic. */
export const catalogQuery = (field: Extract<StepField, { is: 'choice' }>, given: Readonly<Record<string, unknown>>) =>
  field.topic ? { topic: field.topic, ...(field.topic === 'finishes' && typeof given.part === 'string' ? { part: given.part } : {}) } : undefined;

/** The values a choice takes here, as a refusal or an action lists them: every one, or the catalog query for a long list. */
export function listedValues(field: Extract<StepField, { is: 'choice' }>, allowed: readonly string[], given: Readonly<Record<string, unknown>>): string {
  if (!allowed.length) return 'nothing is offered for it here';
  if (allowed.length <= LISTED_VALUES) return 'one of ' + allowed.map(a => `"${a}"`).join(', ');
  const query = catalogQuery(field, given);
  return `one of ${allowed.length}${query ? `: the catalog lists them (${JSON.stringify(query)})` : `, such as ${allowed.slice(0, 8).map(a => `"${a}"`).join(', ')}`}`;
}

/** A spec step's values checked under the studio's items. */
export function createStepValues({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createStepValues');

  /** Why a choice's value is refused, with what it takes instead. */
  function choiceProblem(name: string, field: Extract<StepField, { is: 'choice' }>, fields: Readonly<Record<string, unknown>>,
    allowed: readonly string[], design: EditorState, offer: StepOffer, bay: number, why?: string): string {
    const given = fields[name], takes = `${field.what}: ${listedValues(field, allowed, fields)}.${why && !(name === 'kind' && field.topic === 'fittings') ? ` "${given}": ${why}` : ''}`;
    if (!allowed.length && field.none) return field.none;
    if (typeof given !== 'string') return takes;
    if (name === 'kind' && fitting(given) && field.topic === 'fittings') {
      const fit = offer.offersFitting(given) ? fittingFit(studioCtx, design, given as FittingKind, bay) : undefined;
      return `${fitting(given)!.name}: ${fit?.ok === false ? fit.reason : why ?? 'not offered here'}. ${takes}`;
    }
    if (name === 'decor') {
      const offered = offeredItem(offer.studioCtx, 'materials', given);
      return `${offered.ok === false ? offered.message : 'That decor is not made for this part.'} ${takes}`;
    }
    return takes;
  }
  return { choiceProblem };
}
