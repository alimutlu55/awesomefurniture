import type { CatalogPort } from '../../domain/catalog/catalog-port';
import type { EditorScene } from '../../application/projects/editor-scene';
import type { Suggestion } from './toolbar-suggestion';
import { createRunFit } from '../../application/commands/run-fit';
import { furnitureContexts } from '../../domain/wardrobe/contextual-actions.js';
import { standsInRuns } from '../../domain/furniture/furniture';
import { lengthWithUnit } from './length-unit-state';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

export interface NextStepsPorts {
  readonly model: { readonly scene: EditorScene };
  readonly studioCtx: CatalogPort;
}

/**
 * The next thing to do with what is selected, offered over the toolbar (toolbar-suggestion.ts), most useful first. The
 * toolbar shows the first whose tool the selection has and can use now, so nothing is offered that would be refused:
 * a kitchen that stops short of its wall is fitted to it; a piece with nothing inside is planned by Auto design; one that
 * holds something is shown as it is built. Each is one tap, and each can be closed.
 */
export function createNextSteps({ model, studioCtx }: NextStepsPorts) {
  requireStudioCtx(studioCtx, 'createNextSteps');
  const { fittableGap } = createRunFit({ studioCtx });
  const isPiece = (selection: string) => (furnitureContexts as readonly string[]).includes(selection);
  return function nextSteps(selection: string): Suggestion[] {
    const scene = model.scene, piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe), out: Suggestion[] = [];
    if (!piece || (selection !== 'run' && !isPiece(selection))) return out;
    if (standsInRuns(piece.state)) {
      const gap = fittableGap(scene);
      if (gap) out.push({ key: 'fit:' + gap.key, step: 'fit-to-wall', tool: 'fit-run', action: 'Fit to wall', text: lengthWithUnit(gap.left + gap.right) + ' free between the kitchen and the wall.' });
    }
    if (selection === 'run') return out;
    const empty = piece.state.secs.every(items => !items.length);
    if (empty) out.push({ key: 'auto:' + piece.id, step: 'auto-design', tool: 'auto', action: 'Auto design', text: 'Empty inside. Plan it from what you own.' });
    else out.push({ key: 'make:' + piece.id, step: 'make', tool: 'make', action: 'Make', text: piece.state.doors && piece.state.doors !== 'none' ? 'Filled and closed. See how it is built.' : 'Filled. See how it is built.' });
    return out;
  };
}
