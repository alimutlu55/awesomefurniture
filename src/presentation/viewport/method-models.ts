import type * as THREE from 'three';
import type { Method, MethodRegistry } from '../../domain/construction/method-registry';
import { METHODS } from '../../domain/construction/methods';
import { builtMethods, type MethodDesign } from '../../domain/construction/piece-methods';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';

/** What a method's model is built from: the piece and the method being drawn. */
export interface MethodModelContext {
  readonly design: MethodDesign;
  readonly method: Method;
}

/** Builds one method's model for a piece (built from the hardware-models.ts builders, never new meshes for the same
 * thing), or nothing. */
export type MethodModel = (context: MethodModelContext) => THREE.Object3D | null;

/**
 * The 3D model key map (B26): a method's `model3d` key to the builder that draws it. One entry per key, so a new method
 * is drawn by adding an entry, never by a branch on a method. Empty until the first family (B28). See
 * docs/adding-a-construction-method.md.
 */
export const METHOD_MODELS: Readonly<Record<string, MethodModel>> = Object.freeze({});

/** Draws each of the piece's methods through its model key into `group`, leaving out a family whose part the piece does
 * not build (`MethodFamily.builds`). Nothing when the piece has no method; a key with no builder draws nothing (the method
 * walk refuses one). */
export function renderPieceMethods(
  design: EditorDesign, group: Pick<THREE.Group, 'add'>,
  models: Readonly<Record<string, MethodModel>> = METHOD_MODELS, registry: MethodRegistry = METHODS,
) {
  for (const method of builtMethods(design, registry)) {
    const model = Object.hasOwn(models, method.model3d) ? models[method.model3d]!({ design, method }) : null;
    if (model) group.add(model);
  }
}
