import type { SpecStep } from '../../spec/domain/design-spec';

/** A bay's fittings from the inside floor up, each with its height: the `place-fitting` steps that put them there. */
export const stacked = (bay: number, ...fittings: readonly (readonly [kind: string, height: number])[]): SpecStep[] =>
  fittings.map(([kind, height], i) => ({ do: 'place-fitting', bay, kind, from: fittings.slice(0, i).reduce((sum, [, h]) => sum + h, 0), height }));
