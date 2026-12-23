import type { Parameter } from './parameter-registry';
import type { MethodRegistry } from '../../../catalogue/domain/construction/method-registry';
import { METHODS } from './methods';
import { pieceMethods } from './piece-methods';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * A parameter a method declares applies to a piece only while that method is the piece's (B26). Applied where the
 * registry decides which parameters apply (`parameters.ts`, or a test's own list), so `pieceConstruction`, the stamp and
 * the parameter fields follow with no other change. A parameter declared by several methods applies with any of them.
 * When no method declares a parameter the list comes back as it was: nothing is gated.
 */
export function gateByMethods<const List extends readonly Parameter[]>(list: List, registry: MethodRegistry = METHODS): List {
  const owners = new Map<string, { family: string; key: string }[]>();
  for (const method of registry.methods) {
    for (const key of method.parameters) owners.set(key, [...owners.get(key) ?? [], method]);
  }
  if (!owners.size) return list;
  return list.map(parameter => {
    const by = owners.get(parameter.key);
    if (!by) return parameter;
    const ungated = parameter.appliesTo;
    return Object.freeze({
      ...parameter,
      appliesTo: (design: Parameters<typeof ungated>[0], studioCtx: StudioContext) => ungated(design, studioCtx)
        && by.some(method => pieceMethods(design, registry)[method.family] === method.key),
    });
  }) as unknown as List;
}
