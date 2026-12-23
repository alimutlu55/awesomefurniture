import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { makePiece, type MakePiece } from '../../../build/domain/make-parts';
import { verifyPiece, type BuildDefect } from '../../../build/domain/make-verify';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { MethodRegistry } from '../../../catalogue/domain/construction/method-registry';
import { withMethod } from '../../../furniture/domain/construction/piece-methods';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** The finding for a design that sets out boards as it is and none once built with the method: the method emptied
 * it. */
const EMPTY_PIECE: BuildDefect = Object.freeze({
  kind: 'count', what: 'The piece sets out no boards',
  why: 'The design sets out boards without the method, so the method must not leave Make nothing to take apart '
    + 'and prove',
});

/** How a design is taken apart: alone, as Make does. */
export type MakeDesign = (studioCtx: StudioContext, design: EditorDesign) => MakePiece | null;
const makeAlone: MakeDesign = (studioCtx: StudioContext, design) =>
  makePiece(studioCtx, { pieces: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, design }] }, 1);

/**
 * The certification hook (B26): a method is certified when every design of a kind it applies to (its family's kinds,
 * narrowed by its own `appliesTo`), built with it, sets out with no critical finding. Builds each design alone as Make does (`makePiece`) and proves it
 * (`verifyPiece`), whose every defect blocks the piece.
 *
 * A design that sets out no boards either way (a sink or hob top) is not a piece Make sets out, and is left out. One
 * that sets out boards as it is and none with the method is a finding: certification fails closed.
 *
 * B59's sweep calls `certifyFamily` per family; B28 passes its designs (the buildability set). `make` is for tests.
 */
export function certifyMethod(
  studioCtx: StudioContext, registry: MethodRegistry, family: string, method: string,
  designs: readonly EditorDesign[], make: MakeDesign = makeAlone,
): readonly BuildDefect[] {
  const chosen = registry.method(family, method);
  return designs.filter(design => registry.applies(chosen, furnitureTraits(design))).flatMap(design => {
    const made = make(studioCtx, withMethod(design, family, chosen.key, registry));
    if (made) return verifyPiece(studioCtx, made);
    return make(studioCtx, design) ? [EMPTY_PIECE] : [];
  });
}

/** The critical findings of each method of `family` over `designs`, by method key; an empty list certifies it. */
export function certifyFamily(
  studioCtx: StudioContext, registry: MethodRegistry, family: string, designs: readonly EditorDesign[], make: MakeDesign = makeAlone,
): Readonly<Record<string, readonly BuildDefect[]>> {
  return Object.freeze(Object.fromEntries(registry.methodsOf(family).map(method =>
    [method.key, Object.freeze(certifyMethod(studioCtx, registry, family, method.key, designs, make))])));
}
