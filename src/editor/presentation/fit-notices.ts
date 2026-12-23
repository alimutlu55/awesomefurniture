import { type Misfit, createMisfit } from '../../build/application/projects/misfit';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import { createInstallationReconciliation } from '../../layout/application/projects/installation-reconciliation';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/** Why an edit was not kept: what would not have worked (reporting-history.ts). */
export const editRefused = ({ piece, what }: Misfit): string => `${piece.name} would not work that way, so it was not changed: ${what}.`;

/** What the editor says of a piece that cannot open, under the studio's items. */
export function createFitNotices({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createFitNotices');
  const { newMisfit } = createMisfit({ studioCtx });
  const { reconcileInstallation } = createInstallationReconciliation({ studioCtx });

  /** What a design just opened does not build as it stands, said once; it opens all the same. Nothing when all is well. */
  function openedNotice(scene: EditorScene): string | undefined {
    if (!reconcileInstallation(scene)) return 'An installation strip or separator does not fit. Adjust the cabinets manually.';
    const misfit = newMisfit(null, scene);
    return misfit ? `${misfit.piece.name} does not work as it is built: ${misfit.what}. Change its size or what is in it.` : undefined;
  }
  return { openedNotice };
}
