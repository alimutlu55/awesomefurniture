import type { StudioContext } from './studio-context';

/**
 * The check a factory makes on the studio context it is given, in a module of its own that imports nothing at run time:
 * the geometry and the catalog's own modules use it without loading the catalog (studio-context.ts re-exports it).
 */

/** Marks a context made while its catalog resolves: it answers only what is resolved so far. */
export const RESOLVING = Symbol('resolving');

/** The context a factory was given, or a throw naming the factory: a missing context fails where it is handed over. */
export function requireStudioCtx(studioCtx: unknown, who: string): StudioContext {
  const ctx = studioCtx as Partial<StudioContext> | null | undefined;
  if (!ctx || RESOLVING in ctx || typeof ctx.get !== 'function' || typeof ctx.has !== 'function' || !ctx.limits || !ctx.stamp) {
    throw new Error(`${who} needs the studio context.`);
  }
  return ctx as StudioContext;
}

/**
 * The same check for a domain factory a catalog's own checks build while it resolves (the geometry): a context still
 * resolving passes, since it answers the items already resolved; nothing given, or what is not a context, is refused.
 */
export function requireStudioItems(studioCtx: unknown, who: string): StudioContext {
  const ctx = studioCtx as Partial<StudioContext> | null | undefined;
  if (!ctx || typeof ctx.get !== 'function' || typeof ctx.has !== 'function') throw new Error(`${who} needs the studio context.`);
  return ctx as StudioContext;
}
