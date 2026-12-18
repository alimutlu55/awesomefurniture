import { defineMethod, defineMethodFamily } from './method-registry';

/**
 * How the back is held in the carcass: nailed into a rebate behind the boards around it (every kind's default), or slid
 * into a groove cut in them a lip in from their rear edge. A piece saved its choice before method families existed, in
 * `construction.back`, and keeps it there (`savedAs`), so no saved piece changes. Keys are permanent.
 *
 * Every reader asks what the method is (`BACK_MAKING`, `backMaking`), never its key.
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

export const BACK_METHODS = [
  defineMethod({ family: 'back', key: 'nailed', label: 'Nailed into a rebate', short: 'Nailed', model3d: 'back-board', hardware: ['nail'] }),
  defineMethod({ family: 'back', key: 'grooved', label: 'Slid into a groove', short: 'Grooved', model3d: 'back-board' }),
];

export const BACK_MAKING: Readonly<Record<string, BackMaking>> = Object.freeze({
  nailed: { grooved: false, nailed: true },
  grooved: { grooved: true, nailed: false },
});

/** What the back method `key` is. */
export function backMaking(key: string): BackMaking {
  const making = Object.hasOwn(BACK_MAKING, key) ? BACK_MAKING[key] : undefined;
  if (!making) throw new Error(`Back method ${key} has no BACK_MAKING entry`);
  return making;
}
