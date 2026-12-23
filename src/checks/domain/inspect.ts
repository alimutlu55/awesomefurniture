import type { DrawingInput } from '../../furniture/domain/placed-piece';
import type { CreditCurrency } from '../../catalogue/domain/credits/credit-catalog';
import { derivingOnce } from '../../kit/domain/drawings/derive-once';
import { type BuildModel, buildModel } from '../../build/domain/build-model';
import { BUILDER_PROFILES, type BuilderProfile } from '../../build/domain/cost/builder-profiles';
import { type Quote, quote } from '../../build/domain/cost/quote';
import { type Passport, passport } from '../../build/domain/passport';
import type { Evaluation } from './rules/engine-rules';
import { evaluate } from './rules/rule-packs';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * The engine's front door: a scene in, everything the engine knows about it out. The editor, agents and tests all call
 * this, so they see the same model, the same findings and the same prices.
 *
 * - `model`, `passport` and `evaluation` are the design as it stands (each piece with its own construction);
 * - `quotes` are the design built under each builder profile, each from the model lowered with that profile.
 */
export interface Inspection {
  readonly model: BuildModel;
  readonly passport: Passport;
  readonly evaluation: Evaluation;
  readonly quotes: readonly Quote[];
}

export interface InspectOptions {
  readonly currency?: CreditCurrency | undefined;
  readonly profiles?: readonly BuilderProfile[] | undefined;
}

export function inspect(studioCtx: StudioContext, input: DrawingInput, options: InspectOptions = {}): Inspection {
  // One pass (derive-once.ts): the model, the manufacturing check and a quote under the scene's own construction read
  // each piece's boards and Make, derived once.
  return derivingOnce(() => {
    const model = buildModel(studioCtx, input), currency = options.currency ?? 'eur';
    const quotes = (options.profiles ?? BUILDER_PROFILES).map(profile => quote(studioCtx, buildModel(studioCtx, input, { construction: profile.construction }), profile, currency));
    return { model, passport: passport(studioCtx, model), evaluation: evaluate(studioCtx, model), quotes };
  });
}
