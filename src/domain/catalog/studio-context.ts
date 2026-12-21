import type { StudioSettings } from './business-profile';
import { parameterLimits, type ParameterLimits } from './parameter-limits-port';
import type { ResolvedParameters } from './parameters-section';
import type { StampCatalog } from './stamp-defaults';
import type { Method } from '../construction/method-registry';
import type { ResolvedMethods } from '../construction/methods-section';
import type { CollectionKey, ResolvedCollections } from './collections-section';
import { knownItems, type KnownItems } from './known-items';
import type { CatalogSource } from './catalog-source';
import { platformCatalog } from './platform-catalog';

/**
 * What a business's profile resolves to, for code that reads it: its items by collection, its limits, the stamp for a
 * new piece and its methods. Built where a runtime starts (the editor's page, a worker from its first message, a server
 * request) and passed down; never shared between runtimes, never posted to a worker (a worker gets the source).
 */
export interface StudioContext extends KnownItems {
  /** What the context was resolved from, to hand to a worker, which resolves its own from it. Absent where it was built
   * without one (a test): no worker is started then, and the work is done in place. */
  readonly source?: CatalogSource | undefined;
  /** What the business allows each setting to be on a piece, and why a value is refused (B69). */
  readonly limits: ParameterLimits;
  /** What the stamp reads of the catalog (its parameters and collections): a new piece is stamped with it (B78). */
  readonly stamp: StampCatalog;
  /** The methods the business offers in a method family, in registry order (B26). */
  offeredMethods(family: string): readonly Method[];
  /** The method a new piece of `kind` gets in `family` under this business, if the family applies to the kind. */
  defaultMethod(family: string, kind: string): string | undefined;
  /** @deprecated The context itself; kept while callers move off the port's `items`. */
  readonly items: StudioContext;
}

export interface CatalogForStudio {
  readonly business: string;
  readonly collections: ResolvedCollections<CollectionKey>;
  readonly parameters: ResolvedParameters;
  readonly studio?: StudioSettings | undefined;
  readonly methods: ResolvedMethods;
}

const contexts = new WeakMap<object, Map<CatalogSource | undefined, StudioContext>>();

export function studioContext(catalog: CatalogForStudio, source?: CatalogSource): StudioContext {
  const bySource = contexts.get(catalog) ?? new Map<CatalogSource | undefined, StudioContext>();
  contexts.set(catalog, bySource);
  const existing = bySource.get(source);
  if (existing) return existing;
  const items = knownItems(catalog);
  // The catalog's own sections, typed by string keys here (as catalog-checks.ts gives them to the stamp).
  const stamp = Object.freeze({ parameters: catalog.parameters, collections: catalog.collections, methods: catalog.methods }) as StampCatalog;
  const ctx = {
    business: items.business,
    has: items.has,
    get: items.get,
    all: items.all,
    offered: items.offered,
    ...(source ? { source } : {}),
    limits: parameterLimits(catalog),
    stamp,
    offeredMethods: (family: string) => catalog.methods.offered(family),
    defaultMethod: (family: string, kind: string) => catalog.methods.defaultFor(family, kind),
  } as Omit<StudioContext, 'items'> & { items?: StudioContext };
  ctx.items = ctx as StudioContext;
  const frozen = Object.freeze(ctx) as StudioContext;
  bySource.set(source, frozen);
  return frozen;
}

/** The public catalog's context (one object: the catalog and its context are memoized). */
export function platformStudio(): StudioContext {
  return studioContext(platformCatalog());
}

const RESOLVING = Symbol('resolving');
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
    items: { get: () => ctx, enumerable: false },
  })) as unknown as StudioContext;
  resolving.set(known, ctx);
  return ctx;
}

/** The context a factory was given, or a throw naming the factory: a missing context fails where it is handed over. */
export function requireStudioCtx(studioCtx: unknown, who: string): StudioContext {
  const ctx = studioCtx as Partial<StudioContext> | null | undefined;
  if (!ctx || RESOLVING in ctx || typeof ctx.get !== 'function' || typeof ctx.has !== 'function' || !ctx.limits || !ctx.stamp) {
    throw new Error(`${who} needs the studio context.`);
  }
  return ctx as StudioContext;
}
