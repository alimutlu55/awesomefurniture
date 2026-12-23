import type { Parameter, ParameterDesign } from '../../../furniture/domain/construction/parameter-registry';
import { PARAMETERS, param } from '../../../furniture/domain/construction/parameters';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** Every applicable parameter's value for one piece, in each parameter's own unit, in one frozen object. Build it where
 * work on a piece starts and pass it down. It is not cached by design identity: editor states are changed in place
 * (state.w = ..., state.plinthHeight = ...), so each call reads the design as it is now. */
export function pieceConstructionFor<Key extends string>(parameters: readonly Parameter<Key>[], valueOf: (studioCtx: StudioContext, design: ParameterDesign, key: Key) => number) {
  return (studioCtx: StudioContext, design: ParameterDesign): Readonly<Partial<Record<Key, number>>> =>
    Object.freeze(Object.fromEntries(parameters.filter(p => p.appliesTo(design, studioCtx)).map(p => [p.key, valueOf(studioCtx, design, p.key)])) as Partial<Record<Key, number>>);
}

export const pieceConstruction = pieceConstructionFor(PARAMETERS, param);
