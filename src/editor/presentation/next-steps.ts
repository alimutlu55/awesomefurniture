import { type StudioContext, requireStudioCtx } from '../../catalogue/domain/studio-context';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import { createRunFit } from '../../layout/application/commands/run-fit';
import { furnitureContexts } from '../../layout/domain/pieces/contextual-actions.js';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { standsInRuns } from '../../design/domain/furniture/furniture-traits';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { Suggestion } from '../../kit/presentation/toolbar-suggestion';

export interface NextStepsPorts {
  readonly model: { readonly scene: EditorScene };
  readonly studioCtx: StudioContext;
}

/** An open space at least so high and wide still takes something. Centimetres. */
const TAKES_MORE = { h: 15, w: 15 };

/**
 * What a phone offers over its bar as the next thing to do with what is selected (toolbar-suggestion.ts), most useful first.
 * It takes the first whose tool the selection has and can use now, so nothing is offered that would be refused: a kitchen
 * that stops short of its wall is fitted to it; a piece with nothing inside is planned, and one with something in it is
 * shown as it is built.
 */
export function createNextSteps({ model, studioCtx }: NextStepsPorts) {
  requireStudioCtx(studioCtx, 'createNextSteps');
  const { fittableGap } = createRunFit({ studioCtx });
  const isPiece = (selection: string) => (furnitureContexts as readonly string[]).includes(selection);
  /** A kitchen that stops short of the wall beside it. */
  function toTheWall(): Suggestion[] {
    const gap = fittableGap(model.scene);
    return gap ? [{ step: 'fit-to-wall', tool: 'fit-run', key: 'fit:' + gap.key, action: 'Fit to wall', text: lengthWithUnit(gap.left + gap.right) + ' free between the kitchen and the wall.' }] : [];
  }
  /** Nothing more goes in: no section has an open space left. */
  function isFilled(state: EditorDesign) {
    const { sectionSpaces } = createWardrobeGeometry(studioCtx, () => state);
    return state.secs.every((_, bay) => sectionSpaces(bay).every(space => space.h < TAKES_MORE.h || space.w < TAKES_MORE.w));
  }
  function ofPiece({ id, state }: EditorCabinet): Suggestion {
    // A fixed shelf is a board of the piece, not one of its items.
    if (state.secs.every(items => !items.length) && !state.dividers.some(board => board.orientation === 'horizontal')) return { step: 'auto-design', tool: 'auto', key: 'auto:' + id, action: 'Auto design', text: 'Empty inside. Plan it from what you own.' };
    return { step: 'make', tool: 'make', key: 'make:' + id, action: 'Make', text: !isFilled(state) ? 'See how it is built.' : state.doors && state.doors !== 'none' ? 'Filled and closed. See how it is built.' : 'Filled. See how it is built.' };
  }
  let last: readonly Suggestion[] = [];
  /** TRIAL: what is offered next waits until the hand lets go of a slider. */
  return (selection: string) => { const t = globalThis as unknown as { __trial?: { step?: boolean }; __sliding?: boolean }; return last = t.__sliding && t.__trial?.step !== false ? last : nextSteps(selection); };
  function nextSteps(selection: string): readonly Suggestion[] {
    const { wardrobes, activeWardrobe } = model.scene, piece = wardrobes.find(w => w.id === activeWardrobe), chosen = isPiece(selection);
    if (!piece || !chosen && selection !== 'run') return [];
    return [...(standsInRuns(piece.state) ? toTheWall() : []), ...(chosen ? [ofPiece(piece)] : [])];
  }
}
