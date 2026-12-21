import type { Parameter, ParameterDesign } from './parameter-registry';
import { PARAMETERS, param } from './parameters';
import type { KnownItems } from '../catalog/known-items';

/** Every applicable parameter's value for one piece, in each parameter's own unit, in one frozen object. Build it where
 * work on a piece starts and pass it down. It is not cached by design identity: editor states are changed in place
 * (state.w = ..., state.plinthHeight = ...), so each call reads the design as it is now. */
export function pieceConstructionFor<Key extends string>(parameters: readonly Parameter<Key>[], valueOf: (design: ParameterDesign, key: Key, known: KnownItems) => number) {
  return (design: ParameterDesign, known: KnownItems): Readonly<Partial<Record<Key, number>>> =>
    Object.freeze(Object.fromEntries(parameters.filter(p => p.appliesTo(design, known)).map(p => [p.key, valueOf(design, p.key, known)])) as Partial<Record<Key, number>>);
}

export const pieceConstruction = pieceConstructionFor(PARAMETERS, param);
