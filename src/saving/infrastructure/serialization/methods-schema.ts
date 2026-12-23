import { z } from 'zod';
import type { MethodRegistry } from '../../../catalogue/domain/construction/method-registry';

/**
 * A piece's saved methods (`construction.methods`, B26): family key → method key, each checked against the method
 * registry. A pair the registry does not know (a family or method since removed) is dropped and the piece kept, so a
 * design never fails to open over its method; the piece then takes the family's default (`pieceMethods`). Families and
 * methods are registry keys, never a closed list here.
 */
export function methodsSchema(registry: MethodRegistry) {
  const known = (family: string, method: string) => registry.isMethod(family, method);
  return z.record(z.string(), z.string()).transform(saved => {
    const kept = Object.entries(saved).filter(([family, method]) => known(family, method));
    return kept.length ? Object.fromEntries(kept) as Readonly<Record<string, string>> : undefined;
  });
}

/** A construction whose saved methods were all unknown keeps no `methods` key, as if none was saved. */
export function withoutDroppedMethods<C extends { readonly methods?: unknown }>(construction: C): C {
  if (!Object.hasOwn(construction, 'methods') || construction.methods !== undefined) return construction;
  const { methods: _dropped, ...rest } = construction;
  return rest as C;
}
