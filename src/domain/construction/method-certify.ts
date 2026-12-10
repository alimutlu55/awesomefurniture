import { furnitureModule } from '../furniture/furniture';
import { makePiece } from '../make/make-parts';
import { verifyPiece, type BuildDefect } from '../make/make-verify';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { MethodRegistry } from './method-registry';
import { withMethod } from './piece-methods';

/** The finding for a design that, built with the method, sets out no boards (`makePiece` gives nothing). */
const EMPTY_PIECE: BuildDefect = Object.freeze({
  kind: 'count', what: 'The piece sets out no boards',
  why: 'A method is certified only on pieces Make can take apart and prove; pass designs that have boards (not a sink or hob)',
});

/**
 * The certification hook (B26): a method is certified when every design of a kind its family applies to, built with it,
 * sets out with no critical finding. Builds each design alone as Make does (`makePiece`) and proves it (`verifyPiece`),
 * whose every defect blocks the piece. A design that sets out no boards with the method is a finding, never a pass. B59's sweep calls `certifyFamily` per family; B28 passes its designs (the
 * buildability set).
 */
export function certifyMethod(
  registry: MethodRegistry, family: string, method: string, designs: readonly EditorDesign[],
): readonly BuildDefect[] {
  const entry = registry.family(family), chosen = registry.method(family, method);
  return designs.filter(design => entry.appliesTo(furnitureModule(design))).flatMap(design => {
    const piece = withMethod(design, family, chosen.key);
    const made = makePiece({ pieces: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, design: piece }] }, 1);
    // Fail closed: a piece that sets out nothing cannot be proven, so it is never certified.
    return made ? verifyPiece(made) : [EMPTY_PIECE];
  });
}

/** The critical findings of each method of `family` over `designs`, by method key; an empty list certifies it. */
export function certifyFamily(
  registry: MethodRegistry, family: string, designs: readonly EditorDesign[],
): Readonly<Record<string, readonly BuildDefect[]>> {
  return Object.freeze(Object.fromEntries(registry.methodsOf(family).map(method =>
    [method.key, Object.freeze(certifyMethod(registry, family, method.key, designs))])));
}
