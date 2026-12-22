import { type StudioContext, requireStudioCtx } from '../../domain/catalog/studio-context';
import type { EditorScene } from '../../application/projects/editor-scene';
import type { Suggestion } from './toolbar-suggestion';
import { createRunFit } from '../../application/commands/run-fit';
import { createWallFitOffer } from '../../application/commands/wall-fit-offer';
import { furnitureContexts } from '../../domain/wardrobe/contextual-actions.js';
import { standsInRuns } from '../../domain/furniture/furniture';
import { lengthWithUnit } from './length-unit-state';

export interface NextStepsPorts {
  readonly model: { readonly scene: EditorScene };
  readonly studioCtx: StudioContext;
  /** Heights that suit the person, for what stands there at another (height-offer.ts): offered whatever piece is selected. */
  readonly heights?: (() => readonly Suggestion[]) | undefined;
}

/**
 * The next thing to do with what is selected, offered over the toolbar (toolbar-suggestion.ts), most useful first. The
 * toolbar shows the first whose tool the selection has and can use now, so nothing is offered that would be refused:
 * what stands at another height than suits the person who has just said how tall they are is set to it; a kitchen that
 * stops short of its wall is fitted to it; a wardrobe or storage piece that all but fills the space between two walls is
 * fitted there with filler strips; a piece with nothing inside is planned by Auto design; one that
 * holds something is shown as it is built. Each is one tap, and each can be closed.
 */
export function createNextSteps({ model, studioCtx, heights = () => [] }: NextStepsPorts) {
  requireStudioCtx(studioCtx, 'createNextSteps');
  const { fittableGap } = createRunFit({ studioCtx }), { fitBetweenWalls } = createWallFitOffer({ studioCtx });
  const isPiece = (selection: string) => (furnitureContexts as readonly string[]).includes(selection);
  return function nextSteps(selection: string): Suggestion[] {
    const scene = model.scene, piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe), out: Suggestion[] = [];
    if (['none', 'all', 'run'].includes(selection) || isPiece(selection)) out.push(...heights());
    if (!piece || (selection !== 'run' && !isPiece(selection))) return out;
    if (standsInRuns(piece.state)) {
      const gap = fittableGap(scene);
      if (gap) out.push({ key: 'fit:' + gap.key, step: 'fit-to-wall', tool: 'fit-run', action: 'Fit to wall', text: lengthWithUnit(gap.left + gap.right) + ' free between the kitchen and the wall.' });
    }
    if (selection === 'run') return out;
    const fit = fitBetweenWalls(scene);
    if (fit) out.push({ key: 'walls:' + fit.key, step: 'fit-between-walls', tool: 'fit-walls', action: 'Fit between walls', text: 'Stands between two walls ' + lengthWithUnit(fit.space) + ' apart.' });
    const empty = piece.state.secs.every(items => !items.length);
    if (empty) out.push({ key: 'auto:' + piece.id, step: 'auto-design', tool: 'auto', action: 'Auto design', text: 'Empty inside. Plan it from what you own.' });
    else out.push({ key: 'make:' + piece.id, step: 'make', tool: 'make', action: 'Make', text: piece.state.doors && piece.state.doors !== 'none' ? 'Filled and closed. See how it is built.' : 'Filled. See how it is built.' });
    return out;
  };
}
