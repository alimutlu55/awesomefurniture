import { createAfterEdit } from '../../build/application/projects/after-edit';
import type { Misfit } from '../../build/application/projects/misfit';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { createDesignEdits, type EditOutcome } from '../../editing/application/history/design-edits';
import type { EditorModel } from '../../editing/application/projects/editor-model';
import { createEditorMapper } from '../../saving/application/editor-mapper';

/** The way in for every edit of the editor's design (design-edits.ts), held to the rules of the room and its furniture
 * (after-edit.ts). Two designs are the same where they are saved the same. */
export function createEditorEdits(studioCtx: StudioContext, model: Pick<EditorModel, 'snapshot' | 'restore' | 'scene'>, outcome?: EditOutcome<Misfit>) {
  requireStudioCtx(studioCtx, 'createEditorEdits');
  const { sceneDesignKey } = createEditorMapper({ studioCtx }), { follow } = createAfterEdit({ studioCtx });
  return createDesignEdits(model, { sameDesign: (before, after) => sceneDesignKey(before) === sceneDesignKey(after), follow }, outcome);
}
