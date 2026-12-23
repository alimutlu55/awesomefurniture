import type { BackFixing } from '../../../design/domain/make/make-construction';
import { defineMethodFamily, methodsWithMaking } from './method-registry';

/**
 * How the back is held in the carcass: nailed into a rebate behind the boards around it (every kind's default), or slid
 * into a groove cut in them a lip in from their rear edge. A piece saved its choice before method families existed, in
 * `construction.back`, and keeps it there (`savedAs`), so no saved piece changes. Keys are permanent.
 *
 * Every reader asks what the method is (its `making`, read by `backMaking`), never its key.
 */
export const BACK = defineMethodFamily({
  key: 'back', label: 'Back',
  appliesTo: () => true,
  default: 'nailed',
  savedAs: 'back', inMake: true,
});

/** What a back method is: whether the back is captured in a groove (it goes in before the top closes the grooves and
 * stands its lip in from the rear), and whether it is nailed to the boards around it. */
export interface BackMaking {
  readonly grooved: boolean;
  readonly nailed: boolean;
}

const BACK_ENTRIES = methodsWithMaking<'back', BackMaking>([
  { family: 'back', key: 'nailed', label: 'Nailed into a rebate', short: 'Nailed', model3d: 'back-board', hardware: ['nail'],
    making: { grooved: false, nailed: true } },
  { family: 'back', key: 'grooved', label: 'Slid into a groove', short: 'Grooved', model3d: 'back-board',
    making: { grooved: true, nailed: false } },
]);

export const BACK_METHODS = BACK_ENTRIES.methods;
export const BACK_MAKING = BACK_ENTRIES.making;

/** What the back method `key` is. */
export function backMaking(key: string): BackMaking {
  const making = Object.hasOwn(BACK_MAKING, key) ? BACK_MAKING[key] : undefined;
  if (!making) throw new Error(`Unknown back method ${key}`);
  return making;
}

export const BACK_FIXINGS = BACK_METHODS.map(method => method.key) as unknown as readonly [BackFixing, ...BackFixing[]];
