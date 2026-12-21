import { type Misfit, newMisfit } from '../../application/projects/misfit';
import type { EditorScene } from '../../application/projects/editor-scene';
import { reconcileInstallation } from '../../application/projects/installation-reconciliation';
import type { KnownItems } from '../../domain/catalog/known-items';

/** Why an edit was not kept: what would not have worked (reporting-history.ts). */
export const editRefused = ({ piece, what }: Misfit): string => `${piece.name} would not work that way, so it was not changed: ${what}.`;

/** What a design just opened does not build as it stands, said once; it opens all the same. Nothing when all is well. */
export function openedNotice(scene: EditorScene, known: KnownItems): string | undefined {
  if (!reconcileInstallation(scene, known)) return 'An installation strip or separator does not fit. Adjust the cabinets manually.';
  const misfit = newMisfit(null, scene, known);
  return misfit ? `${misfit.piece.name} does not work as it is built: ${misfit.what}. Change its size or what is in it.` : undefined;
}
