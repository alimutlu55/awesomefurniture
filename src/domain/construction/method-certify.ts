import { furnitureModule } from '../furniture/furniture';
import { makePiece } from '../make/make-parts';
import { verifyPiece, type BuildDefect } from '../make/make-verify';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { MethodRegistry } from './method-registry';
import { withMethod } from './piece-methods';

/**
 * The certification hook (B26): a method is certified when every design of a kind its family applies to, built with it,
 * sets out with no critical finding. Builds each design alone as Make does (`makePiece`) and proves it (`verifyPiece`),
 * whose every defect blocks the piece. B59's sweep calls `certifyFamily` per family; B28 passes its designs (the
 * buildability set).
 */
export function certifyMethod(
  registry: MethodRegistry, family: string, method: string, designs: readonly EditorDesign[],
): readonly BuildDefect[] {
  const entry = registry.family(family);
  registry.method(family, method);
  return designs.filter(design => entry.appliesTo(furnitureModule(design))).flatMap(design => {
    const made = makePiece({ pieces: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, design: withMethod(design, family, method) }] }, 1);
    return made ? verifyPiece(made) : [];
  });
}

/** The critical findings of each method of `family` over `designs`, by method key; an empty list certifies it. */
export function certifyFamily(
  registry: MethodRegistry, family: string, designs: readonly EditorDesign[],
): Readonly<Record<string, readonly BuildDefect[]>> {
  return Object.freeze(Object.fromEntries(registry.methodsOf(family).map(method =>
    [method.key, Object.freeze(certifyMethod(registry, family, method.key, designs))])));
}
