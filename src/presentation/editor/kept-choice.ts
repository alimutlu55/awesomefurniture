/**
 * The one rule for a piece's own choice the business no longer offers (D3: a saved choice still shows, chosen): when
 * `current` is not among the offered items and `known` gives it, it comes first. `kept` is its id when it was put first,
 * else undefined. Used by the per-door popovers (decors), Doors & handles (finishes) and the sliding panel (builds,
 * carriages).
 */
export function keptFirst<T>(offered: readonly T[], current: string | undefined, idOf: (item: T) => string,
  lookUp: (id: string) => T | undefined): { readonly items: readonly T[]; readonly kept: string | undefined } {
  if (current === undefined || offered.some(item => idOf(item) === current)) return { items: offered, kept: undefined };
  const item = lookUp(current);
  return item === undefined ? { items: offered, kept: undefined } : { items: [item, ...offered], kept: current };
}
