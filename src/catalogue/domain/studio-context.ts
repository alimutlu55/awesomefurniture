import type { CatalogSections } from './resolved-catalog';
import { parameterLimits, type ParameterLimits } from './parameter-limits-port';
import type { Method } from './construction/method-registry';
import { knownItems, type KnownItems } from './known-items';
import { requireStudioCtx } from './studio-context-check';

export { requireStudioCtx };

/**
 * What a business's profile resolves to, for code that reads it: its items by collection, its limits, the stamp for a
 * new piece and its methods. Built where a runtime starts (the editor's page, a worker from its first message, a server
 * request) and passed down; never shared between runtimes, never posted to a worker (a worker gets the source).
 */
export interface StudioContext extends KnownItems {
  /** What the context was resolved from, to hand to a worker, which resolves its own from it. Absent where it was built
   * without one (a test): no worker is started then, and the work is done in place. */
  readonly source?: CatalogOrigin | undefined;
  /** What the business allows each setting to be on a piece, and why a value is refused (B69). */
  readonly limits: ParameterLimits;
  /** What the stamp reads of the catalog (its parameters and collections): a new piece is stamped with it (B78). */
  readonly stamp: CatalogSections;
  /** The methods the business offers in a method family, in registry order (B26). */
  offeredMethods(family: string): readonly Method[];
  /** The method a new piece of `kind` gets in `family` under this business, if the family applies to the kind. */
  defaultMethod(family: string, kind: string): string | undefined;
}

/** The plain data a catalog is resolved from. Setup writes and reads it (`CatalogSource`); the others only pass it on. */
export interface CatalogOrigin { readonly business: string; readonly profile: object }

/** A resolved catalog, as far as the context reads it. */
export interface CatalogForStudio extends CatalogSections {
  readonly business: string;
  readonly studio?: { readonly name: string } | undefined;
}

const contexts = new WeakMap<CatalogForStudio, Map<CatalogOrigin | undefined, StudioContext>>();

export function studioContext(catalog: CatalogForStudio, source?: CatalogOrigin): StudioContext {
  const bySource = contexts.get(catalog) ?? new Map<CatalogOrigin | undefined, StudioContext>();
  contexts.set(catalog, bySource);
  const existing = bySource.get(source);
  if (existing) return existing;
  const items = knownItems(catalog), { parameters, collections, methods } = catalog;
  const context: StudioContext = Object.freeze({
    business: items.business,
    has: items.has,
    get: items.get,
    all: items.all,
    offered: items.offered,
    ...(source ? { source } : {}),
    limits: parameterLimits(catalog),
    stamp: Object.freeze({ parameters, collections, methods }),
    offeredMethods: (family: string) => methods.offered(family),
    defaultMethod: (family: string, kind: string) => methods.defaultFor(family, kind),
  });
  bySource.set(source, context);
  return context;
}
