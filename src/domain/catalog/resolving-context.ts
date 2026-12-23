import { RESOLVING } from './studio-context-check';
import type { KnownItems } from './known-items';
import type { StudioContext } from './studio-context';

/**
 * The studio context of a catalog that is still resolving: what the domain rules run by resolution are given, in a
 * module of its own that the catalog's low modules use without loading what builds a full context (studio-context.ts).
 */

const resolving = new WeakMap<KnownItems, StudioContext>();

/** The items of a catalog still being resolved, as a context for the domain rules resolution runs (a parameter's
 * fallback, a stamp default): its items answer, and what the catalog has not resolved yet (limits, stamp, methods)
 * refuses to be read. A context passed in is returned as it is. */
export function resolvingContext(known: KnownItems): StudioContext {
  if ('limits' in known && !(RESOLVING in known)) return known as StudioContext;
  const existing = resolving.get(known);
  if (existing) return existing;
  const notYet = (member: string) => () => { throw new Error(`The catalog is still being resolved: ${member} is not known yet.`); };
  const ctx = Object.freeze(Object.defineProperties({
    business: known.business, has: known.has, get: known.get, all: known.all, offered: known.offered,
    offeredMethods: notYet('offeredMethods'), defaultMethod: notYet('defaultMethod'), [RESOLVING]: true,
  }, {
    limits: { get: notYet('limits'), enumerable: true },
    stamp: { get: notYet('stamp'), enumerable: true },
  })) as unknown as StudioContext;
  resolving.set(known, ctx);
  return ctx;
}
