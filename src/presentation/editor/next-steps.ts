import { type StudioContext, requireStudioCtx } from '../../domain/catalog/studio-context';
import type { EditorScene } from '../../application/projects/editor-scene';
import type { Suggestion } from './toolbar-suggestion';
import { createRunFit } from '../../application/commands/run-fit';
import { createStyleChanges } from '../../application/commands/style-changes';
import { createWallFitOffer } from '../../application/commands/wall-fit-offer';
import { furnitureContexts } from '../../domain/wardrobe/contextual-actions.js';
import { standsInRuns } from '../../domain/furniture/furniture';
import { lengthWithUnit } from './length-unit-state';

export interface NextStepsPorts {
  readonly model: { readonly scene: EditorScene };
  readonly studioCtx: StudioContext;
  /** A hood that hangs too low over the selected hob, or is the selected piece (hood-offer.ts). */
  readonly hood?: (() => readonly Suggestion[]) | undefined;
  /** Heights that suit the person, for what stands there at another (height-offer.ts): offered whatever piece is selected. */
  readonly heights?: (() => readonly Suggestion[]) | undefined;
  /** What the last edit left uncomfortable on the chosen piece (comfort-offer.ts), whatever of it is selected. */
  readonly comfort?: (() => readonly Suggestion[]) | undefined;
}

/** What can be selected of a piece, besides the piece itself. */
const PARTS: readonly string[] = ['item', 'shelf', 'divider', 'leaf', 'installation', 'fixture'];

/**
 * The next thing to do with what is selected, offered over the toolbar (toolbar-suggestion.ts), most useful first. The
 * toolbar shows the first whose tool the selection has and can use now, so nothing is offered that would be refused:
 * a hood too low for the hob under it is raised (the one step a hob on the worktop has);
 * what the last edit left uncomfortable is put right; what stands at another height than suits the person who has just
 * said how tall they are, or the piece's own user, is set to it; a kitchen that stops short of its wall is fitted to it;
 * a wardrobe or storage piece that all but fills the space between two walls is fitted there with filler strips; a piece
 * with nothing inside is planned by Auto design; a storage piece still as plain as it was added is given a finished style
 * (Finish, open at its cards); one that holds something is shown as it is built. Each is one tap, and each can be closed.
 */
export function createNextSteps({ model, studioCtx, hood = () => [], heights = () => [], comfort = () => [] }: NextStepsPorts) {
  requireStudioCtx(studioCtx, 'createNextSteps');
  const { fittableGap } = createRunFit({ studioCtx }), { fitBetweenWalls } = createWallFitOffer({ studioCtx }), { stylesFor, looksNew } = createStyleChanges({ studioCtx });
  const isPiece = (selection: string) => (furnitureContexts as readonly string[]).includes(selection);
  return function nextSteps(selection: string): Suggestion[] {
    const scene = model.scene, piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe), out: Suggestion[] = [];
    if (selection === 'fixture' || isPiece(selection)) out.push(...hood());
    if (isPiece(selection) || PARTS.includes(selection)) out.push(...comfort());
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
    if (piece.state.piecePreset && looksNew(piece.state) && stylesFor(piece.state).length) out.push({ key: 'style:' + piece.id, step: 'style', tool: 'fronts', action: 'Choose a style', text: 'Fronts, legs, top and colours in one tap.' });
    if (!empty) out.push({ key: 'make:' + piece.id, step: 'make', tool: 'make', action: 'Make', text: piece.state.doors && piece.state.doors !== 'none' ? 'Filled and closed. See how it is built.' : 'Filled. See how it is built.' });
    return out;
  };
}
