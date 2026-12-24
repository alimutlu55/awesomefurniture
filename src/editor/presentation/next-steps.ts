import { type StudioContext, requireStudioCtx } from '../../catalogue/domain/studio-context';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import type { NextStep } from '../../kit/presentation/toolbar-next-step';
import { createRunFit } from '../../layout/application/commands/run-fit';
import { furnitureContexts } from '../../layout/domain/pieces/contextual-actions.js';
import { standsInRuns } from '../../design/domain/furniture/furniture-traits';
import { sectionWidths } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { doorOffers } from '../../doors/domain/door-offers';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';

export interface NextStepsPorts {
  readonly model: { readonly scene: EditorScene };
  readonly studioCtx: StudioContext;
}

const DRAWINGS: NextStep = { step: 'drawings', tool: 'drawings', label: 'Get the drawings', icon: 'drawings' };
/** What follows on each selection that is not a piece of furniture, whatever is in the room. */
const STEPS: Readonly<Record<string, readonly NextStep[]>> = {
  none: [{ step: 'add-furniture', tool: 'add', label: 'Add furniture', icon: 'plus', hint: 'Pick a piece on the left, or drag it into the room.' }],
  all: [DRAWINGS], run: [DRAWINGS], make: [DRAWINGS],
  several: [{ step: 'several-done', tool: 'several-done', label: 'Done', icon: 'done' }],
  studio: [{ step: 'add-to-room', tool: 'new', label: 'Add to room', icon: 'plus', hint: 'Pick a door, a window or a wall on the left.' }],
  wall: [{ step: 'add-to-wall', tool: 'new', label: 'Add a window', icon: 'room-window', hint: 'Pick what goes in this wall on the left.' }],
  leaf: [{ step: 'front-style', tool: 'leaf-front', label: 'Change the style', icon: 'doors' }, { step: 'front-finish', tool: 'leaf-material', label: 'Change the finish', icon: 'material' }],
  item: [{ step: 'front-style', tool: 'drawer-front', label: 'Change the front', icon: 'doors' }, { step: 'front-finish', tool: 'drawer-material', label: 'Change the finish', icon: 'material' }],
};

/**
 * The next thing to do with what is selected, most useful first: the dark button at the end of the bar beside the left bar
 * (toolbar-next-step.ts), and on a phone, for those that say how, an offer over its bar (toolbar-suggestion.ts). The toolbar
 * shows the first whose tool the selection has and can use now, so nothing is offered that would be refused: a kitchen that
 * stops short of its wall is fitted to it; a piece with nothing inside is planned by Auto design, an open one gets its
 * doors, and one that is whole is shown as it is built, then drawn for the workshop. Each is one tap.
 */
export function createNextSteps({ model, studioCtx }: NextStepsPorts) {
  requireStudioCtx(studioCtx, 'createNextSteps');
  const { fittableGap } = createRunFit({ studioCtx });
  const isPiece = (selection: string) => (furnitureContexts as readonly string[]).includes(selection);
  /** A kitchen that stops short of the wall beside it. */
  function toTheWall(): NextStep[] {
    const gap = fittableGap(model.scene);
    return gap ? [{ step: 'fit-to-wall', tool: 'fit-run', label: 'Fit to wall', icon: 'dims',
      offer: { key: 'fit:' + gap.key, action: 'Fit to wall', text: lengthWithUnit(gap.left + gap.right) + ' free between the kitchen and the wall.' } }] : [];
  }
  /** Nothing closes the piece yet, and doors can hang on it. */
  const takesDoors = ({ state }: EditorCabinet) => state.doors === 'none' && doorOffers(studioCtx, state, sectionWidths(studioCtx, state)).offers.length > 0;
  function ofPiece(piece: EditorCabinet): NextStep[] {
    if (piece.state.secs.every(items => !items.length)) {
      return [{ step: 'auto-design', tool: 'auto', label: 'Fill it for me', icon: 'spark', offer: { key: 'auto:' + piece.id, action: 'Auto design', text: 'Empty inside. Plan it from what you own.' } },
        { step: 'add-fittings', tool: 'add-item', label: 'Add fittings', icon: 'stores', hint: 'Pick what goes inside on the left.' }];
    }
    const closed = piece.state.doors && piece.state.doors !== 'none';
    return [...(takesDoors(piece) ? [{ step: 'add-doors', tool: 'handles', label: 'Add doors', icon: 'doors' }] : []),
      { step: 'make', tool: 'make', label: 'See how it is built', icon: 'make', offer: { key: 'make:' + piece.id, action: 'Make', text: closed ? 'Filled and closed. See how it is built.' : 'Filled. See how it is built.' } }, DRAWINGS];
  }
  return function nextSteps(selection: string): readonly NextStep[] {
    const { wardrobes, activeWardrobe } = model.scene, piece = wardrobes.find(w => w.id === activeWardrobe), chosen = isPiece(selection);
    const wall = piece && (chosen || selection === 'run') && standsInRuns(piece.state) ? toTheWall() : [];
    return [...wall, ...(chosen ? piece ? ofPiece(piece) : [] : STEPS[selection] ?? [])];
  };
}
